import { PARAMETERS } from '../config/parameters.js';
import { WEEK_DAYS } from '../plan/plan.js';
import { normalizeForMatching } from '../safety/risk-signal.js';
import type { Weekday } from '../time/zoned.js';
import type { MovementPattern } from '../training/training.js';

/**
 * Rutina propia (SPEC-010, T-110): analizador determinista del texto de un día,
 * unidades de carga y validación de la rutina. Sin E/S ni IA (RN-RUT-004). El
 * detector de alertas (RN-SEG-007) corre antes, en el adaptador que recibe el texto.
 */

// ── Tipos ─────────────────────────────────────────────────────────────────────

/** RN-RUT-013: kg, lb o una unidad libre de la máquina (barras, placas…). */
export type LoadUnit =
  | { readonly kind: 'kg' }
  | { readonly kind: 'lb' }
  | { readonly kind: 'custom'; readonly label: string };

export interface Load {
  readonly value: number;
  readonly unit: LoadUnit;
}

/** Ejercicio del catálogo con sus alias (`catalogo-de-ejercicios-base.md` §7). */
export interface RoutineCatalogEntry {
  readonly code: string;
  readonly name: string;
  readonly pattern: MovementPattern;
  readonly aliases: readonly string[];
}

interface RoutineExerciseBase {
  readonly exerciseCode: string;
  /** Solo en los ejercicios propios: el nombre como lo escribió. */
  readonly customName: string | null;
  readonly sets: number;
  readonly reps: { readonly min: number; readonly max: number };
  readonly restSeconds: number | null;
}

/** Ejercicio interpretado al que aún le puede faltar el patrón o la unidad de la carga. */
export interface RoutineExerciseDraft extends RoutineExerciseBase {
  readonly pattern: MovementPattern | null;
  readonly load: { readonly value: number; readonly unit: LoadUnit | null } | null;
}

export interface RoutineExercise extends RoutineExerciseBase {
  readonly pattern: MovementPattern;
  readonly load: Load | null;
}

export interface RoutineDayDraft {
  readonly weekday: Weekday;
  readonly name: string | null;
  readonly exercises: readonly RoutineExerciseDraft[];
}

export interface RoutineDay {
  readonly weekday: Weekday;
  readonly name: string | null;
  readonly exercises: readonly RoutineExercise[];
}

export interface TrainingRoutine {
  readonly days: readonly RoutineDay[];
}

/** Motivos de error de una línea (SPEC-010 §7.5). La línea 0 es el día entero. */
export const ROUTINE_LINE_ERRORS = [
  'missing_scheme',
  'sets_out_of_range',
  'reps_out_of_range',
  'load_invalid',
  'rest_invalid',
  'unit_invalid',
  'name_length',
  'too_many_exercises',
  'empty_day',
  'time_based',
  'extra_text',
  'message_too_long',
] as const;
export type RoutineLineError = (typeof ROUTINE_LINE_ERRORS)[number];

export interface RoutineLineIssue {
  readonly line: number;
  readonly code: RoutineLineError;
}

export type RoutineDayParse =
  | { readonly ok: true; readonly draft: RoutineDayDraft }
  | { readonly ok: false; readonly errors: readonly RoutineLineIssue[] };

export type RoutineIssue =
  'duplicate_day' | 'days_out_of_range' | 'too_few_rest_days' | 'too_many_custom_exercises';

// ── Constantes de formato (no son reglas de negocio) ───────────────────────────

const R = PARAMETERS.routine;
const GRAMS_PER_KG = 1000;
const SECONDS_PER_MINUTE = 60;
const CUSTOM_CODE_PREFIX = 'U_';
const CUSTOM_CODE_MAX_CHARS = 32;
const KG: LoadUnit = { kind: 'kg' };
const LB: LoadUnit = { kind: 'lb' };
const KG_WORDS = new Set(['kg', 'kgs', 'kilo', 'kilos', 'kilogramo', 'kilogramos']);
const GRAM_WORDS = new Set(['g', 'gr', 'grs', 'gramo', 'gramos']);
const LB_WORDS = new Set(['lb', 'lbs', 'libra', 'libras']);
const REST_WORDS = new Set(['desc', 'descanso']);

