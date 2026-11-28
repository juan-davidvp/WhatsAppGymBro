import {
  PARAMETERS,
  type LoadUnit,
  type MovementPattern,
  type RoutineLineError,
  type RoutineLineIssue,
  type SessionTemplate,
} from '@gymbro/domain';
import { SESSION_NAMES } from './onboarding.js';

/**
 * Textos de la rutina propia que no son plantillas (plantillas de mensajes §3.3,
 * SPEC-010): el patrón de cada botón de RT-05, la unidad de cada botón de RT-10 y
 * los motivos de RT-04. Una prueba los compara con la bóveda.
 */

/** RT-05: patrón de movimiento de cada botón, en el orden de la plantilla. */
export const ROUTINE_PATTERN_BUTTONS: readonly {
  readonly label: string;
  readonly pattern: MovementPattern;
}[] = [
  { label: 'Pecho', pattern: 'PUSH_H' },
  { label: 'Hombro', pattern: 'PUSH_V' },
  { label: 'Espalda: remo', pattern: 'PULL_H' },
  { label: 'Espalda: jalón', pattern: 'PULL_V' },
  { label: 'Cuádriceps', pattern: 'SQUAT' },
  { label: 'Femoral y glúteo', pattern: 'HINGE' },
  { label: 'Una pierna', pattern: 'SINGLE_LEG' },
  { label: 'Brazos', pattern: 'ARMS' },
  { label: 'Abdomen', pattern: 'CORE' },
];

/** RT-10: unidad de cada botón; `null` es [Otra], que pide la etiqueta con RT-11. */
export const ROUTINE_UNIT_BUTTONS: readonly {
  readonly label: string;
  readonly unit: LoadUnit | null;
}[] = [
  { label: 'kg', unit: { kind: 'kg' } },
  { label: 'lb', unit: { kind: 'lb' } },
  { label: 'Barras', unit: { kind: 'custom', label: 'barras' } },
  { label: 'Placas', unit: { kind: 'custom', label: 'placas' } },
  { label: 'Otra', unit: null },
];

/** RT-09 con el plan del bot: su único botón (nota de RT-09, plantillas §3.3). */
export const ROUTINE_SWITCH_LABEL = 'Usar mi rutina';

/** Motivos de RT-04, en el orden de la bóveda. `{min}` y `{max}` salen de `LIMITS`. */
export const ROUTINE_ERROR_REASONS: Readonly<Record<RoutineLineError, string>> = {
  missing_scheme: 'falta series x repeticiones, como 4x8',
  sets_out_of_range: 'las series van de {min} a {max}',
  reps_out_of_range:
    'las repeticiones van de {min} a {max}, y la primera no puede ser mayor que la segunda',
  load_invalid: 'la carga no se entiende o pasa del máximo',
  rest_invalid: 'el descanso va de {min} a {max} segundos',
  unit_invalid: 'la unidad lleva solo letras, hasta {max}',
  name_length: 'el nombre es muy corto o muy largo',
  too_many_exercises: 'tiene más de {max} ejercicios',
  empty_day: 'no tiene ningún ejercicio',
  time_based: 'por ahora no acepto ejercicios por tiempo, como 3x45s',
  extra_text:
    'sobra texto después de las repeticiones; solo van la carga (@60 kg) y el descanso (desc 90s)',
  message_too_long: 'el mensaje es muy largo; el máximo es {max} caracteres',
};

const R = PARAMETERS.routine;

/** Límites de cada motivo: P-104, P-105, P-107, P-110, P-103 y P-112. */
const LIMITS: Partial<Record<RoutineLineError, { readonly min?: number; readonly max: number }>> = {
  sets_out_of_range: R.setsRange,
  reps_out_of_range: R.repsRange,
  rest_invalid: R.restSecondsRange,
  unit_invalid: { max: R.customUnitMaxChars },
  too_many_exercises: { max: R.exercisesPerSession.max },
  message_too_long: { max: R.messageMaxChars },
};

/** Prefijo de cada línea de `{errores}` (plantillas §3.3, nota de RT-04). */
const LINE_PREFIX = 'Línea';
const WHOLE_DAY_PREFIX = 'Todo el día';

/** RT-04 · `{errores}`: una línea por error, `Línea 3: …` o `Todo el día: …`. */
export function routineErrorLines(errors: readonly RoutineLineIssue[]): string {
  return errors
    .map(({ line, code }) => {
      const limits = LIMITS[code];
      const reason = ROUTINE_ERROR_REASONS[code]
        .replace('{min}', String(limits?.min ?? ''))
        .replace('{max}', String(limits?.max ?? ''));
      return `\n${line === 0 ? WHOLE_DAY_PREFIX : `${LINE_PREFIX} ${line}`}: ${reason}`;
    })
    .join('');
}

/** `{sesion}` en las pantallas: el nombre que le dio el usuario o el de su plantilla (§5). */
export function sessionName(session: {
  readonly template: SessionTemplate;
  readonly name?: string | null;
}): string {
  return session.name ?? SESSION_NAMES[session.template];
}

/** `{sesion}` de RT-03 y RT-06: el nombre que escribió o «tu rutina» (catálogo §5). */
export function routineSessionName(name: string | null): string {
  return name ?? SESSION_NAMES.CUSTOM;
}
