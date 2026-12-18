import { describe, expect, it } from 'vitest';
import {
  advanceHero,
  awardMilestone,
  computeTorSheet,
  EMPTY_ADVANCEMENT,
  EngineError,
  endFellowshipPhase,
  heirloomsFor,
  initialTorState,
  journeyEvent,
  levelCost,
  NOTHING_RAISED,
  RULE_IDS,
  scriptedRng,
  spiritualRecovery,
  startFellowshipPhase,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  TOR_LEVEL_COST,
  TOR_MILESTONE_DATA,
  TOR_MILESTONES,
  TOR_UNDERTAKING_DATA,
  TOR_UNDERTAKINGS,
  TOR_VIRTUES,
  type TorAdvanceHero,
  type TorAdvancement,
  type TorHeroBuild,
  type TorRestHero,
  undertake,
  undertakingProblem,
  validateTorBuild,
} from '../src/index.ts';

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

const advanced = (patch: Partial<TorAdvancement>): TorAdvancement => ({
  ...EMPTY_ADVANCEMENT,
  ...patch,
});

function fails(fn: () => unknown, message: RegExp): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(EngineError);
    expect((error as EngineError).message).toMatch(message);
    return;
  }
  throw new Error('no falló');
}

describe('TOR: avance en la hoja', () => {
  const base = computeTorSheet(hobbit);

  it('los costes por nivel son los del libro', () => {
    expect(TOR_LEVEL_COST.slice(1)).toEqual([4, 8, 12, 20, 26, 30]);
    expect(levelCost(2)).toBe(8);
    expect(() => levelCost(7)).toThrow(EngineError);
  });

  it('sin avance, la hoja no cambia', () => {
    expect(computeTorSheet(hobbit, 'company', EMPTY_ADVANCEMENT)).toEqual(base);
  });

  it('suma rangos, Virtudes, Recompensas y rasgos cambiados', () => {
    const swapped = hobbit.features[0];
    if (!swapped) throw new Error('sin rasgo');
    const sheet = computeTorSheet(
      hobbit,
      'company',
      advanced({
        skills: { riddle: 1, scan: 2 },
        proficiencies: { bows: 1 },
        virtues: [
          { virtue: 'confidence' },
          { virtue: 'hardiness' },
          { virtue: 'nimbleness' },
          { virtue: 'prowess', prowess: 'wits' },
          { virtue: 'mastery', mastery: ['song', 'travel'] },
          { virtue: 'three-is-company' },
        ],
        rewards: [
          { reward: 'cunning-make', target: 'helm' },
          { reward: 'reinforced', target: 'shield' },
        ],
        featureSwaps: [{ from: swapped, to: 'wary' }],
      }),
    );
    expect(sheet.skills.riddle.rank).toBe(base.skills.riddle.rank + 1);
    expect(sheet.skills.scan.rank).toBe(base.skills.scan.rank + 2);
    expect(sheet.proficiencies.bows).toBe(base.proficiencies.bows + 1);
    expect(sheet.maxHope).toBe(base.maxHope + 2);
    expect(sheet.maxEndurance).toBe(base.maxEndurance + 2);
    expect(sheet.parry).toBe(base.parry + 1);
    expect(sheet.tn.wits).toBe(base.tn.wits - 1);
    expect(sheet.skills.song.favoured && sheet.skills.travel.favoured).toBe(true);
    expect(sheet.load).toBe(base.load - 2);
    expect(sheet.shieldParry).toBe(base.shieldParry + 1);
    expect(sheet.features).toContain('wary');
    expect(sheet.features).not.toContain(swapped);
  });

  it('las Virtudes culturales de Esperanza suman 1 y el Poni de Bree da Vigor 4', () => {
    const bree: TorHeroBuild = { ...hobbit, culture: 'men-of-bree' };
    const plain = computeTorSheet(bree);
    const pony = computeTorSheet(bree, 'company', advanced({ virtues: [{ virtue: 'bree-pony' }] }));
    expect(pony.maxHope).toBe(plain.maxHope + 1);
    expect(pony.mountVigour).toBe(4);
  });

  it('la hoja de un libro trae su Experiencia previa y otra habilidad Favorecida', () => {
    const untrained = Object.entries(TOR_CULTURE_DATA['hobbits-of-the-shire'].skills)
      .filter(([, rank]) => rank === 0)
      .map(([skill]) => skill)
      .slice(0, 4);
    // Cuatro habilidades a rango 2: 12 puntos, más de los 10 de una Compañía.
    const spent: TorHeroBuild = {
      ...hobbit,
      experienceSkills: Object.fromEntries(untrained.map((skill) => [skill, 2])),
    };
    const over = validateTorBuild(spent, 'company')[0];
    expect(over?.code).toBe('experienceOverBudget');
    const book: TorHeroBuild = { ...spent, fromBook: { experience: 13, favoured: ['athletics'] } };
    expect(validateTorBuild(book, 'company')).toEqual([]);
    const sheet = computeTorSheet(book, 'company');
    expect(sheet.experienceBudget).toBe(13);
    expect(sheet.skills.athletics.favoured).toBe(true);
    // En solitario hay 15: el libro no baja lo que da el modo.
    expect(computeTorSheet(book, 'solo').experienceBudget).toBe(15);
    expect(computeTorSheet({ ...book, fromBook: {} }, 'company').experienceBudget).toBe(10);
  });

  it('un heredero usa la reserva, el nivel de vida del padre y una habilidad heredada', () => {
    const untrained = Object.entries(TOR_CULTURE_DATA['hobbits-of-the-shire'].skills)
      .filter(([, rank]) => rank === 0)
      .map(([skill]) => skill)
      .slice(0, 2);
    const heir: TorHeroBuild = {
      ...hobbit,
      heir: { parentName: 'Tío Bolsón', heritage: 'craft', standard: 'rich', budget: 18 },
      experienceSkills: Object.fromEntries(untrained.map((skill) => [skill, 2])),
    };
    const sheet = computeTorSheet(heir);
    expect(sheet.experienceBudget).toBe(18);
    expect(sheet.standard).toBe('rich');
    expect(sheet.skills.craft.favoured).toBe(true);
    expect(validateTorBuild(heir)).toEqual([]);
    const origin = heir.heir;
    if (!origin) throw new Error('sin heredero');
    expect(validateTorBuild({ ...heir, heir: { ...origin, budget: 2 } })[0]?.code).toBe(
      'experienceOverBudget',
    );
    expect(heirloomsFor(14)).toBe(0);
    expect(heirloomsFor(15)).toBe(1);
    expect(heirloomsFor(20)).toBe(2);
  });

  it('hay una Virtud por cada id de nombres', () => {
    expect(TOR_VIRTUES).toHaveLength(42);
    expect(new Set(TOR_VIRTUES).size).toBe(42);
  });
});

