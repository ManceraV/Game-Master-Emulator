import { describe, expect, it } from 'vitest';
import { askFateQuestion, EngineError, scriptedRng } from '../src/index.ts';

const rules = (trace: { rule: string }[]) => trace.map((s) => s.rule);

describe('Pregunta de Destino con la Fate Chart', () => {
  // Likely con CF 5 → 13 / 65 / 94.
  const ask = (roll: number) =>
    askFateQuestion(scriptedRng([roll]), { odds: 'likely', chaosFactor: 5 }).value;

  it.each([
    [1, 'exceptionalYes'],
    [13, 'exceptionalYes'],
    [14, 'yes'],
    [65, 'yes'],
    [66, 'no'],
    [93, 'no'],
    [94, 'exceptionalNo'],
    [100, 'exceptionalNo'],
  ] as const)('d100 = %i → %s', (roll, answer) => {
    expect(ask(roll).answer).toBe(answer);
  });

  it('un doble dentro del CF dispara un Evento Aleatorio, además de responder', () => {
    const result = ask(44);
    expect(result.answer).toBe('yes');
    expect(result.randomEvent).toEqual({ triggered: true, suppressed: false });
  });

  it('un doble por encima del CF no lo dispara, y 100 nunca', () => {
    expect(ask(66).randomEvent.triggered).toBe(false);
    expect(ask(100).randomEvent.triggered).toBe(false);
  });

  it('Impossible no puede dar Sí excepcional; Certain con CF 9 no puede dar No excepcional', () => {
    expect(
      askFateQuestion(scriptedRng([1]), { odds: 'impossible', chaosFactor: 1 }).value.answer,
    ).toBe('yes');
    expect(
      askFateQuestion(scriptedRng([100]), { odds: 'certain', chaosFactor: 9 }).value.answer,
    ).toBe('no');
  });

  it('la traza explica la consulta y la tirada en orden', () => {
    const { trace, rolls } = askFateQuestion(scriptedRng([42]), { odds: 'likely', chaosFactor: 5 });
    expect(rules(trace)).toEqual([
      'FATE.ODDS',
      'FATE.CHART.LOOKUP',
      'DICE.ROLL',
      'FATE.ANSWER',
      'FATE.RANDOM_EVENT.CHECK',
    ]);
    expect(trace[1]?.params).toMatchObject({ yes: 65, exceptionalYes: 13, exceptionalNo: 94 });
    expect(rolls).toEqual([{ sides: 100, result: 42, purpose: 'fate.chart' }]);
  });

  it('con sabor de caos usa el CF efectivo para la tabla y el real para el evento', () => {
    // CF 9 en Low-Chaos → CF efectivo 6. 50/50 con CF 6 → 65 para el Sí. 88 es un doble ≤ 9.
    const result = askFateQuestion(scriptedRng([88]), {
      odds: 'fiftyFifty',
      chaosFactor: 9,
      chaosFlavor: 'low',
    }).value;
    expect(result.effectiveChaosFactor).toBe(6);
    expect(result.chart?.cell.yes).toBe(65);
    expect(result.randomEvent.triggered).toBe(true);
  });
});

describe('Fate Check (2d10)', () => {
  it('ejemplo de Safrid (p. 26): Nearly Impossible, CF 6, dados 3 y 3 → No excepcional + evento', () => {
    const { value } = askFateQuestion(scriptedRng([3, 3]), {
      odds: 'nearlyImpossible',
      chaosFactor: 6,
      method: 'check',
    });
    expect(value.check).toEqual({ dice: [3, 3], modifier: -3, total: 3 });
    expect(value.answer).toBe('exceptionalNo');
    expect(value.randomEvent.triggered).toBe(true);
  });

  it.each([
    [[9, 9], 0, 'exceptionalYes'], // 18
    [[10, 10], 0, 'exceptionalYes'], // 20
    [[6, 5], 0, 'yes'], // 11
    [[5, 5], 0, 'no'], // 10
    [[2, 2], 0, 'exceptionalNo'], // 4
    [[1, 1], 0, 'exceptionalNo'], // 2
  ] as const)('dados %j con 50/50 y CF 5 → %s', (dice, _mod, answer) => {
    const { value } = askFateQuestion(scriptedRng(dice), {
      odds: 'fiftyFifty',
      chaosFactor: 5,
      method: 'check',
    });
    expect(value.answer).toBe(answer);
  });

  it('fuera de 2–4 y 18–20 no hay excepcional (p. 25)', () => {
    // Certain (+5) con CF 9 (+5): 6 + 6 + 10 = 22 → Sí normal.
    const high = askFateQuestion(scriptedRng([6, 6]), {
      odds: 'certain',
      chaosFactor: 9,
      method: 'check',
    });
    expect(high.value.check?.total).toBe(22);
    expect(high.value.answer).toBe('yes');
    // Impossible (−5) con CF 1 (−5): 2 + 3 − 10 = −5 → No normal.
    const low = askFateQuestion(scriptedRng([2, 3]), {
      odds: 'impossible',
      chaosFactor: 1,
      method: 'check',
    });
    expect(low.value.answer).toBe('no');
  });

  it('un doble 10 nunca dispara evento', () => {
    const { value } = askFateQuestion(scriptedRng([10, 10]), {
      odds: 'fiftyFifty',
      chaosFactor: 9,
      method: 'check',
    });
    expect(value.randomEvent.triggered).toBe(false);
  });
});

describe('Pregunta de Destino como regla del RPG', () => {
  it('usa CF 5 aunque el real sea 9, y el evento queda suprimido', () => {
    const { value, trace } = askFateQuestion(scriptedRng([55]), {
      odds: 'fiftyFifty',
      chaosFactor: 9,
      asRpgRule: true,
    });
    expect(value.effectiveChaosFactor).toBe(5);
    expect(value.answer).toBe('no'); // 50/50 con CF 5 → 50
    expect(value.randomEvent).toEqual({ triggered: true, suppressed: true });
    expect(rules(trace)).toContain('FATE.AS_RPG_RULE');
  });

  it('con un doble por encima de 5 no hay evento, aunque el CF real sea 9', () => {
    const { value } = askFateQuestion(scriptedRng([77]), {
      odds: 'fiftyFifty',
      chaosFactor: 9,
      asRpgRule: true,
    });
    expect(value.randomEvent.triggered).toBe(false);
  });

  it('sin grados de éxito, un excepcional cuenta como Sí o No normal', () => {
    const { value } = askFateQuestion(scriptedRng([3]), {
      odds: 'fiftyFifty',
      chaosFactor: 5,
      asRpgRule: true,
      degreesOfSuccess: false,
    });
    expect(value.rawAnswer).toBe('exceptionalYes');
    expect(value.answer).toBe('yes');
  });
});

describe('Validación de entradas', () => {
  it('rechaza un CF fuera de 1–9', () => {
    expect(() =>
      askFateQuestion(scriptedRng([1]), { odds: 'likely', chaosFactor: 10 as never }),
    ).toThrow(EngineError);
  });

  it('rechaza una probabilidad desconocida', () => {
    expect(() =>
      askFateQuestion(scriptedRng([1]), { odds: 'maybe' as never, chaosFactor: 5 }),
    ).toThrow(/Probabilidad/);
  });

  it('rechaza dados manuales imposibles', () => {
    expect(() => askFateQuestion(scriptedRng([101]), { odds: 'likely', chaosFactor: 5 })).toThrow(
      /Tirada imposible/,
    );
    expect(() =>
      askFateQuestion(scriptedRng([11, 1]), { odds: 'likely', chaosFactor: 5, method: 'check' }),
    ).toThrow(/d10/);
  });
});
