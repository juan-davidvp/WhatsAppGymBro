/**
 * @gymbro/domain — reglas de negocio puras (constitución VII y X).
 * Sin E/S: ni base de datos, ni red, ni Telegram, ni reloj del sistema.
 */
export { PARAMETERS, type Parameters } from './config/parameters.js';
export {
  detectRiskSignal,
  normalizeForMatching,
  type AlertCatalogEntry,
  type RiskSignal,
} from './safety/risk-signal.js';
export * from './time/zoned.js';
export {
  closeDay,
  evaluateDay,
  initialCountedDaysState,
  isDayClosable,
  lastClosableDate,
  loggingGraceEnd,
  operationalDate,
  operationalDayStart,
  type ClosedDay,
  type CountedDaysState,
  type DayInputs,
  type DayStatus,
  type DayType,
} from './day/day.js';
export { WEEK_MARKS, weekMarks, type WeekLineDay, type WeekMark } from './day/week-line.js';
export * from './gamification/streak.js';
export * from './gamification/day-close.js';
export * from './gamification/xp.js';
export * from './gamification/weekly.js';
export * from './goals/goals.js';
export * from './goals/maintenance.js';
export * from './training/training.js';
export * from './nutrition/nutrition.js';
export * from './messaging/engine.js';
export * from './messaging/lab-metrics.js';
export * from './routine/routine.js';
export * from './routine/routine-plan.js';
export * from './routine/routine-records.js';
export * from './safety/safety.js';
export * from './plan/plan.js';
export * from './onboarding/onboarding.js';
export * from './training/session-progress.js';
export * from './training/exercise-adjustments.js';
export * from './progress/progress.js';
export * from './progress/progress.js';