describe('TOR: hitos', () => {
  const heroes = [
    { id: 'a', name: 'A', skillPoints: 0, adventurePoints: 3 },
    { id: 'b', name: 'B', skillPoints: 999, adventurePoints: 1000 },
  ];

  it('cada hito da sus puntos a todos los presentes', () => {
    expect(TOR_MILESTONES).toHaveLength(10);
    const out = awardMilestone('complete-patron-mission', heroes);
    expect(out.value.heroes).toEqual([
      {
        heroId: 'a',
        heroName: 'A',
        skillPoints: { from: 0, to: 1 },
        adventurePoints: { from: 3, to: 4 },
      },
      {
        heroId: 'b',
        heroName: 'B',
        skillPoints: { from: 999, to: 1000 },
        adventurePoints: { from: 1000, to: 1000 },
      },
    ]);
    expect(out.rolls).toEqual([]);
    expect(out.trace[0]?.rule).toBe('TOR.MILESTONE');
    expect(TOR_MILESTONE_DATA['complete-meaningful-journey']).toMatchObject({ skillPoints: 2 });
  });

  it('un objetivo personal es de un solo héroe', () => {
    fails(() => awardMilestone('achieve-personal-goal', heroes), /un solo héroe/);
    fails(() => awardMilestone('noteworthy-encounter', []), /al menos un héroe/);
    expect(awardMilestone('achieve-personal-goal', heroes.slice(0, 1)).value.heroes).toHaveLength(
      1,
    );
  });
});

