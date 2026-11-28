import { EXERCISES, EXPRESS_EXCEPTIONS } from '@gymbro/content';
import {
  customExerciseCode,
  planFromRoutine,
  type RoutineDay,
  type TrainingRoutine,
} from '@gymbro/domain';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from './indexes.js';
import {
  personalRecordsRepository,
  plansRepository,
  setEntriesRepository,
  userDataEraser,
  userDataExporter,
  usersRepository,
} from './repositories.js';
import { routinesRepository } from './routines-repository.js';
import { COLLECTIONS } from './schema.js';

/** T-112 · `training_routines` y la semana de la rutina propia en MongoDB 8.0 en memoria. */

let server: MongoMemoryServer;
let client: MongoClient;
let db: Db;
const first = new Date('2026-11-27T15:00:00Z');
const second = new Date('2026-11-28T15:00:00Z');
const MONDAY = '2026-11-30';
const NEXT_MONDAY = '2026-12-07';

const BACK_DAY: RoutineDay = {
  weekday: 'thursday',
  name: null,
  exercises: [
    {
      exerciseCode: 'LAT_PULLDOWN',
      customName: null,
      pattern: 'PULL_V',
      sets: 4,
      reps: { min: 8, max: 12 },
      load: null,
      restSeconds: null,
    },
  ],
};

const ROUTINE: TrainingRoutine = {
  days: [
    {
      weekday: 'monday',
      name: 'Pecho y tríceps',
      exercises: [
        {
          exerciseCode: 'BENCH_BB',
          customName: null,
          pattern: 'PUSH_H',
          sets: 4,
          reps: { min: 8, max: 10 },
          load: { value: 60, unit: { kind: 'kg' } },
          restSeconds: null,
        },
        {
          exerciseCode: customExerciseCode('Aperturas en máquina'),
          customName: 'Aperturas en máquina',
          pattern: 'PUSH_H',
          sets: 3,
          reps: { min: 12, max: 12 },
          load: { value: 10, unit: { kind: 'custom', label: 'barras' } },
          restSeconds: 90,
        },
      ],
    },
    BACK_DAY,
  ],
};

const EDITED: TrainingRoutine = {
  days: [...ROUTINE.days, { ...BACK_DAY, weekday: 'saturday', name: 'Espalda' }],
};

beforeAll(async () => {
  server = await MongoMemoryServer.create({ binary: { version: '8.0.4' } });
  client = await MongoClient.connect(server.getUri());
  db = client.db('gymbro_test_routines');
  await ensureIndexes(db);
}, 180_000);

afterAll(async () => {
  await client?.close();
  await server?.stop();
});

beforeEach(async () => {
  for (const name of Object.keys(COLLECTIONS)) await db.collection(name).deleteMany({});
});

describe('RN-RUT-003 · RN-RUT-011 · cada edición es una versión nueva', () => {
  it('guardar otra vez crea la versión 2 y cierra la 1 sin borrarla', async () => {
    const routines = routinesRepository(db);
    const v1 = await routines.save('u1', ROUTINE, MONDAY, first);
    const v2 = await routines.save('u1', EDITED, NEXT_MONDAY, second);
    expect([v1.version, v2.version]).toEqual([1, 2]);
    const docs = await db
      .collection('training_routines')
      .find({ userId: 'u1' })
      .sort({ version: 1 })
      .toArray();
    expect(docs.map((d) => [d['version'], d['replacedAt']])).toEqual([
      [1, second],
      [2, null],
    ]);
  });

  it('cada semana usa la última versión que aplica desde su lunes', async () => {
    const routines = routinesRepository(db);
    await routines.save('u2', ROUTINE, MONDAY, first);
    await routines.save('u2', EDITED, NEXT_MONDAY, second);
    expect(await routines.activeFor('u2', '2026-11-23')).toBeNull();
    expect((await routines.activeFor('u2', MONDAY))?.routine).toEqual(ROUTINE);
    expect((await routines.activeFor('u2', NEXT_MONDAY))?.routine).toEqual(EDITED);
    expect((await routines.activeFor('u2', '2026-12-14'))?.version).toBe(2);
  });

  it('dos ediciones para el mismo lunes: vale la más reciente', async () => {
    const routines = routinesRepository(db);
    await routines.save('u3', ROUTINE, NEXT_MONDAY, first);
    await routines.save('u3', EDITED, NEXT_MONDAY, second);
    expect((await routines.activeFor('u3', NEXT_MONDAY))?.version).toBe(2);
  });

  it('la versión es única por usuario', async () => {
    await routinesRepository(db).save('u4', ROUTINE, MONDAY, first);
    await expect(
      db.collection('training_routines').insertOne({ userId: 'u4', version: 1 }),
    ).rejects.toThrow();
  });
});

