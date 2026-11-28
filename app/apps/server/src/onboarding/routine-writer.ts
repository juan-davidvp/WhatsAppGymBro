import {
  EXERCISES,
  ROUTINE_CATALOG,
  ROUTINE_PATTERN_BUTTONS,
  ROUTINE_UNIT_BUTTONS,
  WEEKDAY_NAMES,
  renderTemplate,
  routineErrorLines,
  routineSessionName,
  templateById,
} from '@gymbro/content';
import {
  WEEK_DAYS,
  formatRoutineLine,
  loadUnitLabel,
  parseLoadUnit,
  parseRoutineDay,
  pendingPatterns,
  pendingUnits,
  resolveRoutineDay,
  withPattern,
  withUnit,
  type LoadUnit,
  type RoutineDay,
  type RoutineDayDraft,
  type RoutineExerciseDraft,
  type Weekday,
} from '@gymbro/domain';
import type { CallbackAction } from '../bot/callback-data.js';
import type { EventProps } from '../events/emitter.js';
import type { RoutineDraft } from '../ports/repositories.js';
import { button, type Reply } from './replies.js';

/**
 * Escritura de la rutina día por día (SPEC-010 §7.1, HU-010-2 y HU-010-3), compartida
 * por el inicio (T-113) y por [Rutina] en `/ajustes` (T-115): RT-02 por día, RT-04 si
 * una línea falla, RT-05 para el patrón de un ejercicio propio, RT-10 y RT-11 para una
 * carga sin unidad y RT-03 para confirmar. El borrador guarda solo lo interpretado
 * (RN-RUT-012). El detector de alertas corre antes, en la cadena del bot (RN-SEG-007).
 */

export interface RoutineStepOutcome {
  readonly replies: Reply[];
  readonly done: boolean;
}

export const EMPTY_ROUTINE_DRAFT: RoutineDraft = { days: [], pending: null, unitLabelFor: null };

/** Lo que se ve: el borrador, los días por escribir y la acción de los botones. */
export interface WriterView {
  readonly draft: RoutineDraft;
  /** Días por escribir, en orden: toca el primero que aún no está en `draft.days`. */
  readonly order: readonly Weekday[];
  /** `ob` en el inicio y `rt` en `/ajustes`. */
  readonly action: (value: string) => CallbackAction;
}

/** Lo que cambia entre el inicio y `/ajustes`: dónde se guarda y qué pasa al final. */
export interface RoutineWriter extends WriterView {
  readonly store: (draft: RoutineDraft) => Promise<void>;
  /** Con el último día confirmado: guarda la rutina y responde. */
  readonly complete: (days: readonly RoutineDay[]) => Promise<RoutineStepOutcome>;
  /** Eventos de SPEC-010 §8.5 para este usuario (sin texto escrito). */
  readonly emit: (
    name: 'routine_day_saved' | 'routine_parse_failed',
    props: EventProps,
  ) => Promise<void>;
}

/** SPEC-010 §8.5: propiedades de `routine_saved`; los ejercicios propios se cuentan una vez. */
export function routineSavedProps(
  days: readonly RoutineDay[],
  origin: 'onboarding' | 'settings',
): EventProps {
  const exercises = days.flatMap((d) => d.exercises);
  const custom = new Set(exercises.filter((e) => e.customName !== null).map((e) => e.exerciseCode));
  return {
    trainingDays: days.length,
    exercises: exercises.length,
    customExercises: custom.size,
    origin,
  };
}

const PATTERN_VALUE = /^p_(\d+)_([a-z_]+)$/;
const UNIT_VALUE = /^u_(\d+)_([a-z]+)$/;
const DAY_VALUE = /^(ok|redo)_([a-z]+)$/;
const PATTERN_ROW = 2;

const stay = (...replies: Reply[]): RoutineStepOutcome => ({ replies, done: false });

export function dayName(weekday: Weekday): string {
  return WEEKDAY_NAMES[WEEK_DAYS.indexOf(weekday)] ?? weekday;
}

