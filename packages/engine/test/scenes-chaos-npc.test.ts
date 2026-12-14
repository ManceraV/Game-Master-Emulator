import { describe, expect, it } from 'vitest';
import {
  adjustChaosFactor,
  npcBehavior,
  npcStatistic,
  rerollSceneAdjustment,
  rollSceneAdjustment,
  scriptedRng,
  testExpectedScene,
} from '../src/index.ts';

describe('Prueba de la Escena Esperada (p. 67)', () => {
  it.each([
    [6, 5, 'expected', false],
    [5, 5, 'altered', false],
    [4, 5, 'interrupt', true],
    [1, 1, 'altered', false],
    [10, 9, 'expected', false],
  ] as const)('d10 = %i con CF %i → %s', (roll, cf, type, event) => {
    expect(testExpectedScene(scriptedRng([roll]), { chaosFactor: cf }).value).toEqual({
      roll,
      type,
      startsWithRandomEvent: event,
    });
  });

  it('aventura preparada: dentro del CF, la escena esperada empieza con un evento', () => {
    expect(
      testExpectedScene(scriptedRng([3]), { chaosFactor: 5, preparedAdventure: true }).value,
    ).toEqual({
      roll: 3,
      type: 'expected',
      startsWithRandomEvent: true,
    });
  });
});

describe('Scene Adjustment Table (p. 70–71)', () => {
  it('un resultado simple', () => {
    expect(rollSceneAdjustment(scriptedRng([2])).value).toEqual({
      adjustments: ['addCharacter'],
      madeTwo: false,
      conflictDropped: false,
    });
  });

  it('7–10 hace dos ajustes e ignora nuevos 7–10', () => {
    const { value, rolls } = rollSceneAdjustment(scriptedRng([8, 9, 1, 6]));
    expect(value.adjustments).toEqual(['removeCharacter', 'addObject']);
    expect(rolls).toHaveLength(4);
  });

  it('si el segundo contradice al primero, se queda solo el primero', () => {
    expect(rollSceneAdjustment(scriptedRng([7, 3, 4])).value).toEqual({
      adjustments: ['reduceActivity'],
      madeTwo: true,
      conflictDropped: true,
    });
  });

  it('se puede repetir un ajuste imposible en el contexto', () => {
    expect(rerollSceneAdjustment(scriptedRng([10, 5]), 'no hay objetos').value).toBe(
      'removeObject',
    );
  });
});

describe('Ajuste del Factor de Caos (p. 114)', () => {
  it('estándar: con control −1, sin control +1', () => {
    expect(
      adjustChaosFactor(scriptedRng([]), { chaosFactor: 5, mode: 'standard', pcInControl: true })
        .value.after,
    ).toBe(4);
    expect(
      adjustChaosFactor(scriptedRng([]), { chaosFactor: 5, mode: 'standard', pcInControl: false })
        .value.after,
    ).toBe(6);
  });

  it('revertir a la media invierte el sentido', () => {
    expect(
      adjustChaosFactor(scriptedRng([]), {
        chaosFactor: 5,
        mode: 'revertToMean',
        pcInControl: true,
      }).value.after,
    ).toBe(6);
    expect(
      adjustChaosFactor(scriptedRng([]), {
        chaosFactor: 5,
        mode: 'revertToMean',
        pcInControl: false,
      }).value.after,
    ).toBe(4);
  });

  it('aleatorio: d10 ≤ CF → −1; si no, +1', () => {
    expect(
      adjustChaosFactor(scriptedRng([5]), { chaosFactor: 5, mode: 'random' }).value.after,
    ).toBe(4);
    expect(
      adjustChaosFactor(scriptedRng([6]), { chaosFactor: 5, mode: 'random' }).value.after,
    ).toBe(6);
  });

  it('un ajuste que se sale de 1–9 se ignora', () => {
    const { value, trace } = adjustChaosFactor(scriptedRng([]), {
      chaosFactor: 9,
      mode: 'standard',
      pcInControl: false,
    });
    expect(value).toEqual({ before: 9, after: 9, delta: 0, clamped: true });
    expect(trace.at(-1)?.rule).toBe('CHAOS.CLAMP');
    expect(
      adjustChaosFactor(scriptedRng([]), { chaosFactor: 1, mode: 'standard', pcInControl: true })
        .value.after,
    ).toBe(1);
  });

  it('exige saber si el PJ tuvo el control', () => {
    expect(() => adjustChaosFactor(scriptedRng([]), { chaosFactor: 5, mode: 'standard' })).toThrow(
      /control/,
    );
  });
});

describe('PNJ', () => {
  it('comportamiento: guía según la respuesta y acción adicional con evento', () => {
    // Likely, CF 5 → 13/65/94. 11 es doble ≤ 5 y además Sí excepcional.
    const exYes = npcBehavior(scriptedRng([11]), { odds: 'likely', chaosFactor: 5 }).value;
    expect(exYes).toMatchObject({
      guidance: 'expectedActionIntensified',
      additionalAction: true,
      suggestMeaningRoll: false,
    });
    const no = npcBehavior(scriptedRng([70]), { odds: 'likely', chaosFactor: 5 }).value;
    expect(no).toMatchObject({
      guidance: 'nextMostExpected',
      suggestMeaningRoll: true,
      additionalAction: false,
    });
  });

  it('estadística: Sí = esperado, Sí exc. +25 %, No −25 %, No exc. −50 %', () => {
    const stat = (roll: number) =>
      npcStatistic(scriptedRng([roll]), { odds: 'fiftyFifty', chaosFactor: 5, expectedValue: 40 })
        .value.suggestedValue;
    expect(stat(30)).toBe(40);
    expect(stat(5)).toBe(50);
    expect(stat(60)).toBe(30);
    expect(stat(95)).toBe(20);
  });

  it('estadística: el evento es una condición especial', () => {
    expect(
      npcStatistic(scriptedRng([33]), { odds: 'fiftyFifty', chaosFactor: 5, expectedValue: 10 })
        .value.specialCondition,
    ).toBe(true);
    expect(() =>
      npcStatistic(scriptedRng([33]), {
        odds: 'fiftyFifty',
        chaosFactor: 5,
        expectedValue: Number.NaN,
      }),
    ).toThrow();
  });
});
