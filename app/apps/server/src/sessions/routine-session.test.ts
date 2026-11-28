import { renderTemplate } from '@gymbro/content';
import { PARAMETERS, addDays, customExerciseCode, plannedLoad, type Load } from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import { ensureWeek } from '../plans/weekly-plan.js';
import { exportFiles } from '../privacy/export-files.js';
import { logbookScreen } from '../progress/logbook.js';
import { ONBOARDED_OWN_ROUTINE, runFlow, type FlowStep } from '../testing/onboarding.js';
import { sent } from '../testing/telegram.js';
import { plateauPrompt } from './plateau.js';

/**
 * T-114 · la sesión de la rutina propia (SPEC-010 HU-010-4 y HU-010-5). El reloj de
 * las pruebas es lunes 2026-10-19, 10:00 en Bogotá; el lunes toca "Pecho y tríceps".
 */

const MONDAY = '2026-10-19';
const NOW = new Date('2026-10-19T15:00:00Z');
const APERTURAS = customExerciseCode('Aperturas en máquina');
const BARRAS = { kind: 'custom', label: 'barras' } as const;
const BARRAS_10: Load = { value: 10, unit: BARRAS };

async function ownRoutine(steps: readonly FlowStep[] = []) {
  const flow = await runFlow([...ONBOARDED_OWN_ROUTINE, { text: '🏋️ Hoy' }, ...steps]);
  const user = () => {
    const current = flow.user();
    if (!current) throw new Error('sin usuario');
    return current;
  };
  const session = () => flow.workouts.at(-1);
  const deps = { ...flow.deps, clock: () => NOW };
  /** Series de sesiones anteriores de ese ejercicio, antes del lunes de prueba. */
  const seedHistory = async (
    code: string,
    sessions: readonly { reps: number; loadKg: number; load?: Load }[],
  ) => {
    for (const [i, set] of sessions.entries()) {
      await flow.deps.setEntries.record({
        userId: user().id,
        sessionId: `old${String(i)}`.padEnd(24, '0'),
        exerciseCode: code,
        setIndex: 0,
        reps: set.reps,
        loadKg: set.loadKg,
        ...(set.load ? { load: set.load } : {}),
        edited: false,
        confirmedAt: new Date(Date.UTC(2026, 9, 1 + i)),
      });
    }
  };
  const texts = () => sent(flow.calls).map((m) => m.text);
  const toast = () =>
    flow.calls.filter((c) => c.method === 'answerCallbackQuery').at(-1)?.payload['text'];
  /** Las 4 series del press de banca; la tarjeta queda en las aperturas. */
  const toAperturas = async () => {
    for (let i = 0; i < 4; i++) await flow.act('✅ Hecha');
  };
  return { ...flow, user, session, deps, seedHistory, texts, toast, toAperturas };
}

describe('HU-010-4 · RN-RUT-002 · hacer la sesión de mi rutina', () => {
  it('1: Hoy nombra tu sesión y la tarjeta trae tus ejercicios, en su orden y con tus series', async () => {
    const flow = await ownRoutine();
    expect(flow.last()?.text).toContain('Pecho y tríceps');
    await flow.act('Gym');
    const exercises = flow.session()?.progress.exercises ?? [];
    expect(exercises.map((e) => [e.exerciseCode, e.sets, e.targetReps])).toEqual([
      ['BENCH_BB', 4, 8],
      [APERTURAS, 3, 12],
    ]);
    expect(flow.last()?.text).toContain('Press de banca con barra');
    for (let i = 0; i < 4; i++) await flow.act('✅ Hecha');
    expect(flow.last()?.text).toContain('Aperturas en máquina');
    expect(flow.session()?.name).toBe('Pecho y tríceps');
  });

  it('SC-010-4 · RN-ENT-001: confirmar una serie de tu rutina cuesta 1 toque', async () => {
    const flow = await ownRoutine(['Gym', '✅ Hecha']);
    expect(flow.session()?.progress.logged).toHaveLength(1);
    expect(flow.setEntries).toHaveLength(1);
    expect(flow.setEntries[0]).toMatchObject({ exerciseCode: 'BENCH_BB', reps: 8, loadKg: 60 });
  });

  it('2: en casa recibe la versión equivalente del catálogo', async () => {
    const flow = await ownRoutine(['Casa']);
    expect(flow.session()?.variant).toBe('HOME');
    expect(flow.session()?.progress.exercises.map((e) => e.exerciseCode)).toEqual(['PUSHUP']);
  });
});

