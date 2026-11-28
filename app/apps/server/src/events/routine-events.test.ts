import { describe, expect, it } from 'vitest';
import type { EmittedEvent } from '../testing/in-memory.js';
import {
  ONBOARDED_GYM_LXV,
  ONBOARDED_OWN_ROUTINE,
  runFlow,
  type FlowStep,
} from '../testing/onboarding.js';
import type { EventName } from './catalog.js';
import { validateEvent } from './schema.js';

/** T-116 · eventos de la rutina propia (SPEC-010 §8.5, plan de medición §2). */

const USER_REF = '65f0a1b2c3d4e5f6a7b8c9d0';
const COMMON = { localDate: '2026-10-19', appVersion: '0.0.0', phase: 'n1_B' } as const;

/** Los eventos del recorrido que no pasan el esquema (deben ser ninguno). */
function invalid(events: readonly EmittedEvent[]): string[] {
  return events
    .filter(
      (e) =>
        !validateEvent({
          userRef: USER_REF,
          name: e.name,
          at: e.at,
          common: COMMON,
          props: e.props,
        }).ok,
    )
    .map((e) => e.name);
}

const propsOf = (events: readonly EmittedEvent[], name: EventName) =>
  events.filter((e) => e.name === name).map((e) => e.props);

/** El inicio con rutina propia, con una línea mala antes del lunes. */
const WITH_ONE_ERROR: readonly FlowStep[] = [
  ...ONBOARDED_OWN_ROUTINE.slice(0, 9),
  { text: 'Pecho\nRemo' },
  ...ONBOARDED_OWN_ROUTINE.slice(9),
];

describe('T-116 · SPEC-010 §8.5 · eventos de la rutina propia', () => {
  it('el inicio con rutina propia emite sus eventos, todos con la forma del esquema', async () => {
    const flow = await runFlow(WITH_ONE_ERROR);
    expect(propsOf(flow.events, 'plan_source_chosen')).toEqual([
      { source: 'own', origin: 'onboarding' },
    ]);
    expect(propsOf(flow.events, 'routine_parse_failed')).toEqual([
      { errors: 1, firstCode: 'missing_scheme' },
    ]);
    expect(propsOf(flow.events, 'routine_day_saved')).toEqual([
      { exercises: 2, customExercises: 1, attempts: 2 },
      { exercises: 1, customExercises: 0, attempts: 1 },
    ]);
    expect(propsOf(flow.events, 'routine_saved')).toEqual([
      { trainingDays: 2, exercises: 3, customExercises: 1, origin: 'onboarding' },
    ]);
    expect(propsOf(flow.events, 'plan_generated').map((p) => p['source'])).toEqual(['own', 'own']);
    expect(invalid(flow.events)).toEqual([]);
  });

  it('con el plan del bot, plan_source_chosen y plan_generated dicen `generated`', async () => {
    const flow = await runFlow(ONBOARDED_GYM_LXV);
    expect(propsOf(flow.events, 'plan_source_chosen')).toEqual([
      { source: 'generated', origin: 'onboarding' },
    ]);
    expect(propsOf(flow.events, 'plan_generated').map((p) => p['source'])).toEqual([
      'generated',
      'generated',
    ]);
    expect(invalid(flow.events)).toEqual([]);
  });

  it('en /ajustes, reescribir un día emite routine_saved con origen `settings`', async () => {
    const flow = await runFlow([
      ...ONBOARDED_OWN_ROUTINE,
      { text: '/ajustes' },
      'Rutina',
      'Reescribir un día',
      'Miércoles',
      { text: 'Piernas\nSentadilla con barra 5x5 @100 kg' },
      'Confirmar',
    ]);
    expect(propsOf(flow.events, 'routine_saved').at(-1)).toEqual({
      trainingDays: 2,
      exercises: 3,
      customExercises: 1,
      origin: 'settings',
    });
    expect(invalid(flow.events)).toEqual([]);
  });

  it('en /ajustes, volver al plan del bot emite plan_source_chosen con `generated`', async () => {
    const flow = await runFlow([
      ...ONBOARDED_OWN_ROUTINE,
      { text: '/ajustes' },
      'Rutina',
      'Usar el plan del bot',
      'Nunca',
      '45 min',
    ]);
    expect(propsOf(flow.events, 'plan_source_chosen').at(-1)).toEqual({
      source: 'generated',
      origin: 'settings',
    });
    expect(invalid(flow.events)).toEqual([]);
  });
});
