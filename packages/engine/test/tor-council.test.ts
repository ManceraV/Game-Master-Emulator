import { describe, expect, it } from 'vitest';
import { NO_DICE } from '../src/resolver.ts';
import {
  councilDice,
  councilRoll,
  councilStage,
  councilTimeUp,
  EngineError,
  endCouncil,
  RULE_IDS,
  scriptedRng,
  startCouncil,
  type TorCouncilState,
} from '../src/index.ts';

const start = (patch: Partial<TorCouncilState> = {}): TorCouncilState => ({
  ...startCouncil(NO_DICE, {
    goal: 'Que Elrond nos deje leer los mapas',
    audience: 'Elrond',
    resistance: 6,
    attitude: 'open',
  }).value.council,
  ...patch,
});

describe('Consejos', () => {
  it('las reglas del consejo están registradas', () => {
    for (const id of [
      'TOR.COUNCIL.START',
      'TOR.COUNCIL.INTRODUCTION',
      'TOR.COUNCIL.INTERACTION',
      'TOR.COUNCIL.END',
    ]) {
      expect(RULE_IDS).toContain(id);
    }
  });

  it('empieza en la Presentación, sin tiempo ni éxitos', () => {
    const council = start();
    expect(councilStage(council)).toBe('introduction');
    expect(council).toMatchObject({ resistance: 6, attitude: 'open', timeLimit: null });
    expect(councilDice(council)).toBe(0);
  });

  it('la Tabla de Respuestas elige entre dos opciones si la mesa duda', () => {
    // 8 en el dado de Proeza: Sí a la opción probable (Probable: 4 o más).
    const yes = startCouncil(scriptedRng([8, 2]), {
      goal: 'g',
      audience: 'a',
      resistance: { likely: 3, other: 6 },
      attitude: { likely: 'friendly', other: 'reluctant' },
    });
    expect(yes.value.council.resistance).toBe(3);
    expect(yes.value.council.attitude).toBe('reluctant');
    expect(yes.value.resistanceTelling?.answer).toBe('yes');
    expect(yes.value.attitudeTelling?.answer).toBe('no');
    expect(yes.trace.some((s) => s.rule === 'TOR.TELLING')).toBe(true);
    expect(() =>
      startCouncil(NO_DICE, {
        goal: 'g',
        audience: 'a',
        resistance: { likely: 6, other: 6 },
        attitude: 'open',
      }),
    ).toThrow(EngineError);
  });

  it('la Presentación fija el tiempo: Resistencia + iconos, o Resistencia con riesgo de desastre', () => {
    const good = councilRoll(start(), { success: true, icons: 2 }, 'h1').value;
    expect(good.council).toMatchObject({
      timeLimit: 8,
      introductionFailed: false,
      spokespersonId: 'h1',
    });
    expect(good.progress).toMatchObject({ stage: 'introduction', gained: 0, timeLimit: 8 });
    const bad = councilRoll(start(), { success: false, icons: 1 }, 'h1').value;
    expect(bad.council).toMatchObject({ timeLimit: 6, introductionFailed: true });
  });

  it('la Interacción suma 1 + iconos por éxito y aplica la actitud', () => {
    const council = start({ timeLimit: 6, attitude: 'reluctant' });
    expect(councilStage(council)).toBe('interaction');
    expect(councilDice(council)).toBe(-1);
    const roll = councilRoll(council, { success: true, icons: 1 }, 'h1').value;
    expect(roll.progress).toMatchObject({
      gained: 2,
      successes: 2,
      attempts: 1,
      attitudeDice: -1,
      result: null,
    });
    const miss = councilRoll(roll.council, { success: false, icons: 2 }, 'h1').value;
    expect(miss.progress).toMatchObject({ gained: 0, successes: 2, attempts: 2 });
  });

  it('llegar a la Resistencia es un éxito; agotar el tiempo, una elección o un desastre', () => {
    const win = councilRoll(
      start({ timeLimit: 6, successes: 5 }),
      { success: true, icons: 0 },
      'h',
    );
    expect(win.value.progress.result).toBe('success');
    expect(endCouncil(win.value.council, null).value.outcome).toBe('success');

    const late = start({ timeLimit: 3, attempts: 2, successes: 2 });
    const timeUp = councilRoll(late, { success: false, icons: 0 }, 'h').value;
    expect(timeUp.progress.result).toBe('timeUp');
    expect(councilTimeUp(timeUp.council)).toBe(true);
    expect(() => endCouncil(timeUp.council, null)).toThrow(EngineError);
    expect(endCouncil(timeUp.council, 'woe').value.outcome).toBe('woe');
    expect(endCouncil(timeUp.council, 'failure').value.outcome).toBe('failure');
    expect(() => councilRoll(timeUp.council, { success: true, icons: 0 }, 'h')).toThrow(
      EngineError,
    );

    const nothing = councilRoll(start({ timeLimit: 1 }), { success: false, icons: 0 }, 'h');
    expect(nothing.value.progress.result).toBe('disaster');
    expect(endCouncil(nothing.value.council, 'woe').value.outcome).toBe('disaster');

    const botched = start({ timeLimit: 2, attempts: 1, successes: 1, introductionFailed: true });
    expect(councilRoll(botched, { success: false, icons: 0 }, 'h').value.progress.result).toBe(
      'disaster',
    );
  });

  it('antes de tiempo la Compañía solo puede retirarse', () => {
    const council = start({ timeLimit: 6, attempts: 1, successes: 1 });
    const end = endCouncil(council, null).value;
    expect(end).toMatchObject({ outcome: 'failure', withdrawn: true });
    expect(() => endCouncil(council, 'woe')).toThrow(EngineError);
  });
});
