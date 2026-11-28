import { ROUTINE_SWITCH_LABEL, renderTemplate, templateById } from '@gymbro/content';
import {
  PARAMETERS,
  WEEK_DAYS,
  addDays,
  experienceLevelFor,
  operationalDate,
  validateRoutine,
  weekStartOf,
  type RoutineDay,
  type TrainingExperience,
  type TrainingRoutine,
  type Weekday,
} from '@gymbro/domain';
import type { CallbackAction } from '../bot/callback-data.js';
import { button, plain, templateReply, type Reply } from '../onboarding/replies.js';
import {
  EMPTY_ROUTINE_DRAFT,
  capitalized,
  dayName,
  inWeekOrder,
  isWriterValue,
  routineSavedProps,
  routineSummary,
  writerButton,
  writerPrompt,
  writerText,
  type RoutineStepOutcome,
  type RoutineWriter,
  type WriterView,
} from '../onboarding/routine-writer.js';
import type { RoutineEdit, UserRecord } from '../ports/repositories.js';
import { applyTrainingDays, mondayLabel, type TrainingDaysDeps } from './days-change.js';
import { ensureWeek, regenerateWeek } from './weekly-plan.js';

/**
 * [Rutina] en `/ajustes` (T-115, SPEC-010 HU-010-6 y HU-010-7): reescribir un día,
 * cambiar los días o cambiar de fuente del plan. Cada cambio guarda una versión nueva
 * de la rutina desde el lunes siguiente, y la semana en curso queda como está, con lo
 * registrado (RN-RUT-003, RN-RUT-011).
 */

const rt = (value: string): CallbackAction => ({ action: 'rt', value });
const REWRITE = 'edit';
const SOURCE = 'src';
const DAY_CHOICE = /^w_([a-z]+)$/;
const LEVEL = /^lv_([a-z0-9_]+)$/;
const MINUTES = /^mn(\d+)$/;
const DAY_ROW = 3;
const EXPERIENCE: readonly TrainingExperience[] = ['never', 'under_6_months', 'six_months_plus'];

function mondays(user: UserRecord, deps: TrainingDaysDeps) {
  const monday = weekStartOf(operationalDate(deps.clock(), user.timezone));
  return { monday, nextMonday: addDays(monday, WEEK_DAYS.length) };
}

const subjectOf = (user: UserRecord) => ({ userId: user.id, timezone: user.timezone });

function isWeekday(value: string): value is Weekday {
  return (WEEK_DAYS as readonly string[]).includes(value);
}

/** RT-09: con rutina propia, reescribir un día, cambiar días o pasar al plan del bot. */
export function routineMenu(user: UserRecord): Reply {
  const text = renderTemplate('RT-09');
  if (user.profile.planSource !== 'own') {
    return { text, buttons: [button(ROUTINE_SWITCH_LABEL, rt(SOURCE))] };
  }
  const [rewrite = '', days = '', toGenerated = ''] = templateById('RT-09').buttons;
  return {
    text,
    buttons: [
      button(rewrite, rt(REWRITE)),
      // [Cambiar días] usa la pantalla de días de AJ-04; con rutina propia, termina aquí.
      button(days, { action: 'aj', value: 'days' }),
      button(toGenerated, rt(SOURCE)),
    ],
  };
}

/** [Rutina] de AJ-04: abre RT-09 y descarta un cambio que haya quedado a medias. */
export async function openRoutineMenu(user: UserRecord, deps: TrainingDaysDeps): Promise<Reply[]> {
  if (!user.onboarding.completedAt) return [];
  if (user.routineEdit) await deps.users.setRoutineEdit(user.id, null);
  return [routineMenu(user)];
}

/** La rutina que aplica desde el lunes siguiente: la base de cualquier cambio. */
async function routineFromNextMonday(
  user: UserRecord,
  deps: TrainingDaysDeps,
): Promise<TrainingRoutine | null> {
  const { nextMonday } = mondays(user, deps);
  return (await deps.routines.activeFor(user.id, nextMonday))?.routine ?? null;
}

function viewOf(edit: RoutineEdit): WriterView {
  return { draft: edit.draft, order: edit.toWrite, action: rt };
}

