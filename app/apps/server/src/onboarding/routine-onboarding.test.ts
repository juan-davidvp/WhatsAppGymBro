import { renderTemplate, templateById } from '@gymbro/content';
import { customExerciseCode } from '@gymbro/domain';
import { describe, expect, it } from 'vitest';
import { ONBOARDED_GYM_LXV, runFlow, type FlowStep } from '../testing/onboarding.js';
import { sent } from '../testing/telegram.js';

/**
 * T-113 · inicio con la rutina propia (SPEC-010 §7.1, HU-010-1 a HU-010-3). El reloj
 * de las pruebas es lunes 2026-10-19, 10:00 en Bogotá.
 */

const MONDAY_TEXT =
  'Pecho y tríceps\nPress banca 4x8-10 @60 kg\nAperturas en máquina 3x12 @10 barras';
const WEDNESDAY_TEXT = 'Pierna\nPrensa 4x10 @135 lb';
const APERTURAS = customExerciseCode('Aperturas en máquina');

/** Hasta el primer día de la rutina: autoriza, gana músculo, rutina propia, L-X, mañana, gym. */
const UNTIL_ROUTINE: readonly FlowStep[] = [
  'Acepto',
  'Sí',
  'Ganar músculo',
  'Tengo mi rutina',
  'L',
  'X',
  'Listo',
  'Mañana',
  'Gym',
];

/** Los dos días de la rutina, con el patrón del ejercicio propio. */
const ROUTINE_DAYS: readonly FlowStep[] = [
  { text: MONDAY_TEXT },
  'Pecho',
  'Confirmar',
  { text: WEDNESDAY_TEXT },
  'Confirmar',
];

/** Después de la rutina: tamizajes negativos, sin peso, intensidad normal, silencio por defecto. */
const AFTER_ROUTINE: readonly FlowStep[] = [
  'Todo NO',
  'No',
  'No',
  'No',
  'No',
  'No',
  'Prefiero no decirlo',
  'Normal',
  'Me sirve',
];

const texts = (flow: Awaited<ReturnType<typeof runFlow>>) => sent(flow.calls).map((m) => m.text);

describe('RN-RUT-001 · HU-010-1 · elegir la fuente del plan en el inicio', () => {
  it('RT-01 llega después del objetivo y ofrece primero la rutina propia', async () => {
    const flow = await runFlow(['Acepto', 'Sí', 'Ganar músculo']);
    expect(flow.last()?.text).toBe(renderTemplate('RT-01'));
    expect(flow.last()?.buttons.map((b) => b.text)).toEqual(['Tengo mi rutina', 'Ármame un plan']);
  });

  it('1: con [Tengo mi rutina] no pregunta nivel ni minutos y pide la rutina del lunes', async () => {
    const flow = await runFlow(UNTIL_ROUTINE);
    expect(flow.user()?.profile.planSource).toBe('own');
    expect(texts(flow)).not.toContain(renderTemplate('ON-09'));
    expect(texts(flow)).not.toContain(renderTemplate('ON-15'));
    expect(flow.last()?.text).toBe(renderTemplate('RT-02', { dia: 'lunes' }));
  });

  it('2: con [Ármame un plan] el inicio sigue como en SPEC-001', async () => {
    const flow = await runFlow(ONBOARDED_GYM_LXV);
    expect(flow.user()?.profile.planSource).toBe('generated');
    expect(texts(flow)).toContain(renderTemplate('ON-09'));
    expect(flow.weeks[0]?.days.some((d) => d.session?.template === 'CUSTOM')).toBe(false);
  });
});

