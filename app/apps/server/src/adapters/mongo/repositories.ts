import {
  PARAMETERS,
  type Load,
  type ExerciseAdjustment,
  type PlayerState,
  type QuestKind,
  type XpLedgerEntry,
  type PlannedSession,
  type WeeklyPlan,
  type ConsentCategory,
  type DayStatus,
  type DayType,
  type LocalDate,
} from '@gymbro/domain';
import { MongoServerError, ObjectId, type Db, type Document, type Filter } from 'mongodb';
import {
  EMPTY_PROFILE,
  type BodyMeasurementsRepository,
  type GoalRecord,
  type StoredGoal,
  type PlansRepository,
  type AchievementsRepository,
  type ExerciseAdjustmentsRepository,
  type PainFlagsRepository,
  type PersonalRecordsRepository,
  type WorkoutSessionRecord,
  type WorkoutSessionsRepository,
  type StoredPlanDay,
  type StoredWeeklyPlan,
  type GoalsRepository,
  type TrainingHabitsRepository,
  type ConsentsRepository,
  type ScreeningsRepository,
  type UserDataEraser,
  type UserDataExporter,
  type DaysRepository,
  type EventLogReader,
  type EventsRepository,
  type FavoriteMealRecord,
  type FavoriteMealsRepository,
  type MealRecord,
  type MealsRepository,
  type NoticeRecord,
  type NoticesRepository,
  type ProcessedUpdatesRepository,
  type RiskSignalsRepository,
  type SetEntriesRepository,
  type SetEntryRecord,
  type StreakStatesRepository,
  type TrainingHabitRecord,
  type UserProfile,
  type UserRecord,
  type UsersRepository,
  type QuestsRepository,
  type WeekRecord,
  type WeeksRepository,
  type XpLedgerRecord,
  type XpLedgerRepository,
} from '../../ports/repositories.js';
import { setIdempotencyKey } from './idempotency.js';
import { COLLECTIONS } from './schema.js';

/** Repositorios MongoDB (T-020). Idempotentes ante toques y updates repetidos. */

const DUPLICATE_KEY = 11000;

/** Contadores del onboarding para documentos anteriores a T-032. */
const ONBOARDING_COUNTERS = { startedAt: null, interactions: 0 };

function isDuplicateKey(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === DUPLICATE_KEY;
}

/** Inserta; si la clave única ya existe, no hace nada. */
export async function insertIfAbsent(
  insert: () => Promise<unknown>,
): Promise<{ inserted: boolean }> {
  try {
    await insert();
    return { inserted: true };
  } catch (error) {
    if (isDuplicateKey(error)) return { inserted: false };
    throw error;
  }
}

export function processedUpdatesRepository(db: Db): ProcessedUpdatesRepository {
  const collection = db.collection('processed_updates');
  return {
    async markIfNew(updateId, at) {
      return (await insertIfAbsent(() => collection.insertOne({ updateId, at }))).inserted;
    },
  };
}

interface UserDocument extends Omit<UserRecord, 'id'> {
  _id: ObjectId;
}

/** Documentos anteriores a T-032 no tienen `profile` ni los contadores del onboarding. */
function toUserRecord({ _id, ...rest }: UserDocument): UserRecord {
  return {
    id: _id.toHexString(),
    ...rest,
    profile: { ...EMPTY_PROFILE, ...(rest.profile as Partial<UserProfile> | undefined) },
    onboarding: { ...ONBOARDING_COUNTERS, ...rest.onboarding },
  };
}

