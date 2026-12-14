import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addEntry,
  adjustChaosFactor,
  askFateQuestion,
  type ChaosFactor,
  createList,
  cryptoRng,
  entryCount,
  fateProbabilities,
  generateRandomEvent,
  LIST_SIZE,
  MAX_ENTRIES_PER_ELEMENT,
  ODDS,
  removeElement,
  rollOnList,
  seededRng,
} from '../src/index.ts';

const chaos = fc.integer({ min: 1, max: 9 }) as fc.Arbitrary<ChaosFactor>;
const odds = fc.constantFrom(...ODDS);

describe('Propiedades', () => {
  it('el Factor de Caos nunca sale de 1–9', () => {
    fc.assert(
      fc.property(
        chaos,
        fc.boolean(),
        fc.constantFrom('standard', 'revertToMean', 'random' as const),
        fc.integer(),
        (cf, inControl, mode, seed) => {
          const { after } = adjustChaosFactor(seededRng(seed), {
            chaosFactor: cf,
            mode,
            pcInControl: inControl,
          }).value;
          expect(after).toBeGreaterThanOrEqual(1);
          expect(after).toBeLessThanOrEqual(9);
        },
      ),
    );
  });

  it('ninguna secuencia de altas y bajas deja más de 3 entradas por elemento ni rompe la lista', () => {
    const op = fc.record({
      add: fc.boolean(),
      id: fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'),
    });
    fc.assert(
      fc.property(fc.array(op, { maxLength: 60 }), fc.integer(), (ops, seed) => {
        let list = createList('characters');
        for (const { add, id } of ops)
          list = add ? addEntry(list, id).value.list : removeElement(list, id).value.list;
        expect(list.slots).toHaveLength(LIST_SIZE);
        for (const id of 'abcdefghij')
          expect(entryCount(list, id)).toBeLessThanOrEqual(MAX_ENTRIES_PER_ELEMENT);
        const pick = rollOnList(seededRng(seed), list, 'reroll').value;
        if (pick.kind === 'element') {
          const slot = list.slots[pick.line - 1];
          expect(slot).toEqual({ elementId: pick.elementId, crossedOut: false });
        } else {
          expect(pick.kind).toBe('emptyList');
        }
      }),
    );
  });

  it('misma semilla, mismo resultado y misma traza', () => {
    fc.assert(
      fc.property(odds, chaos, fc.integer(), (o, cf, seed) => {
        const a = askFateQuestion(seededRng(seed), { odds: o, chaosFactor: cf });
        const b = askFateQuestion(seededRng(seed), { odds: o, chaosFactor: cf });
        expect(a).toEqual(b);
      }),
    );
  });
});

describe('Estadísticas (semilla fija, 100 000 muestras)', () => {
  const N = 100_000;
  const tolerance = 0.01;

  it.each([
    ['chart', 'fiftyFifty', 5],
    ['chart', 'likely', 7],
    ['check', 'fiftyFifty', 5],
    ['check', 'veryUnlikely', 3],
  ] as const)('%s, %s, CF %i: frecuencias ≈ probabilidades exactas', (method, o, cf) => {
    const rng = seededRng(2026);
    let yes = 0;
    let events = 0;
    for (let i = 0; i < N; i++) {
      const { value } = askFateQuestion(rng, { odds: o, chaosFactor: cf, method });
      if (value.answer === 'yes' || value.answer === 'exceptionalYes') yes++;
      if (value.randomEvent.triggered) events++;
    }
    const p = fateProbabilities({ odds: o, chaosFactor: cf, method });
    expect(Math.abs(yes / N - p.yes)).toBeLessThan(tolerance);
    expect(Math.abs(events / N - p.randomEvent)).toBeLessThan(tolerance / 2);
  });

  it('el foco sigue los anchos de la tabla', () => {
    const rng = seededRng(99);
    let npcAction = 0;
    let currentContext = 0;
    for (let i = 0; i < N; i++) {
      const focus = generateRandomEvent(rng).value.rolledFocus;
      if (focus === 'npcAction') npcAction++;
      if (focus === 'currentContext') currentContext++;
    }
    expect(Math.abs(npcAction / N - 0.2)).toBeLessThan(tolerance);
    expect(Math.abs(currentContext / N - 0.15)).toBeLessThan(tolerance);
  });

  it('chi-cuadrado del d10 de seededRng y cryptoRng por debajo del valor crítico (p = 0,001, 9 g.l.)', () => {
    for (const rng of [seededRng(1), cryptoRng()]) {
      const counts = Array.from({ length: 10 }, () => 0);
      for (let i = 0; i < N; i++) {
        const face = rng.die(10) - 1;
        counts[face] = (counts[face] ?? 0) + 1;
      }
      const expected = N / 10;
      const chi2 = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
      expect(chi2).toBeLessThan(27.88);
    }
  });
});