/** `<ejercicio> <series>x<reps>[-<reps>]<resto>`, con `x`, `X` o `×` y `-`, `–` o `—`. */
const SCHEME =
  /^(?<name>.*?\S)\s+(?<sets>\d+)\s*[x×]\s*(?<min>\d+)(?:\s*[-–—]\s*(?<max>\d+))?(?<tail>.*)$/iu;
const TIME_BASED = /^\s*(?:s|seg|segs|segundos)(?=\s|$)/iu;
const REST =
  /(?:^|\s)(?:desc|descanso)\s*(?<amount>\d+(?:[.,]\d+)?)\s*(?<unit>s|seg|segs|segundos|min|mins|minutos)(?=\s|$)/iu;
const REST_WORD = /(?:^|\s)(?:desc|descanso)(?=\s|$|\d)/iu;
const LOAD = /(?:^|\s)@\s*(?<amount>\d+(?:[.,]\d+)?)(?:\s*(?<unit>[^\s@\d][^\s@]*))?(?=\s|$)/u;
const LETTERS_ONLY = /^\p{L}+$/u;

// ── Utilidades ────────────────────────────────────────────────────────────────

const collapse = (text: string): string => text.trim().replace(/\s+/g, ' ');
const length = (text: string): number => [...text].length;
const toNumber = (text: string): number => Number(text.replace(',', '.'));
const inRange = (value: number, range: { readonly min: number; readonly max: number }) =>
  value >= range.min && value <= range.max;

function maxLoadFor(unit: LoadUnit | null): number {
  if (unit) return R.maxLoad[unit.kind];
  return Math.max(R.maxLoad.kg, R.maxLoad.lb, R.maxLoad.custom);
}

/** Texto de la unidad tal como se muestra después del número. */
export function loadUnitLabel(unit: LoadUnit): string {
  return unit.kind === 'custom' ? unit.label : unit.kind;
}

/** RN-RUT-014: ¿son la misma unidad? (kg, lb o la misma etiqueta libre). */
export function sameLoadUnit(a: LoadUnit, b: LoadUnit): boolean {
  return a.kind === b.kind && loadUnitLabel(a) === loadUnitLabel(b);
}

/**
 * RN-RUT-013: unidad escrita por el usuario. Los gramos pasan a kg con `scale`;
 * libras y unidades libres no se convierten. Null si no es una unidad válida.
 */
export function parseLoadUnit(text: string): { unit: LoadUnit; scale: number } | null {
  const word = text.trim();
  if (!LETTERS_ONLY.test(word)) return null;
  const key = normalizeForMatching(word);
  if (KG_WORDS.has(key)) return { unit: KG, scale: 1 };
  if (GRAM_WORDS.has(key)) return { unit: KG, scale: 1 / GRAMS_PER_KG };
  if (LB_WORDS.has(key)) return { unit: LB, scale: 1 };
  if (REST_WORDS.has(key) || length(word) > R.customUnitMaxChars) return null;
  return { unit: { kind: 'custom', label: word.toLocaleLowerCase('es') }, scale: 1 };
}