export function usersRepository(db: Db): UsersRepository {
  const collection = db.collection<UserDocument>('users');
  /** `$set` de los campos dados dentro de un subdocumento (`settings.x`, `profile.y`). */
  async function setNested(userId: string, field: string, values: object): Promise<void> {
    const $set = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [`${field}.${key}`, value]),
    );
    if (Object.keys($set).length > 0) {
      await collection.updateOne({ _id: new ObjectId(userId) }, { $set });
    }
  }
  return {
    async findOrCreate({ telegramUserId, chatId, now }) {
      const defaults: Omit<UserDocument, '_id' | 'telegramUserId' | 'chatId'> = {
        status: 'active',
        timezone: PARAMETERS.user.defaultTimezone,
        isAdultConfirmedAt: null,
        settings: {
          intensity: 'NORMAL',
          quietHours: PARAMETERS.messages.quietHours,
          gamificationEnabled: true,
          numberFreeMode: false,
          lowIntensityStart: false,
        },
        profile: EMPTY_PROFILE,
        onboarding: { step: 'privacy', startedAt: null, interactions: 0, completedAt: null },
        createdAt: now,
      };
      const run = () =>
        collection.findOneAndUpdate(
          { telegramUserId },
          { $setOnInsert: { _id: new ObjectId(), telegramUserId, ...defaults }, $set: { chatId } },
          { upsert: true, returnDocument: 'after' },
        );
      // Dos updates simultáneos del mismo usuario: el segundo upsert choca con el índice único y reintenta.
      let document = await run().catch((error: unknown) =>
        isDuplicateKey(error) ? run() : Promise.reject(error),
      );
      if (!document) document = await collection.findOne({ telegramUserId });
      if (!document) throw new Error('No se pudo crear el usuario');
      return toUserRecord(document);
    },
    async confirmAdult(userId, at) {
      await collection.updateOne(
        { _id: new ObjectId(userId) },
        { $set: { isAdultConfirmedAt: at } },
      );
    },
    async updateSettings(userId, settings) {
      await setNested(userId, 'settings', settings);
    },
    async updateProfile(userId, profile) {
      await setNested(userId, 'profile', profile);
    },
    async setStatus(userId, status) {
      await collection.updateOne({ _id: new ObjectId(userId) }, { $set: { status } });
    },
    async recordOnboardingInteraction(userId, at) {
      const _id = new ObjectId(userId);
      await collection.updateOne({ _id }, { $inc: { 'onboarding.interactions': 1 } });
      await collection.updateOne(
        { _id, 'onboarding.startedAt': null },
        { $set: { 'onboarding.startedAt': at } },
      );
    },
    async completeOnboarding(userId, at) {
      await collection.updateOne(
        { _id: new ObjectId(userId), 'onboarding.completedAt': null },
        { $set: { 'onboarding.completedAt': at, 'onboarding.step': 'summary' } },
      );
    },
    async listActive() {
      const docs = await collection
        .find({ status: 'active', 'onboarding.completedAt': { $ne: null } })
        .toArray();
      return docs.map(toUserRecord);
    },
    async restartOnboarding(userId, step) {
      await collection.updateOne(
        { _id: new ObjectId(userId) },
        {
          $set: {
            profile: EMPTY_PROFILE,
            'onboarding.step': step,
            'onboarding.routineDraft': null,
          },
        },
      );
    },
    async setRoutineDraft(userId, draft) {
      await collection.updateOne(
        { _id: new ObjectId(userId) },
        { $set: { 'onboarding.routineDraft': draft } },
      );
    },
    async setRoutineEdit(userId, routineEdit) {
      await collection.updateOne({ _id: new ObjectId(userId) }, { $set: { routineEdit } });
    },
    async setOnboardingStep(userId, step) {
      await collection.updateOne(
        { _id: new ObjectId(userId) },
        { $set: { 'onboarding.step': step } },
      );
    },
  };
}

export function setEntriesRepository(db: Db): SetEntriesRepository {
  const collection = db.collection('set_entries');
  return {
    async record(entry: SetEntryRecord) {
      const idempotencyKey = setIdempotencyKey(entry.sessionId, entry.exerciseCode, entry.setIndex);
      return insertIfAbsent(() => collection.insertOne({ ...entry, idempotencyKey }));
    },
    async remove(sessionId, exerciseCode, setIndex) {
      await collection.deleteOne({
        idempotencyKey: setIdempotencyKey(sessionId, exerciseCode, setIndex),
      });
    },
    async exerciseHistory(userId, exerciseCode) {
      const docs = await collection
        .find({ userId, exerciseCode }, { sort: { confirmedAt: 1, setIndex: 1 } })
        .toArray();
      return docs.map((d) => ({
        sessionId: d['sessionId'] as string,
        setIndex: d['setIndex'] as number,
        reps: d['reps'] as number,
        loadKg: d['loadKg'] as number,
        ...(d['load'] ? { load: d['load'] as Load } : {}),
        edited: d['edited'] === true,
        confirmedAt: d['confirmedAt'] as Date,
      }));
    },
    async lastLoads(userId) {
      const rows = await collection
        .aggregate<{ _id: string; loadKg: number }>([
          { $match: { userId } },
          { $sort: { confirmedAt: -1 } },
          { $group: { _id: '$exerciseCode', loadKg: { $first: '$loadKg' } } },
        ])
        .toArray();
      return Object.fromEntries(rows.map((r) => [r._id, r.loadKg]));
    },
  };
}

