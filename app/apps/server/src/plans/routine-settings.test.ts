import { ROUTINE_SWITCH_LABEL, renderTemplate, templateById } from '@gymbro/content';
import { PARAMETERS } from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import {
  ONBOARDED_GYM_LXV,
  ONBOARDED_OWN_ROUTINE,
  runFlow,
  type FlowStep,
} from '../testing/onboarding.js';
import { sent } from '../testing/telegram.js';

/**
 * T-115 · [Rutina] en `/ajustes` (SPEC-010 HU-010-6, HU-010-7, RN-RUT-011). El reloj
 * de las pruebas es lunes 2026-10-19; todo cambio aplica desde el lunes 26.
 */

const THIS_MONDAY = '2026-10-19';
const NEXT_MONDAY = '2026-10-26';
const OPEN_ROUTINE: readonly FlowStep[] = [{ text: '/ajustes' }, 'Rutina'];

async function flowWith(onboarding: readonly FlowStep[], steps: readonly FlowStep[]) {
  const flow = await runFlow([...onboarding, ...steps]);
  const user = () => {
    const current = flow.user();
    if (!current) throw new Error('sin usuario');
    return current;
  };
  const week = (weekStart: string) => flow.weeks.find((w) => w.weekStart === weekStart);
  const names = (weekStart: string) =>
    (week(weekStart)?.days ?? []).map((d) => d.session?.name ?? null);
  const texts = () => sent(flow.calls).map((m) => m.text);
  return { ...flow, user, week, names, texts };
}

const own = (steps: readonly FlowStep[]) => flowWith(ONBOARDED_OWN_ROUTINE, steps);

describe('HU-010-6 · [Rutina] en /ajustes', () => {
  it('AJ-04 lleva [Rutina] y abre RT-09 con rutina propia', async () => {
    const flow = await own(OPEN_ROUTINE);
    expect(templateById('AJ-04').buttons).toContain('Rutina');
    expect(flow.last()?.text).toBe(renderTemplate('RT-09'));
    expect(flow.last()?.buttons.map((b) => b.text)).toEqual(templateById('RT-09').buttons);
  });

  it('RN-RUT-011 · reescribir el miércoles aplica desde el lunes siguiente; esta semana sigue igual', async () => {
    const flow = await own([
      ...OPEN_ROUTINE,
      'Reescribir un día',
      'Miércoles',
      { text: 'Piernas\nSentadilla con barra 5x5 @100 kg' },
      'Confirmar',
    ]);
    expect(flow.texts()).toContain(renderTemplate('RT-14'));
    expect(flow.last()?.text).toBe(
      renderTemplate('RT-12', {
        fecha: 'lunes 26',
        resumen: '\nlunes · Pecho y tríceps\nmiércoles · Piernas',
      }),
    );
    expect(flow.names(THIS_MONDAY)[2]).toBe('Pierna');
    expect(flow.names(NEXT_MONDAY)[2]).toBe('Piernas');
    const next = await flow.deps.routines.activeFor(flow.user().id, NEXT_MONDAY);
    expect(next).toMatchObject({ version: 2, activeFrom: NEXT_MONDAY });
    const current = await flow.deps.routines.activeFor(flow.user().id, THIS_MONDAY);
    expect(current?.version).toBe(1);
    expect(flow.user().routineEdit ?? null).toBeNull();
  });

  it('RN-RUT-004 · en /ajustes una línea mala dice su número y no cambia nada', async () => {
    const flow = await own([
      ...OPEN_ROUTINE,
      'Reescribir un día',
      'Lunes',
      { text: 'Pecho\nRemo' },
    ]);
    expect(flow.last()?.text).toContain('Línea 2: falta series x repeticiones');
    expect((await flow.deps.routines.activeFor(flow.user().id, NEXT_MONDAY))?.version).toBe(1);
  });

  it('[Cambiar días]: quitar el miércoles y sumar el viernes pide solo el viernes', async () => {
    const flow = await own([
      ...OPEN_ROUTINE,
      'Cambiar días',
      '✅ X',
      'V',
      'Listo',
      { text: 'Espalda\nRemo con mancuerna 4x10 @30 kg' },
      'Confirmar',
    ]);
    expect(flow.texts()).toContain(renderTemplate('RT-02', { dia: 'viernes' }));
    expect(flow.last()?.text).toBe(
      renderTemplate('RT-12', {
        fecha: 'lunes 26',
        resumen: '\nlunes · Pecho y tríceps\nviernes · Espalda',
      }),
    );
    expect(flow.user().profile.availableDays).toEqual(['monday', 'friday']);
    expect(flow.week(NEXT_MONDAY)?.days.map((d) => d.type)).toEqual([
      'TRAINING',
      'REST',
      'REST',
      'REST',
      'TRAINING',
      'REST',
      'REST',
    ]);
    expect(flow.names(THIS_MONDAY)[2]).toBe('Pierna');
    expect(flow.user().routineEdit ?? null).toBeNull();
  });

  it('[Cambiar días] con menos de P-074 días responde ON-11 y no cambia nada', async () => {
    const flow = await own([...OPEN_ROUTINE, 'Cambiar días', '✅ X', 'Listo']);
    const { min, max } = PARAMETERS.plan.availableDaysRange;
    expect(flow.last()?.text).toBe(renderTemplate('ON-11', { min_dias: min, max_dias: max }));
    expect(flow.user().profile.availableDays).toEqual(['monday', 'wednesday']);
  });
});