describe('HU-010-2 · escribir la rutina de cada día', () => {
  it('1: interpreta la sesión y sus ejercicios, y los muestra para confirmar (HU-010-3 · 1)', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, { text: MONDAY_TEXT }, 'Pecho']);
    const review = flow.last();
    expect(review?.text).toContain('Lunes · Pecho y tríceps:');
    expect(review?.text).toContain('Press de banca con barra 4x8-10 @60 kg');
    expect(review?.text).toContain('Aperturas en máquina 3x12 @10 barras');
    expect(review?.buttons.map((b) => b.text)).toEqual(templateById('RT-03').buttons);
  });

  it('2: una línea sin series dice su número y su motivo, y no guarda nada del día', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, { text: 'Pecho\nPress banca 4x8\nRemo' }]);
    expect(flow.last()?.text).toContain('Línea 3: falta series x repeticiones');
    expect(flow.user()?.onboarding.routineDraft?.pending ?? null).toBeNull();
  });

  it('3: un ejercicio fuera del catálogo se pregunta con RT-05 y queda con el patrón elegido', async () => {
    const asked = await runFlow([...UNTIL_ROUTINE, { text: MONDAY_TEXT }]);
    expect(asked.last()?.text).toBe(renderTemplate('RT-05', { ejercicio: 'Aperturas en máquina' }));
    const flow = await runFlow([...UNTIL_ROUTINE, { text: MONDAY_TEXT }, 'Pecho']);
    const exercise = flow.user()?.onboarding.routineDraft?.pending?.exercises[1];
    expect(exercise).toMatchObject({ exerciseCode: APERTURAS, pattern: 'PUSH_H' });
  });

  it('6: una carga sin unidad se pregunta con RT-10; [Otra] pide la etiqueta con RT-11', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, { text: 'Pierna\nPrensa 4x10 @12' }]);
    expect(flow.last()?.text).toBe(
      renderTemplate('RT-10', { ejercicio: 'Prensa de piernas', valor: '12' }),
    );
    await flow.act('Otra');
    expect(flow.last()?.text).toBe(renderTemplate('RT-11'));
    await flow.act({ text: 'pines' });
    expect(flow.user()?.onboarding.routineDraft?.pending?.exercises[0]?.load).toEqual({
      value: 12,
      unit: { kind: 'custom', label: 'pines' },
    });
    expect(flow.last()?.text).toContain('Prensa de piernas 4x10 @12 pines');
  });
});

describe('HU-010-3 · revisar y confirmar la rutina', () => {
  it('[Reescribir] vuelve a pedir el mismo día', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, { text: MONDAY_TEXT }, 'Pecho', 'Reescribir']);
    expect(flow.last()?.text).toBe(renderTemplate('RT-02', { dia: 'lunes' }));
  });

  it('al confirmar un día pide el siguiente marcado', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, { text: MONDAY_TEXT }, 'Pecho', 'Confirmar']);
    expect(flow.last()?.text).toBe(renderTemplate('RT-02', { dia: 'miércoles' }));
  });

  it('2: al terminar, la rutina se guarda y el plan de la semana sale de ella', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, ...ROUTINE_DAYS, ...AFTER_ROUTINE]);
    expect(texts(flow)).toContain(
      renderTemplate('RT-06', {
        resumen: '\nlunes · Pecho y tríceps\nmiércoles · Pierna',
      }),
    );
    const week = flow.weeks[0];
    expect(week?.days.map((d) => d.session?.name ?? null).slice(0, 3)).toEqual([
      'Pecho y tríceps',
      null,
      'Pierna',
    ]);
    expect(week?.days[0]?.session?.template).toBe('CUSTOM');
    // ON-24 nombra la primera sesión con el nombre que el usuario le dio.
    expect(texts(flow).some((t) => t.includes('Tu primera sesión: hoy · Pecho y tríceps.'))).toBe(
      true,
    );
    expect(flow.user()?.onboarding.completedAt).not.toBeNull();
  });

  it('FR-001-01 · a mitad de la rutina, /start permite continuar donde quedó', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, { text: MONDAY_TEXT }, 'Pecho', 'Confirmar']);
    await flow.act({ text: '/start' });
    await flow.act('Continuar');
    expect(flow.last()?.text).toBe(renderTemplate('RT-02', { dia: 'miércoles' }));
  });
});

describe('RN-RUT-012 · solo se guarda la rutina interpretada', () => {
  it('al terminar no queda borrador y ningún evento lleva el texto de la rutina', async () => {
    const flow = await runFlow([...UNTIL_ROUTINE, ...ROUTINE_DAYS, ...AFTER_ROUTINE]);
    expect(flow.user()?.onboarding.routineDraft ?? null).toBeNull();
    const events = JSON.stringify(flow.events);
    for (const fragment of ['Press banca', 'Aperturas', 'Pecho y tríceps', 'Prensa']) {
      expect(events).not.toContain(fragment);
    }
  });
});

describe('RN-RUT-009 · con el tamizaje positivo, la rutina propia avisa y no baja la intensidad', () => {
  it('con algún SÍ llega RT-07 en lugar de TZ-02 y el plan queda en intensidad normal', async () => {
    const flow = await runFlow([
      ...UNTIL_ROUTINE,
      ...ROUTINE_DAYS,
      'Algún SÍ',
      ...AFTER_ROUTINE.slice(1),
    ]);
    expect(texts(flow)).toContain(renderTemplate('RT-07'));
    expect(texts(flow)).not.toContain(renderTemplate('TZ-02'));
    expect(flow.weeks[0]?.intensity).toBe('normal');
  });
});