export function mealsRepository(db: Db): MealsRepository {
  const collection = db.collection('meals');
  return {
    async record(meal: MealRecord) {
      return insertIfAbsent(() => collection.insertOne({ ...meal }));
    },
    async onDate(userId, date) {
      const docs = await collection
        .find({ userId, date }, { projection: { _id: 0 }, sort: { loggedAt: 1, _id: 1 } })
        .toArray();
      return docs as unknown as MealRecord[];
    },
  };
}

export function favoriteMealsRepository(db: Db): FavoriteMealsRepository {
  const collection = db.collection('favorite_meals');
  const toRecord = (doc: Record<string, unknown> & { _id: ObjectId }): FavoriteMealRecord => ({
    id: doc._id.toHexString(),
    userId: doc['userId'] as string,
    name: doc['name'] as string,
    portions: doc['portions'] as FavoriteMealRecord['portions'],
    foodCodes: doc['foodCodes'] as string[],
  });
  const filter = (userId: string, id: string) =>
    ObjectId.isValid(id) ? { _id: new ObjectId(id), userId } : null;
  return {
    async create(input) {
      const result = await collection.insertOne({ ...input, foodCodes: [...input.foodCodes] });
      return { ...input, id: result.insertedId.toHexString() };
    },
    async list(userId) {
      return (await collection.find({ userId }, { sort: { _id: 1 } }).toArray()).map(toRecord);
    },
    async byId(userId, id) {
      const query = filter(userId, id);
      const doc = query ? await collection.findOne(query) : null;
      return doc ? toRecord(doc) : null;
    },
    async updatePortions(userId, id, portions) {
      const query = filter(userId, id);
      if (query) await collection.updateOne(query, { $set: { portions } });
    },
    async remove(userId, id) {
      const query = filter(userId, id);
      if (query) await collection.deleteOne(query);
    },
  };
}

