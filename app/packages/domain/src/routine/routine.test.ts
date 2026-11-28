import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PARAMETERS } from '../config/parameters.js';
import type { Weekday } from '../time/zoned.js';
import {
  customExerciseCode,
  formatRoutineLine,
  parseLoadUnit,
  parseRoutineDay,
  pendingPatterns,
  pendingUnits,
  resolveRoutineDay,
  validateRoutine,
  withPattern,
  withUnit,
  type RoutineCatalogEntry,
  type RoutineDay,
  type RoutineDayDraft,
  type RoutineDayParse,
} from './routine.js';

/** T-110 · rutina propia: analizador, unidades de carga y validación (SPEC-010). */

const R = PARAMETERS.routine;

const CATALOG: readonly RoutineCatalogEntry[] = [
  {
    code: 'BENCH_BB',
    name: 'Press de banca con barra',
    pattern: 'PUSH_H',
    aliases: ['press de banca', 'press banca'],
  },
  { code: 'LAT_PULLDOWN', name: 'Jalón al pecho', pattern: 'PULL_V', aliases: ['jalón'] },
  { code: 'SQ_GOBLET', name: 'Sentadilla *goblet*', pattern: 'SQUAT', aliases: [] },
];

const parse = (text: string, weekday: Weekday = 'monday') =>
  parseRoutineDay(text, weekday, CATALOG);

function draftOf(result: RoutineDayParse): RoutineDayDraft {
  if (!result.ok) throw new Error(`no se interpretó: ${JSON.stringify(result.errors)}`);
  return result.draft;
}

const errorsOf = (result: RoutineDayParse) => (result.ok ? [] : result.errors);

describe('HU-010-2 · escribir la rutina de un día', () => {
  it('escenario 1 · nombre de la sesión y un ejercicio del catálogo con series, rango y carga', () => {
    const draft = draftOf(parse('Pecho y tríceps\nPress banca 4x8-10 @60 kg'));
    expect(draft).toEqual({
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
      ],
    });
  });

  it('escenario 2 · una línea sin series ni repeticiones dice su número y no se guarda nada', () => {
    const result = parse('Pecho\nPress banca 4x8\nAperturas\nFondos 3x12');
    expect(result).toEqual({ ok: false, errors: [{ line: 3, code: 'missing_scheme' }] });
  });

  it('escenario 3 · un ejercicio fuera del catálogo queda propio y espera su patrón', () => {
    const draft = draftOf(parse('Aperturas en máquina 3x12 @10 barras'));
    expect(draft.exercises[0]).toMatchObject({
      exerciseCode: customExerciseCode('Aperturas en máquina'),
      customName: 'Aperturas en máquina',
      pattern: null,
    });
    expect(pendingPatterns(draft)).toEqual([0]);
    expect(resolveRoutineDay(draft)).toBeNull();
    const resolved = resolveRoutineDay(withPattern(draft, 0, 'PUSH_H'));
    expect(resolved?.exercises[0]?.pattern).toBe('PUSH_H');
  });

  it('escenario 4 · una máquina con barras numeradas guarda la carga en barras, sin convertirla', () => {
    const draft = draftOf(parse('Jalón 3x12 @10 barras'));
    expect(draft.exercises[0]?.load).toEqual({
      value: 10,
      unit: { kind: 'custom', label: 'barras' },
    });
  });

  it('escenario 5 · una carga en libras queda en libras', () => {
    const draft = draftOf(parse('Press banca 4x8 @135 lb'));
    expect(draft.exercises[0]?.load).toEqual({ value: 135, unit: { kind: 'lb' } });
  });

  it('escenario 6 · una carga sin unidad queda pendiente hasta que el usuario la elige', () => {
    const draft = draftOf(parse('Press banca 4x8 @60'));
    expect(draft.exercises[0]?.load).toEqual({ value: 60, unit: null });
    expect(pendingUnits(draft)).toEqual([0]);
    expect(resolveRoutineDay(draft)).toBeNull();
    const chosen = withUnit(draft, 0, { kind: 'kg' });
    expect(chosen && resolveRoutineDay(chosen)?.exercises[0]?.load).toEqual({
      value: 60,
      unit: { kind: 'kg' },
    });
  });
});