describe('RN-RUT-007 · HU-010-5 · la carga sugerida usa tu propio rango y no cambia tu rutina', () => {
  it('con P-019 sesiones en el tope de 8-10, la semana siguiente precarga +P-020 kg', async () => {
    const flow = await ownRoutine();
    // 10 repeticiones son el tope de 8-10 (tu rango), no del rango del plan generado.
    await flow.seedHistory(
      'BENCH_BB',
      Array.from({ length: PARAMETERS.training.sessionsAtTopToProgress }, () => ({
        reps: 10,
        loadKg: 60,
      })),
    );
    const week = await ensureWeek(flow.user(), addDays(MONDAY, 14), flow.deps);
    const bench = week?.days[0]?.session?.versions.GYM.exercises[0];
    expect(bench && plannedLoad(bench)).toEqual({
      value: 60 + PARAMETERS.training.upperBodyIncrementKg,
      unit: { kind: 'kg' },
    });
    const stored = await flow.deps.routines.activeFor(flow.user().id, addDays(MONDAY, 14));
    expect(stored?.routine.days[0]?.exercises[0]?.load).toEqual({
      value: 60,
      unit: { kind: 'kg' },
    });
    expect(flow.events.map((e) => e.name)).toContain('progression_suggested');
  });
});

describe('RN-RUT-008 · con rutina propia, el estancamiento solo se avisa', () => {
  async function stalled() {
    const flow = await ownRoutine(['Gym']);
    await flow.seedHistory(
      'BENCH_BB',
      Array.from({ length: PARAMETERS.training.plateauSessions + 1 }, () => ({
        reps: 8,
        loadKg: 200,
      })),
    );
    await flow.act('La hice tal cual');
    return flow;
  }

  it('al terminar llega RT-08, sin botones, en lugar de ES-01', async () => {
    const flow = await stalled();
    expect(flow.last()?.text).toBe(
      renderTemplate('RT-08', {
        ejercicio: 'Press de banca con barra',
        sesiones: PARAMETERS.training.plateauSessions,
      }),
    );
    expect(flow.last()?.buttons).toEqual([]);
    expect(flow.events.map((e) => e.name)).toContain('plateau_detected');
  });

  it('una sola vez por ejercicio, y la rutina de la semana siguiente no cambia', async () => {
    const flow = await stalled();
    const id = flow.session()?.id ?? '';
    expect(await plateauPrompt(id, flow.user(), flow.deps)).toEqual([]);
    expect(flow.adjustments.map((a) => [a.exerciseCode, a.strategy])).toEqual([
      ['BENCH_BB', 'notice'],
    ]);
    const week = await ensureWeek(flow.user(), addDays(MONDAY, 14), flow.deps);
    expect(week?.days[0]?.session?.versions.GYM.exercises.map((e) => e.exerciseCode)).toEqual([
      'BENCH_BB',
      APERTURAS,
    ]);
  });
});

describe('RN-RUT-012 · ningún evento lleva el nombre de un ejercicio propio', () => {
  it('un récord en un ejercicio propio se emite como CUSTOM', async () => {
    const flow = await ownRoutine(['Gym']);
    // 12 repeticiones con las mismas 10 barras de antes: récord por repeticiones.
    await flow.seedHistory(APERTURAS, [{ reps: 11, loadKg: 0, load: BARRAS_10 }]);
    for (let i = 0; i < 5; i++) await flow.act('✅ Hecha');
    const pr = flow.events.find((e) => e.name === 'pr_detected');
    expect(pr?.props).toEqual({ exerciseCode: 'CUSTOM', kind: 'reps' });
    expect(JSON.stringify(flow.events)).not.toContain('APERTURAS');
  });
});

describe('RN-RUT-010 · con rutina propia, mover la sesión no usa las reglas de nivel', () => {
  it('"Hoy no puedo" → mover ofrece los días de descanso que respetan P-017', async () => {
    const flow = await ownRoutine(['Hoy no puedo', 'Mover a otro día']);
    expect(flow.last()?.text).toBe(renderTemplate('HN-03'));
    expect(flow.last()?.buttons.length).toBeGreaterThan(0);
  });
});

