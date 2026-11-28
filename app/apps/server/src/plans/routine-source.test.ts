import {
  addDays,
  customExerciseCode,
  plannedLoad,
  type RoutineExercise,
  type TrainingRoutine,
} from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import { ONBOARDED_GYM_LXV, runFlow } from '../testing/onboarding.js';
import { ensureWeek, plannedWeekDays } from './weekly-plan.js';

/** T-112 · la semana sale de la rutina propia o del generador (SPEC-010 §3.2). */

const MONDAY = '2026-10-19';
const NOW = new Date('2026-10-19T15:00:00Z');
/** Las dos primeras semanas se guardan al terminar el onboarding; la tercera está libre. */
const THIRD_WEEK = addDays(MONDAY, 14);
const APERTURAS = customExerciseCode('Aperturas en máquina');

function ex(
  exerciseCode: string,
  pattern: RoutineExercise['pattern'],
  load: RoutineExercise['load'] = null,
  customName: string | null = null,
): RoutineExercise {
  return {
    exerciseCode,
    customName,
    pattern,
    sets: 4,
    reps: { min: 8, max: 10 },
    load,
    restSeconds: null,
  };
}

const ROUTINE: TrainingRoutine = {
  days: [
    {
      weekday: 'monday',
      name: 'Pecho y tríceps',
      exercises: [
        ex('BENCH_BB', 'PUSH_H', { value: 60, unit: { kind: 'kg' } }),
        ex(
          APERTURAS,
          'PUSH_H',
          { value: 10, unit: { kind: 'custom', label: 'barras' } },
          'Aperturas en máquina',
        ),
      ],
    },
    { weekday: 'tuesday', name: 'Pierna', exercises: [ex('LEG_PRESS', 'SQUAT')] },
    { weekday: 'thursday', name: null, exercises: [ex('LAT_PULLDOWN', 'PULL_V')] },
  ],
};

/** Usuario que terminó el onboarding con el plan del bot (L-X-V). */
async function onboarded() {
  const flow = await runFlow(ONBOARDED_GYM_LXV);
  const deps = { ...flow.deps, clock: () => NOW };
  const current = () => {
    const user = flow.user();
    if (!user) throw new Error('sin usuario');
    return user;
  };
  return { flow, deps, current };
}

/** El mismo usuario con su rutina guardada desde `activeFrom` y la fuente `own`. */
async function withRoutine(activeFrom: string) {
  const setup = await onboarded();
  await setup.deps.routines.save(setup.current().id, ROUTINE, activeFrom, NOW);
  await setup.deps.users.updateProfile(setup.current().id, { planSource: 'own' });
  return setup;
}

const types = (days: readonly { type: string }[]) => days.map((d) => d.type);
const ROUTINE_TYPES = ['TRAINING', 'TRAINING', 'REST', 'TRAINING', 'REST', 'REST', 'REST'];

function codes(exercises: readonly { exerciseCode: string }[] | undefined): string[] {
  return (exercises ?? []).map((e) => e.exerciseCode);
}

