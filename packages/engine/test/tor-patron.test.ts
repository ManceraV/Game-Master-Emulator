import { describe, expect, it } from 'vitest';
import { NO_DICE } from '../src/resolver.ts';
import { scriptedRng } from '../src/rng.ts';
import { endQuest, patronQuest } from '../src/tor/patron.ts';

describe('TOR: misiones de Mecenas', () => {
  it('tirar: el dado de Éxito dice qué misión da el Mecenas', () => {
    const { value, trace } = patronQuest(scriptedRng([4]), 'gandalf', 'roll', { done: [] });
    expect(value).toEqual({ patron: 'gandalf', number: 4, how: 'roll', die: 4 });
    expect(trace.map((s) => s.rule)).toEqual(['DICE.ROLL', 'TOR.QUEST.START']);
  });

  it('elegir: la mesa escoge una del 1 al 6, aunque ya la cumpliera', () => {
    expect(patronQuest(NO_DICE, 'balin', 'pick', { number: 2, done: [2] }).value).toEqual({
      patron: 'balin',
      number: 2,
      how: 'pick',
      die: null,
    });
    expect(() => patronQuest(NO_DICE, 'balin', 'pick', { done: [] })).toThrow(/del 1 al 6/);
    expect(() => patronQuest(NO_DICE, 'balin', 'pick', { number: 7, done: [] })).toThrow();
  });

  it('la siguiente: la primera que aún no cumplieron; con las seis, no queda ninguna', () => {
    expect(patronQuest(NO_DICE, 'bilbo', 'next', { done: [1, 2, 4] }).value.number).toBe(3);
    expect(() => patronQuest(NO_DICE, 'bilbo', 'next', { done: [1, 2, 3, 4, 5, 6] })).toThrow(
      /seis misiones/,
    );
  });

  it('terminar: cumplida o abandonada', () => {
    const { value, trace } = endQuest({ patron: 'gilraen', number: 1 }, 'completed');
    expect(value).toEqual({ patron: 'gilraen', number: 1, outcome: 'completed' });
    expect(trace[0]?.params).toMatchObject({ outcome: 'completed' });
  });
});
