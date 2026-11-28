import { detectPersonalRecord } from '../training/training.js';
import { sameLoadUnit, type Load, type LoadUnit } from './routine.js';

/**
 * Carga con su unidad en las series y los récords (SPEC-010, T-117). Una serie guarda
 * `loadKg` solo en kg; en otra unidad guarda `load` y deja `loadKg` en 0, así nada que
 * calcule en kg (1RM, progreso, metas) mezcla libras o barras (RN-RUT-013).
 */

const KG: LoadUnit = { kind: 'kg' };

export type LoadRecordKind = 'e1rm' | 'reps' | 'load';

/** RN-RUT-013: carga de una serie guardada; una sin `load` (anterior a T-117) es kg. */
export function entryLoad(set: { readonly loadKg: number; readonly load?: Load }): Load {
  return set.load ?? { value: set.loadKg, unit: KG };
}

/** RN-RUT-013: cómo se guarda una carga: en kg, `loadKg`; en otra unidad, `load`. */
export function storedLoad(load: Load): { readonly loadKg: number; readonly load?: Load } {
  return load.unit.kind === 'kg' ? { loadKg: load.value } : { loadKg: 0, load };
}

/** Carga de una serie de la tarjeta: su valor en la unidad del ejercicio (kg si no la trae). */
export function loggedLoad(entry: { readonly loadKg: number; readonly loadUnit?: LoadUnit }): Load {
  return { value: entry.loadKg, unit: entry.loadUnit ?? KG };
}

/**
 * RN-RUT-014: récord comparado solo con las series de la misma unidad. En kg y en lb,
 * como RN-ENT-005 (1RM estimado, o más repeticiones con la misma carga). En una unidad
 * libre, que no tiene masa: sube el valor con al menos las mismas repeticiones que una
 * serie anterior, o suben las repeticiones con el mismo valor, sin que otra serie lo
 * iguale o lo supere en las dos cosas.
 */
export function detectLoadRecord(
  set: { readonly reps: number; readonly load: Load },
  history: readonly { readonly reps: number; readonly load: Load }[],
): { readonly kind: LoadRecordKind } | null {
  const same = history.filter((h) => sameLoadUnit(h.load.unit, set.load.unit));
  if (set.load.unit.kind !== 'custom') {
    return detectPersonalRecord(
      { reps: set.reps, loadKg: set.load.value },
      same.map((h) => ({ reps: h.reps, loadKg: h.load.value })),
    );
  }
  const value = set.load.value;
  if (same.some((h) => h.load.value >= value && h.reps >= set.reps)) return null;
  if (same.some((h) => value > h.load.value && set.reps >= h.reps)) return { kind: 'load' };
  if (same.some((h) => value === h.load.value && set.reps > h.reps)) return { kind: 'reps' };
  return null;
}
