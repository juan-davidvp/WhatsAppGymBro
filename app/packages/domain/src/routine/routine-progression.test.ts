import { describe, expect, it } from 'vitest';
import { PARAMETERS } from '../config/parameters.js';
import { replaceCurrentExercise, startProgress } from '../training/session-progress.js';
import { suggestRoutineLoad } from './routine-plan.js';
import { customExerciseCode, isCustomExerciseCode, type Load, type LoadUnit } from './routine.js';

/** T-114 · carga sugerida de la rutina propia (RN-RUT-007) y ejercicios propios. */

const T = PARAMETERS.training;
const R = PARAMETERS.routine;
const KG: LoadUnit = { kind: 'kg' };
const LB: LoadUnit = { kind: 'lb' };
const BARRAS: LoadUnit = { kind: 'custom', label: 'barras' };

/** Las últimas P-019 sesiones con todas sus series en `reps`. */
const sessionsAt = (reps: number, count: number = T.sessionsAtTopToProgress) =>
  Array.from({ length: count }, () => [{ reps }, { reps }, { reps }]);

function suggest(
  current: Load,
  reps: number,
  options: { max?: number; pattern?: 'PUSH_H' | 'SQUAT'; sessions?: number } = {},
) {
  return suggestRoutineLoad({
    recentSessions: sessionsAt(reps, options.sessions),
    repRange: { min: 8, max: options.max ?? 10 },
    pattern: options.pattern ?? 'PUSH_H',
    current,
  });
}

describe('RN-RUT-007 · carga sugerida con su propio rango y en su unidad', () => {
  it('en kg sube P-020 en el tren superior y P-021 en el inferior al llegar al tope', () => {
    expect(suggest({ value: 60, unit: KG }, 10)).toEqual({
      load: { value: 60 + T.upperBodyIncrementKg, unit: KG },
      increased: true,
    });
    expect(suggest({ value: 100, unit: KG }, 10, { pattern: 'SQUAT' }).load).toEqual({
      value: 100 + T.lowerBodyIncrementKg,
      unit: KG,
    });
  });

  it('usa el rango del usuario: 10 repeticiones son el tope de 8-10, no de 8-12', () => {
    expect(suggest({ value: 60, unit: KG }, 10, { max: 12 })).toEqual({
      load: { value: 60, unit: KG },
      increased: false,
    });
  });

  it('en libras sube P-113 y nunca pasa a kg', () => {
    expect(suggest({ value: 135, unit: LB }, 10).load).toEqual({
      value: 135 + R.lbIncrements.upperBody,
      unit: LB,
    });
    expect(suggest({ value: 135, unit: LB }, 10, { pattern: 'SQUAT' }).load).toEqual({
      value: 135 + R.lbIncrements.lowerBody,
      unit: LB,
    });
  });

  it('HU-010-5 · 2: en barras sube una posición (P-114), de 10 a 11', () => {
    expect(suggest({ value: 10, unit: BARRAS }, 10)).toEqual({
      load: { value: 10 + R.customUnitIncrement, unit: BARRAS },
      increased: true,
    });
    expect(R.customUnitIncrement).toBe(1);
  });

  it('sin llegar al tope, o con menos de P-019 sesiones, se queda igual', () => {
    expect(suggest({ value: 60, unit: KG }, 9).increased).toBe(false);
    const fewer = suggest({ value: 60, unit: KG }, 10, { sessions: T.sessionsAtTopToProgress - 1 });
    expect(fewer).toEqual({ load: { value: 60, unit: KG }, increased: false });
  });

  it('un ejercicio sin carga (peso corporal) no sube', () => {
    expect(suggest({ value: 0, unit: KG }, 10)).toEqual({
      load: { value: 0, unit: KG },
      increased: false,
    });
  });
});

describe('RN-RUT-005 · ejercicios propios', () => {
  it('un código propio se distingue de los del catálogo', () => {
    expect(isCustomExerciseCode(customExerciseCode('Aperturas en máquina'))).toBe(true);
    expect(isCustomExerciseCode('BENCH_BB')).toBe(false);
  });

  it('al cambiar el ejercicio en curso por dolor (RN-SEG-006), el nombre propio no pasa al reemplazo', () => {
    const progress = startProgress([
      {
        exerciseCode: customExerciseCode('Aperturas en máquina'),
        customName: 'Aperturas en máquina',
        pattern: 'PUSH_H',
        sets: 3,
        targetReps: 12,
        loadKg: 0,
      },
    ]);
    const replaced = replaceCurrentExercise(progress, 'PUSHUP', 0);
    expect(replaced.exercises[0]).toEqual({
      exerciseCode: 'PUSHUP',
      pattern: 'PUSH_H',
      sets: 3,
      targetReps: 12,
      loadKg: 0,
    });
  });
});
