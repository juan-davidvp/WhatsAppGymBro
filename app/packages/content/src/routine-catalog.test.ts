import {
  PARAMETERS,
  customExerciseCode,
  normalizeForMatching,
  parseRoutineDay,
  planFromRoutine,
  type MovementPattern,
  type RoutineExercise,
  type TrainingRoutine,
} from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import { EXERCISE_ALIASES, EXERCISES, EXPRESS_EXCEPTIONS, ROUTINE_CATALOG } from './index.js';
import { readTable, readVault } from './test-utils/vault.js';

/** T-110 · alias del catálogo para la rutina propia (SPEC-010, catálogo §7). */

const catalogMd = readVault('output/sdd/contenido/catalogo-de-ejercicios-base.md');

describe('T-003 · los alias coinciden con el catálogo de la bóveda (§7)', () => {
  it('mismos códigos y alias, en el mismo orden', () => {
    const rows = readTable(catalogMd, /^## 7\. Alias/);
    expect(Object.entries(EXERCISE_ALIASES).map(([code, aliases]) => [code, [...aliases]])).toEqual(
      rows.map((r) => [r['Código'], (r['Alias'] ?? '').split(' · ')]),
    );
  });
});

describe('RN-RUT-005 · alias del catálogo', () => {
  it('cada alias pertenece a un ejercicio del catálogo', () => {
    const codes = new Set(EXERCISES.map((e) => e.code));
    expect(Object.keys(EXERCISE_ALIASES).filter((code) => !codes.has(code))).toEqual([]);
  });

  it('ningún nombre ni alias normalizado se repite, ni dentro de un ejercicio ni entre ejercicios', () => {
    const keys = ROUTINE_CATALOG.flatMap((e) =>
      [e.name, ...e.aliases].map((text) => normalizeForMatching(text)),
    );
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });

  it('cada alias y cada nombre se reconocen como su ejercicio', () => {
    for (const entry of ROUTINE_CATALOG) {
      // Un nombre del catálogo más largo que P-109 no se escribe completo; lo cubren sus alias.
      const names = [entry.name, ...entry.aliases].filter(
        (text) => [...text].length <= PARAMETERS.routine.exerciseNameChars.max,
      );
      for (const text of names) {
        const result = parseRoutineDay(`${text} 3x10`, 'monday', ROUTINE_CATALOG);
        const code = result.ok ? result.draft.exercises[0]?.exerciseCode : result.errors;
        expect(code, text).toBe(entry.code);
      }
    }
  });
});

describe('RN-RUT-006 · con el catálogo real, cada día de la rutina tiene versiones de casa y exprés', () => {
  const exercise = (pattern: MovementPattern): RoutineExercise => ({
    exerciseCode: customExerciseCode('Mi ejercicio'),
    customName: 'Mi ejercicio',
    pattern,
    sets: 3,
    reps: { min: 10, max: 12 },
    load: null,
    restSeconds: null,
  });

  it('cada patrón tiene un ejercicio de casa, aun sin equipo; exprés solo falta donde el catálogo lo omite', () => {
    for (const pattern of new Set(EXERCISES.map((e) => e.pattern))) {
      const routine: TrainingRoutine = {
        days: [
          { weekday: 'monday', name: null, exercises: [exercise(pattern)] },
          { weekday: 'thursday', name: null, exercises: [exercise('PUSH_H')] },
        ],
      };
      const plan = planFromRoutine({
        routine,
        weekStart: '2026-11-30',
        goal: 'gain_muscle',
        suggestedLoads: {},
        catalog: EXERCISES,
        expressExceptions: EXPRESS_EXCEPTIONS,
        homeEquipment: [],
      });
      const versions = plan.days[0]?.session?.versions;
      const omitted = EXPRESS_EXCEPTIONS.some(
        (x) => x.pattern === pattern && x.compensatedBy === null,
      );
      expect(versions?.HOME.exercises.length, pattern).toBe(1);
      expect(versions?.EXPRESS.exercises.length, pattern).toBe(omitted ? 0 : 1);
    }
  });
});
