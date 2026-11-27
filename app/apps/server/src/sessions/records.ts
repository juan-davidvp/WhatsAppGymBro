import { ACHIEVEMENTS, renderTemplate } from '@gymbro/content';
import { detectPersonalRecord, isCustomExerciseCode, type LoggedEntry } from '@gymbro/domain';
import { unlockAchievement } from '../days/achievements.js';
import { grantXp } from '../days/xp.js';
import type { Reply } from '../onboarding/replies.js';
import type { UserRecord, WorkoutSessionRecord } from '../ports/repositories.js';
import { exerciseLabel, exerciseName, formatLoad, usesEquipment } from './card.js';
import type { TrainingDeps } from './deps.js';

/**
 * Récords personales (T-044, HU-003-4, RN-ENT-005, RN-GAM-011). Al confirmar una
 * serie se compara con todo lo registrado antes en ese ejercicio; si es récord se
 * guarda (uno por serie), se anotan en la bitácora los logros del catálogo que
 * correspondan y se avisa con PR-01. El XP del récord lo suma T-062.
 */

const FIRST_PR = 'FIRST_PR';
/** RN-RUT-012: el código de un ejercicio propio sale de su nombre; el evento lleva este. */
const CUSTOM_EXERCISE_EVENT_CODE = 'CUSTOM';

/** Nombre del ejercicio de la serie: el propio si la tarjeta lo tiene (RN-RUT-005). */
function recordExerciseName(session: WorkoutSessionRecord, entry: LoggedEntry): string {
  const exercise = session.progress.exercises[entry.exerciseIndex];
  return exercise?.exerciseCode === entry.exerciseCode
    ? exerciseLabel(exercise)
    : exerciseName(entry.exerciseCode);
}
const MANY_PRS = 'PR_10';
/** Récords que pide PR_10, leídos de su condición en el catálogo de logros ("10 récords personales"). */
const MANY_PRS_COUNT = Number(
  /^(\d+)/.exec(ACHIEVEMENTS.find((a) => a.code === MANY_PRS)?.condition ?? '')?.[1] ?? Infinity,
);

export async function checkRecord(
  user: UserRecord,
  session: WorkoutSessionRecord,
  entry: LoggedEntry,
  deps: TrainingDeps,
): Promise<Reply | null> {
  const history = (await deps.setEntries.exerciseHistory(user.id, entry.exerciseCode)).filter(
    (s) => !(s.sessionId === session.id && s.setIndex === entry.setIndex),
  );
  const record = detectPersonalRecord(entry, history);
  if (!record) return null;
  const setKey = `set:${session.id}:${entry.exerciseCode}:${entry.setIndex}`;
  const stored = await deps.records.record({
    userId: user.id,
    exerciseCode: entry.exerciseCode,
    type: record.kind,
    value: entry.loadKg > 0 && record.kind === 'e1rm' ? entry.loadKg : entry.reps,
    date: session.date,
    setKey,
    loadKg: entry.loadKg,
    reps: entry.reps,
  });
  if (!stored.inserted) return null;
  // RN-GAM-005: el récord suma su XP (P-038); quedó pendiente en T-044 y llega con T-062.
  await grantXp(user, session.date, { type: 'PERSONAL_RECORD' }, `pr:${setKey}`, deps);
  const total = await deps.records.count(user.id);
  // RN-GAM-011 (T-063): se guardan una vez y se anuncian con LG-01.
  for (const code of [FIRST_PR, ...(total >= MANY_PRS_COUNT ? [MANY_PRS] : [])]) {
    await unlockAchievement(user, code, session.date, entry.exerciseCode, deps);
  }
  await deps.events.emit(
    'pr_detected',
    { userId: user.id, timezone: user.timezone },
    {
      exerciseCode: isCustomExerciseCode(entry.exerciseCode)
        ? CUSTOM_EXERCISE_EVENT_CODE
        : entry.exerciseCode,
      kind: record.kind,
    },
  );
  return {
    text: renderTemplate('PR-01', {
      ejercicio: recordExerciseName(session, entry),
      carga: formatLoad(entry.loadKg, usesEquipment(entry.exerciseCode)),
      reps: entry.reps,
    }),
    buttons: [],
    toast: true,
  };
}

/** `{record_txt}` de SE-01: " y 1 récord 🏆", " y 2 récords 🏆" o vacío. */
export async function recordText(
  session: WorkoutSessionRecord,
  deps: TrainingDeps,
): Promise<string> {
  const count = await deps.records.countForSession(session.userId, session.id);
  if (count === 0) return '';
  return ` y ${count} ${count === 1 ? 'récord' : 'récords'} 🏆`;
}
