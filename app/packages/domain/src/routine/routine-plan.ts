import { PARAMETERS } from '../config/parameters.js';
import type { GoalType } from '../goals/goals.js';
import {
  WEEK_DAYS,
  estimateStrengthMinutes,
  expressVersionFor,
  homeExerciseFor,
  repRangeFor,
  restSecondsFor,
  type CatalogChoice,
  type CatalogExercise,
  type ExpressException,
  type PlannedDay,
  type PlannedExercise,
  type PlannedSession,
  type SessionVersionPlan,
  type WeeklyPlan,
} from '../plan/plan.js';
import { addDays, weekdayOf, type LocalDate } from '../time/zoned.js';
import {
  BODY_REGION_BY_PATTERN,
  reachedTopOfRange,
  type MovementPattern,
} from '../training/training.js';
import {
  loadUnitLabel,
  validateRoutine,
  type Load,
  type LoadUnit,
  type RoutineDay,
  type TrainingRoutine,
} from './routine.js';

/**
 * Plan de la semana desde la rutina propia (SPEC-010 §8.2, T-111). Devuelve la misma
 * forma `WeeklyPlan` que el generador, para que la sesión, el día que cuenta y el
 * progreso no cambien. Función pura: no recibe ni toca la rutina guardada (RN-RUT-003).
 */

/** RN-RUT-001: de dónde sale el plan de un usuario (glosario: fuente del plan). */
export type PlanSource = 'own' | 'generated';

export interface RoutinePlanInputs {
  readonly routine: TrainingRoutine;
  /** Lunes de la semana (P-070). */
  readonly weekStart: LocalDate;
  /** Solo para el descanso por defecto (P-078). */
  readonly goal: GoalType;
  /**
   * RN-RUT-007: carga sugerida por ejercicio, en la unidad con que la rutina escribe ese
   * ejercicio (kg si no tiene carga). No se guarda en la rutina.
   */
  readonly suggestedLoads: Readonly<Record<string, number>>;
  readonly catalog: readonly CatalogExercise[];
  readonly expressExceptions: readonly ExpressException[];
  readonly homeEquipment: readonly string[];
}

const KG: LoadUnit = { kind: 'kg' };

/** RN-RUT-013: carga de un ejercicio del plan con su unidad; sin `load`, es `loadKg` en kg. */
export function plannedLoad(exercise: PlannedExercise): Load {
  return exercise.load ?? { value: exercise.loadKg, unit: KG };
}

/** RN-RUT-007: incremento de la progresión doble en la unidad de la carga. */
export function routineLoadIncrement(unit: LoadUnit, pattern: MovementPattern): number {
  if (unit.kind === 'custom') return PARAMETERS.routine.customUnitIncrement;
  const lower = BODY_REGION_BY_PATTERN[pattern] === 'lower';
  if (unit.kind === 'lb') {
    const { lbIncrements } = PARAMETERS.routine;
    return lower ? lbIncrements.lowerBody : lbIncrements.upperBody;
  }
  const { lowerBodyIncrementKg, upperBodyIncrementKg } = PARAMETERS.training;
  return lower ? lowerBodyIncrementKg : upperBodyIncrementKg;
}

/**
 * RN-RUT-007: carga sugerida de un ejercicio de la rutina propia, en su unidad. Si las
 * últimas P-019 sesiones llegaron al tope de su propio rango, sube el incremento de su
 * unidad (kg, lb o una posición). Un ejercicio sin carga (peso corporal) no sube. La
 * sugerencia no se guarda en la rutina.
 */
export function suggestRoutineLoad(input: {
  readonly recentSessions: readonly (readonly { readonly reps: number }[])[];
  readonly repRange: { readonly min: number; readonly max: number };
  readonly pattern: MovementPattern;
  readonly current: Load;
}): { readonly load: Load; readonly increased: boolean } {
  const { current } = input;
  if (current.value <= 0 || !reachedTopOfRange(input.recentSessions, input.repRange)) {
    return { load: current, increased: false };
  }
  const value = current.value + routineLoadIncrement(current.unit, input.pattern);
  return { load: { value, unit: current.unit }, increased: true };
}

/** RN-RUT-013: `loadKg` solo lleva el valor en kg; ninguna otra unidad se convierte. */
function withLoad(load: Load): Pick<PlannedExercise, 'load' | 'loadKg'> {
  return { load, loadKg: load.unit.kind === 'kg' ? load.value : 0 };
}

function sameUnit(a: LoadUnit, b: LoadUnit): boolean {
  return a.kind === b.kind && loadUnitLabel(a) === loadUnitLabel(b);
}

/** RN-RUT-002 y RN-RUT-010: la rutina debe ser válida y la semana empezar en lunes. */
function assertValid(inputs: RoutinePlanInputs): void {
  if (weekdayOf(inputs.weekStart) !== PARAMETERS.week.startDay) {
    throw new Error('RN-RUT-002: la semana del plan empieza en lunes (P-070)');
  }
  const issues = validateRoutine(inputs.routine);
  if (issues.length > 0) {
    throw new Error(`RN-RUT-002 · RN-RUT-010: rutina inválida (${issues.join(', ')})`);
  }
}