describe('TOR: Fase de Comunidad', () => {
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

  it('una Fase normal devuelve CORAZÓN de Esperanza, todo el Aguante y la Fatiga por días', () => {
    const out = startFellowshipPhase({ yule: false, days: 7, heroes: [rest()] });
    expect(out.value.days).toBe(7);
    expect(out.value.heroes[0]).toMatchObject({
      hope: { from: 4, to: 10 },
      endurance: { from: 10, to: 20 },
      fatigue: { from: 9, to: 2 },
      wounded: false,
      skillPoints: { from: 2, to: 2 },
      age: null,
    });
    expect(startFellowshipPhase({ yule: false, days: 1, heroes: [] }).value.days).toBe(7);
  });

  it('Yule: toda la Esperanza, +INGENIO puntos de Habilidad y un año más', () => {
    const out = startFellowshipPhase({ yule: true, days: 7, heroes: [rest()] });
    expect(out.value).toMatchObject({ yule: true, days: 90 });
    expect(out.value.heroes[0]).toMatchObject({
      hope: { to: 18 },
      skillPoints: { from: 2, to: 7 },
      age: { from: 33, to: 34 },
      fatigue: { to: 0 },
    });
    expect(out.trace.map((s) => s.rule)).toEqual([
      'TOR.FELLOWSHIP',
      'TOR.FELLOWSHIP.REST',
      'TOR.FELLOWSHIP.YULE',
    ]);
  });

  it('Montaraces: como mucho la mitad de CORAZÓN; El arte de fumar suma 1', () => {
    const ranger = startFellowshipPhase({
      yule: true,
      days: 7,
      heroes: [rest({ culture: 'rangers-of-the-north', heart: 5 })],
    });
    expect(ranger.value.heroes[0]?.hope).toEqual({ from: 4, to: 7 });
    const smoker = startFellowshipPhase({
      yule: false,
      days: 7,
      heroes: [rest({ virtues: ['the-art-of-smoking'] })],
    });
    expect(smoker.value.heroes[0]?.hope).toEqual({ from: 4, to: 11 });
  });

  it('las heridas sanan si bastan los días', () => {
    const short = startFellowshipPhase({
      yule: false,
      days: 7,
      heroes: [rest({ wounded: true, injuryDays: 10, endurance: 2 })],
    });
    expect(short.value.heroes[0]).toMatchObject({
      wounded: true,
      injuryDays: 3,
      endurance: { to: 20 },
    });
    const long = startFellowshipPhase({
      yule: false,
      days: 30,
      heroes: [rest({ wounded: true, injuryDays: 10, endurance: 2 })],
    });
    expect(long.value.heroes[0]).toMatchObject({ wounded: false, injuryDays: null });
  });

  it('la recuperación espiritual quita Sombra; los Elfos, como mucho 1', () => {
    const out = spiritualRecovery(2, [
      { id: 'a', name: 'A', culture: 'bardings', shadow: 5 },
      { id: 'b', name: 'B', culture: 'elves-of-lindon', shadow: 5 },
      { id: 'c', name: 'C', culture: 'bardings', shadow: 1 },
    ]);
    expect(out.value.heroes.map((h) => h.removed)).toEqual([2, 1, 1]);
    expect(out.value.heroes[0]?.shadow).toEqual({ from: 5, to: 3 });
    fails(() => spiritualRecovery(4, []), /de 0 a 3/);
  });

  it('al acabar, el Ojo vuelve a su valor inicial', () => {
    const out = endFellowshipPhase(3);
    expect(out.value.eyeAfter).toBe(3);
    expect(out.trace[0]).toEqual({ rule: 'TOR.FELLOWSHIP.END', params: { eye: 3 } });
  });
});

