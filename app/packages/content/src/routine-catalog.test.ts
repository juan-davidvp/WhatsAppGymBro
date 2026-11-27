import { PARAMETERS, normalizeForMatching, parseRoutineDay } from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import { EXERCISE_ALIASES, EXERCISES, ROUTINE_CATALOG } from './index.js';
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