export function daysRepository(db: Db): DaysRepository {
  const collection = db.collection('days');
  const repository: DaysRepository = {
    async saveStatus(userId: string, date: LocalDate, dayType: DayType, status: DayStatus) {
      try {
        await collection.updateOne(
          { userId, date, status: { $ne: 'closed' } },
          {
            $set: {
              dayType,
              trainingHalf: status.trainingHalf,
              nutritionHalf: status.nutritionHalf,
              restMissionMet: status.nutritionHalf || status.activeRecovery,
              counted: status.counts,
              complete: status.complete,
            },
            $setOnInsert: { userId, date, status: 'open' },
          },
          { upsert: true },
        );
      } catch (error) {
        // Ya está cerrado: el upsert choca con el índice único y el día no cambia.
        if (!isDuplicateKey(error)) throw error;
      }
    },
    async addSource(userId, date, dayType, source) {
      try {
        await collection.updateOne(
          { userId, date, status: { $ne: 'closed' } },
          {
            $addToSet: { sources: source },
            $setOnInsert: { userId, date, dayType, status: 'open', counted: false },
          },
          { upsert: true },
        );
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
      return repository.sources(userId, date);
    },
    async sources(userId, date) {
      const doc = await collection.findOne({ userId, date });
      return (doc?.['sources'] as string[] | undefined) ?? [];
    },
    async dayType(userId, date) {
      const doc = await collection.findOne({ userId, date }, { projection: { dayType: 1 } });
      return (doc?.['dayType'] as DayType | undefined) ?? null;
    },
    async history(userId) {
      const docs = await collection
        .find(
          { userId },
          { projection: { _id: 0, date: 1, counted: 1, complete: 1, nutritionHalf: 1 } },
        )
        .toArray();
      return docs.map((d) => ({
        date: d['date'] as LocalDate,
        counted: d['counted'] === true,
        complete: d['complete'] === true,
        nutritionHalf: d['nutritionHalf'] === true,
      }));
    },
    async close(userId, date, dayType, status, at) {
      try {
        const result = await collection.updateOne(
          { userId, date, status: { $ne: 'closed' } },
          {
            $set: {
              dayType,
              trainingHalf: status.trainingHalf,
              nutritionHalf: status.nutritionHalf,
              restMissionMet: status.nutritionHalf || status.activeRecovery,
              counted: status.counts,
              complete: status.complete,
              status: 'closed',
              closedAt: at,
            },
            $setOnInsert: { userId, date, sources: [] },
          },
          { upsert: true },
        );
        return { closedNow: result.modifiedCount === 1 || result.upsertedCount === 1 };
      } catch (error) {
        // Ya estaba cerrado: el upsert choca con el índice único y el día no cambia.
        if (isDuplicateKey(error)) return { closedNow: false };
        throw error;
      }
    },
  };
  return repository;
}

/** `streak_states` (modelo de datos §2): el estado del juego en campos planos. */
interface StreakStateFields {
  totalCountedDays: number;
  lastClosedDate: LocalDate | null;
  current: number;
  longest: number;
  countedRun: number;
  freezes: number;
  repairAvailableUntil: string | null;
  repairRestoreTo: number | null;
  lastRepairDate: LocalDate | null;
  comebackPending: boolean;
  weekStreak: number;
}

interface StreakStateDocument extends Partial<StreakStateFields> {
  userId: string;
  rev?: number;
}

function toStreakFields(state: PlayerState): StreakStateFields {
  const { streak } = state;
  return {
    totalCountedDays: state.counted.total,
    lastClosedDate: state.counted.lastClosedDate,
    current: streak.current,
    longest: streak.longest,
    countedRun: streak.countedRun,
    freezes: streak.freezes,
    repairAvailableUntil: streak.repair?.offeredUntil ?? null,
    repairRestoreTo: streak.repair?.restoreTo ?? null,
    lastRepairDate: streak.lastRepairDate,
    comebackPending: state.comeback.pending,
    weekStreak: state.weekStreak,
  };
}

/** Documentos de T-060 solo tienen el total y el último día cerrado: el resto parte de cero. */
function fromStreakDocument(doc: StreakStateDocument): PlayerState {
  const lastClosedDate = doc.lastClosedDate ?? null;
  const repair =
    doc.repairAvailableUntil && doc.repairRestoreTo !== null && doc.repairRestoreTo !== undefined
      ? { offeredUntil: doc.repairAvailableUntil, restoreTo: doc.repairRestoreTo }
      : null;
  return {
    counted: { total: doc.totalCountedDays ?? 0, lastClosedDate },
    streak: {
      current: doc.current ?? 0,
      longest: doc.longest ?? 0,
      countedRun: doc.countedRun ?? 0,
      freezes: doc.freezes ?? 0,
      repair,
      lastRepairDate: doc.lastRepairDate ?? null,
      lastClosedDate,
    },
    comeback: { pending: doc.comebackPending ?? false },
    weekStreak: doc.weekStreak ?? 0,
  };
}

export function streakStatesRepository(db: Db): StreakStatesRepository {
  const collection = db.collection<StreakStateDocument>('streak_states');
  return {
    async get(userId) {
      const doc = await collection.findOne({ userId });
      return doc ? { state: fromStreakDocument(doc), rev: doc.rev ?? 0 } : null;
    },
    async save(userId, rev, state) {
      const fields = toStreakFields(state);
      if (rev === 0) {
        const { inserted } = await insertIfAbsent(() =>
          collection.insertOne({ userId, rev: 1, ...fields }),
        );
        if (inserted) return true;
      }
      // Actualización condicional: si otro proceso cambió el estado antes, no se aplica dos veces.
      // Un documento de T-060 todavía no tiene `rev`: cuenta como versión 0.
      const filter =
        rev === 0 ? { userId, $or: [{ rev: 0 }, { rev: { $exists: false } }] } : { userId, rev };
      const result = await collection.updateOne(filter, { $set: { ...fields, rev: rev + 1 } });
      return result.modifiedCount === 1;
    },
  };
}

export function xpLedgerRepository(db: Db): XpLedgerRepository {
  const collection = db.collection<XpLedgerRecord & { userId: string }>('xp_ledger');
  const toEntry = ({ date, event, variant, amount }: XpLedgerRecord): XpLedgerEntry => ({
    date,
    event,
    ...(variant ? { variant } : {}),
    amount,
  });
  return {
    async add(userId, entry) {
      // RN-GAM-006 y RN-GAM-014: nunca se guarda un movimiento que no sume.
      if (!(entry.amount > 0)) return { inserted: false };
      return insertIfAbsent(() => collection.insertOne({ userId, ...entry }));
    },
    async onDate(userId, date) {
      return (await collection.find({ userId, date }).toArray()).map(toEntry);
    },
    async total(userId) {
      const [sum] = await collection
        .aggregate<{ total: number }>([
          { $match: { userId } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ])
        .toArray();
      return sum?.total ?? 0;
    },
  };
}

export function weeksRepository(db: Db): WeeksRepository {
  const collection = db.collection<WeekRecord & { userId: string }>('weeks');
  return {
    async save(userId, week) {
      await insertIfAbsent(() => collection.insertOne({ userId, ...week }));
    },
    async list(userId) {
      const docs = await collection.find({ userId }).sort({ weekStart: 1 }).toArray();
      return docs.map((d) => ({
        weekStart: d.weekStart,
        planned: d.planned,
        completed: d.completed,
        commitment: d.commitment,
        fulfilled: d.fulfilled,
        countedDays: d.countedDays,
        nutritionHalfDays: d.nutritionHalfDays ?? 0,
        restDaysPlanned: d.restDaysPlanned ?? 0,
        restDaysTrained: d.restDaysTrained ?? 0,
      }));
    },
  };
}

interface QuestDocument {
  userId: string;
  weekStart: LocalDate;
  items: { code: QuestKind; target: number; progress: number; done: boolean }[];
}

export function questsRepository(db: Db): QuestsRepository {
  const collection = db.collection<QuestDocument>('quests');
  return {
    async get(userId, weekStart) {
      const doc = await collection.findOne({ userId, weekStart });
      return doc ? doc.items.map((i) => ({ kind: i.code, target: i.target, done: i.done })) : null;
    },
    async create(userId, weekStart, quests) {
      const items = quests.map((q) => ({
        code: q.kind,
        target: q.target,
        progress: 0,
        done: false,
      }));
      const { inserted } = await insertIfAbsent(() =>
        collection.insertOne({ userId, weekStart, items }),
      );
      return { created: inserted };
    },
    async markDone(userId, weekStart, kind) {
      const result = await collection.updateOne(
        { userId, weekStart, items: { $elemMatch: { code: kind, done: false } } },
        { $set: { 'items.$.done': true } },
      );
      return result.modifiedCount === 1;
    },
  };
}

interface NoticeDocument extends NoticeRecord {
  userId: string;
  shownAt: Date | null;
}

export function noticesRepository(db: Db): NoticesRepository {
  const collection = db.collection<NoticeDocument>('notices');
  return {
    async add(userId, notice) {
      await insertIfAbsent(() => collection.insertOne({ userId, ...notice, shownAt: null }));
    },
    async takePending(userId, at) {
      const docs = await collection
        .find({ userId, shownAt: null })
        .sort({ createdAt: 1, _id: 1 })
        .toArray();
      if (docs.length === 0) return [];
      await collection.updateMany(
        { _id: { $in: docs.map((d) => d._id) }, shownAt: null },
        { $set: { shownAt: at } },
      );
      return docs.map(({ key, templateId, variables, createdAt }) => ({
        key,
        templateId,
        variables,
        createdAt,
      }));
    },
  };
}

export function riskSignalsRepository(db: Db): RiskSignalsRepository {
  const collection = db.collection('risk_signals');
  return {
    async record(userId, category, at) {
      await collection.insertOne({ userId, category, at });
    },
    async instantsBetween(userId, from, to) {
      const docs = await collection
        .find({ userId, at: { $gte: from, $lt: to } }, { projection: { _id: 0, at: 1 } })
        .toArray();
      return docs.map((doc) => doc['at'] as Date);
    },
  };
}

export function eventsRepository(db: Db): EventsRepository & EventLogReader {
  const collection = db.collection('events');
  return {
    async insert(event) {
      await collection.insertOne({ ...event });
    },
    async since(userRef, from) {
      const documents = await collection
        .find({ userRef, at: { $gte: from } })
        .sort({ at: 1 })
        .toArray();
      return documents.map((d) => ({
        name: String(d['name']),
        at: d['at'] as Date,
        props: (d['props'] ?? {}) as Record<string, unknown>,
      }));
    },
  };
}

interface ConsentDocument {
  userId: string;
  category: ConsentCategory;
  granted: boolean;
  at: Date;
  policyVersion: string;
}

export function consentsRepository(db: Db): ConsentsRepository {
  const collection = db.collection<ConsentDocument>('consents');
  return {
    async record({ userId, granted, declined, at, policyVersion }) {
      const documents: ConsentDocument[] = [
        ...granted.map((category) => ({ userId, category, granted: true, at, policyVersion })),
        ...declined.map((category) => ({ userId, category, granted: false, at, policyVersion })),
      ];
      if (documents.length > 0) await collection.insertMany(documents);
    },
    async grantedCategories(userId) {
      const latest = await collection
        .aggregate<{ _id: ConsentCategory; granted: boolean }>([
          { $match: { userId } },
          { $sort: { at: -1, _id: -1 } },
          { $group: { _id: '$category', granted: { $first: '$granted' } } },
        ])
        .toArray();
      return latest.filter((c) => c.granted).map((c) => c._id);
    },
    async hasDecided(userId) {
      return (await collection.countDocuments({ userId }, { limit: 1 })) > 0;
    },
  };
}

export function screeningsRepository(db: Db): ScreeningsRepository {
  const collection = db.collection('screenings');
  return {
    async record({ userId, type, result, at }) {
      await collection.insertOne({ userId, type, result, at });
    },
  };
}

/** Colecciones sin datos de un usuario concreto. */
const NOT_PER_USER = new Set(['users', 'events', 'processed_updates']);

export function userDataEraser(db: Db): UserDataEraser {
  return {
    async eraseUser(userId) {
      for (const name of Object.keys(COLLECTIONS)) {
        if (!NOT_PER_USER.has(name)) await db.collection(name).deleteMany({ userId });
      }
      await db.collection('events').updateMany({ userRef: userId }, { $set: { userRef: null } });
      await db.collection('users').deleteOne({ _id: new ObjectId(userId) });
    },
  };
}

/** Colecciones que no son datos del usuario o guardan credenciales (HU-008-1). */
const NOT_EXPORTED = new Set(['processed_updates', 'ingestion_tokens', 'notices']);

export function userDataExporter(db: Db): UserDataExporter {
  const filterFor = (name: string, userId: string): Filter<Document> => {
    if (name === 'users') return { _id: new ObjectId(userId) };
    return name === 'events' ? { userRef: userId } : { userId };
  };
  return {
    async collect(userId) {
      const names = Object.keys(COLLECTIONS).filter((name) => !NOT_EXPORTED.has(name));
      const entries = await Promise.all(
        names.map(async (name) => {
          const docs = await db.collection(name).find(filterFor(name, userId)).toArray();
          return [name, docs] as const;
        }),
      );
      return Object.fromEntries(entries);
    },
  };
}

export function bodyMeasurementsRepository(db: Db): BodyMeasurementsRepository {
  const collection = db.collection('body_measurements');
  return {
    async recordWeight(userId, date, weightKg) {
      await collection.updateOne({ userId, date }, { $set: { weightKg } }, { upsert: true });
    },
    async latestWeightKg(userId) {
      const doc = await collection.findOne(
        { userId, weightKg: { $type: 'number' } },
        { sort: { date: -1 } },
      );
      return (doc?.['weightKg'] as number | undefined) ?? null;
    },
    async weightsSince(userId, from) {
      const docs = await collection
        .find({ userId, date: { $gte: from }, weightKg: { $type: 'number' } })
        .sort({ date: 1 })
        .toArray();
      return docs.map((d) => ({ date: d['date'] as LocalDate, kg: d['weightKg'] as number }));
    },
  };
}

export function trainingHabitsRepository(db: Db): TrainingHabitsRepository {
  const collection = db.collection('training_habits');
  return {
    async save(habit) {
      await collection.replaceOne({ userId: habit.userId }, { ...habit }, { upsert: true });
    },
    async get(userId) {
      const doc = await collection.findOne({ userId }, { projection: { _id: 0 } });
      return doc ? (doc as unknown as TrainingHabitRecord) : null;
    },
  };
}

export function goalsRepository(db: Db): GoalsRepository {
  const collection = db.collection('goals');
  return {
    async activate(goal) {
      await collection.updateMany(
        { userId: goal.userId, status: 'active' },
        { $set: { status: 'changed' } },
      );
      await collection.insertOne({
        ...goal,
        status: 'active',
        closedAt: null,
        progressPct: null,
      });
    },
    async active(userId) {
      const doc = await collection.findOne({ userId, status: 'active' });
      if (!doc) return null;
      const {
        userId: id,
        type,
        metric,
        startValue,
        targetValue,
        startDate,
        horizonWeeks,
      } = doc as unknown as GoalRecord;
      return { userId: id, type, metric, startValue, targetValue, startDate, horizonWeeks };
    },
    async close(userId, status, at, progressPct) {
      const result = await collection.updateOne(
        { userId, status: 'active' },
        { $set: { status, closedAt: at, progressPct } },
      );
      return result.modifiedCount === 1;
    },
    async latest(userId) {
      const doc = await collection.findOne({ userId }, { sort: { _id: -1 } });
      if (!doc) return null;
      const { _id, ...goal } = doc;
      void _id;
      return goal as unknown as StoredGoal;
    },
    async extendActive(userId, extraWeeks) {
      const result = await collection.updateOne(
        { userId, status: 'active' },
        { $inc: { horizonWeeks: extraWeeks } },
      );
      return result.modifiedCount === 1;
    },
  };
}

interface WeeklyPlanDocument {
  userId: string;
  weekStart: LocalDate;
  days: { date: LocalDate; dayType: DayType; plannedSessionId: string | null }[];
  nextRotationStart: number;
  intensity: WeeklyPlan['intensity'];
}

interface PlannedSessionDocument {
  _id: ObjectId;
  userId: string;
  date: LocalDate;
  template: PlannedSession['template'];
  /** RN-RUT-002: solo en las sesiones de la rutina propia (`null` si no tiene nombre). */
  name?: string | null;
  versions: PlannedSession['versions'];
}

export function plansRepository(db: Db): PlansRepository {
  const weeks = db.collection<WeeklyPlanDocument>('weekly_plans');
  const sessions = db.collection<PlannedSessionDocument>('planned_sessions');

  async function load(userId: string, weekStart: LocalDate): Promise<StoredWeeklyPlan | null> {
    const week = await weeks.findOne({ userId, weekStart });
    if (!week) return null;
    const ids = week.days.flatMap((d) =>
      d.plannedSessionId ? [new ObjectId(d.plannedSessionId)] : [],
    );
    const docs = await sessions.find({ _id: { $in: ids } }).toArray();
    const byId = new Map(docs.map((d) => [d._id.toHexString(), d]));
    const days: StoredPlanDay[] = week.days.map((d) => {
      const doc = d.plannedSessionId ? byId.get(d.plannedSessionId) : undefined;
      return {
        date: d.date,
        type: d.dayType,
        session: doc
          ? {
              id: d.plannedSessionId ?? '',
              template: doc.template,
              ...(doc.name === undefined ? {} : { name: doc.name }),
              versions: doc.versions,
            }
          : null,
      };
    });
    return {
      weekStart,
      days,
      nextRotationStart: week.nextRotationStart,
      intensity: week.intensity,
    };
  }

  return {
    async saveWeek(userId, plan) {
      const existing = await load(userId, plan.weekStart);
      if (existing) return existing;
      const days: WeeklyPlanDocument['days'] = [];
      for (const day of plan.days) {
        let plannedSessionId: string | null = null;
        if (day.session) {
          const _id = new ObjectId();
          await sessions.insertOne({
            _id,
            userId,
            date: day.date,
            template: day.session.template,
            ...(day.session.name === undefined ? {} : { name: day.session.name }),
            versions: day.session.versions,
          });
          plannedSessionId = _id.toHexString();
        }
        days.push({ date: day.date, dayType: day.type, plannedSessionId });
      }
      // Dos generaciones simultáneas: gana la primera y la segunda deja sus sesiones huérfanas fuera.
      const inserted = await insertIfAbsent(() =>
        weeks.insertOne({
          userId,
          weekStart: plan.weekStart,
          days,
          nextRotationStart: plan.nextRotationStart,
          intensity: plan.intensity,
        }),
      );
      if (!inserted.inserted) {
        const orphans = days.flatMap((d) =>
          d.plannedSessionId ? [new ObjectId(d.plannedSessionId)] : [],
        );
        await sessions.deleteMany({ _id: { $in: orphans } });
      }
      const stored = await load(userId, plan.weekStart);
      if (!stored) throw new Error('No se pudo guardar el plan');
      return stored;
    },
    week: load,
    async discardWeek(userId, weekStart) {
      const week = await weeks.findOne({ userId, weekStart });
      if (!week) return;
      const ids = week.days.flatMap((d) =>
        d.plannedSessionId ? [new ObjectId(d.plannedSessionId)] : [],
      );
      await sessions.deleteMany({ _id: { $in: ids } });
      await weeks.deleteOne({ userId, weekStart });
    },
    async moveSession(userId, weekStart, from, to) {
      const week = await weeks.findOne({ userId, weekStart });
      const source = week?.days.find((d) => d.date === from);
      if (!week || !source?.plannedSessionId) return;
      const days = week.days.map((d) => {
        if (d.date === from) return { ...d, dayType: 'REST' as const, plannedSessionId: null };
        if (d.date === to)
          return { ...d, dayType: 'TRAINING' as const, plannedSessionId: source.plannedSessionId };
        return d;
      });
      await weeks.updateOne({ userId, weekStart }, { $set: { days } });
      await sessions.updateOne(
        { _id: new ObjectId(source.plannedSessionId) },
        { $set: { date: to } },
      );
    },
  };
}

interface WorkoutSessionDocument extends Omit<WorkoutSessionRecord, 'id'> {
  _id: ObjectId;
}

function toWorkoutSession(doc: WorkoutSessionDocument): WorkoutSessionRecord {
  const { _id, ...rest } = doc;
  return { id: _id.toHexString(), ...rest };
}

export function workoutSessionsRepository(db: Db): WorkoutSessionsRepository {
  const collection = db.collection<WorkoutSessionDocument>('workout_sessions');
  return {
    async create(session) {
      const doc = { _id: new ObjectId(), ...session, rev: 0 };
      await collection.insertOne(doc);
      return toWorkoutSession(doc);
    },
    async byId(id) {
      if (!ObjectId.isValid(id)) return null;
      const doc = await collection.findOne({ _id: new ObjectId(id) });
      return doc ? toWorkoutSession(doc) : null;
    },
    async activeOn(userId, date) {
      const doc = await collection.findOne({ userId, date, status: 'active' });
      return doc ? toWorkoutSession(doc) : null;
    },
    async onDate(userId, date) {
      return (await collection.find({ userId, date }).toArray()).map(toWorkoutSession);
    },
    async recentStarted(userId, limit) {
      const docs = await collection
        .find({ userId, status: { $in: ['completed', 'partial'] } })
        .sort({ startedAt: -1 })
        .limit(limit)
        .toArray();
      return docs.map(toWorkoutSession);
    },
    async update(id, rev, changes) {
      const doc = await collection.findOneAndUpdate(
        { _id: new ObjectId(id), rev },
        { $set: changes, $inc: { rev: 1 } },
        { returnDocument: 'after' },
      );
      return doc ? toWorkoutSession(doc) : null;
    },
  };
}

export function personalRecordsRepository(db: Db): PersonalRecordsRepository {
  const collection = db.collection('personal_records');
  return {
    async record(input) {
      return insertIfAbsent(() => collection.insertOne({ ...input }));
    },
    async count(userId) {
      return collection.countDocuments({ userId });
    },
    async countForSession(userId, sessionId) {
      return collection.countDocuments({ userId, setKey: { $regex: `^set:${sessionId}:` } });
    },
    async list(userId) {
      const docs = await collection.find({ userId }).sort({ date: 1, _id: 1 }).toArray();
      return docs.map((d) => ({
        exerciseCode: d['exerciseCode'] as string,
        date: d['date'] as LocalDate,
        loadKg: typeof d['loadKg'] === 'number' ? d['loadKg'] : null,
        reps: typeof d['reps'] === 'number' ? d['reps'] : null,
        ...(d['load'] ? { load: d['load'] as Load } : {}),
        ...(typeof d['customName'] === 'string' ? { customName: d['customName'] } : {}),
      }));
    },
  };
}

export function achievementsRepository(db: Db): AchievementsRepository {
  const collection = db.collection('achievements');
  return {
    async appendOnce(input) {
      const result = await collection.updateOne(
        { userId: input.userId, code: input.code },
        { $setOnInsert: { ...input } },
        { upsert: true },
      );
      return { added: result.upsertedCount === 1 };
    },
    async list(userId) {
      const docs = await collection.find({ userId }).sort({ at: 1, _id: 1 }).toArray();
      return docs.map((d) => ({ code: d['code'] as string, at: d['at'] as Date }));
    },
  };
}

export function painFlagsRepository(db: Db): PainFlagsRepository {
  const collection = db.collection('pain_flags');
  return {
    async record(input) {
      await collection.insertOne({ ...input });
    },
    async sessionsWithPain(userId, exerciseCode) {
      return (await collection.distinct('sessionId', { userId, exerciseCode })) as string[];
    },
  };
}

export function exerciseAdjustmentsRepository(db: Db): ExerciseAdjustmentsRepository {
  const collection = db.collection<ExerciseAdjustment & { userId: string }>('exercise_adjustments');
  return {
    async save(userId, adjustment) {
      await collection.insertOne({ userId, ...adjustment });
    },
    async list(userId) {
      const docs = await collection
        .find({ userId }, { projection: { _id: 0, userId: 0 } })
        .toArray();
      return docs as ExerciseAdjustment[];
    },
  };
}