describe('RN-RUT-004 · analizador determinista con errores por línea', () => {
  it('acepta mayúsculas, tildes, espacios de más, × y la raya como separadores', () => {
    const draft = draftOf(parse('  PRESS   BÁNCA  4 × 8–10  '));
    expect(draft.exercises[0]).toMatchObject({
      exerciseCode: 'BENCH_BB',
      sets: 4,
      reps: { min: 8, max: 10 },
    });
  });

  it('el descanso se escribe en segundos o en minutos', () => {
    const draft = draftOf(parse('Jalón 3x10 desc 90s\nPress banca 3x8 @60 kg descanso 2min'));
    expect(draft.exercises.map((e) => e.restSeconds)).toEqual([90, 120]);
  });

  it('sin nombre de sesión, la sesión queda sin nombre', () => {
    expect(draftOf(parse('Jalón 3x10')).name).toBeNull();
  });

  it.each([
    ['Jalón 0x10', 'sets_out_of_range'],
    [`Jalón ${R.setsRange.max + 1}x10`, 'sets_out_of_range'],
    ['Jalón 3x0', 'reps_out_of_range'],
    [`Jalón 3x${R.repsRange.max + 1}`, 'reps_out_of_range'],
    ['Jalón 3x12-8', 'reps_out_of_range'],
    ['Jalón 3x10 @0 kg', 'load_invalid'],
    [`Jalón 3x10 @${R.maxLoad.kg + 1} kg`, 'load_invalid'],
    ['Jalón 3x10 @ kg', 'load_invalid'],
    ['Jalón 3x10 @10 kg2', 'unit_invalid'],
    [`Jalón 3x10 @10 ${'b'.repeat(R.customUnitMaxChars + 1)}`, 'unit_invalid'],
    [`Jalón 3x10 desc ${R.restSecondsRange.min - 1}s`, 'rest_invalid'],
    ['Jalón 3x10 desc 20min', 'rest_invalid'],
    ['Jalón 3x10 desc', 'rest_invalid'],
    ['J 3x10', 'name_length'],
    [`${'a'.repeat(R.exerciseNameChars.max + 1)} 3x10`, 'name_length'],
    ['Plancha 3x45s', 'time_based'],
    ['Press banca 4x8 al fallo', 'extra_text'],
  ])('«%s» falla con %s en la línea 1', (line, code) => {
    expect(errorsOf(parse(line))).toEqual([{ line: 1, code }]);
  });

  it('un nombre de sesión más largo de P-108 falla en su línea', () => {
    const name = 'x'.repeat(R.sessionNameMaxChars + 1);
    expect(errorsOf(parse(`${name}\nJalón 3x10`))).toEqual([{ line: 1, code: 'name_length' }]);
  });

  it(`más de ${R.exercisesPerSession.max} ejercicios falla en el primero que sobra`, () => {
    const lines = Array.from({ length: R.exercisesPerSession.max + 1 }, () => 'Jalón 3x10');
    expect(errorsOf(parse(lines.join('\n')))).toEqual([
      { line: R.exercisesPerSession.max + 1, code: 'too_many_exercises' },
    ]);
  });

  it('un día sin ejercicios, o un mensaje demasiado largo, falla como un todo (línea 0)', () => {
    expect(errorsOf(parse('Pecho'))).toEqual([{ line: 0, code: 'empty_day' }]);
    expect(errorsOf(parse('   '))).toEqual([{ line: 0, code: 'empty_day' }]);
    const long = `Jalón 3x10\n${'a'.repeat(R.messageMaxChars)}`;
    expect(errorsOf(parse(long))).toEqual([{ line: 0, code: 'message_too_long' }]);
  });

  it('cada línea con error se informa con su número, contando las líneas vacías', () => {
    expect(errorsOf(parse('Pecho\n\nJalón 0x10\nPress banca 4x8\nFondos'))).toEqual([
      { line: 3, code: 'sets_out_of_range' },
      { line: 5, code: 'missing_scheme' },
    ]);
  });
});

describe('RN-RUT-005 · reconocimiento de ejercicios', () => {
  it('reconoce el nombre del catálogo y sus alias, sin importar tildes ni asteriscos', () => {
    const draft = draftOf(
      parse('Press de banca con barra 3x8\nJALON 3x10\nSentadilla goblet 3x12'),
    );
    expect(draft.exercises.map((e) => e.exerciseCode)).toEqual([
      'BENCH_BB',
      'LAT_PULLDOWN',
      'SQ_GOBLET',
    ]);
    expect(pendingPatterns(draft)).toEqual([]);
  });

  it('el código de un ejercicio propio es estable aunque cambien mayúsculas, tildes o espacios', () => {
    expect(customExerciseCode('Aperturas en máquina')).toBe(
      customExerciseCode('  APERTURAS  en MAQUINA '),
    );
    expect(customExerciseCode('Aperturas en máquina')).toMatch(/^U_[A-Z0-9_]+$/);
    expect(customExerciseCode('Aperturas en máquina')).not.toBe(
      customExerciseCode('Curl martillo'),
    );
  });

  it('el nombre propio se guarda como lo escribió, sin espacios de más', () => {
    const draft = draftOf(parse('  Curl   martillo 3x12'));
    expect(draft.exercises[0]?.customName).toBe('Curl martillo');
  });
});

