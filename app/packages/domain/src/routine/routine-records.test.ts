import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PARAMETERS } from '../config/parameters.js';
import {
  adjustPending,
  confirmCurrent,
  loadStepFor,
  sessionExercisesFrom,
  startProgress,
} from '../training/session-progress.js';
import { detectLoadRecord, entryLoad, loggedLoad, storedLoad } from './routine-records.js';
import { sameLoadUnit, type LoadUnit } from './routine.js';

/** T-117 · la carga con su unidad en series y récords (SPEC-010, RN-RUT-013, RN-RUT-014). */

const T = PARAMETERS.training;
const R = PARAMETERS.routine;
const KG: LoadUnit = { kind: 'kg' };
const LB: LoadUnit = { kind: 'lb' };
const BARRAS: LoadUnit = { kind: 'custom', label: 'barras' };
const PLACAS: LoadUnit = { kind: 'custom', label: 'placas' };

const set = (reps: number, value: number, unit: LoadUnit) => ({ reps, load: { value, unit } });

describe('RN-RUT-013 · la carga se guarda con su unidad y nunca pasa a kg', () => {
  it('una serie sin `load` (las anteriores a T-117) se lee en kg', () => {
    expect(entryLoad({ loadKg: 60 })).toEqual({ value: 60, unit: KG });
    expect(entryLoad({ loadKg: 0, load: { value: 10, unit: BARRAS } })).toEqual({
      value: 10,
      unit: BARRAS,
    });
  });

  it('al guardar: kg va en `loadKg`; otra unidad va en `load` y `loadKg` queda en 0', () => {
    expect(storedLoad({ value: 60, unit: KG })).toEqual({ loadKg: 60 });
    expect(storedLoad({ value: 135, unit: LB })).toEqual({
      loadKg: 0,
      load: { value: 135, unit: LB },
    });
  });

  it('la tarjeta sube una posición en barras (P-114) y la serie lleva su unidad', () => {
    const [exercise] = sessionExercisesFrom([
      {
        exerciseCode: 'U_APERTURAS',
        customName: 'Aperturas',
        pattern: 'PUSH_H',
        sets: 3,
        reps: { min: 12, max: 12 },
        targetReps: 12,
        loadKg: 0,
        load: { value: 10, unit: BARRAS },
        restSeconds: 90,
      },
    ]);
    expect(exercise).toMatchObject({ loadKg: 10, loadUnit: BARRAS });
    if (!exercise) throw new Error('sin ejercicio');
    const raised = adjustPending(startProgress([exercise]), { load: 1 });
    expect(raised.pending.loadKg).toBe(10 + R.customUnitIncrement);
    const { entry } = confirmCurrent(raised);
    expect(entry && loggedLoad(entry)).toEqual({ value: 11, unit: BARRAS });
  });

  it('el paso de la tarjeta es P-115 en libras y el de su región en kg', () => {
    expect(loadStepFor('PUSH_H', LB)).toBe(R.lbStep);
    expect(loadStepFor('PUSH_H', BARRAS)).toBe(R.customUnitIncrement);
    expect(loadStepFor('PUSH_H')).toBe(T.upperBodyIncrementKg);
    expect(loadStepFor('SQUAT', KG)).toBe(T.lowerBodyIncrementKg);
  });
});

describe('RN-RUT-014 · los récords se comparan solo dentro de la misma unidad', () => {
  it('HU-010-5 · 3: 12 repeticiones con 11 barras después de 12 con 10 barras es récord', () => {
    expect(detectLoadRecord(set(12, 11, BARRAS), [set(12, 10, BARRAS)])).toEqual({
      kind: 'load',
    });
  });

  it('en una unidad libre: más repeticiones con el mismo valor sí; más valor con menos repeticiones, no', () => {
    expect(detectLoadRecord(set(13, 10, BARRAS), [set(12, 10, BARRAS)])).toEqual({
      kind: 'reps',
    });
    expect(detectLoadRecord(set(8, 11, BARRAS), [set(12, 10, BARRAS)])).toBeNull();
    expect(detectLoadRecord(set(12, 10, BARRAS), [set(12, 10, BARRAS)])).toBeNull();
  });

  it('el primer registro en una unidad nueva no se compara con la anterior', () => {
    expect(detectLoadRecord(set(12, 11, BARRAS), [set(12, 100, KG)])).toBeNull();
    expect(detectLoadRecord(set(12, 11, BARRAS), [set(12, 10, PLACAS)])).toBeNull();
  });

  it('en kg y en lb usa el 1RM estimado de RN-ENT-005', () => {
    expect(detectLoadRecord(set(6, 135, LB), [set(5, 135, LB)])).toEqual({ kind: 'e1rm' });
    expect(detectLoadRecord(set(5, 60, KG), [set(5, 60, KG)])).toBeNull();
  });

  it('SC-010-5 · fast-check: las series de otra unidad nunca cambian el resultado', () => {
    const units = fc.constantFrom<LoadUnit>(KG, LB, BARRAS, PLACAS);
    const setArb = fc.record({
      reps: fc.integer({ min: 1, max: 20 }),
      load: fc.record({ value: fc.integer({ min: 0, max: 200 }), unit: units }),
    });
    fc.assert(
      fc.property(setArb, fc.array(setArb, { maxLength: 8 }), (current, history) => {
        const same = history.filter((h) => sameLoadUnit(h.load.unit, current.load.unit));
        expect(detectLoadRecord(current, history)).toEqual(detectLoadRecord(current, same));
        // Una unidad libre nunca produce un récord de 1RM (no tiene masa).
        if (current.load.unit.kind === 'custom') {
          expect(detectLoadRecord(current, history)?.kind).not.toBe('e1rm');
        }
      }),
    );
  });
});
