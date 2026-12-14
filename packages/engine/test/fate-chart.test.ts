import { describe, expect, it } from 'vitest';
import {
  CHAOS_MODIFIER,
  type ChaosFactor,
  type ChaosFlavor,
  effectiveChaos,
  type FateCell,
  fateChartCell,
  fateProbabilities,
  ODDS,
  ODDS_MODIFIER,
  type Odds,
} from '../src/index.ts';

/** Celdas "exYes yes exNo" con X/x = imposible, transcritas de las tablas impresas. */
type Fixture = Record<Odds, string>;

// Fate Chart (p. 194). Columnas: CF 1 … 9.
const STANDARD: Fixture = {
  certain: '10 50 91|13 65 94|15 75 96|17 85 98|18 90 99|19 95 100|20 99 x|20 99 x|20 99 x',
  nearlyCertain: '7 35 88|10 50 91|13 65 94|15 75 96|17 85 98|18 90 99|19 95 100|20 99 x|20 99 x',
  veryLikely: '5 25 86|7 35 88|10 50 91|13 65 94|15 75 96|17 85 98|18 90 99|19 95 100|20 99 x',
  likely: '3 15 84|5 25 86|7 35 88|10 50 91|13 65 94|15 75 96|17 85 98|18 90 99|19 95 100',
  fiftyFifty: '2 10 83|3 15 84|5 25 86|7 35 88|10 50 91|13 65 94|15 75 96|17 85 98|18 90 99',
  unlikely: '1 5 82|2 10 83|3 15 84|5 25 86|7 35 88|10 50 91|13 65 94|15 75 96|17 85 98',
  veryUnlikely: 'X 1 81|1 5 82|2 10 83|3 15 84|5 25 86|7 35 88|10 50 91|13 65 94|15 75 96',
  nearlyImpossible: 'X 1 81|X 1 81|1 5 82|2 10 83|3 15 84|5 25 86|7 35 88|10 50 91|13 65 94',
  impossible: 'X 1 81|X 1 81|X 1 81|1 5 82|2 10 83|3 15 84|5 25 86|7 35 88|10 50 91',
};

// Mid-Chaos Fate Chart (p. 221). Columnas: CF 1, 2–3, 4–6, 7–8, 9.
const MID: Fixture = {
  certain: '15 75 96|17 85 98|18 90 99|19 95 100|20 99 x',
  nearlyCertain: '13 65 94|15 75 96|17 85 98|18 90 99|19 95 100',
  veryLikely: '10 50 91|13 65 94|15 75 96|17 85 98|18 90 99',
  likely: '7 35 88|10 50 91|13 65 94|15 75 96|17 85 98',
  fiftyFifty: '5 25 86|7 35 88|10 50 91|13 65 94|15 75 96',
  unlikely: '3 15 84|5 25 86|7 35 88|10 50 91|13 65 94',
  veryUnlikely: '2 10 83|3 15 84|5 25 86|7 35 88|10 50 91',
  nearlyImpossible: '1 5 82|2 10 83|3 15 84|5 25 86|7 35 88',
  impossible: 'X 1 81|1 5 82|2 10 83|3 15 84|5 25 86',
};
const MID_COLUMN: Record<ChaosFactor, number> = {
  1: 0,
  2: 1,
  3: 1,
  4: 2,
  5: 2,
  6: 2,
  7: 3,
  8: 3,
  9: 4,
};

// Low-Chaos Fate Chart (p. 221). Columnas: CF 1–2, 3–7, 8–9.
const LOW: Fixture = {
  certain: '17 85 98|18 90 99|19 95 100',
  nearlyCertain: '15 75 96|17 85 98|18 90 99',
  veryLikely: '13 65 94|15 75 96|17 85 98',
  likely: '10 50 91|13 65 94|15 75 96',
  fiftyFifty: '7 35 88|10 50 91|13 65 94',
  unlikely: '5 25 86|7 35 88|10 50 91',
  veryUnlikely: '3 15 84|5 25 86|7 35 88',
  nearlyImpossible: '2 10 83|3 15 84|5 25 86',
  impossible: '1 5 82|2 10 83|3 15 84',
};
const LOW_COLUMN: Record<ChaosFactor, number> = {
  1: 0,
  2: 0,
  3: 1,
  4: 1,
  5: 1,
  6: 1,
  7: 1,
  8: 2,
  9: 2,
};

// No-Chaos Fate Chart (p. 221). Una sola columna.
const NONE: Fixture = {
  certain: '18 90 99',
  nearlyCertain: '17 85 98',
  veryLikely: '15 75 96',
  likely: '13 65 94',
  fiftyFifty: '10 50 91',
  unlikely: '7 35 88',
  veryUnlikely: '5 25 86',
  nearlyImpossible: '3 15 84',
  impossible: '2 10 83',
};