function writerFor(user: UserRecord, edit: RoutineEdit, deps: TrainingDaysDeps): RoutineWriter {
  return {
    ...viewOf(edit),
    store: (draft) => deps.users.setRoutineEdit(user.id, { ...edit, draft }),
    complete: (days) => finishEdit(user, edit, days, deps),
    emit: (name, props) => deps.events.emit(name, subjectOf(user), props),
  };
}

async function startEdit(
  user: UserRecord,
  edit: RoutineEdit,
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  await deps.users.setRoutineEdit(user.id, edit);
  return writerPrompt(viewOf(edit));
}

/**
 * RN-RUT-003 y RN-RUT-011: la versión nueva aplica desde el lunes siguiente. Se conservan
 * los días de antes que siguen y no se reescribieron; la semana siguiente se rehace si
 * aún no se usó.
 */
async function finishEdit(
  user: UserRecord,
  edit: RoutineEdit,
  written: readonly RoutineDay[],
  deps: TrainingDaysDeps,
): Promise<RoutineStepOutcome> {
  const kept = edit.keep.filter(
    (d) => edit.weekdays.includes(d.weekday) && !written.some((w) => w.weekday === d.weekday),
  );
  const routine = { days: inWeekOrder([...kept, ...written]) };
  const issues = validateRoutine(routine);
  if (issues.length > 0) throw new Error(`RN-RUT-010: rutina inválida (${issues.join(', ')})`);
  const { monday, nextMonday } = mondays(user, deps);
  // HU-010-6: si la semana en curso aún no se guardó, se guarda con la rutina de antes.
  await ensureWeek(user, monday, deps);
  await deps.routines.save(user.id, routine, nextMonday, deps.clock());
  await deps.users.setRoutineEdit(user.id, null);
  await deps.events.emit(
    'routine_saved',
    subjectOf(user),
    routineSavedProps(routine.days, 'settings'),
  );
  if (edit.kind === 'own') {
    await deps.users.updateProfile(user.id, { planSource: 'own' });
    await deps.events.emit('plan_source_chosen', subjectOf(user), {
      source: 'own',
      origin: 'settings',
    });
  }
  const updated: UserRecord = { ...user, profile: { ...user.profile, planSource: 'own' } };
  if (edit.kind === 'days') await applyTrainingDays(updated, edit.weekdays, deps);
  else await regenerateWeek(updated, nextMonday, deps);
  const text = renderTemplate('RT-12', {
    fecha: mondayLabel(nextMonday),
    resumen: routineSummary(routine.days),
  });
  return { replies: [{ text, buttons: [] }], done: true };
}

/** RT-14: un botón por día de la rutina. */
async function chooseDay(user: UserRecord, deps: TrainingDaysDeps): Promise<Reply[]> {
  const routine = await routineFromNextMonday(user, deps);
  if (!routine) return [routineMenu(user)];
  return [
    {
      text: renderTemplate('RT-14'),
      buttons: routine.days.map((d) =>
        button(capitalized(dayName(d.weekday)), rt(`w_${d.weekday}`)),
      ),
      rowSize: DAY_ROW,
    },
  ];
}

/** HU-010-6: reescribir un día; los demás quedan como están. */
async function rewriteDay(
  user: UserRecord,
  weekday: Weekday,
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  const routine = await routineFromNextMonday(user, deps);
  if (!routine?.days.some((d) => d.weekday === weekday)) return [routineMenu(user)];
  return startEdit(
    user,
    {
      kind: 'day',
      toWrite: [weekday],
      keep: routine.days,
      weekdays: routine.days.map((d) => d.weekday),
      draft: EMPTY_ROUTINE_DRAFT,
    },
    deps,
  );
}

/** HU-010-7 · 1: con el plan del bot, [Usar mi rutina] pide la rutina de cada día marcado. */
function useOwnRoutine(user: UserRecord, deps: TrainingDaysDeps): Promise<Reply[]> {
  const order = WEEK_DAYS.filter((d) => user.profile.availableDays.includes(d));
  return startEdit(
    user,
    { kind: 'own', toWrite: order, keep: [], weekdays: order, draft: EMPTY_ROUTINE_DRAFT },
    deps,
  );
}

/**
 * [Cambiar días] con rutina propia (llega desde la pantalla de días): los días nuevos se
 * escriben con RT-02 y los que se quitan salen de la rutina.
 */
