import { ROUTINE_LINE_ERRORS } from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import {
  ROUTINE_ERROR_REASONS,
  ROUTINE_PATTERN_BUTTONS,
  ROUTINE_SWITCH_LABEL,
  ROUTINE_UNIT_BUTTONS,
  routineErrorLines,
  templateById,
} from './index.js';
import { readTable, readVault } from './test-utils/vault.js';

/** T-113 · textos de la rutina propia (plantillas de mensajes §3.3, SPEC-010). */

const templatesMd = readVault('output/sdd/contenido/plantillas-de-mensajes.md');
const noteOf = (id: string) =>
  templatesMd.split('\n').find((line) => line.startsWith(`> - **${id}`)) ?? '';

describe('RN-RUT-004 · RT-04 dice el número de cada línea y su motivo', () => {
  it('los motivos son los de la bóveda, uno por código de error y en su orden', () => {
    const rows = readTable(templatesMd, /^#### Motivos de RT-04/);
    expect(rows.map((r) => [r['Código'], r['Motivo']])).toEqual(
      Object.entries(ROUTINE_ERROR_REASONS),
    );
    expect(Object.keys(ROUTINE_ERROR_REASONS)).toEqual([...ROUTINE_LINE_ERRORS]);
  });

  it('cada error va en su línea, con los límites de parametros y sin llaves sin llenar', () => {
    const text = routineErrorLines([
      { line: 0, code: 'too_many_exercises' },
      { line: 3, code: 'sets_out_of_range' },
    ]);
    expect(text).toBe(
      '\nTodo el día: tiene más de 12 ejercicios\nLínea 3: las series van de 1 a 10',
    );
    const all = routineErrorLines(ROUTINE_LINE_ERRORS.map((code, i) => ({ line: i + 1, code })));
    expect(all).not.toMatch(/[{}]/);
    expect(noteOf('RT-04')).toContain('`Línea {n}: {motivo}`');
    expect(noteOf('RT-04')).toContain('`Todo el día: {motivo}`');
  });
});

describe('RN-RUT-005 · RT-05 traduce cada botón a un patrón de movimiento', () => {
  it('mismos botones que la plantilla y mismos patrones que su nota', () => {
    expect(ROUTINE_PATTERN_BUTTONS.map((b) => b.label)).toEqual(templateById('RT-05').buttons);
    const note = noteOf('RT-05');
    for (const { label, pattern } of ROUTINE_PATTERN_BUTTONS) {
      expect(note, label).toContain(`${label} \`${pattern}\``);
    }
  });
});

describe('RN-RUT-013 · RT-10 pregunta la unidad de una carga escrita sin unidad', () => {
  it('mismos botones que la plantilla; Barras y Placas son unidades libres y Otra pide RT-11', () => {
    expect(ROUTINE_UNIT_BUTTONS.map((b) => b.label)).toEqual(templateById('RT-10').buttons);
    expect(ROUTINE_UNIT_BUTTONS.map((b) => b.unit)).toEqual([
      { kind: 'kg' },
      { kind: 'lb' },
      { kind: 'custom', label: 'barras' },
      { kind: 'custom', label: 'placas' },
      null,
    ]);
    expect(noteOf('RT-10')).toContain('[Otra] pide la etiqueta con RT-11');
  });
});

describe('HU-010-7 · RT-09 con el plan del bot', () => {
  it('[Usar mi rutina] es el botón que dice la nota de RT-09', () => {
    expect(noteOf('RT-09')).toContain(`solo lleva [${ROUTINE_SWITCH_LABEL}]`);
  });
});
