import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PARAMETERS } from '../config/parameters.js';
import {
  rescheduleSession,
  restSecondsFor,
  WEEK_DAYS,
  type CatalogExercise,
  type ExpressException,
  type PlannedDay,
  type WeeklyPlan,
} from '../plan/plan.js';
import { addDays, type Weekday } from '../time/zoned.js';
import type { MovementPattern } from '../training/training.js';
import { planFromRoutine, plannedLoad, type RoutinePlanInputs } from './routine-plan.js';
import {
  customExerciseCode,
  type LoadUnit,
  type RoutineDay,
  type RoutineExercise,
  type TrainingRoutine,
} from './routine.js';

/** T-111 · plan de la semana desde la rutina propia (SPEC-010 §8.2). */

const P = PARAMETERS.plan;
const R = PARAMETERS.routine;
const MONDAY = '2026-11-30';

const KG: LoadUnit = { kind: 'kg' };
const LB: LoadUnit = { kind: 'lb' };
const BARRAS: LoadUnit = { kind: 'custom', label: 'barras' };

/** Catálogo de prueba con la forma del de la bóveda (§1 y §3). */
const CATALOG: CatalogExercise[] = [
  { code: 'LEG_PRESS', pattern: 'SQUAT', variants: ['GYM'], level: 'novice', equipment: 'Máquina' },
  {
    code: 'SQ_GOBLET',
    pattern: 'SQUAT',
    variants: ['GYM', 'HOME'],
    level: 'novice',
    equipment: 'Mancuerna, kettlebell o mochila',
  },
  {
    code: 'SQ_BW',
    pattern: 'SQUAT',
    variants: ['HOME', 'EXPRESS'],
    level: 'novice',
    equipment: 'Ninguno',
  },
  {
    code: 'BENCH_BB',
    pattern: 'PUSH_H',
    variants: ['GYM'],
    level: 'intermediate',
    equipment: 'Barra, banco',
  },
  {
    code: 'PUSHUP',
    pattern: 'PUSH_H',
    variants: ['HOME', 'EXPRESS'],
    level: 'novice',
    equipment: 'Ninguno',
  },
  {
    code: 'ROW_DB',
    pattern: 'PULL_H',
    variants: ['GYM', 'HOME'],
    level: 'novice',
    equipment: 'Mancuerna, banco',
  },
  {
    code: 'ROW_INVERTED',
    pattern: 'PULL_H',
    variants: ['HOME', 'EXPRESS'],
    level: 'novice',
    equipment: 'Mesa estable',
  },
  {
    code: 'LAT_PULLDOWN',
    pattern: 'PULL_V',
    variants: ['GYM'],
    level: 'novice',
    equipment: 'Polea',
  },
  {
    code: 'PULLUP',
    pattern: 'PULL_V',
    variants: ['GYM', 'HOME'],
    level: 'intermediate',
    equipment: 'Barra',
  },
  {
    code: 'CURL_DB',
    pattern: 'ARMS',
    variants: ['GYM', 'HOME'],
    level: 'novice',
    equipment: 'Mancuernas',
  },
  { code: 'TRI_CABLE', pattern: 'ARMS', variants: ['GYM'], level: 'novice', equipment: 'Polea' },
  {
    code: 'DIPS_CHAIR',
    pattern: 'ARMS',
    variants: ['HOME'],
    level: 'novice',
    equipment: 'Silla firme',
  },
];

const EXPRESS_EXCEPTIONS: ExpressException[] = [
  { pattern: 'PULL_V', compensatedBy: 'PULL_H' },
  { pattern: 'ARMS', compensatedBy: null },
];

const PATTERNS: readonly MovementPattern[] = [
  'SQUAT',
  'HINGE',
  'PUSH_H',
  'PUSH_V',
  'PULL_H',
  'PULL_V',
  'SINGLE_LEG',
  'CORE',
  'ARMS',
];

function ex(
  exerciseCode: string,
  pattern: MovementPattern,
  sets: number,
  reps: [number, number],
  extra: Partial<Pick<RoutineExercise, 'customName' | 'load' | 'restSeconds'>> = {},
): RoutineExercise {
  return {
    exerciseCode,
    customName: null,
    pattern,
    sets,
    reps: { min: reps[0], max: reps[1] },
    load: null,
    restSeconds: null,
    ...extra,
  };
}

const APERTURAS = customExerciseCode('Aperturas en máquina');