/** RN-RUT-005: código estable de un ejercicio propio a partir de su nombre. */
export function customExerciseCode(name: string): string {
  const slug = normalizeForMatching(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${CUSTOM_CODE_PREFIX}${slug}`.slice(0, CUSTOM_CODE_MAX_CHARS);
}

/** RN-RUT-005: ¿es el código de un ejercicio propio? (los del catálogo no empiezan así). */
export function isCustomExerciseCode(code: string): boolean {
  return code.startsWith(CUSTOM_CODE_PREFIX);
}

function catalogIndex(catalog: readonly RoutineCatalogEntry[]): Map<string, RoutineCatalogEntry> {
  const index = new Map<string, RoutineCatalogEntry>();
  for (const entry of catalog) {
    for (const name of [entry.name, ...entry.aliases]) {
      const key = normalizeForMatching(name);
      if (!index.has(key)) index.set(key, entry);
    }
  }
  return index;
}

// ── Una línea de ejercicio ────────────────────────────────────────────────────

type LineResult = RoutineExerciseDraft | RoutineLineError;

function parseRest(tail: string): { rest: number | null; tail: string } | RoutineLineError {
  const match = REST.exec(tail);
  if (!match?.groups) return REST_WORD.test(tail) ? 'rest_invalid' : { rest: null, tail };
  const amount = toNumber(match.groups['amount'] ?? '');
  const minutes = (match.groups['unit'] ?? '').toLowerCase().startsWith('m');
  const rest = Math.round(minutes ? amount * SECONDS_PER_MINUTE : amount);
  if (!inRange(rest, R.restSecondsRange)) return 'rest_invalid';
  return { rest, tail: tail.replace(match[0], ' ') };
}

function parseLoad(
  tail: string,
): { load: RoutineExerciseDraft['load']; tail: string } | RoutineLineError {
  const match = LOAD.exec(tail);
  if (!match?.groups) return tail.includes('@') ? 'load_invalid' : { load: null, tail };
  const amount = toNumber(match.groups['amount'] ?? '');
  const written = match.groups['unit'];
  const parsed = written === undefined ? null : parseLoadUnit(written);
  if (written !== undefined && !parsed) return 'unit_invalid';
  const value = amount * (parsed?.scale ?? 1);
  const unit = parsed?.unit ?? null;
  if (!(value > 0) || value > maxLoadFor(unit)) return 'load_invalid';
  return { load: { value, unit }, tail: tail.replace(match[0], ' ') };
}

function parseExercise(
  groups: Record<string, string | undefined>,
  index: Map<string, RoutineCatalogEntry>,
): LineResult {
  const name = collapse(groups['name'] ?? '');
  if (!inRange(length(name), R.exerciseNameChars) || normalizeForMatching(name) === '') {
    return 'name_length';
  }
  const tail = groups['tail'] ?? '';
  if (TIME_BASED.test(tail)) return 'time_based';
  const sets = Number(groups['sets']);
  if (!inRange(sets, R.setsRange)) return 'sets_out_of_range';
  const min = Number(groups['min']);
  const max = groups['max'] === undefined ? min : Number(groups['max']);
  if (!inRange(min, R.repsRange) || !inRange(max, R.repsRange) || min > max) {
    return 'reps_out_of_range';
  }
  const rest = parseRest(tail);
  if (typeof rest === 'string') return rest;
  const load = parseLoad(rest.tail);
  if (typeof load === 'string') return load;
  if (load.tail.trim() !== '') return 'extra_text';

  const entry = index.get(normalizeForMatching(name));
  return {
    exerciseCode: entry?.code ?? customExerciseCode(name),
    customName: entry ? null : name,
    pattern: entry?.pattern ?? null,
    sets,
    reps: { min, max },
    load: load.load,
    restSeconds: rest.rest,
  };
}

// ── Un día ────────────────────────────────────────────────────────────────────

/**
 * RN-RUT-004: interpreta el mensaje de un día. La primera línea sin series ni
 * repeticiones es el nombre de la sesión; las demás deben ser ejercicios. Si una
 * línea falla, se devuelven todas las líneas con error y no se guarda nada.
 */
export function parseRoutineDay(
  text: string,
  weekday: Weekday,
  catalog: readonly RoutineCatalogEntry[],
): RoutineDayParse {
  if (length(text) > R.messageMaxChars) {
    return { ok: false, errors: [{ line: 0, code: 'message_too_long' }] };
  }
  const index = catalogIndex(catalog);
  const errors: RoutineLineIssue[] = [];
  const exercises: RoutineExerciseDraft[] = [];
  let name: string | null = null;
  let seenContent = false;
  let tooMany = false;

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    if (raw.trim() === '') return;
    const match = SCHEME.exec(raw.trim());
    if (!match?.groups) {
      if (seenContent) errors.push({ line, code: 'missing_scheme' });
      else if (length(collapse(raw)) > R.sessionNameMaxChars) {
        errors.push({ line, code: 'name_length' });
      } else name = collapse(raw);
      seenContent = true;
      return;
    }
    seenContent = true;
    const result = parseExercise(match.groups, index);
    if (typeof result === 'string') {
      errors.push({ line, code: result });
      return;
    }
    if (exercises.length >= R.exercisesPerSession.max) {
      if (!tooMany) errors.push({ line, code: 'too_many_exercises' });
      tooMany = true;
      return;
    }
    exercises.push(result);
  });

  if (errors.length > 0) return { ok: false, errors };
  if (exercises.length < R.exercisesPerSession.min) {
    return { ok: false, errors: [{ line: 0, code: 'empty_day' }] };
  }
  return { ok: true, draft: { weekday, name, exercises } };
}

// ── Completar un día: patrones y unidades que pregunta el bot ───────────────

/** RN-RUT-005: ejercicios propios que aún no tienen patrón (RT-05). */
export function pendingPatterns(draft: RoutineDayDraft): number[] {
  return draft.exercises.flatMap((e, i) => (e.pattern === null ? [i] : []));
}

/** RN-RUT-013: cargas escritas sin unidad (RT-10). */
export function pendingUnits(draft: RoutineDayDraft): number[] {
  return draft.exercises.flatMap((e, i) => (e.load !== null && e.load.unit === null ? [i] : []));
}

function replaceExercise(
  draft: RoutineDayDraft,
  index: number,
  change: (exercise: RoutineExerciseDraft) => RoutineExerciseDraft,
): RoutineDayDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((e, i) => (i === index ? change(e) : e)),
  };
}

export function withPattern(
  draft: RoutineDayDraft,
  index: number,
  pattern: MovementPattern,
): RoutineDayDraft {
  return replaceExercise(draft, index, (e) => ({ ...e, pattern }));
}

/** Fija la unidad de una carga; null si con esa unidad la carga queda fuera de P-106. */
export function withUnit(
  draft: RoutineDayDraft,
  index: number,
  unit: LoadUnit,
  scale = 1,
): RoutineDayDraft | null {
  const load = draft.exercises[index]?.load;
  if (!load) return draft;
  const value = load.value * scale;
  if (!(value > 0) || value > maxLoadFor(unit)) return null;
  return replaceExercise(draft, index, (e) => ({ ...e, load: { value, unit } }));
}

/** El día listo para guardar, o null si aún falta algún patrón o alguna unidad. */
export function resolveRoutineDay(draft: RoutineDayDraft): RoutineDay | null {
  const exercises: RoutineExercise[] = [];
  for (const e of draft.exercises) {
    const unit = e.load?.unit ?? null;
    if (e.pattern === null || (e.load !== null && unit === null)) return null;
    exercises.push({
      ...e,
      pattern: e.pattern,
      load: e.load === null || unit === null ? null : { value: e.load.value, unit },
    });
  }
  return { weekday: draft.weekday, name: draft.name, exercises };
}

// ── La rutina completa ────────────────────────────────────────────────────────

/** RN-RUT-002, RN-RUT-005 y RN-RUT-010: problemas de la rutina completa. */
export function validateRoutine(routine: TrainingRoutine): RoutineIssue[] {
  const issues: RoutineIssue[] = [];
  const weekdays = new Set(routine.days.map((d) => d.weekday));
  if (weekdays.size !== routine.days.length) issues.push('duplicate_day');
  if (!inRange(routine.days.length, PARAMETERS.plan.availableDaysRange)) {
    issues.push('days_out_of_range');
  }
  if (WEEK_DAYS.length - weekdays.size < PARAMETERS.plan.minRestDaysPerWeek) {
    issues.push('too_few_rest_days');
  }
  const custom = new Set(
    routine.days.flatMap((d) =>
      d.exercises.filter((e) => e.customName !== null).map((e) => e.exerciseCode),
    ),
  );
  if (custom.size > R.customExercisesMax) issues.push('too_many_custom_exercises');
  return issues;
}

/** SC-010-2: forma canónica de una línea, que el analizador lee de vuelta igual. */
export function formatRoutineLine(
  exercise: RoutineExerciseDraft | RoutineExercise,
  name: string,
): string {
  const { sets, reps, load, restSeconds } = exercise;
  const range = reps.max > reps.min ? `${reps.min}-${reps.max}` : `${reps.min}`;
  const loadText = load ? ` @${load.value}${load.unit ? ` ${loadUnitLabel(load.unit)}` : ''}` : '';
  const restText = restSeconds === null ? '' : ` desc ${restSeconds}s`;
  return `${name} ${sets}x${range}${loadText}${restText}`;
}
