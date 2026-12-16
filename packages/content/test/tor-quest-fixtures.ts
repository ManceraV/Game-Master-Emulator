/**
 * Misiones de Mecenas: tirar, elegir y la siguiente; cumplida y abandonada (ver
 * packages/engine/test/tor-patron.test.ts).
 */
import { endQuest, type Outcome, patronQuest, scriptedRng } from '@gme/engine';

const NO_DICE = scriptedRng([]);

export function questOutcomes(): Outcome<unknown>[] {
  return [
    patronQuest(scriptedRng([3]), 'gandalf', 'roll', { done: [] }),
    patronQuest(NO_DICE, 'balin', 'pick', { number: 5, done: [] }),
    patronQuest(NO_DICE, 'bilbo', 'next', { done: [1] }),
    endQuest({ patron: 'gandalf', number: 3 }, 'completed'),
    endQuest({ patron: 'gilraen', number: 1 }, 'abandoned'),
  ];
}