/** La rutina del fundador (pecho, pierna, descanso, espalda y bíceps, pecho, pierna). */
const ROUTINE: TrainingRoutine = {
  days: [
    {
      weekday: 'monday',
      name: 'Pecho y tríceps',
      exercises: [
        ex('BENCH_BB', 'PUSH_H', 4, [8, 10], { load: { value: 60, unit: KG } }),
        ex(APERTURAS, 'PUSH_H', 3, [12, 12], {
          customName: 'Aperturas en máquina',
          load: { value: 10, unit: BARRAS },
        }),
        ex('TRI_CABLE', 'ARMS', 3, [10, 12], { restSeconds: 60 }),
      ],
    },
    {
      weekday: 'tuesday',
      name: 'Pierna',
      exercises: [ex('LEG_PRESS', 'SQUAT', 4, [10, 10], { load: { value: 135, unit: LB } })],
    },
    {
      weekday: 'thursday',
      name: 'Espalda y bíceps',
      exercises: [
        ex('LAT_PULLDOWN', 'PULL_V', 4, [8, 12]),
        ex('ROW_DB', 'PULL_H', 3, [10, 10], { load: { value: 55, unit: LB } }),
        ex('CURL_DB', 'ARMS', 3, [12, 12]),
      ],
    },
    {
      weekday: 'friday',
      name: null,
      exercises: [ex('BENCH_BB', 'PUSH_H', 4, [6, 8], { load: { value: 70, unit: KG } })],
    },
    {
      weekday: 'saturday',
      name: 'Pierna',
      exercises: [ex('SQ_GOBLET', 'SQUAT', 3, [12, 15])],
    },
  ],
};

function inputs(overrides: Partial<RoutinePlanInputs> = {}): RoutinePlanInputs {
  return {
    routine: ROUTINE,
    weekStart: MONDAY,
    goal: 'gain_muscle',
    suggestedLoads: {},
    catalog: CATALOG,
    expressExceptions: EXPRESS_EXCEPTIONS,
    homeEquipment: ['Mancuernas'],
    ...overrides,
  };
}

function dayOf(plan: WeeklyPlan, weekday: Weekday): PlannedDay {
  const day = plan.days[WEEK_DAYS.indexOf(weekday)];
  if (!day) throw new Error(`sin día ${weekday}`);
  return day;
}

function sessionOf(plan: WeeklyPlan, weekday: Weekday) {
  const session = dayOf(plan, weekday).session;
  if (!session) throw new Error(`sin sesión el ${weekday}`);
  return session;
}

const codes = (exercises: readonly { exerciseCode: string }[]) =>
  exercises.map((e) => e.exerciseCode);

// ── RN-RUT-002 ─────────────────────────────────────────────────────────────────

describe('RN-RUT-002 · la rutina asigna una sesión a cada día de entreno', () => {
  it('los días de la rutina son de entreno y los demás de descanso, de lunes a domingo', () => {
    const plan = planFromRoutine(inputs());
    expect(plan.weekStart).toBe(MONDAY);
    expect(plan.days.map((d) => d.date)).toEqual(WEEK_DAYS.map((_, i) => addDays(MONDAY, i)));
    expect(plan.days.map((d) => d.type)).toEqual([
      'TRAINING',
      'TRAINING',
      'REST',
      'TRAINING',
      'TRAINING',
      'TRAINING',
      'REST',
    ]);
    expect(plan.days.filter((d) => d.type === 'REST').every((d) => d.session === null)).toBe(true);
  });

  it('cada sesión es CUSTOM y lleva el nombre que escribió, o null si no escribió uno', () => {
    const plan = planFromRoutine(inputs());
    expect(sessionOf(plan, 'monday')).toMatchObject({
      template: 'CUSTOM',
      name: 'Pecho y tríceps',
    });
    expect(sessionOf(plan, 'friday')).toMatchObject({ template: 'CUSTOM', name: null });
  });

  it('una sesión movida a un día de descanso conserva su nombre y sus ejercicios', () => {
    const plan = planFromRoutine(inputs());
    const moved = rescheduleSession(plan, MONDAY, addDays(MONDAY, 2), 'intermediate');
    expect(sessionOf(moved, 'wednesday')).toEqual(sessionOf(plan, 'monday'));
    expect(dayOf(moved, 'monday')).toMatchObject({ type: 'REST', session: null });
  });
});

// ── RN-RUT-006 ─────────────────────────────────────────────────────────────────