/**
 * RN-RUT-007 y RN-RUT-013: carga precargada de un ejercicio. Parte de la que escribió
 * (o, si no la escribió ahí, de la primera que escribió para ese ejercicio; si nunca,
 * 0 kg) y usa la sugerida solo si está en esa misma unidad.
 */
function loadPlanner(inputs: RoutinePlanInputs): (code: string, own: Load | null) => Load {
  const firstWritten = new Map<string, Load>();
  for (const e of inputs.routine.days.flatMap((d) => d.exercises)) {
    if (e.load && !firstWritten.has(e.exerciseCode)) firstWritten.set(e.exerciseCode, e.load);
  }
  return (code, own) => {
    const reference = firstWritten.get(code);
    const base = own ?? reference ?? { value: 0, unit: KG };
    const suggested = inputs.suggestedLoads[code];
    const sameAsReference = !reference || sameUnit(base.unit, reference.unit);
    return {
      value: suggested !== undefined && sameAsReference ? suggested : base.value,
      unit: base.unit,
    };
  };
}

type LoadFor = ReturnType<typeof loadPlanner>;

/** RN-RUT-006: la versión A es la rutina tal cual, en su orden, con sus series y repeticiones. */
function gymVersion(day: RoutineDay, goal: GoalType, loadFor: LoadFor): SessionVersionPlan {
  const exercises = day.exercises.map((e): PlannedExercise => ({
    exerciseCode: e.exerciseCode,
    pattern: e.pattern,
    sets: e.sets,
    reps: { ...e.reps },
    targetReps: e.reps.min,
    ...withLoad(loadFor(e.exerciseCode, e.load)),
    ...(e.customName === null ? {} : { customName: e.customName }),
    restSeconds: e.restSeconds ?? restSecondsFor(goal, e.pattern, 'GYM'),
  }));
  return { variant: 'GYM', exercises, estimatedMinutes: estimateStrengthMinutes(exercises) };
}

/**
 * RN-RUT-006 y RN-PLAN-010: versión B, un ejercicio de casa del catálogo por cada
 * ejercicio de la rutina, sin repetir, con las series del primero que lo pide.
 */
function homeVersion(
  day: RoutineDay,
  goal: GoalType,
  choice: CatalogChoice,
  loadFor: LoadFor,
): SessionVersionPlan {
  const picks = day.exercises
    .flatMap((e) => {
      const home = homeExerciseFor(e.pattern, choice);
      return home ? [{ routine: e, home }] : [];
    })
    .filter((p, i, all) => all.findIndex((x) => x.home.code === p.home.code) === i);
  const exercises = picks.map(({ routine, home }): PlannedExercise => {
    const reps = repRangeFor(goal, routine.pattern, 'HOME');
    return {
      exerciseCode: home.code,
      pattern: routine.pattern,
      sets: routine.sets,
      reps,
      targetReps: reps.min,
      ...withLoad(loadFor(home.code, null)),
      restSeconds: restSecondsFor(goal, routine.pattern, 'HOME'),
    };
  });
  return { variant: 'HOME', exercises, estimatedMinutes: estimateStrengthMinutes(exercises) };
}

function routineSession(
  day: RoutineDay,
  inputs: RoutinePlanInputs,
  choice: CatalogChoice,
  loadFor: LoadFor,
): PlannedSession {
  const patterns = [...new Set(day.exercises.map((e) => e.pattern))];
  return {
    template: 'CUSTOM',
    name: day.name,
    versions: {
      GYM: gymVersion(day, inputs.goal, loadFor),
      HOME: homeVersion(day, inputs.goal, choice, loadFor),
      // RN-PLAN-003: la versión C dura como máximo P-013 minutos.
      EXPRESS: expressVersionFor(patterns, choice, PARAMETERS.plan.expressMinutes),
    },
  };
}

/**
 * RN-RUT-002, RN-RUT-003, RN-RUT-006 y RN-RUT-009: plan de la semana desde la rutina
 * propia. Los días de la rutina son de entreno y los demás de descanso; cada sesión es
 * `CUSTOM`, con el nombre del usuario. Sin rotación ni intensidad baja (RN-RUT-009).
 */
export function planFromRoutine(inputs: RoutinePlanInputs): WeeklyPlan {
  assertValid(inputs);
  // La rutina propia no pregunta nivel: casa y exprés no filtran por nivel (SPEC-010 §8.2).
  const choice: CatalogChoice = {
    level: 'intermediate',
    catalog: inputs.catalog,
    homeEquipment: inputs.homeEquipment,
    expressExceptions: inputs.expressExceptions,
  };
  const loadFor = loadPlanner(inputs);
  const days = WEEK_DAYS.map((weekday, i): PlannedDay => {
    const date = addDays(inputs.weekStart, i);
    const day = inputs.routine.days.find((d) => d.weekday === weekday);
    if (!day) return { date, type: 'REST', session: null };
    return { date, type: 'TRAINING', session: routineSession(day, inputs, choice, loadFor) };
  });
  return { weekStart: inputs.weekStart, days, nextRotationStart: 0, intensity: 'normal' };
}