describe('TOR: mejoras', () => {
  const sheet = computeTorSheet(hobbit);
  const hero = (patch: Partial<TorAdvanceHero> = {}): TorAdvanceHero => ({
    id: 'h',
    build: hobbit,
    sheet,
    state: { ...initialTorState(sheet), skillPoints: 30, adventurePoints: 30 },
    advancement: EMPTY_ADVANCEMENT,
    raised: NOTHING_RAISED,
    ...patch,
  });

  it('compra habilidades con puntos de Habilidad y el resto con puntos de Aventura', () => {
    const riddle = sheet.skills.riddle.rank;
    const bows = sheet.proficiencies.bows;
    const out = advanceHero(hero(), {
      skills: ['riddle'],
      proficiencies: ['bows'],
      valour: { reward: 'keen', target: 'short-sword' },
    });
    const v = out.value.value;
    expect(v.skills).toEqual([
      { skill: 'riddle', from: riddle, to: riddle + 1, cost: levelCost(riddle + 1) },
    ]);
    expect(v.proficiencies[0]).toMatchObject({ from: bows, to: bows + 1 });
    expect(v.valour).toMatchObject({ from: 1, to: 2, cost: 8 });
    expect(v.skillPoints).toEqual({ from: 30, to: 30 - levelCost(riddle + 1) });
    expect(v.adventurePoints).toEqual({ from: 30, to: 30 - levelCost(bows + 1) - 8 });
    expect(out.value.state.valour).toBe(2);
    expect(out.value.advancement).toMatchObject({
      skills: { riddle: 1 },
      proficiencies: { bows: 1 },
      rewards: [{ reward: 'keen', target: 'short-sword' }],
    });
    expect(out.value.raised).toEqual({
      skills: ['riddle'],
      proficiencies: ['bows'],
      trait: 'valour',
    });
    expect(out.trace.every((s) => s.rule === 'TOR.ADVANCE')).toBe(true);
  });

  it('respeta los límites de cada Fase y los puntos', () => {
    fails(() => advanceHero(hero(), {}), /al menos una mejora/);
    fails(
      () =>
        advanceHero(hero({ raised: { ...NOTHING_RAISED, skills: ['riddle'] } }), {
          skills: ['riddle'],
        }),
      /ya subió/,
    );
    fails(
      () =>
        advanceHero(hero(), {
          valour: { reward: 'keen', target: 'bow' },
          wisdom: { virtue: 'confidence' },
        }),
      /no los dos/,
    );
    fails(
      () =>
        advanceHero(hero({ raised: { ...NOTHING_RAISED, trait: 'wisdom' } }), {
          valour: { reward: 'keen', target: 'bow' },
        }),
      /ya subió VALOR o SABIDURÍA/,
    );
    fails(
      () =>
        advanceHero(hero({ state: { ...initialTorState(sheet), skillPoints: 1 } }), {
          skills: ['riddle'],
        }),
      /puntos de Habilidad/,
    );
    fails(
      () =>
        advanceHero(hero({ state: { ...hero().state, wisdom: 6 } }), {
          wisdom: { virtue: 'confidence' },
        }),
      /como mucho a 6/,
    );
  });

  it('comprueba la Recompensa y la Virtud', () => {
    fails(
      () => advanceHero(hero(), { valour: { reward: 'close-fitting', target: 'armour' } }),
      /una sola vez/,
    );
    fails(() => advanceHero(hero(), { valour: { reward: 'keen', target: 'spear' } }), /no lleva/);
    fails(
      () => advanceHero(hero(), { valour: { reward: 'keen', target: 'helm' } }),
      /no se aplica/,
    );
    fails(() => advanceHero(hero(), { wisdom: { virtue: 'baruk-khazad' } }), /otra cultura/);
    fails(() => advanceHero(hero(), { wisdom: { virtue: 'prowess' } }), /atributo/);
    fails(
      () =>
        advanceHero(hero(), {
          wisdom: { virtue: 'mastery', mastery: [hobbit.cultureFavoured, 'song'] },
        }),
      /aún no sean Favorecidas/,
    );
    const cultural = advanceHero(hero(), { wisdom: { virtue: 'small-folk' } }).value;
    expect(cultural.advancement.virtues).toEqual([{ virtue: 'small-folk' }]);
    fails(
      () =>
        advanceHero(hero({ advancement: cultural.advancement }), {
          wisdom: { virtue: 'small-folk' },
        }),
      /ya la tiene/,
    );
    const twice = advanceHero(
      hero({ advancement: advanced({ virtues: [{ virtue: 'confidence' }] }) }),
      {
        wisdom: { virtue: 'confidence' },
      },
    );
    expect(twice.value.advancement.virtues).toHaveLength(2);
  });
});

