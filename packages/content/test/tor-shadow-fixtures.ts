/**
 * Sombra y locura de The One Ring: ataque de locura (paso normal y último) y endurecer la
 * voluntad (ver packages/engine/test/tor-madness.test.ts).
 */
import { boutOfMadness, hardenWill, type Outcome, type TorShadowHero } from '@gme/engine';

export const SHADOWED: TorShadowHero = {
  name: 'Pía',
  calling: 'treasure-hunter',
  flaws: [],
  shadow: 8,
  shadowScars: 2,
  maxHope: 10,
};

export function shadowOutcomes(): Outcome<unknown>[] {
  return [
    boutOfMadness(SHADOWED, 'greed'),
    boutOfMadness({ ...SHADOWED, flaws: ['grasping', 'mistrustful', 'deceitful'] }, null),
    hardenWill({ ...SHADOWED, shadow: 4 }),
  ];
}
