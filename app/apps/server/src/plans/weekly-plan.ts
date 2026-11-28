import { EXERCISES, EXPRESS_EXCEPTIONS } from '@gymbro/content';
import {
  PARAMETERS,
  WEEK_DAYS,
  addDays,
  applyAdjustments,
  generateWeeklyPlan,
  entryLoad,
  planFromRoutine,
  repRangeFor,
  suggestProgression,
  sameLoadUnit,
  suggestRoutineLoad,
  type DayType,
  type GoalType,
  type LoggedSet,
  operationalDate,
  weekStartOf,
  type Load,
  type LoadUnit,
  type LocalDate,
  type PlanInputs,
  type PlanSource,
  type RoutinePlanInputs,
  type TrainingRoutine,
  type WeeklyPlan,
} from '@gymbro/domain';
import type { EventEmitter } from '../events/emitter.js';
import type {
  ExerciseAdjustmentsRepository,
  PainFlagsRepository,
  PlansRepository,
  RoutinesRepository,
  SetEntriesRepository,
  StoredWeeklyPlan,
  UserRecord,
  WorkoutSessionsRepository,
} from '../ports/repositories.js';

/**
 * Plan semanal guardado (T-040, HU-002-1). El dominio lo genera (FR-002-01); aquí
 * se arma la entrada desde el perfil, se guarda una sola vez por semana y se
 * continúa la rotación de la semana anterior (RN-PLAN-007). Con la rutina propia
 * (SPEC-010, RN-RUT-001), la semana sale de la versión de la rutina que le aplica.
 */

export interface PlanDeps {
  plans: PlansRepository;
  routines: RoutinesRepository;
  setEntries: SetEntriesRepository;
  adjustments: ExerciseAdjustmentsRepository;
  painFlags: PainFlagsRepository;
  events: EventEmitter;
  clock: () => Date;
}

/** Entradas del generador desde el perfil del onboarding; null si falta algo esencial. */
export function planInputsFor(
  user: UserRecord,
  weekStart: LocalDate,
  rotationStart: number,
  suggestedLoads: Readonly<Record<string, number>>,
): PlanInputs | null {
  const { profile } = user;
  if (!profile.level || profile.availableDays.length === 0 || profile.sessionMinutes === null) {
    return null;
  }
  return {
    level: profile.level,
    availableDays: profile.availableDays,
    sessionMinutes: profile.sessionMinutes,
    goal: profile.goalType ?? 'consistency',
    homeEquipment: profile.homeEquipment,
    weekStart,
    rotationStart,
    lowIntensity: user.settings.lowIntensityStart,
    catalog: EXERCISES,
    expressExceptions: EXPRESS_EXCEPTIONS,
    suggestedLoads,
  };
}

/** Entradas de `planFromRoutine` desde el perfil (SPEC-010 §8.1). */
export function routineInputsFor(
  user: UserRecord,
  routine: TrainingRoutine,
  weekStart: LocalDate,
  suggestedLoads: Readonly<Record<string, number>>,
): RoutinePlanInputs {
  return {
    routine,
    weekStart,
    goal: user.profile.goalType ?? 'consistency',
    suggestedLoads,
    catalog: EXERCISES,
    expressExceptions: EXPRESS_EXCEPTIONS,
    homeEquipment: user.profile.homeEquipment,
  };
}

/**
 * RN-RUT-001: la rutina que aplica a esa semana si la fuente del usuario es la propia.
 * Sin una versión que aplique desde ese lunes, la semana sale del plan generado.
 */
async function routineFor(
  user: UserRecord,
  weekStart: LocalDate,
  deps: { routines: RoutinesRepository },
): Promise<TrainingRoutine | null> {
  if (user.profile.planSource !== 'own') return null;
  return (await deps.routines.activeFor(user.id, weekStart))?.routine ?? null;
}

const KG_UNIT: LoadUnit = { kind: 'kg' };

/** Unidad con que la rutina escribe un ejercicio: la de su primera carga; sin carga, kg. */
function routineUnitOf(routine: TrainingRoutine, code: string): LoadUnit {
  return (
    routine.days.flatMap((d) => d.exercises).find((e) => e.exerciseCode === code && e.load)?.load
      ?.unit ?? KG_UNIT
  );
}

/**
 * Series de las últimas P-019 sesiones de un ejercicio, si alguna tuvo dolor (RN-SEG-006)
 * y la última carga. Con `unit`, solo las series en esa unidad (RN-RUT-014).
 */