const parseCell = (text: string): FateCell => {
  const [exYes, yes, exNo] = text.trim().split(/\s+/);
  const num = (v: string | undefined): number | null =>
    v === undefined || /^x$/i.test(v) ? null : Number(v);
  return { exceptionalYes: num(exYes), yes: Number(yes), exceptionalNo: num(exNo) };
};
const column = (fixture: Fixture, odds: Odds, index: number): FateCell =>
  parseCell(fixture[odds].split('|')[index] ?? '');

const CHAOS: ChaosFactor[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const cases: Array<[ChaosFlavor, (cf: ChaosFactor, odds: Odds) => FateCell]> = [
  ['standard', (cf, odds) => column(STANDARD, odds, cf - 1)],
  ['mid', (cf, odds) => column(MID, odds, MID_COLUMN[cf])],
  ['low', (cf, odds) => column(LOW, odds, LOW_COLUMN[cf])],
  ['none', (_cf, odds) => column(NONE, odds, 0)],
];

describe('Fate Chart como escalera', () => {
  for (const [flavor, expected] of cases) {
    it(`reproduce todas las celdas de la tabla ${flavor} (9 probabilidades × 9 CF)`, () => {
      for (const odds of ODDS) {
        for (const cf of CHAOS) {
          expect(
            fateChartCell(odds, effectiveChaos(cf, flavor)),
            `${flavor} ${odds} CF${cf}`,
          ).toEqual(expected(cf, odds));
        }
      }
    });
  }
});

describe('Modificadores del Fate Check', () => {
  it('coinciden con la tabla de la p. 26', () => {
    expect(ODDS_MODIFIER).toEqual({
      certain: 5,
      nearlyCertain: 4,
      veryLikely: 2,
      likely: 1,
      fiftyFifty: 0,
      unlikely: -1,
      veryUnlikely: -2,
      nearlyImpossible: -4,
      impossible: -5,
    });
    expect(CHAOS_MODIFIER).toEqual({ 1: -5, 2: -4, 3: -2, 4: -1, 5: 0, 6: 1, 7: 2, 8: 4, 9: 5 });
  });

  it('las variantes Mid y Low (p. 222) salen del CF efectivo', () => {
    const mod = (cf: ChaosFactor, flavor: ChaosFlavor) =>
      CHAOS_MODIFIER[effectiveChaos(cf, flavor)];
    expect(CHAOS.map((cf) => mod(cf, 'mid'))).toEqual([-2, -1, -1, 0, 0, 0, 1, 1, 2]);
    expect(CHAOS.map((cf) => mod(cf, 'low'))).toEqual([-1, -1, 0, 0, 0, 0, 0, 1, 1]);
    expect(CHAOS.map((cf) => mod(cf, 'none'))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('ejemplos de la p. 25: Very Likely con CF 4 → +1; Nearly Impossible con CF 4 → −5', () => {
    expect(ODDS_MODIFIER.veryLikely + CHAOS_MODIFIER[4]).toBe(1);
    expect(ODDS_MODIFIER.nearlyImpossible + CHAOS_MODIFIER[4]).toBe(-5);
  });
});

describe('fateProbabilities', () => {
  it('Fate Chart: Likely con CF 5 → 65 % de Sí', () => {
    const p = fateProbabilities({ odds: 'likely', chaosFactor: 5 });
    expect(p).toEqual({
      exceptionalYes: 0.13,
      yes: 0.65,
      no: 0.35,
      exceptionalNo: 0.07,
      randomEvent: 0.05,
    });
  });

  it('Fate Chart: sin excepcionales posibles en los extremos', () => {
    expect(fateProbabilities({ odds: 'impossible', chaosFactor: 1 }).exceptionalYes).toBe(0);
    expect(fateProbabilities({ odds: 'certain', chaosFactor: 9 }).exceptionalNo).toBe(0);
  });

  it('Fate Check: 50/50 con CF 5 → 55 % de Sí (total ≥ 11 con 2d10)', () => {
    const p = fateProbabilities({ odds: 'fiftyFifty', chaosFactor: 5, method: 'check' });
    expect(p.yes).toBeCloseTo(0.55);
    expect(p.exceptionalYes).toBeCloseTo(0.06); // 18, 19, 20 → 3 + 2 + 1 combinaciones
    expect(p.exceptionalNo).toBeCloseTo(0.06); // 2, 3, 4 → 1 + 2 + 3
  });

  it('regla del RPG: CF 5 fijo', () => {
    expect(fateProbabilities({ odds: 'fiftyFifty', chaosFactor: 9, asRpgRule: true })).toEqual(
      fateProbabilities({ odds: 'fiftyFifty', chaosFactor: 5 }),
    );
  });
});