describe('TOR: empresas', () => {
  const company = { yule: false, picks: [], callings: ['captain' as const] };

  it('una Fase normal: una empresa de la Compañía y la gratuita de su vocación', () => {
    expect(TOR_UNDERTAKINGS).toHaveLength(9);
    expect(
      undertakingProblem(company, { undertaking: 'gather-rumours', heroId: null, free: false }),
    ).toBeNull();
    expect(
      undertakingProblem(company, { undertaking: 'heal-scars', heroId: 'h', free: false }),
    ).toBe('yuleOnly');
    expect(
      undertakingProblem(company, {
        undertaking: 'strengthen-fellowship',
        heroId: null,
        free: true,
      }),
    ).toBeNull();
    expect(
      undertakingProblem(company, { undertaking: 'write-a-song', heroId: null, free: true }),
    ).toBe('freeNotAvailable');
    const picks = [{ undertaking: 'gather-rumours' as const, heroId: null, free: false }];
    expect(
      undertakingProblem(
        { ...company, picks },
        { undertaking: 'ponder-maps', heroId: null, free: false },
      ),
    ).toBe('regularUsed');
    expect(
      undertakingProblem(
        { ...company, picks, callings: ['warden'] },
        { undertaking: 'gather-rumours', heroId: null, free: true },
      ),
    ).toBe('alreadyChosen');
  });

  it('Yule: una por héroe; las de Yule se pueden repetir', () => {
    const yule = {
      yule: true,
      callings: [],
      picks: [{ undertaking: 'heal-scars' as const, heroId: 'a', free: false }],
    };
    expect(
      undertakingProblem(yule, { undertaking: 'heal-scars', heroId: 'b', free: false }),
    ).toBeNull();
    expect(undertakingProblem(yule, { undertaking: 'ponder-maps', heroId: 'a', free: false })).toBe(
      'heroUsed',
    );
    expect(
      undertakingProblem(yule, { undertaking: 'ponder-maps', heroId: null, free: false }),
    ).toBe('heroRequired');
    expect(TOR_UNDERTAKING_DATA['raise-heir']).toMatchObject({ yule: true, hero: true });
  });

  const sheet = computeTorSheet(hobbit);
  const subject = {
    id: 'h',
    build: hobbit,
    sheet,
    state: { ...initialTorState(sheet), adventurePoints: 12, treasure: 7, shadowScars: 2 },
    advancement: EMPTY_ADVANCEMENT,
  };
  const yule = { yule: true, picks: [], callings: [] };
  const pick = (undertaking: (typeof TOR_UNDERTAKINGS)[number]) => ({
    undertaking,
    heroId: 'h',
    free: false,
  });

  it('curar cicatrices cuesta 5 puntos de Aventura', () => {
    const out = undertake(yule, pick('heal-scars'), subject, {}).value;
    expect(out.state).toMatchObject({ shadowScars: 1, adventurePoints: 7 });
    expect(out.value.shadowScars).toEqual({ from: 2, to: 1 });
  });

  it('criar un heredero: nombre la primera vez, Tesoro y puntos, como mucho 20', () => {
    fails(() => undertake(yule, pick('raise-heir'), subject, { amount: 5 }), /nombre/);
    const out = undertake(yule, pick('raise-heir'), subject, {
      heirName: 'Bilbo',
      amount: 5,
    }).value;
    expect(out.advancement?.heir).toEqual({ name: 'Bilbo', reserve: 5 });
    expect(out.state).toMatchObject({ treasure: 2, adventurePoints: 7 });
    const almost = {
      ...subject,
      advancement: advanced({ heir: { name: 'Bilbo', reserve: 18 } }),
    };
    const capped = undertake(yule, pick('raise-heir'), almost, { amount: 5 }).value;
    expect(capped.value.heir).toEqual({ name: 'Bilbo', amount: 2, reserve: { from: 18, to: 20 } });
  });

  it('contar una historia cambia un rasgo', () => {
    const from = sheet.features[0];
    if (!from) throw new Error('sin rasgo');
    const out = undertake(yule, pick('recount-story'), subject, {
      featureFrom: from,
      featureTo: 'wary',
    }).value;
    expect(out.advancement?.featureSwaps).toEqual([{ from, to: 'wary' }]);
    fails(
      () =>
        undertake(yule, pick('recount-story'), subject, { featureFrom: 'wary', featureTo: 'bold' }),
      /no tiene ese rasgo/,
    );
  });

  it('Mecenas y canción quedan en el valor para la Compañía', () => {
    const patron = undertake(
      company,
      { undertaking: 'meet-patron', heroId: null, free: false },
      null,
      {
        patron: 'gandalf',
      },
    ).value;
    expect(patron.value.patron).toBe('gandalf');
    expect(patron.state).toBeNull();
    const song = undertake(
      company,
      { undertaking: 'write-a-song', heroId: null, free: false },
      null,
      {
        songKind: 'walking',
        songTitle: '  La Senda Verde ',
      },
    ).value;
    expect(song.value.song).toEqual({ kind: 'walking', title: 'La Senda Verde' });
  });
});

describe('TOR: mapas estudiados', () => {
  it('+1 al dado de Proeza del suceso de viaje', () => {
    // Región fronteriza: dos dados de Proeza, el mejor (3 y 2 → 3; +1 → 4, Contratiempo).
    const out = journeyEvent(scriptedRng([3, 2, 1]), 'border', null, 1);
    expect(out.value).toMatchObject({ face: 4, event: 'mishap', featBonus: 1 });
    const eye = journeyEvent(scriptedRng([11, 11, 1]), 'border', null, 1);
    expect(eye.value.face).toBe('eye');
  });

  it('las reglas nuevas están en RULE_IDS', () => {
    for (const id of [
      'TOR.MILESTONE',
      'TOR.FELLOWSHIP',
      'TOR.FELLOWSHIP.REST',
      'TOR.FELLOWSHIP.YULE',
      'TOR.FELLOWSHIP.SHADOW',
      'TOR.ADVANCE',
      'TOR.UNDERTAKING',
      'TOR.FELLOWSHIP.END',
    ]) {
      expect(RULE_IDS).toContain(id);
    }
  });
});