describe('RN-RUT-013 · unidades de carga', () => {
  it('los gramos se convierten a kg; libras y unidades libres no se convierten', () => {
    expect(parseLoadUnit('gramos')).toEqual({ unit: { kind: 'kg' }, scale: 0.001 });
    expect(draftOf(parse('Jalón 3x10 @500 g')).exercises[0]?.load).toEqual({
      value: 0.5,
      unit: { kind: 'kg' },
    });
    expect(parseLoadUnit('Libras')).toEqual({ unit: { kind: 'lb' }, scale: 1 });
    expect(parseLoadUnit('KILOS')).toEqual({ unit: { kind: 'kg' }, scale: 1 });
    expect(parseLoadUnit('Placas')).toEqual({
      unit: { kind: 'custom', label: 'placas' },
      scale: 1,
    });
  });

  it('una etiqueta con números, vacía o demasiado larga no es una unidad', () => {
    expect(parseLoadUnit('kg2')).toBeNull();
    expect(parseLoadUnit('b'.repeat(R.customUnitMaxChars + 1))).toBeNull();
    expect(parseLoadUnit('')).toBeNull();
  });

  it('la coma decimal vale igual que el punto', () => {
    expect(draftOf(parse('Jalón 3x10 @62,5 kg')).exercises[0]?.load?.value).toBe(62.5);
  });

  it('al elegir la unidad de una carga pendiente se revisa el tope de esa unidad (P-106)', () => {
    const draft = draftOf(parse(`Jalón 3x10 @${R.maxLoad.custom + 1}`));
    expect(withUnit(draft, 0, { kind: 'custom', label: 'barras' })).toBeNull();
    expect(withUnit(draft, 0, { kind: 'kg' })).not.toBeNull();
  });
});

const day = (weekday: Weekday, codes: readonly string[] = ['BENCH_BB']): RoutineDay => ({
  weekday,
  name: null,
  exercises: codes.map((exerciseCode) => ({
    exerciseCode,
    customName: exerciseCode.startsWith('U_') ? exerciseCode : null,
    pattern: 'PUSH_H',
    sets: 3,
    reps: { min: 8, max: 10 },
    load: null,
    restSeconds: null,
  })),
});

describe('RN-RUT-010 · la rutina deja días de descanso', () => {
  const week: readonly Weekday[] = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ];

  it(`con ${PARAMETERS.plan.availableDaysRange.max} días o menos queda al menos P-017 de descanso`, () => {
    const days = week.slice(0, PARAMETERS.plan.availableDaysRange.max).map((d) => day(d));
    expect(validateRoutine({ days })).toEqual([]);
  });

  it('los 7 días no dejan descanso y salen del rango de P-074', () => {
    expect(validateRoutine({ days: week.map((d) => day(d)) })).toEqual([
      'days_out_of_range',
      'too_few_rest_days',
    ]);
  });

  it('un solo día está por debajo de P-074, y un día repetido no vale', () => {
    expect(validateRoutine({ days: [day('monday')] })).toEqual(['days_out_of_range']);
    expect(validateRoutine({ days: [day('monday'), day('monday')] })).toEqual(['duplicate_day']);
  });

  it(`RN-RUT-005 · más de ${R.customExercisesMax} ejercicios propios distintos no vale`, () => {
    const codes = Array.from({ length: R.customExercisesMax + 1 }, (_, i) => `U_E${i}`);
    const half = Math.ceil(codes.length / 2);
    const days = [day('monday', codes.slice(0, half)), day('thursday', codes.slice(half))];
    expect(validateRoutine({ days })).toEqual(['too_many_custom_exercises']);
  });
});

describe('SC-010-2 · una línea válida se interpreta igual al escribirla en su forma canónica', () => {
  const RESERVED = new Set(['desc', 'descanso']);
  const word = fc.stringMatching(/^[a-zñáéíóú]{2,9}$/);
  const name = fc
    .array(word, { minLength: 1, maxLength: 3 })
    .map((words) => words.join(' '))
    .filter((text) => text.length <= R.exerciseNameChars.max);
  const load = fc.oneof(
    fc
      .integer({ min: 1, max: R.maxLoad.kg * 2 })
      .map((half) => ({ value: half / 2, unit: { kind: 'kg' as const } })),
    fc
      .integer({ min: 1, max: R.maxLoad.lb })
      .map((value) => ({ value, unit: { kind: 'lb' as const } })),
    fc
      .tuple(
        fc.integer({ min: 1, max: R.maxLoad.custom }),
        fc.stringMatching(new RegExp(`^[a-z]{3,${R.customUnitMaxChars}}$`)),
      )
      .filter(([, label]) => !RESERVED.has(label) && parseLoadUnit(label)?.unit.kind === 'custom')
      .map(([value, label]) => ({ value, unit: { kind: 'custom' as const, label } })),
  );
  const exercise = fc.record({
    name,
    sets: fc.integer(R.setsRange),
    min: fc.integer(R.repsRange),
    span: fc.integer({ min: 0, max: R.repsRange.max }),
    load: fc.option(load, { nil: null }),
    rest: fc.option(fc.integer(R.restSecondsRange), { nil: null }),
  });

  it('formatRoutineLine → parseRoutineDay devuelve el mismo ejercicio', () => {
    fc.assert(
      fc.property(exercise, ({ name: text, sets, min, span, load: value, rest }) => {
        const original = {
          exerciseCode: customExerciseCode(text),
          customName: text,
          pattern: null,
          sets,
          reps: { min, max: Math.min(min + span, R.repsRange.max) },
          load: value,
          restSeconds: rest,
        };
        const line = formatRoutineLine(original, text);
        const parsed = draftOf(parseRoutineDay(line, 'friday', []));
        expect(parsed.exercises).toEqual([original]);
      }),
    );
  });
});
