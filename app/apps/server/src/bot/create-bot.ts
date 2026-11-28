import { MAIN_KEYBOARD, templateById } from '@gymbro/content';
import { Bot, GrammyError, InlineKeyboard, InputFile, Keyboard, type MiddlewareFn } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import type { EventEmitter } from '../events/emitter.js';
import type { Logger } from '../logger.js';
import {
  answerOnboarding,
  answerPrivacy,
  answerScreening,
  isOnboardingComplete,
  privacyCommand,
  answerOnboardingText,
  answerResume,
  onboardingPrompt,
  startOnboarding,
  type Reply,
} from '../onboarding/onboarding.js';
import type {
  EventLogReader,
  BodyMeasurementsRepository,
  GoalsRepository,
  DaysRepository,
  MessageStatsRepository,
  NoticesRepository,
  OutboxRepository,
  QuestsRepository,
  StreakStatesRepository,
  WeeksRepository,
  XpLedgerRepository,
  AchievementsRepository,
  ExerciseAdjustmentsRepository,
  FavoriteMealsRepository,
  MealsRepository,
  PainFlagsRepository,
  PersonalRecordsRepository,
  WorkoutSessionsRepository,
  PlansRepository,
  RoutinesRepository,
  SetEntriesRepository,
  TrainingHabitsRepository,
  ConsentsRepository,
  ProcessedUpdatesRepository,
  RiskSignalsRepository,
  ScreeningsRepository,
  UserDataEraser,
  UserDataExporter,
  UsersRepository,
} from '../ports/repositories.js';
import { planView } from '../plans/plan-view.js';
import { answerSessionCard } from '../sessions/card-actions.js';
import { finishSession, logAsPlanned } from '../sessions/finish.js';
import { recordText } from '../sessions/records.js';
import { PAIN_OPERATIONS } from '../sessions/pain.js';
import { answerPlateau, plateauPrompt } from '../sessions/plateau.js';
import { answerMeal, mealMenu } from '../meals/meals.js';
import { answerToday, todayScreen } from '../today/today.js';
import { answerDeletion, deleteDataCommand } from '../privacy/deletion.js';
import { answerExport, exportCommand } from '../privacy/export.js';
import { encodeCallbackData, parseCallbackData, type NavTarget } from './callback-data.js';
import { answerSettings, settingsCommand } from '../messaging/message-settings.js';
import {
  answerRoutineEditText,
  answerRoutineSettings,
  openRoutineMenu,
} from '../plans/routine-settings.js';
import { answerTrainingDays, isTrainingDaysValue } from '../plans/training-days.js';
import { answerPause, pauseCommand } from '../messaging/pause.js';
import { answerGoal } from '../goals/goal-actions.js';
import { labCommand } from '../lab/lab.js';
import { logbookScreen } from '../progress/logbook.js';
import { progressScreen } from '../progress/progress-screen.js';
import {
  answerWeightButton,
  answerWeightText,
  isWeightRequest,
  weightPrompt,
} from '../progress/weight.js';
import {
  deduplicate,
  loadUser,
  riskGuard,
  trackInteraction,
  type BotContext,
} from './middleware.js';

/**
 * Adaptador de Telegram (grammY). Delgado: traduce el update a un caso de uso y
 * responde con plantillas del paquete `content`. Orden de cada update (plan
 * técnico §5): deduplicación → usuario → detector de riesgo → enrutador.
 */

export interface BotDependencies {
  processedUpdates: ProcessedUpdatesRepository;
  users: UsersRepository;
  riskSignals: RiskSignalsRepository;
  consents: ConsentsRepository;
  screenings: ScreeningsRepository;
  eraser: UserDataEraser;
  exporter: UserDataExporter;
  bodyMeasurements: BodyMeasurementsRepository;
  habits: TrainingHabitsRepository;
  goals: GoalsRepository;
  plans: PlansRepository;
  /** Rutina propia por versiones (T-112, SPEC-010). */
  routines: RoutinesRepository;
  setEntries: SetEntriesRepository;
  days: DaysRepository;
  /** Estado del juego que guarda el cierre de días (T-060, T-061). */
  streaks: StreakStatesRepository;
  /** Avisos del cierre para la próxima interacción (T-061). */
  notices: NoticesRepository;
  /** Libro de XP (T-062, FR-005-03). */
  xp: XpLedgerRepository;
  /** Semanas cerradas (T-062, RN-GAM-004). */
  weeks: WeeksRepository;
  /** Misiones semanales (T-063, RN-GAM-008). */
  quests: QuestsRepository;
  /** Bandeja de salida de los mensajes proactivos (T-070, FR-007-02). */
  outbox: OutboxRepository;
  /** Ignorados, retroceso, pausas y bloqueo (T-072, T-073). */
  messageStats: MessageStatsRepository;
  workouts: WorkoutSessionsRepository;
  records: PersonalRecordsRepository;
  achievements: AchievementsRepository;
  painFlags: PainFlagsRepository;
  adjustments: ExerciseAdjustmentsRepository;
  meals: MealsRepository;
  favorites: FavoriteMealsRepository;
  events: EventEmitter;
  /** Lectura de eventos para `/lab` (T-102). */
  eventLog: EventLogReader;
}