async function recentSessionsOf(
  userId: string,
  code: string,
  deps: PlanDeps,
  unit?: LoadUnit,
): Promise<{ recent: LoggedSet[][]; painful: boolean; last: Load | null }> {
  const history = (await deps.setEntries.exerciseHistory(userId, code)).filter(
    (s) => !unit || sameLoadUnit(entryLoad(s).unit, unit),
  );
  const bySession = new Map<string, LoggedSet[]>();
  for (const set of history) {
    bySession.set(set.sessionId, [
      ...(bySession.get(set.sessionId) ?? []),
      {
        exerciseCode: code,
        setIndex: set.setIndex,
        reps: set.reps,
        loadKg: set.loadKg,
        edited: set.edited,
      },
    ]);
  }
  const recentIds = [...bySession.keys()].slice(-PARAMETERS.training.sessionsAtTopToProgress);
  const painful = await deps.painFlags.sessionsWithPain(userId, code);
  const lastSet = history.at(-1);
  return {
    recent: recentIds.map((id) => bySession.get(id) ?? []),
    painful: recentIds.some((id) => painful.includes(id)),
    last: lastSet ? entryLoad(lastSet) : null,
  };
}

/**
 * RN-RUT-007: carga sugerida de cada ejercicio de la rutina, con su propio rango y en su
 * unidad: parte de la última serie en esa unidad (RN-RUT-013, RN-RUT-014). Sin series en
 * esa unidad se precarga lo que escribió. RN-SEG-006: con dolor en esas sesiones, no sube.
 */
async function routineLoadsFor(
  user: UserRecord,
  routine: TrainingRoutine,
  deps: PlanDeps,
): Promise<{ loads: Record<string, number>; increased: number }> {
  const exercises = routine.days.flatMap((d) => d.exercises);
  const firsts = exercises.filter(
    (e, i) => exercises.findIndex((x) => x.exerciseCode === e.exerciseCode) === i,
  );
  const loads: Record<string, number> = {};
  let increased = 0;
  for (const exercise of firsts) {
    const unit = routineUnitOf(routine, exercise.exerciseCode);
    const { recent, painful, last } = await recentSessionsOf(
      user.id,
      exercise.exerciseCode,
      deps,
      unit,
    );
    if (!last) continue;
    const current = last;
    const suggestion = painful
      ? { load: current, increased: false }
      : suggestRoutineLoad({
          recentSessions: recent,
          repRange: exercise.reps,
          pattern: exercise.pattern,
          current,
        });
    loads[exercise.exerciseCode] = suggestion.load.value;
    if (suggestion.increased) increased += 1;
  }
  return { loads, increased };
}

/** Semana que contiene `date` (lunes, P-070). */
export function weekOf(date: LocalDate): LocalDate {
  return weekStartOf(date);
}

/**
 * FR-002-04 y RN-ENT-002: carga sugerida de cada ejercicio. Parte de la última
 * registrada y sube el incremento mínimo si en las últimas P-019 sesiones todas
 * las series llegaron al tope del rango. RN-SEG-006: si hubo dolor en alguna de
 * esas sesiones, la progresión de ese ejercicio se detiene.
 */
export async function suggestedLoadsFor(
  userId: string,
  goal: GoalType,
  deps: PlanDeps,
): Promise<{ loads: Record<string, number>; increased: number }> {
  const last = await deps.setEntries.lastLoads(userId);
  const loads = { ...last };
  let increased = 0;
  for (const [code, currentLoadKg] of Object.entries(last)) {
    const exercise = EXERCISES.find((e) => e.code === code);
    if (!exercise) continue;
    const { recent, painful } = await recentSessionsOf(userId, code, deps);
    if (painful) continue;
    const suggestion = suggestProgression({
      recentSessions: recent,
      repRange: repRangeFor(goal, exercise.pattern, 'GYM'),
      pattern: exercise.pattern,
      variant: 'GYM',
      currentLoadKg,
    });
    if (suggestion.type === 'increase_load') {
      loads[code] = suggestion.loadKg;
      increased += 1;
    }
  }
  return { loads, increased };
}