describe('RN-RUT-001 · el plan sale de la rutina propia o del plan generado', () => {
  it('un usuario de antes de SPEC-010 queda con el plan generado', async () => {
    const { flow, current } = await onboarded();
    expect(current().profile.planSource).toBe('generated');
    const templates = flow.weeks.flatMap((w) => w.days.map((d) => d.session?.template ?? null));
    expect(templates).not.toContain('CUSTOM');
  });

  it('con rutina propia, la semana trae sus sesiones en sus días, con su nombre', async () => {
    const { flow, deps, current } = await withRoutine(THIRD_WEEK);
    const week = await ensureWeek(current(), THIRD_WEEK, deps);
    expect(types(week?.days ?? [])).toEqual(ROUTINE_TYPES);
    expect(week?.days.map((d) => d.session?.name ?? null)).toEqual([
      'Pecho y tríceps',
      'Pierna',
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(week?.days[0]?.session).toMatchObject({ template: 'CUSTOM' });
    expect(codes(week?.days[0]?.session?.versions.GYM.exercises)).toEqual(['BENCH_BB', APERTURAS]);
    expect(flow.events.filter((e) => e.name === 'plan_generated')).toHaveLength(3);
  });

  it('la semana ya guardada conserva lo que tenía al cambiar de fuente', async () => {
    const { flow, deps, current } = await withRoutine(MONDAY);
    const week = await ensureWeek(current(), MONDAY, deps);
    expect(week).toBe(flow.weeks[0]);
    expect(week?.days.some((d) => d.session?.template === 'CUSTOM')).toBe(false);
  });

  it('una rutina que aplica desde un lunes posterior no cambia las semanas anteriores', async () => {
    const later = addDays(THIRD_WEEK, 7);
    const { deps, current } = await withRoutine(later);
    const before = await ensureWeek(current(), THIRD_WEEK, deps);
    const after = await ensureWeek(current(), later, deps);
    expect(before?.days.some((d) => d.session?.template === 'CUSTOM')).toBe(false);
    expect(types(after?.days ?? [])).toEqual(ROUTINE_TYPES);
  });

  it('con la fuente `generated`, la rutina guardada se conserva pero no se usa', async () => {
    const { deps, current } = await withRoutine(THIRD_WEEK);
    await deps.users.updateProfile(current().id, { planSource: 'generated' });
    const week = await ensureWeek(current(), THIRD_WEEK, deps);
    expect(week?.days.some((d) => d.session?.template === 'CUSTOM')).toBe(false);
    expect(await deps.routines.activeFor(current().id, THIRD_WEEK)).not.toBeNull();
  });

  it('una semana sin guardar se lee de la rutina, sin guardarla', async () => {
    const { deps, current } = await withRoutine(THIRD_WEEK);
    expect(types(await plannedWeekDays(current(), THIRD_WEEK, deps))).toEqual(ROUTINE_TYPES);
    expect(await deps.plans.week(current().id, THIRD_WEEK)).toBeNull();
  });
});

describe('RN-RUT-003 · armar el plan no modifica la rutina guardada', () => {
  it('después de armar varias semanas, la rutina sigue igual y en su primera versión', async () => {
    const { deps, current } = await withRoutine(THIRD_WEEK);
    await deps.setEntries.record({
      userId: current().id,
      sessionId: 's1',
      exerciseCode: 'BENCH_BB',
      setIndex: 0,
      reps: 10,
      loadKg: 62.5,
      edited: false,
      confirmedAt: NOW,
    });
    for (const week of [THIRD_WEEK, addDays(THIRD_WEEK, 7), addDays(THIRD_WEEK, 14)]) {
      await ensureWeek(current(), week, deps);
    }
    const stored = await deps.routines.activeFor(current().id, addDays(THIRD_WEEK, 14));
    expect(stored).toMatchObject({ version: 1, activeFrom: THIRD_WEEK, replacedAt: null });
    expect(stored?.routine).toEqual(ROUTINE);
  });

  it('las estrategias ante un estancamiento (RN-ENT-003) no cambian la rutina propia', async () => {
    const { deps, current } = await withRoutine(THIRD_WEEK);
    await deps.adjustments.save(current().id, {
      exerciseCode: 'BENCH_BB',
      strategy: 'variant',
      fromWeek: THIRD_WEEK,
      replacementCode: 'DB_BENCH',
    });
    const week = await ensureWeek(current(), THIRD_WEEK, deps);
    expect(codes(week?.days[0]?.session?.versions.GYM.exercises)).toEqual(['BENCH_BB', APERTURAS]);
  });
});

describe('RN-RUT-013 · el historial en kg no se aplica a una carga en otra unidad', () => {
  it('la última carga en kg se precarga en kg; las barras quedan como las escribió', async () => {
    const { deps, current } = await withRoutine(THIRD_WEEK);
    const set = { userId: current().id, sessionId: 's1', setIndex: 0, reps: 10, edited: false };
    // Hasta T-117 la tarjeta registra la carga en kg: una serie en barras queda con 0.
    await deps.setEntries.record({
      ...set,
      exerciseCode: 'BENCH_BB',
      loadKg: 62.5,
      confirmedAt: NOW,
    });
    await deps.setEntries.record({ ...set, exerciseCode: APERTURAS, loadKg: 0, confirmedAt: NOW });
    const week = await ensureWeek(current(), THIRD_WEEK, deps);
    const [bench, aperturas] = week?.days[0]?.session?.versions.GYM.exercises ?? [];
    expect(bench && plannedLoad(bench)).toEqual({ value: 62.5, unit: { kind: 'kg' } });
    expect(aperturas && plannedLoad(aperturas)).toEqual({
      value: 10,
      unit: { kind: 'custom', label: 'barras' },
    });
  });
});

describe('RN-RUT-012 · la rutina entra en /exportar y en el borrado total', () => {
  it('exportar trae la rutina interpretada; borrar la elimina', async () => {
    const { deps, current } = await withRoutine(THIRD_WEEK);
    const userId = current().id;
    const exported = await deps.exporter.collect(userId);
    expect(exported['training_routines']).toEqual([
      expect.objectContaining({ version: 1, activeFrom: THIRD_WEEK, days: ROUTINE.days }),
    ]);
    await deps.eraser.eraseUser(userId);
    expect(await deps.routines.activeFor(userId, THIRD_WEEK)).toBeNull();
  });
});