describe('RN-RUT-006 · la versión A es tu rutina; B y C salen del catálogo', () => {
  it('HU-010-4 · 1: gym trae tus ejercicios en su orden, con tus series y repeticiones', () => {
    const gym = sessionOf(planFromRoutine(inputs()), 'monday').versions.GYM;
    expect(gym.variant).toBe('GYM');
    expect(
      gym.exercises.map((e) => [e.exerciseCode, e.pattern, e.sets, e.reps, e.targetReps]),
    ).toEqual([
      ['BENCH_BB', 'PUSH_H', 4, { min: 8, max: 10 }, 8],
      [APERTURAS, 'PUSH_H', 3, { min: 12, max: 12 }, 12],
      ['TRI_CABLE', 'ARMS', 3, { min: 10, max: 12 }, 10],
    ]);
    expect(gym.estimatedMinutes).toBeGreaterThan(0);
  });

  it('el descanso es el que escribiste o, si no, el de P-078 para tu objetivo y el patrón', () => {
    const gym = (goal: RoutinePlanInputs['goal']) =>
      sessionOf(planFromRoutine(inputs({ goal })), 'monday').versions.GYM.exercises;
    expect(gym('gain_muscle').map((e) => e.restSeconds)).toEqual([
      restSecondsFor('gain_muscle', 'PUSH_H', 'GYM'),
      restSecondsFor('gain_muscle', 'PUSH_H', 'GYM'),
      60,
    ]);
    expect(gym('gain_strength')[0]?.restSeconds).toBe(P.restSecondsByGoal.strengthCompound);
  });

  it('el ejercicio propio lleva su nombre; los del catálogo no', () => {
    const gym = sessionOf(planFromRoutine(inputs()), 'monday').versions.GYM.exercises;
    expect(gym.map((e) => e.customName ?? null)).toEqual([null, 'Aperturas en máquina', null]);
  });

  it('HU-010-4 · 2: casa usa tu equipo, por patrón, sin repetir ejercicios', () => {
    const plan = planFromRoutine(inputs());
    const home = sessionOf(plan, 'monday').versions.HOME;
    expect(home.variant).toBe('HOME');
    // PUSH_H (press y aperturas) → flexiones una vez, con las series del primero; ARMS → curl.
    expect(home.exercises.map((e) => [e.exerciseCode, e.sets])).toEqual([
      ['PUSHUP', 4],
      ['CURL_DB', 3],
    ]);
    expect(home.exercises.every((e) => e.reps === P.repRangesByGoal.home.reps)).toBe(true);
    // Sin barra ni banda, el jalón se compensa con remo (RN-PLAN-010).
    expect(codes(sessionOf(plan, 'thursday').versions.HOME.exercises)).toEqual([
      'ROW_DB',
      'CURL_DB',
    ]);
  });

  it('casa no filtra por nivel: con barra, el jalón se hace con dominadas', () => {
    const plan = planFromRoutine(inputs({ homeEquipment: ['Barra'] }));
    expect(codes(sessionOf(plan, 'thursday').versions.HOME.exercises)[0]).toBe('PULLUP');
  });

  it('exprés es el circuito de P-079 con tus patrones y las excepciones del catálogo', () => {
    const plan = planFromRoutine(inputs());
    const monday = sessionOf(plan, 'monday').versions.EXPRESS;
    const thursday = sessionOf(plan, 'thursday').versions.EXPRESS;
    expect(codes(monday.exercises)).toEqual(['PUSHUP']); // ARMS se omite
    expect(codes(thursday.exercises)).toEqual(['ROW_INVERTED']); // PULL_V → PULL_H, sin repetir
    for (const version of [monday, thursday]) {
      expect(version.variant).toBe('EXPRESS');
      expect(version.estimatedMinutes).toBeLessThanOrEqual(P.expressMinutes);
      expect(version.exercises.every((e) => e.restSeconds === P.expressCircuit.restSeconds)).toBe(
        true,
      );
    }
  });

  it('un día solo de brazos no tiene versión exprés (queda vacía)', () => {
    const routine: TrainingRoutine = {
      days: [
        { weekday: 'monday', name: 'Brazos', exercises: [ex('CURL_DB', 'ARMS', 3, [10, 12])] },
        { weekday: 'wednesday', name: null, exercises: [ex('BENCH_BB', 'PUSH_H', 3, [8, 8])] },
      ],
    };
    const express = sessionOf(planFromRoutine(inputs({ routine })), 'monday').versions.EXPRESS;
    expect(express).toEqual({ variant: 'EXPRESS', exercises: [], estimatedMinutes: 0 });
  });
});