describe('HU-010-7 · cambiar de fuente del plan', () => {
  it('2: [Usar el plan del bot] pide nivel y minutos y arma el plan desde el lunes siguiente', async () => {
    const flow = await own([...OPEN_ROUTINE, 'Usar el plan del bot', 'Nunca', '45 min']);
    expect(flow.texts()).toContain(renderTemplate('ON-09'));
    expect(flow.texts()).toContain(renderTemplate('ON-15'));
    expect(flow.last()?.text).toBe(renderTemplate('RT-13', { fecha: 'lunes 26' }));
    expect(flow.user().profile).toMatchObject({
      planSource: 'generated',
      level: 'novice',
      sessionMinutes: 45,
    });
    expect(flow.week(THIS_MONDAY)?.days[0]?.session?.template).toBe('CUSTOM');
    expect(flow.week(NEXT_MONDAY)?.days.some((d) => d.session?.template === 'CUSTOM')).toBe(false);
    // La rutina queda guardada para volver a ella.
    expect(await flow.deps.routines.activeFor(flow.user().id, NEXT_MONDAY)).not.toBeNull();
  });

  it('1: con el plan del bot, [Usar mi rutina] pide cada día y aplica desde el lunes siguiente', async () => {
    const day = (name: string) => ({ text: `${name}\nPress banca 3x8 @50 kg` });
    const flow = await flowWith(ONBOARDED_GYM_LXV, [
      ...OPEN_ROUTINE,
      ROUTINE_SWITCH_LABEL,
      day('Lunes fuerte'),
      'Confirmar',
      day('Miércoles fuerte'),
      'Confirmar',
      day('Viernes fuerte'),
      'Confirmar',
    ]);
    expect(flow.texts()).toContain(renderTemplate('RT-02', { dia: 'lunes' }));
    expect(flow.user().profile.planSource).toBe('own');
    expect(flow.names(NEXT_MONDAY)).toEqual([
      'Lunes fuerte',
      null,
      'Miércoles fuerte',
      null,
      'Viernes fuerte',
      null,
      null,
    ]);
    expect(flow.week(THIS_MONDAY)?.days.some((d) => d.session?.template === 'CUSTOM')).toBe(false);
  });

  it('con el plan del bot, RT-09 solo ofrece [Usar mi rutina]', async () => {
    const flow = await flowWith(ONBOARDED_GYM_LXV, OPEN_ROUTINE);
    expect(flow.last()?.buttons.map((b) => b.text)).toEqual([ROUTINE_SWITCH_LABEL]);
  });
});
