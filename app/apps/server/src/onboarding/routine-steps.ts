import { renderTemplate } from '@gymbro/content';
import {
  WEEK_DAYS,
  operationalDate,
  validateRoutine,
  weekStartOf,
  type RoutineDay,
} from '@gymbro/domain';
import type { CallbackAction } from '../bot/callback-data.js';
import type { UserRecord } from '../ports/repositories.js';
import { subjectOf, type OnboardingDeps } from './deps.js';
import type { Reply } from './replies.js';
import {
  EMPTY_ROUTINE_DRAFT,
  routineSavedProps,
  routineSummary,
  writerButton,
  writerPrompt,
  writerText,
  type RoutineStepOutcome,
  type RoutineWriter,
  type WriterView,
} from './routine-writer.js';

/**
 * Paso `routine_day` del inicio con rutina propia (T-113, SPEC-010 §7.1): se escribe un
 * día por cada día marcado y, con el último, la rutina se guarda desde el lunes de la
 * semana en curso (RT-06). La escritura de cada día vive en `routine-writer.ts`.
 */

export type { RoutineStepOutcome } from './routine-writer.js';

const ob = (value: string): CallbackAction => ({ action: 'ob', step: 'routine_day', value });

function view(user: UserRecord): WriterView {
  return {
    draft: user.onboarding.routineDraft ?? EMPTY_ROUTINE_DRAFT,
    order: WEEK_DAYS.filter((d) => user.profile.availableDays.includes(d)),
    action: ob,
  };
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
  await deps.events.emit('routine_saved', subjectOf(user), routineSavedProps(days, 'onboarding'));
  const resumen = routineSummary(days);
  return { replies: [{ text: renderTemplate('RT-06', { resumen }), buttons: [] }], done: true };
}

function writer(user: UserRecord, deps: OnboardingDeps): RoutineWriter {
  return {
    ...view(user),
    store: (draft) => deps.users.setRoutineDraft(user.id, draft),
    complete: (days) => saveRoutine(user, days, deps),
    emit: (name, props) => deps.events.emit(name, subjectOf(user), props),
  };
}

/** Pregunta del paso: lo que falta del día pendiente o RT-02 del siguiente día. */
export function routineDayPrompt(user: UserRecord): Reply[] {
  return writerPrompt(view(user));
}

/** RN-RUT-004: el texto de un día o, tras RT-11, la etiqueta de la unidad. */
export function answerRoutineText(
  user: UserRecord,
  text: string,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  return writerText(writer(user, deps), text);
}

/** Botones del paso (RT-03, RT-05 y RT-10). */
export function answerRoutineButton(
  user: UserRecord,
  value: string,
  deps: OnboardingDeps,
): Promise<RoutineStepOutcome> {
  return writerButton(writer(user, deps), value);
}
