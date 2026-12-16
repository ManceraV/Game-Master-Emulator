/**
 * Foco de Comunidad, apoyo y papeles de viaje: apoyo simple y a su Foco, Sombra por el Foco por
 * cada motivo y un suceso de viaje con papeles (ver packages/engine/test/tor-focus.test.ts).
 */
import { focusShadow, journeyEvent, type Outcome, scriptedRng, support } from '@gme/engine';

const HEROES = [
  { id: 'a', focus: 'b' },
  { id: 'b', focus: 'a' },
];

export function focusOutcomes(): Outcome<unknown>[] {
  return [
    support('c', 'a'),
    support('a', 'a'),
    focusShadow(HEROES, 'b', 'wounded'),
    focusShadow(HEROES, 'a', 'madness'),
    focusShadow(HEROES, 'b', 'harm'),
    journeyEvent(scriptedRng([5, 1, 1]), 'wild', null, 0, 'company'),
    journeyEvent(scriptedRng([5, 2]), 'wild', null, 0, 'pair'),
  ];
}