describe('RN-RUT-012 · solo se guarda la rutina interpretada', () => {
  it('el documento tiene los campos del modelo de datos y ningún texto escrito', async () => {
    await routinesRepository(db).save('u5', ROUTINE, MONDAY, first);
    const doc = await db.collection('training_routines').findOne({ userId: 'u5' });
    expect(Object.keys(doc ?? {}).sort()).toEqual(
      ['_id', 'activeFrom', 'createdAt', 'days', 'replacedAt', 'userId', 'version'].sort(),
    );
    expect(doc?.['days']).toEqual(ROUTINE.days);
  });

  it('entra en /exportar y el borrado total la elimina, sin tocar a otros', async () => {
    const users = usersRepository(db);
    const owner = await users.findOrCreate({ telegramUserId: 801, chatId: 801, now: first });
    const other = await users.findOrCreate({ telegramUserId: 802, chatId: 802, now: first });
    const routines = routinesRepository(db);
    await routines.save(owner.id, ROUTINE, MONDAY, first);
    await routines.save(other.id, ROUTINE, MONDAY, first);

    const exported = await userDataExporter(db).collect(owner.id);
    expect(exported['training_routines']?.map((d) => d['days'])).toEqual([ROUTINE.days]);

    await userDataEraser(db).eraseUser(owner.id);
    expect(await routines.activeFor(owner.id, MONDAY)).toBeNull();
    expect(await routines.activeFor(other.id, MONDAY)).not.toBeNull();
  });
});

describe('RN-RUT-002 · la semana de la rutina propia se guarda y se lee igual', () => {
  it('conserva el nombre de cada sesión, la carga con su unidad y los nombres propios', async () => {
    const plan = planFromRoutine({
      routine: ROUTINE,
      weekStart: MONDAY,
      goal: 'gain_muscle',
      suggestedLoads: {},
      catalog: EXERCISES,
      expressExceptions: EXPRESS_EXCEPTIONS,
      homeEquipment: [],
    });
    const plans = plansRepository(db);
    await plans.saveWeek('u6', plan);
    const loaded = await plans.week('u6', MONDAY);
    expect(loaded?.days.map((d) => d.session?.name)).toEqual(plan.days.map((d) => d.session?.name));
    expect(loaded?.days.map((d) => d.session?.versions)).toEqual(
      plan.days.map((d) => d.session?.versions),
    );
  });
});

describe('RN-RUT-013 · la serie y el récord guardan la carga con su unidad', () => {
  it('una serie en barras guarda `load`; una anterior, sin `load`, se lee en kg', async () => {
    const sets = setEntriesRepository(db);
    const base = { userId: 'u7', sessionId: 's1', setIndex: 0, reps: 12, edited: false };
    const barras = { value: 10, unit: { kind: 'custom', label: 'barras' } } as const;
    await sets.record({
      ...base,
      exerciseCode: 'U_APERTURAS',
      loadKg: 0,
      load: barras,
      confirmedAt: first,
    });
    await sets.record({ ...base, exerciseCode: 'BENCH_BB', loadKg: 60, confirmedAt: first });
    expect((await sets.exerciseHistory('u7', 'U_APERTURAS'))[0]).toMatchObject({
      loadKg: 0,
      load: barras,
    });
    expect((await sets.exerciseHistory('u7', 'BENCH_BB'))[0]).not.toHaveProperty('load');
  });

  it('el récord guarda la carga, su tipo y el nombre propio, y la bitácora los lee', async () => {
    const records = personalRecordsRepository(db);
    const barras = { value: 11, unit: { kind: 'custom', label: 'barras' } } as const;
    await records.record({
      userId: 'u8',
      exerciseCode: 'U_APERTURAS',
      type: 'load',
      value: 11,
      date: MONDAY,
      setKey: 'set:s1:U_APERTURAS:0',
      loadKg: 0,
      reps: 12,
      load: barras,
      customName: 'Aperturas en máquina',
    });
    expect(await records.list('u8')).toEqual([
      {
        exerciseCode: 'U_APERTURAS',
        date: MONDAY,
        loadKg: 0,
        reps: 12,
        load: barras,
        customName: 'Aperturas en máquina',
      },
    ]);
  });
});