describe('RN-RUT-013 · la tarjeta muestra y guarda la carga con su unidad', () => {
  it('las aperturas van en barras, con [−barras] [+barras] de a una posición', async () => {
    const flow = await ownRoutine(['Gym']);
    await flow.toAperturas();
    expect(flow.last()?.text).toContain('10 barras');
    const labels = flow.last()?.buttons.map((b) => b.text) ?? [];
    expect(labels).toContain('−barras');
    expect(labels).toContain('+barras');
    await flow.act('+barras');
    expect(flow.last()?.text).toContain('11 barras');
    await flow.act('✅ Hecha');
    expect(flow.setEntries.at(-1)).toMatchObject({
      exerciseCode: APERTURAS,
      loadKg: 0,
      load: { value: 11, unit: BARRAS },
    });
  });

  it('el press de banca sigue en kg, sin `load`', async () => {
    const flow = await ownRoutine(['Gym', '✅ Hecha']);
    expect(flow.setEntries[0]).toMatchObject({ exerciseCode: 'BENCH_BB', loadKg: 60 });
    expect(flow.setEntries[0]).not.toHaveProperty('load');
  });

  it('series.csv de /exportar lleva la carga y su unidad', async () => {
    const flow = await ownRoutine(['Gym']);
    await flow.toAperturas();
    await flow.act('✅ Hecha');
    const files = exportFiles(await flow.deps.exporter.collect(flow.user().id), NOW);
    const series = new TextDecoder().decode(files.find((f) => f.name === 'series.csv')?.content);
    expect(series).toContain('carga,unidad');
    expect(series).toContain(`${APERTURAS},1,12,10,barras,false`);
    expect(series).toContain('BENCH_BB,1,8,60,kg,false');
  });
});

describe('RN-RUT-014 · HU-010-5 · 3: los récords se comparan en la misma unidad', () => {
  it('12 con 11 barras después de 12 con 10 barras es récord; la bitácora lo muestra con su nombre', async () => {
    const flow = await ownRoutine(['Gym']);
    await flow.seedHistory(APERTURAS, [{ reps: 12, loadKg: 0, load: BARRAS_10 }]);
    await flow.toAperturas();
    await flow.act('+barras');
    await flow.act('✅ Hecha');
    expect(flow.toast()).toBe(
      renderTemplate('PR-01', { ejercicio: 'Aperturas en máquina', carga: '11 barras', reps: 12 }),
    );
    expect(flow.records.at(-1)).toMatchObject({
      type: 'load',
      load: { value: 11, unit: BARRAS },
      customName: 'Aperturas en máquina',
    });
    expect(flow.events.find((e) => e.name === 'pr_detected')?.props).toEqual({
      exerciseCode: 'CUSTOM',
      kind: 'load',
    });
    const [logbook] = await logbookScreen(flow.user(), flow.deps);
    expect(logbook?.text).toContain('Aperturas en máquina');
    expect(logbook?.text).toContain('11 barras');
  });

  it('una serie anterior en kg no cuenta para un récord en barras', async () => {
    const flow = await ownRoutine(['Gym']);
    await flow.seedHistory(APERTURAS, [{ reps: 11, loadKg: 0 }]);
    await flow.toAperturas();
    await flow.act('✅ Hecha');
    expect(flow.records).toEqual([]);
  });
});

describe('RN-RUT-007 · HU-010-5 · 2: en barras la carga sugerida sube una posición', () => {
  it('con P-019 sesiones en el tope de su rango, la semana siguiente precarga 11 barras', async () => {
    const flow = await ownRoutine();
    await flow.seedHistory(
      APERTURAS,
      Array.from({ length: PARAMETERS.training.sessionsAtTopToProgress }, () => ({
        reps: 12,
        loadKg: 0,
        load: BARRAS_10,
      })),
    );
    const week = await ensureWeek(flow.user(), addDays(MONDAY, 14), flow.deps);
    const aperturas = week?.days[0]?.session?.versions.GYM.exercises[1];
    expect(aperturas && plannedLoad(aperturas)).toEqual({
      value: 10 + PARAMETERS.routine.customUnitIncrement,
      unit: BARRAS,
    });
  });
});
