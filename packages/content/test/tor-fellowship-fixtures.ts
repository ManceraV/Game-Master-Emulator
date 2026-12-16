/**
 * Hitos y Fase de Comunidad de The One Ring: cada jugada recorre una rama distinta de las reglas
 * TOR.MILESTONE, TOR.FELLOWSHIP.*, TOR.ADVANCE y TOR.UNDERTAKING
 * (ver packages/engine/test/tor-advancement.test.ts).
 */
import {
  advanceHero,
  awardMilestone,
  computeTorSheet,
  EMPTY_ADVANCEMENT,
  endFellowshipPhase,
  initialTorState,
  NOTHING_RAISED,
  type Outcome,
  spiritualRecovery,
  startFellowshipPhase,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  type TorHeroBuild,
  type TorRestHero,
  undertake,
} from '@gme/engine';

const hobbit: TorHeroBuild = {
  name: 'Pía Tallarrisas',
  culture: 'hobbits-of-the-shire',
  attributeRow: 1,
  cultureFavoured: TOR_CULTURE_DATA['hobbits-of-the-shire'].favouredOptions[0],
  combatPrimary: TOR_CULTURE_DATA['hobbits-of-the-shire'].combatOptions[0],
  combatSecondary: 'swords',
  features: TOR_CULTURE_DATA['hobbits-of-the-shire'].features.slice(0, 2),
  calling: 'treasure-hunter',
  callingFavoured: TOR_CALLING_DATA['treasure-hunter'].favouredOptions.slice(0, 2),
  experienceSkills: {},
  experienceProficiencies: {},
  weapons: ['short-sword', 'bow'],
  armour: 'leather-shirt',
  helm: true,
  shield: 'buckler',
  virtue: 'hardiness',
  reward: 'close-fitting',
  rewardTarget: 'armour',
};

const rest = (patch: Partial<TorRestHero> = {}): TorRestHero => ({
  id: 'h',
  name: 'Pía',
  culture: 'hobbits-of-the-shire',
  strength: 3,
  heart: 6,
  wits: 5,
  virtues: [],
  endurance: 10,
  maxEndurance: 20,
  hope: 4,
  maxHope: 18,
  fatigue: 9,
  wounded: false,
  injuryDays: null,
  skillPoints: 2,
  age: 33,
  ...patch,
});

export function fellowshipOutcomes(): Outcome<unknown>[] {
  const out: Outcome<unknown>[] = [];
  const sheet = computeTorSheet(hobbit);
  const state = { ...initialTorState(sheet), skillPoints: 30, adventurePoints: 30, shadowScars: 1 };
  const subject = { id: 'h', build: hobbit, sheet, state, advancement: EMPTY_ADVANCEMENT };

  out.push(
    awardMilestone('noteworthy-encounter', [
      { id: 'a', name: 'A', skillPoints: 0, adventurePoints: 0 },
    ]),
  );
  // Normal, con un Montaraz y un herido; luego Yule.
  out.push(
    startFellowshipPhase({
      yule: false,
      days: 7,
      heroes: [
        rest(),
        rest({ id: 'r', name: 'Iorlas', culture: 'rangers-of-the-north', heart: 5 }),
        rest({ id: 'w', name: 'Beran', wounded: true, injuryDays: 20 }),
      ],
    }),
  );
  out.push(startFellowshipPhase({ yule: true, days: 90, heroes: [rest()] }));
  out.push(
    spiritualRecovery(2, [
      { id: 'a', name: 'A', culture: 'bardings', shadow: 4 },
      { id: 'e', name: 'Lindir', culture: 'elves-of-lindon', shadow: 4 },
    ]),
  );
  out.push(
    advanceHero(
      { ...subject, raised: NOTHING_RAISED },
      { skills: ['riddle'], proficiencies: ['bows'], wisdom: { virtue: 'confidence' } },
    ),
  );
  const yule = { yule: true, picks: [], callings: [] };
  out.push(undertake(yule, { undertaking: 'heal-scars', heroId: 'h', free: false }, subject, {}));
  const company = { yule: false, picks: [], callings: ['captain' as const] };
  out.push(
    undertake(company, { undertaking: 'gather-rumours', heroId: null, free: false }, null, {}),
  );
  out.push(
    undertake(
      company,
      { undertaking: 'strengthen-fellowship', heroId: null, free: true },
      null,
      {},
    ),
  );
  out.push(endFellowshipPhase(1));
  return out;
}