// ── RN-RUT-013 ─────────────────────────────────────────────────────────────────

describe('RN-RUT-013 · la carga del plan conserva su unidad y nunca pasa a kg', () => {
  const gym = (plan: WeeklyPlan, weekday: Weekday) =>
    sessionOf(plan, weekday).versions.GYM.exercises;

  it('kg, lb y barras quedan con su unidad; loadKg solo lleva valor en kg', () => {
    const plan = planFromRoutine(inputs());
    const [bench, aperturas] = gym(plan, 'monday');
    const [legPress] = gym(plan, 'tuesday');
    expect([bench?.load, bench?.loadKg]).toEqual([{ value: 60, unit: KG }, 60]);
    expect([aperturas?.load, aperturas?.loadKg]).toEqual([{ value: 10, unit: BARRAS }, 0]);
    expect([legPress?.load, legPress?.loadKg]).toEqual([{ value: 135, unit: LB }, 0]);
  });

  it('un ejercicio sin carga queda en 0 kg (peso corporal)', () => {
    const [, , triceps] = gym(planFromRoutine(inputs()), 'monday');
    expect([triceps?.load, triceps?.loadKg]).toEqual([{ value: 0, unit: KG }, 0]);
  });

  it('la carga sugerida reemplaza la escrita y conserva su unidad (de 10 a 11 barras)', () => {
    const plan = planFromRoutine(inputs({ suggestedLoads: { BENCH_BB: 62.5, [APERTURAS]: 11 } }));
    const [bench, aperturas] = gym(plan, 'monday');
    expect(bench?.load).toEqual({ value: 62.5, unit: KG });
    expect(aperturas?.load).toEqual({ value: 11, unit: BARRAS });
    expect(gym(plan, 'friday')[0]?.load).toEqual({ value: 62.5, unit: KG });
  });

  it('en casa, un ejercicio de tu rutina usa su unidad; los demás, kg', () => {
    const home = sessionOf(planFromRoutine(inputs()), 'thursday').versions.HOME.exercises;
    expect(home.map((e) => plannedLoad(e))).toEqual([
      { value: 55, unit: LB },
      { value: 0, unit: KG },
    ]);
  });

  it('plannedLoad lee `load` y, si no está (plan generado), `loadKg` en kg', () => {
    const [bench, aperturas] = gym(planFromRoutine(inputs()), 'monday');
    expect(bench && plannedLoad(bench)).toEqual({ value: 60, unit: KG });
    expect(aperturas && plannedLoad(aperturas)).toEqual({ value: 10, unit: BARRAS });
    const generated = {
      exerciseCode: 'SQ_BB',
      pattern: 'SQUAT' as const,
      sets: 3,
      reps: { min: 6, max: 8 },
      targetReps: 6,
      loadKg: 80,
      restSeconds: 180,
    };
    expect(plannedLoad(generated)).toEqual({ value: 80, unit: KG });
  });
});

// ── RN-RUT-009 y RN-RUT-010 ────────────────────────────────────────────────────

describe('RN-RUT-009 · la rutina propia no pasa a intensidad baja', () => {
  it('el plan sale con intensidad normal y sin rotación', () => {
    expect(planFromRoutine(inputs())).toMatchObject({ intensity: 'normal', nextRotationStart: 0 });
  });
});

describe('RN-RUT-010 · el plan exige una rutina válida', () => {
  const day = (weekday: Weekday): RoutineDay => ({
    weekday,
    name: null,
    exercises: [ex('BENCH_BB', 'PUSH_H', 3, [8, 8])],
  });

  it('sin el descanso mínimo de P-017 no hay plan', () => {
    const routine = { days: WEEK_DAYS.map(day) };
    expect(() => planFromRoutine(inputs({ routine }))).toThrow(/too_few_rest_days/);
  });

  it('con un día repetido no hay plan', () => {
    const routine = { days: [day('monday'), day('monday'), day('friday')] };
    expect(() => planFromRoutine(inputs({ routine }))).toThrow(/duplicate_day/);
  });

  it('la semana empieza en lunes (P-070)', () => {
    expect(() => planFromRoutine(inputs({ weekStart: addDays(MONDAY, 1) }))).toThrow(/P-070/);
  });
});

// ── RN-RUT-003 · SC-010-3 ──────────────────────────────────────────────────────