export interface CreateBotOptions {
  token: string;
  logger: Logger;
  deps: BotDependencies;
  clock?: () => Date;
  /** Única cuenta que puede usar `/lab` (T-102); null: nadie. */
  founderTelegramId?: number | null;
  /** Solo en pruebas: evita la llamada a getMe. */
  botInfo?: UserFromGetMe;
}

/** Telegram da la fecha de los mensajes en segundos Unix. */
const MS_PER_SECOND = 1000;

/** Botones de CU-07, por su texto en la bóveda. */
const NAV_TARGET_BY_LABEL: Record<string, NavTarget> = {
  Hoy: 'today',
  Comida: 'food',
  Progreso: 'progress',
};

/** Teclado de una plantilla cuyos botones son de navegación. */
export function navKeyboard(templateId: string): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const label of templateById(templateId).buttons) {
    const target = NAV_TARGET_BY_LABEL[label];
    if (!target) throw new Error(`Botón sin destino de navegación: ${templateId} · ${label}`);
    keyboard.text(label, encodeCallbackData({ action: 'nav', target }));
  }
  return keyboard;
}

/** Envía las respuestas en orden, cada una con sus botones en una columna. */
/** Negritas `**así**` de las plantillas → HTML de Telegram (el resto se escapa). */
export function toTelegramHtml(text: string): string {
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return escaped.replaceAll(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

/**
 * Envía las respuestas en orden. Una respuesta marcada `edit` reemplaza el mensaje
 * del botón tocado (selección múltiple); las demás son mensajes nuevos.
 */
function inlineKeyboard(reply: Reply): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const rows = reply.layout ?? reply.buttons.map(() => reply.rowSize ?? 1);
  let index = 0;
  for (const size of rows) {
    const row = reply.buttons.slice(index, index + size);
    for (const b of row) keyboard.text(b.label, b.data);
    if (row.length > 0) keyboard.row();
    index += size;
    if (index >= reply.buttons.length) break;
  }
  // Por si el diseño no cubre todos los botones: uno por fila.
  for (const b of reply.buttons.slice(index)) keyboard.text(b.label, b.data).row();
  return keyboard;
}

/** FR-001-11: teclado persistente con 🏋️ Hoy · 🍽️ Comida · 📈 Progreso. */
function mainKeyboard(): Keyboard {
  return new Keyboard()
    .add(...MAIN_KEYBOARD.map((label) => Keyboard.text(label)))
    .resized()
    .persistent();
}

/**
 * Envía las respuestas en orden. Una respuesta marcada `edit` reemplaza el mensaje
 * del botón tocado (tarjeta de sesión, selección múltiple); las demás son nuevas.
 */
/** Texto y opciones de envío de una respuesta (respuestas y mensajes proactivos, T-070). */
export function telegramPayload(reply: Reply): {
  text: string;
  options: {
    reply_markup?: InlineKeyboard | Keyboard | { force_reply: true };
    parse_mode?: 'HTML';
  };
} {
  const formatted = reply.text.includes('**')
    ? { text: toTelegramHtml(reply.text), parse_mode: 'HTML' as const }
    : { text: reply.text };
  const markup = reply.mainKeyboard
    ? { reply_markup: mainKeyboard() }
    : reply.forceReply
      ? { reply_markup: { force_reply: true as const } }
      : reply.buttons.length > 0
        ? { reply_markup: inlineKeyboard(reply) }
        : {};
  return {
    text: formatted.text,
    options: { ...markup, ...(formatted.parse_mode ? { parse_mode: formatted.parse_mode } : {}) },
  };
}

async function sendAll(ctx: BotContext, replies: readonly Reply[]): Promise<void> {
  for (const reply of replies) {
    if (reply.toast) continue;
    if (reply.document) {
      const file = new InputFile(reply.document.bytes, reply.document.name);
      await ctx.replyWithDocument(file, { caption: reply.text });
      continue;
    }
    const formatted = telegramPayload(reply);
    const options = formatted.options;
    if (reply.edit && ctx.callbackQuery?.message && !reply.mainKeyboard) {
      try {
        await ctx.editMessageText(
          formatted.text,
          options as Parameters<typeof ctx.editMessageText>[1],
        );
      } catch (error) {
        // Un toque repetido deja la tarjeta igual: Telegram responde "message is not modified".
        if (!(
          error instanceof GrammyError && error.description.includes('message is not modified')
        )) {
          throw error;
        }
      }
    } else {
      await ctx.reply(formatted.text, options);
    }
  }
}

async function sendOutOfDomain(ctx: BotContext): Promise<void> {
  await ctx.reply(templateById('CU-07').text, { reply_markup: navKeyboard('CU-07') });
}

export function createBot({
  token,
  logger,
  deps,
  clock = () => new Date(),
  botInfo,
  founderTelegramId = null,
}: CreateBotOptions): Bot<BotContext> {
  const bot = new Bot<BotContext>(token, botInfo ? { botInfo } : {});

  bot.use(logUpdate(logger));

  // Un error en un update se registra y no tumba el proceso ni bloquea los demás.
  const handlers = bot.errorBoundary((error) => {
    logger.error('bot_error', { updateId: error.ctx.update.update_id, error: error.error });
  });

  handlers.use(deduplicate(deps.processedUpdates, clock, logger));
  handlers.use(loadUser(deps.users, clock));
  handlers.use(trackInteraction({ ...deps, clock, logger }));
  handlers.use(riskGuard({ ...deps, clock, logger }));

  const useCases = { ...deps, clock, logger };

  // ── Enrutador ──────────────────────────────────────────────────────────────
  handlers.command('start', async (ctx) => {
    const user = ctx.user;
    if (!user) return;
    if (isOnboardingComplete(user)) return sendOutOfDomain(ctx);
    await sendAll(ctx, await startOnboarding(user, useCases));
  });

  handlers.command('borrar_datos', async (ctx) => {
    if (ctx.user) await sendAll(ctx, await deleteDataCommand(ctx.user, useCases));
  });

  handlers.command('hoy', async (ctx) => {
    if (ctx.user) await sendAll(ctx, await todayScreen(ctx.user, useCases));
  });

  handlers.command('plan', async (ctx) => {
    if (ctx.user) await sendAll(ctx, await planView(ctx.user, useCases));
  });

  handlers.command('pausa', async (ctx) => {
    if (ctx.user) await sendAll(ctx, await pauseCommand(ctx.user, useCases));
  });

  // T-102 · comando oculto: para cualquier otra cuenta es un mensaje fuera de dominio.
  handlers.command('lab', async (ctx) => {
    if (!ctx.user || ctx.user.telegramUserId !== founderTelegramId) return sendOutOfDomain(ctx);
    await sendAll(ctx, await labCommand(ctx.user, useCases));
  });

  handlers.command('ajustes', async (ctx) => {
    if (ctx.user) await sendAll(ctx, settingsCommand(ctx.user));
  });

  handlers.command('progreso', async (ctx) => {
    if (ctx.user) await sendAll(ctx, [await progressScreen(ctx.user, useCases)]);
  });

  handlers.command('logros', async (ctx) => {
    if (ctx.user) await sendAll(ctx, await logbookScreen(ctx.user, useCases));
  });

  handlers.command('exportar', async (ctx) => {
    if (ctx.user) await sendAll(ctx, await exportCommand(ctx.user, useCases));
  });

  handlers.command('privacidad', async (ctx) => {
    if (ctx.user) await sendAll(ctx, [privacyCommand(ctx.user)]);
  });

  handlers.on('callback_query:data', async (ctx) => {
    let replies: Reply[] = [];
    try {
      replies = await routeCallback(ctx);
    } finally {
      // Se confirma siempre el toque (Telegram no deja el botón cargando), con aviso si lo hay.
      const toast = replies.find((r) => r.toast);
      await ctx.answerCallbackQuery(toast ? { text: toast.text } : undefined);
    }
    await sendAll(ctx, replies);
  });

  async function routeCallback(
    ctx: BotContext & { callbackQuery: { data: string } },
  ): Promise<Reply[]> {
    const action = parseCallbackData(ctx.callbackQuery.data);
    const user = ctx.user;
    if (!action || !user) {
      logger.warn('callback_unknown', { updateId: ctx.update.update_id });
      return [];
    }
    switch (action.action) {
      case 'ob':
        return answerOnboarding(user, action.step, action.value, useCases);
      case 'pv':
        return answerPrivacy(user, action.value, useCases);
      case 'sc':
        return answerScreening(user, action.value, useCases);
      case 'del':
        return answerDeletion(user, action.value, useCases);
      case 'rs':
        return answerResume(user, action.value, useCases);
      case 'td':
        if (action.value === 'food') return mealMenu(user, useCases);
        return answerToday(user, action.value, useCases);
      case 'ml': {
        const message = ctx.callbackQuery.message;
        return answerMeal(
          user,
          action.op,
          action.state,
          {
            chatId: ctx.chat?.id ?? user.chatId,
            messageId: message?.message_id ?? 0,
            messageDate: new Date((message?.date ?? 0) * MS_PER_SECOND),
            data: ctx.callbackQuery.data,
          },
          useCases,
        );
      }
      case 'ss':
        return answerSessionCard(user, action.sessionId, action.value, useCases, {
          finish: async (session, u, deps) => [
            ...(await finishSession(session, u, deps, (s) => recordText(s, deps))),
            ...(await plateauPrompt(session.id, u, deps)),
          ],
          asis: async (session, u, deps) => [
            ...(await logAsPlanned(session, u, deps, (s) => recordText(s, deps))),
            ...(await plateauPrompt(session.id, u, deps)),
          ],
          ...PAIN_OPERATIONS,
        });
      case 'pt':
        return answerPlateau(user, action.sessionId, action.value, useCases);
      case 'ps':
        return answerPause(user, action.value, useCases);
      case 'aj':
        if (action.value === 'routine') return openRoutineMenu(user, useCases);
        return isTrainingDaysValue(action.value)
          ? answerTrainingDays(user, action.value, useCases)
          : answerSettings(user, action.value, useCases);
      case 'rt':
        return answerRoutineSettings(user, action.value, useCases);
      case 'ex':
        return answerExport(user, action.value, useCases, (reply) => sendAll(ctx, [reply]));
      case 'gl':
        return answerGoal(user, action.value, useCases);
      case 'pg':
        if (action.value === 'log') return logbookScreen(user, useCases);
        if (action.value === 'p') return [await progressScreen(user, useCases, true)];
        if (action.value === 'w') return weightPrompt(user, useCases);
        return answerWeightButton(user, action.value, useCases);
      case 'nav':
        if (action.target === 'plan') return planView(user, useCases);
        if (action.target === 'today') return todayScreen(user, useCases);
        if (action.target === 'food') return mealMenu(user, useCases);
        return [await progressScreen(user, useCases)];
    }
  }

  // Texto, foto u otro mensaje sin ruta: durante el onboarding se repite la
  // pregunta con sus botones (SPEC-001 §8); después, CU-07. Nunca conversación.
  handlers.on('message', async (ctx) => {
    const user = ctx.user;
    // FR-001-11: botones del teclado persistente.
    const text = ctx.message.text;
    if (user && text === MAIN_KEYBOARD[0]) return sendAll(ctx, await todayScreen(user, useCases));
    if (user && text === MAIN_KEYBOARD[1]) return sendAll(ctx, await mealMenu(user, useCases));
    if (user && text === MAIN_KEYBOARD[2]) {
      return sendAll(ctx, [await progressScreen(user, useCases)]);
    }
    // HU-006-2: el primer peso se escribe respondiendo a PG-10 (ruta de texto definida).
    const repliedTo = ctx.message.reply_to_message;
    if (user && text !== undefined && repliedTo?.from?.is_bot && isWeightRequest(repliedTo.text)) {
      return sendAll(ctx, await answerWeightText(user, text, useCases));
    }
    if (user && !isOnboardingComplete(user)) {
      const replies =
        text === undefined
          ? await onboardingPrompt(user, useCases)
          : await answerOnboardingText(user, text, useCases);
      if (replies.length > 0) return sendAll(ctx, replies);
    }
    // SPEC-010 (T-115): el texto de un día mientras se cambia la rutina desde /ajustes.
    if (user && text !== undefined && user.routineEdit) {
      const replies = await answerRoutineEditText(user, text, useCases);
      if (replies.length > 0) return sendAll(ctx, replies);
    }
    return sendOutOfDomain(ctx);
  });

  // Red de seguridad para errores fuera de la frontera anterior (long polling).
  bot.catch((error) => {
    logger.error('bot_error', { updateId: error.ctx.update.update_id, error: error.error });
  });

  return bot;
}

/**
 * NFR-07: del update solo se registran identificadores y categorías:
 * id, tipo, chat y, si es un comando, su nombre (sin argumentos).
 */
function logUpdate(logger: Logger): MiddlewareFn<BotContext> {
  return async (ctx, next) => {
    const started = Date.now();
    const updateType = Object.keys(ctx.update).find((key) => key !== 'update_id');
    const command = ctx.message?.text?.startsWith('/')
      ? ctx.message.text.slice(1).split(/[\s@]/)[0]
      : undefined;
    await next();
    logger.info('update_handled', {
      updateId: ctx.update.update_id,
      updateType,
      chatId: ctx.chat?.id,
      command,
      durationMs: Date.now() - started,
    });
  };
}