export function capitalized(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

/** `{resumen}` de RT-06 y RT-12: un día por línea, `lunes · Pecho y tríceps`. */
export function routineSummary(days: readonly RoutineDay[]): string {
  return days.map((d) => `\n${dayName(d.weekday)} · ${routineSessionName(d.name)}`).join('');
}

/** Días ordenados de lunes a domingo; un día repetido queda con su última versión. */
export function inWeekOrder(days: readonly RoutineDay[]): RoutineDay[] {
  return WEEK_DAYS.flatMap((w) => days.filter((d) => d.weekday === w).slice(-1));
}

/** Nombre del ejercicio: el que escribió (propio) o el del catálogo. */
function exerciseLabel(exercise: RoutineExerciseDraft): string {
  return (
    exercise.customName ??
    EXERCISES.find((e) => e.code === exercise.exerciseCode)?.name ??
    exercise.exerciseCode
  );
}

/** Valor del botón de RT-10 para una unidad; [Otra] es `otra`. */
function unitKey(unit: LoadUnit | null): string {
  return unit === null ? 'otra' : loadUnitLabel(unit);
}

/** HU-010-2: primer día por escribir que aún no tiene su rutina confirmada. */
function nextWeekday(view: WriterView, draft: RoutineDraft = view.draft): Weekday | null {
  return view.order.find((d) => !draft.days.some((x) => x.weekday === d)) ?? null;
}

function askDay(weekday: Weekday): Reply {
  return { text: renderTemplate('RT-02', { dia: dayName(weekday) }), buttons: [] };
}

function invalidDay(errors: Parameters<typeof routineErrorLines>[0]): Reply {
  return { text: renderTemplate('RT-04', { errores: routineErrorLines(errors) }), buttons: [] };
}

function patternQuestion(view: WriterView, pending: RoutineDayDraft, index: number): Reply {
  const exercise = pending.exercises[index];
  return {
    text: renderTemplate('RT-05', { ejercicio: exercise ? exerciseLabel(exercise) : '' }),
    buttons: ROUTINE_PATTERN_BUTTONS.map(({ label, pattern }) =>
      button(label, view.action(`p_${index}_${pattern.toLowerCase()}`)),
    ),
    rowSize: PATTERN_ROW,
  };
}

function unitQuestion(view: WriterView, pending: RoutineDayDraft, index: number): Reply {
  const exercise = pending.exercises[index];
  return {
    text: renderTemplate('RT-10', {
      ejercicio: exercise ? exerciseLabel(exercise) : '',
      valor: String(exercise?.load?.value ?? '').replace('.', ','),
    }),
    buttons: ROUTINE_UNIT_BUTTONS.map(({ label, unit }) =>
      button(label, view.action(`u_${index}_${unitKey(unit)}`)),
    ),
    rowSize: ROUTINE_UNIT_BUTTONS.length,
  };
}

/** HU-010-3 · 1: el día interpretado, con [Confirmar] y [Reescribir]. */
function reviewQuestion(view: WriterView, pending: RoutineDayDraft): Reply {
  const lineas = pending.exercises
    .map((e) => `\n${formatRoutineLine(e, exerciseLabel(e))}`)
    .join('');
  const [confirm = '', rewrite = ''] = templateById('RT-03').buttons;
  return {
    text: renderTemplate('RT-03', {
      dia: capitalized(dayName(pending.weekday)),
      sesion: routineSessionName(pending.name),
      lineas,
    }),
    buttons: [
      button(confirm, view.action(`ok_${pending.weekday}`)),
      button(rewrite, view.action(`redo_${pending.weekday}`)),
    ],
    rowSize: 2,
  };
}

/** Lo que le falta al día pendiente: la etiqueta, un patrón, una unidad o confirmarlo. */
function pendingQuestion(view: WriterView, draft: RoutineDraft): Reply | null {
  const { pending } = draft;
  if (!pending) return null;
  if (draft.unitLabelFor !== null) return { text: renderTemplate('RT-11'), buttons: [] };
  const [patternIndex] = pendingPatterns(pending);
  if (patternIndex !== undefined) return patternQuestion(view, pending, patternIndex);
  const [unitIndex] = pendingUnits(pending);
  if (unitIndex !== undefined) return unitQuestion(view, pending, unitIndex);
  return reviewQuestion(view, pending);
}

/** Pregunta actual: lo que falta del día pendiente o RT-02 del siguiente día. */
export function writerPrompt(view: WriterView): Reply[] {
  const question = pendingQuestion(view, view.draft);
  if (question) return [question];
  const weekday = nextWeekday(view);
  return weekday ? [askDay(weekday)] : [];
}

async function savePending(
  writer: RoutineWriter,
  pending: RoutineDayDraft | null,
  unitLabelFor: number | null,
  attempts: number | undefined = writer.draft.attempts,
): Promise<RoutineDraft> {
  const next = {
    ...writer.draft,
    pending,
    unitLabelFor,
    ...(attempts === undefined ? {} : { attempts }),
  };
  await writer.store(next);
  return next;
}

async function continueWith(
  writer: RoutineWriter,
  pending: RoutineDayDraft,
  unitLabelFor: number | null,
  attempts?: number,
): Promise<RoutineStepOutcome> {
  const next = await savePending(writer, pending, unitLabelFor, attempts);
  const question = pendingQuestion(writer, next);
  return stay(...(question ? [question] : []));
}

/**
 * RN-RUT-004: el texto de un día (un texto nuevo reemplaza el día pendiente) o, tras
 * RT-11, la etiqueta de la unidad. Con una línea inválida no se guarda nada del día.
 */
export async function writerText(writer: RoutineWriter, text: string): Promise<RoutineStepOutcome> {
  const { draft } = writer;
  if (draft.pending && draft.unitLabelFor !== null) {
    const parsed = parseLoadUnit(text);
    const updated = parsed
      ? withUnit(draft.pending, draft.unitLabelFor, parsed.unit, parsed.scale)
      : null;
    if (!updated) return stay({ text: renderTemplate('RT-11'), buttons: [] });
    return continueWith(writer, updated, null);
  }
  const weekday = draft.pending?.weekday ?? nextWeekday(writer);
  if (!weekday) return stay();
  const parsed = parseRoutineDay(text, weekday, ROUTINE_CATALOG);
  const attempts = (draft.attempts ?? 0) + 1;
  if (!parsed.ok) {
    await savePending(writer, null, null, attempts);
    const [first] = parsed.errors;
    if (first) {
      await writer.emit('routine_parse_failed', {
        errors: parsed.errors.length,
        firstCode: first.code,
      });
    }
    return stay(invalidDay(parsed.errors));
  }
  return continueWith(writer, parsed.draft, null, attempts);
}

/** RN-RUT-005: el patrón de un ejercicio propio, elegido con RT-05. */
async function answerPattern(
  writer: RoutineWriter,
  pending: RoutineDayDraft,
  match: RegExpExecArray,
): Promise<RoutineStepOutcome | null> {
  const index = Number(match[1]);
  const chosen = ROUTINE_PATTERN_BUTTONS.find((b) => b.pattern.toLowerCase() === match[2]);
  if (!chosen || !pendingPatterns(pending).includes(index)) return null;
  return continueWith(writer, withPattern(pending, index, chosen.pattern), null);
}

/** RN-RUT-013: la unidad de una carga escrita sin unidad, elegida con RT-10. */
async function answerUnit(
  writer: RoutineWriter,
  pending: RoutineDayDraft,
  match: RegExpExecArray,
): Promise<RoutineStepOutcome | null> {
  const index = Number(match[1]);
  const chosen = ROUTINE_UNIT_BUTTONS.find((b) => unitKey(b.unit) === match[2]);
  if (!chosen || !pendingUnits(pending).includes(index)) return null;
  if (chosen.unit === null) return continueWith(writer, pending, index);
  const updated = withUnit(pending, index, chosen.unit);
  if (updated) return continueWith(writer, updated, null);
  // Con esa unidad la carga pasa del máximo (P-106): el día se escribe de nuevo.
  await savePending(writer, null, null);
  return stay(invalidDay([{ line: 0, code: 'load_invalid' }]));
}

/** HU-010-3: [Confirmar] suma el día y pide el siguiente; con el último, termina. */
async function confirmDay(writer: RoutineWriter, day: RoutineDay): Promise<RoutineStepOutcome> {
  await writer.emit('routine_day_saved', {
    exercises: day.exercises.length,
    customExercises: day.exercises.filter((e) => e.customName !== null).length,
    attempts: Math.max(1, writer.draft.attempts ?? 1),
  });
  const days = inWeekOrder([...writer.draft.days, day]);
  const next: RoutineDraft = { days, pending: null, unitLabelFor: null };
  const weekday = nextWeekday(writer, next);
  if (!weekday) return writer.complete(days);
  await writer.store(next);
  return stay(askDay(weekday));
}

/** Botones de RT-03, RT-05 y RT-10. Uno viejo o ajeno repite la pregunta actual. */
export async function writerButton(
  writer: RoutineWriter,
  value: string,
): Promise<RoutineStepOutcome> {
  const { pending } = writer.draft;
  const again = () => stay(...writerPrompt(writer));
  if (!pending) return again();
  const pattern = PATTERN_VALUE.exec(value);
  if (pattern) return (await answerPattern(writer, pending, pattern)) ?? again();
  const unit = UNIT_VALUE.exec(value);
  if (unit) return (await answerUnit(writer, pending, unit)) ?? again();
  const day = DAY_VALUE.exec(value);
  if (!day || day[2] !== pending.weekday) return again();
  if (day[1] === 'redo') {
    await savePending(writer, null, null);
    return stay(askDay(pending.weekday));
  }
  const resolved = resolveRoutineDay(pending);
  return resolved ? confirmDay(writer, resolved) : again();
}

/** ¿Es un valor de los botones de la escritura (RT-03, RT-05 o RT-10)? */
export function isWriterValue(value: string): boolean {
  return PATTERN_VALUE.test(value) || UNIT_VALUE.test(value) || DAY_VALUE.test(value);
}