/** Plan de la semana desde la fuente del usuario (RN-RUT-001), sin guardarlo. */
async function buildWeek(
  user: UserRecord,
  weekStart: LocalDate,
  deps: PlanDeps,
): Promise<{ plan: WeeklyPlan; increased: number; source: PlanSource } | null> {
  const routine = await routineFor(user, weekStart, deps);
  if (routine) {
    // RN-RUT-003 y RN-RUT-008: la rutina propia no recibe las estrategias de RN-ENT-003.
    const { loads, increased } = await routineLoadsFor(user, routine, deps);
    const plan = planFromRoutine(routineInputsFor(user, routine, weekStart, loads));
    return { plan, increased, source: 'own' };
  }
  const goal = user.profile.goalType ?? 'consistency';
  const { loads, increased } = await suggestedLoadsFor(user.id, goal, deps);
  const previous = await deps.plans.week(user.id, addDays(weekStart, -WEEK_DAYS.length));
  const inputs = planInputsFor(user, weekStart, previous?.nextRotationStart ?? 0, loads);
  if (!inputs) return null;
  // RN-ENT-003: estrategias elegidas ante un estancamiento.
  const plan = applyAdjustments(
    generateWeeklyPlan(inputs),
    await deps.adjustments.list(user.id),
    goal,
    loads,
  );
  return { plan, increased, source: 'generated' };
}

/** Devuelve la semana guardada; si no existe, la genera, la guarda y emite `plan_generated`. */
export async function ensureWeek(
  user: UserRecord,
  weekStart: LocalDate,
  deps: PlanDeps,
): Promise<StoredWeeklyPlan | null> {
  const existing = await deps.plans.week(user.id, weekStart);
  if (existing) return existing;
  const built = await buildWeek(user, weekStart, deps);
  if (!built) return null;
  const { plan, increased, source } = built;
  const stored = await deps.plans.saveWeek(user.id, plan);
  const subject = { userId: user.id, timezone: user.timezone };
  await deps.events.emit('plan_generated', subject, {
    trainingDays: stored.days.filter((d) => d.session !== null).length,
    intensity: stored.intensity,
    source,
  });
  if (increased > 0) {
    await deps.events.emit('progression_suggested', subject, { exercises: increased });
  }
  return stored;
}

/** Descarta una semana ya generada si nadie entrenó en ella, para que se rehaga. */
export async function discardWeekIfUnused(
  userId: string,
  weekStart: LocalDate,
  deps: { plans: PlansRepository; workouts: WorkoutSessionsRepository },
): Promise<void> {
  const sessions = await Promise.all(
    WEEK_DAYS.map((_, i) => deps.workouts.onDate(userId, addDays(weekStart, i))),
  );
  if (sessions.every((list) => list.length === 0)) await deps.plans.discardWeek(userId, weekStart);
}

/** Rehace con el perfil actual una semana sin usar (días en T-045, objetivo en T-035). */
export async function regenerateWeek(
  user: UserRecord,
  weekStart: LocalDate,
  deps: PlanDeps & { workouts: WorkoutSessionsRepository },
): Promise<StoredWeeklyPlan | null> {
  await discardWeekIfUnused(user.id, weekStart, deps);
  return ensureWeek(user, weekStart, deps);
}

/**
 * RN-DQC-001: tipo del día según el plan guardado. Si esa semana nunca se
 * guardó (no abrió el bot), el tipo que el plan le habría dado, sin guardarlo
 * ni emitir `plan_generated`: el cierre de un día pasado no crea planes.
 */
export async function plannedDayType(
  user: UserRecord,
  date: LocalDate,
  deps: { plans: PlansRepository; routines: RoutinesRepository },
): Promise<DayType> {
  const days = await plannedWeekDays(user, weekStartOf(date), deps);
  return days.find((d) => d.date === date)?.type ?? 'REST';
}

/** Días de una semana según el plan guardado o, si no se guardó, el que se habría generado. */
export async function plannedWeekDays(
  user: UserRecord,
  weekStart: LocalDate,
  deps: { plans: PlansRepository; routines: RoutinesRepository },
): Promise<readonly { date: LocalDate; type: DayType }[]> {
  const stored = await deps.plans.week(user.id, weekStart);
  if (stored) return stored.days;
  const routine = await routineFor(user, weekStart, deps);
  if (routine) return planFromRoutine(routineInputsFor(user, routine, weekStart, {})).days;
  const inputs = planInputsFor(user, weekStart, 0, {});
  return inputs ? generateWeeklyPlan(inputs).days : [];
}

/** Semana actual (según el día operativo del usuario). */
export async function currentWeek(
  user: UserRecord,
  deps: PlanDeps,
): Promise<StoredWeeklyPlan | null> {
  return ensureWeek(user, weekOf(operationalDate(deps.clock(), user.timezone)), deps);
}
