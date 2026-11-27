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
  operationalDate,
  parseLoadUnit,
  parseRoutineDay,
  pendingPatterns,
  pendingUnits,
  resolveRoutineDay,
  validateRoutine,
  weekStartOf,
  withPattern,
  withUnit,
  type LoadUnit,
  type RoutineDay,
  type RoutineDayDraft,
  type RoutineExerciseDraft,
  type Weekday,
} from '@gymbro/domain';
import type { CallbackAction } from '../bot/callback-data.js';
import type { RoutineDraft, UserRecord } from '../ports/repositories.js';
import type { OnboardingDeps } from './deps.js';
import { button, type Reply } from './replies.js';

/**
 * Paso `routine_day` del inicio con rutina propia (T-113, SPEC-010 §7.1, HU-010-2 y
 * HU-010-3): un mensaje por día marcado, RT-05 para el patrón de un ejercicio propio,
 * RT-10 y RT-11 para una carga sin unidad y RT-03 para confirmar. El borrador guarda
 * solo lo interpretado (RN-RUT-012). El detector de alertas ya corrió antes (RN-SEG-007).
 */

export interface RoutineStepOutcome {
  readonly replies: Reply[];
  readonly done: boolean;
}

const EMPTY: RoutineDraft = { days: [], pending: null, unitLabelFor: null };
const PATTERN_VALUE = /^p_(\d+)_([a-z_]+)$/;
const UNIT_VALUE = /^u_(\d+)_([a-z]+)$/;
const DAY_VALUE = /^(ok|redo)_([a-z]+)$/;
const PATTERN_ROW = 2;

const ob = (value: string): CallbackAction => ({ action: 'ob', step: 'routine_day', value });
const stay = (...replies: Reply[]): RoutineStepOutcome => ({ replies, done: false });

function draftOf(user: UserRecord): RoutineDraft {
  return user.onboarding.routineDraft ?? EMPTY;
}

function dayName(weekday: Weekday): string {
  return WEEKDAY_NAMES[WEEK_DAYS.indexOf(weekday)] ?? weekday;
}

function capitalized(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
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

/** HU-010-2: primer día marcado que aún no tiene su rutina confirmada. */
function nextWeekday(user: UserRecord, draft: RoutineDraft): Weekday | null {
  return (
    WEEK_DAYS.find(
      (d) => user.profile.availableDays.includes(d) && !draft.days.some((x) => x.weekday === d),
    ) ?? null
  );
}

function askDay(weekday: Weekday): Reply {
  return { text: renderTemplate('RT-02', { dia: dayName(weekday) }), buttons: [] };
}

function invalidDay(errors: Parameters<typeof routineErrorLines>[0]): Reply {
  return { text: renderTemplate('RT-04', { errores: routineErrorLines(errors) }), buttons: [] };
}

function patternQuestion(pending: RoutineDayDraft, index: number): Reply {
  const exercise = pending.exercises[index];
  return {
    text: renderTemplate('RT-05', { ejercicio: exercise ? exerciseLabel(exercise) : '' }),
    buttons: ROUTINE_PATTERN_BUTTONS.map(({ label, pattern }) =>
      button(label, ob(`p_${index}_${pattern.toLowerCase()}`)),
    ),
    rowSize: PATTERN_ROW,
  };
}

function unitQuestion(pending: RoutineDayDraft, index: number): Reply {
  const exercise = pending.exercises[index];
  return {
    text: renderTemplate('RT-10', {
      ejercicio: exercise ? exerciseLabel(exercise) : '',
      valor: String(exercise?.load?.value ?? '').replace('.', ','),
    }),
    buttons: ROUTINE_UNIT_BUTTONS.map(({ label, unit }) =>
      button(label, ob(`u_${index}_${unitKey(unit)}`)),
    ),
    rowSize: ROUTINE_UNIT_BUTTONS.length,
  };
}

/** HU-010-3 · 1: el día interpretado, con [Confirmar] y [Reescribir]. */
function reviewQuestion(pending: RoutineDayDraft): Reply {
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
      button(confirm, ob(`ok_${pending.weekday}`)),
      button(rewrite, ob(`redo_${pending.weekday}`)),
    ],
    rowSize: 2,
  };
}

/** Lo que le falta al día pendiente: la etiqueta, un patrón, una unidad o confirmarlo. */
function pendingQuestion(draft: RoutineDraft): Reply | null {
  const { pending } = draft;
  if (!pending) return null;
  if (draft.unitLabelFor !== null) return { text: renderTemplate('RT-11'), buttons: [] };
  const [patternIndex] = pendingPatterns(pending);
  if (patternIndex !== undefined) return patternQuestion(pending, patternIndex);
  const [unitIndex] = pendingUnits(pending);
  if (unitIndex !== undefined) return unitQuestion(pending, unitIndex);
  return reviewQuestion(pending);
}

/** Pregunta del paso: lo que falta del día pendiente o RT-02 del siguiente día. */
export function routineDayPrompt(user: UserRecord): Reply[] {
  const draft = draftOf(user);
  const question = pendingQuestion(draft);
  if (question) return [question];
  const weekday = nextWeekday(user, draft);
  return weekday ? [askDay(weekday)] : [];
}

async function savePending(
  user: UserRecord,
  draft: RoutineDraft,
  pending: RoutineDayDraft | null,
  unitLabelFor: number | null,
  deps: OnboardingDeps,
): Promise<RoutineDraft> {
  const next = { ...draft, pending, unitLabelFor };
  await deps.users.setRoutineDraft(user.id, next);
  return next;
}

