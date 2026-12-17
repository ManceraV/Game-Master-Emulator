/**
 * Virtudes, descansos y daño fuera de combate: una jugada real del motor por cada efecto que cuenta
 * la regla TOR.VIRTUE y por cada forma de TOR.REST, TOR.HARM y TOR.HARM.ZERO (ver
 * packages/engine/test/tor-virtues.test.ts y tor-rest.test.ts).
 */
import {
  combatTask,
  councilRoll,
  endCombat,
  foeAttack,
  heroAttack,
  journeyEvent,
  type Outcome,
  rollVirtues,
  scriptedRng,
  sourceOfInjury,
  takeRest,
  type TorCombatHero,
  type TorCouncilState,
  type TorHarmedHero,
  type TorRestingHero,
  type TorRollVirtue,
  type TorSkill,
  type TorVirtue,
  type TorVirtueMoment,
} from '@gme/engine';
import { begin, combatHero, first, toughStats } from './tor-combat-fixtures.ts';

const rng = (...values: number[]) => scriptedRng(values);

/** Una tirada fuera de combate con una Virtud elegida, o solo con las que siempre valen. */
export function virtueRoll(
  virtues: TorVirtue[],
  virtue?: TorRollVirtue,
  moment: Partial<TorVirtueMoment> = {},
  skill: TorSkill = 'explore',
) {
  return rollVirtues({
    hero: { virtues, wisdom: 2, uses: {}, brokenSpells: [] },
    roll: {
      kind: 'shadow',
      shadowSource: 'dread',
      weary: true,
      miserable: false,
      wounded: false,
    },
    chosen: virtue && {
      virtue,
      moment: { attack: false, skill, scene: 'journey', phase: 'adventuring', ...moment },
    },
    hope: 'hope',
  });
}

export const resting = (o: Partial<TorRestingHero> = {}): TorRestingHero => ({
  id: 'a',
  name: 'Pía',
  strength: 4,
  wisdom: 2,
  virtues: [],
  endurance: 5,
  maxEndurance: 20,
  hope: 3,
  maxHope: 10,
  fatigue: 2,
  wounded: false,
  ...o,
});

export const harmed = (o: Partial<TorHarmedHero> = {}): TorHarmedHero => ({
  id: 'a',
  name: 'Pía',
  virtues: [],
  endurance: 12,
  maxHope: 10,
  wounded: false,
  injuryDays: null,
  highDestiny: false,
  ...o,
});

const council: TorCouncilState = {
  goal: 'Que el alcalde abra el puente',
  audience: 'El alcalde',
  resistance: 3,
  attitude: 'open',
  timeLimit: null,
  attempts: 0,
  successes: 0,
  introductionFailed: false,
  spokespersonId: null,
};

export function virtueOutcomes(): Outcome<unknown>[] {
  const hero = (virtues: TorVirtue[], o: Partial<TorCombatHero> = {}) =>
    combatHero('a', { virtues, highDestiny: virtues.includes('high-destiny'), ...o });
  const foe = (o: Parameters<typeof toughStats>[0] = {}) => [
    { stats: toughStats({ endurance: 30, ...o }), name: 'Trasgo' },
  ];
  const wrath = hero(['gleam-of-wrath']);
  const archer = hero(['fierce-shot'], { weapons: ['bow'] });
  const hobbit = hero(['small-folk', 'tough-as-old-tree-roots']);
  const destined = hero(['high-destiny']);
  const dwarf = hero(['baruk-khazad']);
  const brave = hero(['defiance'], { vitals: { ...hero([]).vitals, endurance: 10 } });
  const wounding = [11, 6, 1, 1, 1, 1, 1];

  return [
    virtueRoll(['strength-of-will', 'brave-at-a-pinch']),
    virtueRoll(['desperate-courage'], 'desperate-courage'),
    virtueRoll(['elbereth-gilthoniel'], 'elbereth-gilthoniel'),
    virtueRoll(['ways-of-the-wild'], 'ways-of-the-wild'),
    virtueRoll(['dwarf-friend'], 'dwarf-friend', { scene: 'council', interaction: true }),
    virtueRoll(
      ['strange-as-news-from-bree'],
      'strange-as-news-from-bree',
      { scene: null, phase: 'fellowship' },
      'riddle',
    ),
    first(
      heroAttack(
        rng(9, 6, 6, 1, 1, 1, 1),
        begin([wrath], foe({ poolMax: 4 }), { a: 'forward' }),
        [wrath],
        {
          heroId: 'a',
        },
      ),
    ),
    first(
      heroAttack(
        rng(10, 6, 5, 1, 1, 1, 1, 1),
        begin([archer], foe({ armour: 1 }), { a: 'skirmish' }),
        [archer],
        { heroId: 'a', volley: true },
      ),
    ),
    first(
      heroAttack(rng(2, 9, 4, 4, 4, 1, 1), begin([dwarf], foe(), { a: 'forward' }), [dwarf], {
        heroId: 'a',
        virtue: 'baruk-khazad',
      }),
    ),
    first(
      foeAttack(rng(...wounding, 8, 3), begin([hobbit], foe(), { a: 'open' }), [hobbit], {
        foeId: 'f1',
      }),
    ),
    first(
      foeAttack(rng(...wounding, 11), begin([destined], foe(), { a: 'open' }), [destined], {
        foeId: 'f1',
      }),
    ),
    first(
      combatTask(rng(10, 6, 6), begin([dwarf], foe(), { a: 'forward' }), [dwarf], {
        heroId: 'a',
        task: 'intimidate-foe',
        secondary: true,
      }),
    ),
    first(endCombat(begin([brave], foe(), { a: 'open' }), [brave], 'victory')),
    journeyEvent(rng(5, 9, 3), 'dark', null, 0, 'pair', true),
    councilRoll(council, { success: true, icons: 1 }, 'a', { extraTime: 1 }),
    takeRest({ kind: 'short', refuge: false, heroes: [resting({ virtues: ['elvish-dreams'] })] }),
    takeRest({ kind: 'prolonged', refuge: true, heroes: [resting({ wounded: true })] }),
    sourceOfInjury(rng(3), harmed(), 'fire', 'severe'),
    sourceOfInjury(rng(12), harmed(), 'poison', 'severe'),
    sourceOfInjury(rng(11), harmed(), 'cold', 'severe'),
  ];
}
