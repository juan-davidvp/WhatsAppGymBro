import { WEEKDAY_NAMES } from '@gymbro/content';
import {
  PARAMETERS,
  WEEK_DAYS,
  addDays,
  operationalDate,
  weekStartOf,
  weekdayOf,
  type LocalDate,
  type Weekday,
} from '@gymbro/domain';
import type {
  StoredWeeklyPlan,
  TrainingHabitsRepository,
  UserRecord,
  UsersRepository,
  WorkoutSessionsRepository,
} from '../ports/repositories.js';
import { ensureWeek, regenerateWeek, type PlanDeps } from './weekly-plan.js';

/**
 * Cambio de los días de entreno (T-045, HU-002-4), compartido por [Días de entreno] y
 * por [Cambiar días] de la rutina propia (T-115): la semana en curso queda como está y
 * los días nuevos aplican desde el lunes siguiente.
 */

export interface TrainingDaysDeps extends PlanDeps {
  users: UsersRepository;
  habits: TrainingHabitsRepository;
  workouts: WorkoutSessionsRepository;
}

const nameOf = (date: LocalDate): string =>
  WEEKDAY_NAMES[WEEK_DAYS.indexOf(weekdayOf(date))] ?? date;

/** `{fecha}` de AJ-05, RT-12 y RT-13: el lunes, como «lunes 26». */
export function mondayLabel(date: LocalDate): string {
  return `${nameOf(date)} ${Number(date.slice(-2))}`;
}

/** RN-PLAN-002: el hábito sigue a los días; los que se quedan conservan su hora aprendida. */
async function saveHabit(
  user: UserRecord,
  days: readonly Weekday[],
  deps: TrainingDaysDeps,
): Promise<void> {
  const habit = await deps.habits.get(user.id);
  const reference = habit?.days[0];
  const slot = user.profile.timeSlot ?? 'morning';
  await deps.habits.save({
    userId: user.id,
    days: days.map(
      (weekday) =>
        habit?.days.find((d) => d.weekday === weekday) ?? {
          weekday,
          declaredStart: reference?.declaredStart ?? PARAMETERS.habit.timeSlotStarts[slot],
          learnedStart: null,
          location: reference?.location ?? user.profile.place ?? 'gym',
        },
    ),
  });
}

/**
 * HU-002-4: guarda los días nuevos y el hábito, rehace la semana siguiente si aún no se
 * usó y emite `plan_days_changed`. Si la semana en curso no se había guardado, se guarda
 * antes con los días de antes.
 */
export async function applyTrainingDays(
  user: UserRecord,
  days: readonly Weekday[],
  deps: TrainingDaysDeps,
): Promise<{ plan: StoredWeeklyPlan | null; nextMonday: LocalDate }> {
  const previous = user.profile.availableDays;
  const monday = weekStartOf(operationalDate(deps.clock(), user.timezone));
  const nextMonday = addDays(monday, WEEK_DAYS.length);
  await ensureWeek(user, monday, deps);
  await deps.users.updateProfile(user.id, { availableDays: days });
  await saveHabit(user, days, deps);
  const updated = { ...user, profile: { ...user.profile, availableDays: days } };
  const plan = await regenerateWeek(updated, nextMonday, deps);
  const trainingDays = (plan?.days ?? []).filter((d) => d.session !== null).length;
  await deps.events.emit(
    'plan_days_changed',
    { userId: user.id, timezone: user.timezone },
    { previousDays: previous.length, days: days.length, trainingDays },
  );
  return { plan, nextMonday };
}