async function continueWith(
  user: UserRecord,
  draft: RoutineDraft,
  pending: RoutineDayDraft,
  unitLabelFor: number | null,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  const next = await savePending(user, draft, pending, unitLabelFor, deps);
  const question = pendingQuestion(next);
  return stay(...(question ? [question] : []));
}

/**
 * RN-RUT-004: el texto de un día (un texto nuevo reemplaza el día pendiente) o, tras
 * RT-11, la etiqueta de la unidad. Con una línea inválida no se guarda nada del día.
 */
export async function answerRoutineText(
  user: UserRecord,
  text: string,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  const draft = draftOf(user);
  if (draft.pending && draft.unitLabelFor !== null) {
    const parsed = parseLoadUnit(text);
    const updated = parsed
      ? withUnit(draft.pending, draft.unitLabelFor, parsed.unit, parsed.scale)
      : null;
    if (!updated) return stay({ text: renderTemplate('RT-11'), buttons: [] });
    return continueWith(user, draft, updated, null, deps);
  }
  const weekday = draft.pending?.weekday ?? nextWeekday(user, draft);
  if (!weekday) return stay();
  const parsed = parseRoutineDay(text, weekday, ROUTINE_CATALOG);
  if (!parsed.ok) {
    if (draft.pending) await savePending(user, draft, null, null, deps);
    return stay(invalidDay(parsed.errors));
  }
  return continueWith(user, draft, parsed.draft, null, deps);
}

/** RN-RUT-005: el patrón de un ejercicio propio, elegido con RT-05. */
async function answerPattern(
  user: UserRecord,
  draft: RoutineDraft,
  pending: RoutineDayDraft,
  match: RegExpExecArray,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome | null> {
  const index = Number(match[1]);
  const chosen = ROUTINE_PATTERN_BUTTONS.find((b) => b.pattern.toLowerCase() === match[2]);
  if (!chosen || !pendingPatterns(pending).includes(index)) return null;
  return continueWith(user, draft, withPattern(pending, index, chosen.pattern), null, deps);
}

/** RN-RUT-013: la unidad de una carga escrita sin unidad, elegida con RT-10. */
async function answerUnit(
  user: UserRecord,
  draft: RoutineDraft,
  pending: RoutineDayDraft,
  match: RegExpExecArray,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome | null> {
  const index = Number(match[1]);
  const chosen = ROUTINE_UNIT_BUTTONS.find((b) => unitKey(b.unit) === match[2]);
  if (!chosen || !pendingUnits(pending).includes(index)) return null;
  if (chosen.unit === null) return continueWith(user, draft, pending, index, deps);
  const updated = withUnit(pending, index, chosen.unit);
  if (updated) return continueWith(user, draft, updated, null, deps);
  // Con esa unidad la carga pasa del máximo (P-106): el día se escribe de nuevo.
  await savePending(user, draft, null, null, deps);
  return stay(invalidDay([{ line: 0, code: 'load_invalid' }]));
}

/** RN-RUT-001 y RN-RUT-003: guarda la rutina desde el lunes de esta semana. */
async function saveRoutine(
  user: UserRecord,
  days: readonly RoutineDay[],
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  const routine = { days };
  const issues = validateRoutine(routine);
  if (issues.length > 0) throw new Error(`RN-RUT-010: rutina inválida (${issues.join(', ')})`);
  const now = deps.clock();
  await deps.routines.save(user.id, routine, weekStartOf(operationalDate(now, user.timezone)), now);
  await deps.users.setRoutineDraft(user.id, null);
  const resumen = days
    .map((d) => `\n${dayName(d.weekday)} · ${routineSessionName(d.name)}`)
    .join('');
  return { replies: [{ text: renderTemplate('RT-06', { resumen }), buttons: [] }], done: true };
}

/** HU-010-3: [Confirmar] suma el día y pide el siguiente; con el último, guarda la rutina. */
async function confirmDay(
  user: UserRecord,
  draft: RoutineDraft,
  day: RoutineDay,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  const all = [...draft.days.filter((d) => d.weekday !== day.weekday), day];
  const days = WEEK_DAYS.flatMap((w) => all.filter((d) => d.weekday === w));
  const next: RoutineDraft = { days, pending: null, unitLabelFor: null };
  const weekday = nextWeekday(user, next);
  if (!weekday) return saveRoutine(user, days, deps);
  await deps.users.setRoutineDraft(user.id, next);
  return stay(askDay(weekday));
}

/** Botones del paso (RT-03, RT-05 y RT-10). Uno viejo o ajeno repite la pregunta actual. */
export async function answerRoutineButton(
  user: UserRecord,
  value: string,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  const draft = draftOf(user);
  const { pending } = draft;
  const again = () => stay(...routineDayPrompt(user));
  if (!pending) return again();
  const pattern = PATTERN_VALUE.exec(value);
  if (pattern) return (await answerPattern(user, draft, pending, pattern, deps)) ?? again();
  const unit = UNIT_VALUE.exec(value);
  if (unit) return (await answerUnit(user, draft, pending, unit, deps)) ?? again();
  const day = DAY_VALUE.exec(value);
  if (!day || day[2] !== pending.weekday) return again();
  if (day[1] === 'redo') {
    await savePending(user, draft, null, null, deps);
    return stay(askDay(pending.weekday));
  }
  const resolved = resolveRoutineDay(pending);
  return resolved ? confirmDay(user, draft, resolved, deps) : again();
}