export async function changeOwnRoutineDays(
  user: UserRecord,
  days: readonly Weekday[],
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  const routine = await routineFromNextMonday(user, deps);
  if (!routine) return [routineMenu(user)];
  const added = days.filter((d) => !routine.days.some((x) => x.weekday === d));
  const edit: RoutineEdit = {
    kind: 'days',
    toWrite: added,
    keep: routine.days,
    weekdays: [...days],
    draft: EMPTY_ROUTINE_DRAFT,
  };
  if (added.length === 0) return (await finishEdit(user, edit, [], deps)).replies;
  return startEdit(user, edit, deps);
}

function minutesPrompt(): Reply {
  const options = PARAMETERS.plan.sessionMinutesOptions;
  return {
    text: renderTemplate('ON-15'),
    buttons: options.map((n) => button(`${n} min`, rt(`mn${n}`))),
    rowSize: options.length,
  };
}

/** HU-010-7 · 2: el plan del bot desde el lunes siguiente; la rutina queda guardada. */
async function switchToGenerated(user: UserRecord, deps: TrainingDaysDeps): Promise<Reply[]> {
  const { monday, nextMonday } = mondays(user, deps);
  await ensureWeek(user, monday, deps);
  await deps.users.updateProfile(user.id, { planSource: 'generated' });
  await deps.events.emit('plan_source_chosen', subjectOf(user), {
    source: 'generated',
    origin: 'settings',
  });
  const updated: UserRecord = { ...user, profile: { ...user.profile, planSource: 'generated' } };
  await regenerateWeek(updated, nextMonday, deps);
  return [plain('RT-13', { fecha: mondayLabel(nextMonday) })];
}

/** [Usar el plan del bot]: pregunta el nivel (ON-09) y los minutos (ON-15) si faltan. */
async function toGenerated(user: UserRecord, deps: TrainingDaysDeps): Promise<Reply[]> {
  if (!user.profile.level) return [templateReply('ON-09', (value) => rt(`lv_${value}`))];
  if (user.profile.sessionMinutes === null) return [minutesPrompt()];
  return switchToGenerated(user, deps);
}

async function answerLevel(
  user: UserRecord,
  answer: string,
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  if (!EXPERIENCE.includes(answer as TrainingExperience)) return [routineMenu(user)];
  const level = experienceLevelFor(answer as TrainingExperience);
  await deps.users.updateProfile(user.id, { level });
  return toGenerated({ ...user, profile: { ...user.profile, level } }, deps);
}

async function answerMinutes(
  user: UserRecord,
  minutes: number,
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  if (!(PARAMETERS.plan.sessionMinutesOptions as readonly number[]).includes(minutes)) {
    return [routineMenu(user)];
  }
  await deps.users.updateProfile(user.id, { sessionMinutes: minutes });
  return toGenerated({ ...user, profile: { ...user.profile, sessionMinutes: minutes } }, deps);
}

/** Botones de [Rutina] (acción `rt`). Uno viejo o ajeno vuelve a RT-09. */
export async function answerRoutineSettings(
  user: UserRecord,
  value: string,
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  if (!user.onboarding.completedAt) return [];
  const edit = user.routineEdit;
  if (edit && isWriterValue(value)) {
    return (await writerButton(writerFor(user, edit, deps), value)).replies;
  }
  if (value === SOURCE) {
    return user.profile.planSource === 'own' ? toGenerated(user, deps) : useOwnRoutine(user, deps);
  }
  if (user.profile.planSource !== 'own') return [routineMenu(user)];
  if (value === REWRITE) return chooseDay(user, deps);
  const day = DAY_CHOICE.exec(value)?.[1];
  if (day && isWeekday(day)) return rewriteDay(user, day, deps);
  const level = LEVEL.exec(value)?.[1];
  if (level) return answerLevel(user, level, deps);
  const minutes = MINUTES.exec(value)?.[1];
  if (minutes) return answerMinutes(user, Number(minutes), deps);
  return [routineMenu(user)];
}

/** RN-RUT-004: el texto de un día mientras se cambia la rutina desde `/ajustes`. */
export async function answerRoutineEditText(
  user: UserRecord,
  text: string,
  deps: TrainingDaysDeps,
): Promise<Reply[]> {
  const edit = user.routineEdit;
  if (!user.onboarding.completedAt || !edit) return [];
  return (await writerText(writerFor(user, edit, deps), text)).replies;
}