const unitArb: fc.Arbitrary<LoadUnit> = fc.constantFrom<LoadUnit>(KG, LB, BARRAS, {
  kind: 'custom',
  label: 'placas',
});

const exerciseArb: fc.Arbitrary<RoutineExercise> = fc
  .record({
    source: fc.oneof(
      fc.constantFrom(...CATALOG.filter((e) => e.variants.includes('GYM'))).map((e) => ({
        code: e.code,
        name: null,
        pattern: e.pattern,
      })),
      fc
        .record({
          name: fc.constantFrom('Aperturas en máquina', 'Hip thrust', 'Face pull'),
          pattern: fc.constantFrom(...PATTERNS),
        })
        .map(({ name, pattern }) => ({ code: customExerciseCode(name), name, pattern })),
    ),
    sets: fc.integer(R.setsRange),
    min: fc.integer(R.repsRange),
    spread: fc.integer({ min: 0, max: 10 }),
    load: fc.option(
      fc.record({ value: fc.integer({ min: 0, max: R.maxLoad.kg }), unit: unitArb }),
      { nil: null },
    ),
    rest: fc.option(fc.integer(R.restSecondsRange), { nil: null }),
  })
  .map(({ source, sets, min, spread, load, rest }) => ({
    exerciseCode: source.code,
    customName: source.name,
    pattern: source.pattern,
    sets,
    reps: { min, max: Math.min(min + spread, R.repsRange.max) },
    load,
    restSeconds: rest,
  }));

const routineArb: fc.Arbitrary<TrainingRoutine> = fc
  .subarray([...WEEK_DAYS], {
    minLength: P.availableDaysRange.min,
    maxLength: Math.min(P.availableDaysRange.max, WEEK_DAYS.length - P.minRestDaysPerWeek),
  })
  .chain((weekdays) =>
    fc.tuple(
      ...weekdays.map((weekday) =>
        fc.record({
          weekday: fc.constant(weekday),
          name: fc.option(fc.constantFrom('Pecho', 'Pierna', 'Espalda'), { nil: null }),
          exercises: fc.array(exerciseArb, { minLength: 1, maxLength: R.exercisesPerSession.max }),
        }),
      ),
    ),
  )
  .map((days) => ({ days }));

const firstLoad = (routine: TrainingRoutine, code: string) =>
  routine.days.flatMap((d) => d.exercises).find((e) => e.exerciseCode === code && e.load)?.load ??
  null;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

describe('RN-RUT-003 · el plan nunca modifica la rutina guardada (SC-010-3)', () => {
  it('fast-check: la rutina queda igual y la versión gym la refleja tal cual', () => {
    fc.assert(
      fc.property(
        routineArb,
        fc.dictionary(
          fc.constantFrom(...CATALOG.map((e) => e.code)),
          fc.integer({ min: 0, max: 200 }),
        ),
        (routine, suggestedLoads) => {
          const before = JSON.stringify(routine);
          const plan = planFromRoutine(inputs({ routine: deepFreeze(routine), suggestedLoads }));
          expect(JSON.stringify(routine)).toBe(before);
          for (const day of routine.days) {
            const session = sessionOf(plan, day.weekday);
            expect(session.name).toBe(day.name);
            const gym = session.versions.GYM.exercises;
            expect(
              gym.map((e) => [e.exerciseCode, e.pattern, e.sets, e.reps, e.customName ?? null]),
            ).toEqual(
              day.exercises.map((e) => [e.exerciseCode, e.pattern, e.sets, e.reps, e.customName]),
            );
            // RN-RUT-013 · SC-010-5: la unidad del plan es la que escribió ahí o, si no la
            // escribió ahí, la primera que escribió para ese ejercicio; sin ninguna, kg.
            expect(gym.map((e) => plannedLoad(e).unit)).toEqual(
              day.exercises.map((e) => (e.load ?? firstLoad(routine, e.exerciseCode))?.unit ?? KG),
            );
            expect(gym.every((e) => plannedLoad(e).unit.kind === 'kg' || e.loadKg === 0)).toBe(
              true,
            );
          }
        },
      ),
    );
  });

  it('fast-check: es una función pura (mismas entradas, mismo plan)', () => {
    fc.assert(
      fc.property(routineArb, (routine) => {
        expect(planFromRoutine(inputs({ routine }))).toEqual(planFromRoutine(inputs({ routine })));
      }),
      { numRuns: 50 },
    );
  });
});
