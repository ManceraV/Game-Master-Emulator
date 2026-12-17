import { describe, expect, it } from 'vitest';
import {
  combatTask,
  councilDice,
  councilRoll,
  endCombat,
  foeAttack,
  foesAct,
  heroAttack,
  heroVirtueIds,
  journeyEvent,
  journeyFatigue,
  nextRound,
  passiveVirtues,
  refreshVirtueUses,
  scriptedRng,
  secondaryTaskVirtue,
  setStances,
  spendRollVirtue,
  startCombat,
  TOR_ROLL_VIRTUES,
  TOR_SKILLS,
  type TorCombatHero,
  type TorCombatStartInput,
  type TorCombatState,
  type TorCouncilState,
  type TorFoeStats,
  type TorVirtue,
  type TorVirtueHero,
  type TorVirtueMoment,
  usableRollVirtues,
  virtueNeedsHope,
} from '../src/index.ts';

const rng = (...values: number[]) => scriptedRng(values);

const SKILLS = Object.fromEntries(
  TOR_SKILLS.map((s) => [s, { dice: 2, tn: 14, favoured: false }]),
) as TorCombatHero['skills'];

function hero(
  id: string,
  virtues: TorVirtue[],
  o: Partial<TorCombatHero> = {},
  vitals: Partial<TorCombatHero['vitals']> = {},
): TorCombatHero {
  return {
    id,
    name: id.toUpperCase(),
    culture: 'bardings',
    strength: 5,
    strengthTn: 15,
    heartTn: 16,
    witsTn: 16,
    parry: 12,
    shieldParry: 0,
    shieldEnhanced: false,
    protection: 3,
    protectionBonus: 0,
    proficiencies: { axes: 1, bows: 1, spears: 1, swords: 1 },
    weapons: ['sword', 'bow'],
    weaponRewards: {},
    dourHanded: 0,
    virtues,
    virtueUses: {},
    brokenSpells: [],
    highDestiny: virtues.includes('high-destiny'),
    heart: 4,
    focus: null,
    valour: 2,
    valourFavoured: false,
    wisdom: 2,
    wisdomFavoured: false,
    skills: SKILLS,
    vitals: {
      endurance: 20,
      maxEndurance: 20,
      load: 5,
      fatigue: 0,
      hope: 8,
      maxHope: 10,
      shadow: 0,
      shadowScars: 0,
      wounded: false,
      injuryDays: null,
      ...vitals,
    },
    ...o,
  };
}

const foe = (o: Partial<TorFoeStats> = {}): TorFoeStats => ({
  attributeLevel: 3,
  endurance: 30,
  might: 1,
  pool: 'hate',
  poolMax: 0,
  parry: 0,
  armour: 1,
  attacks: [{ id: 'club', rating: 1, damage: 3, injury: 12, specials: [], ranged: false }],
  abilities: [],
  family: 'orcs',
  size: 'normal',
  fearPoints: 0,
  hatred: null,
  ...o,
});

const begin = (
  heroes: TorCombatHero[],
  stats: TorFoeStats = foe(),
  extra: Partial<TorCombatStartInput> = {},
): TorCombatState => startCombat(heroes, { foes: [{ stats, name: 'X' }], ...extra }).combat;

const first = <T>(result: { results: { value: T }[] }): T => {
  const value = result.results[0]?.value;
  if (value === undefined) throw new Error('Sin resultado');
  return value;
};

describe('Virtudes que se aplican solas', () => {
  const roll = { weary: false, miserable: false, wounded: false };

  it('contra la Sombra: dados y Favorecida según la fuente', () => {
    const virtues: TorVirtue[] = ['strength-of-will', 'untameable-spirit', 'against-the-unseen'];
    const dread = passiveVirtues(virtues, { kind: 'shadow', shadowSource: 'dread', ...roll });
    expect(dread).toMatchObject({ dice: 1, favoured: true });
    expect(dread.virtues).toEqual(['strength-of-will', 'against-the-unseen']);
    expect(
      passiveVirtues(virtues, { kind: 'shadow', shadowSource: 'dread', spirit: true, ...roll }),
    ).toMatchObject({ dice: 2, favoured: true });
    expect(
      passiveVirtues(virtues, { kind: 'shadow', shadowSource: 'sorcery', ...roll }),
    ).toMatchObject({ dice: 1, favoured: false, virtues: ['untameable-spirit'] });
    // La codicia no es miedo ni hechicería, y una tirada de VALOR corriente tampoco cuenta.
    expect(
      passiveVirtues(virtues, { kind: 'shadow', shadowSource: 'greed', ...roll }),
    ).toMatchObject({ dice: 0, favoured: false, virtues: [] });
    expect(passiveVirtues(virtues, { kind: 'valour', ...roll }).virtues).toEqual([]);
    // Sin decir la fuente, es Miedo.
    expect(passiveVirtues(['strength-of-will'], { kind: 'shadow', ...roll }).dice).toBe(1);
  });

  it('«Duro como la piedra» protege mientras no esté Abatido', () => {
    expect(passiveVirtues(['stone-hard'], { kind: 'protection', ...roll }).favoured).toBe(true);
    expect(
      passiveVirtues(['stone-hard'], { kind: 'protection', ...roll, miserable: true }).favoured,
    ).toBe(false);
  });

  it('quién está Inspirado', () => {
    const brave = (o: object) =>
      passiveVirtues(['brave-at-a-pinch'], { kind: 'skill', ...roll, ...o }).inspiredBy;
    expect(brave({})).toBeNull();
    expect(brave({ weary: true })).toBe('brave-at-a-pinch');
    expect(brave({ miserable: true })).toBe('brave-at-a-pinch');
    expect(brave({ wounded: true })).toBe('brave-at-a-pinch');
    const dark = (d: boolean) =>
      passiveVirtues(['dark-for-dark-business'], { kind: 'skill', dark: d, ...roll }).inspiredBy;
    expect(dark(false)).toBeNull();
    expect(dark(true)).toBe('dark-for-dark-business');
  });

  it('reúne la de creación, las ganadas y las apuntadas a mano', () => {
    const build = { virtue: 'hardiness' } as Parameters<typeof heroVirtueIds>[0];
    const advancement = {
      virtues: [{ virtue: 'cram' }],
    } as unknown as Parameters<typeof heroVirtueIds>[1];
    expect(heroVirtueIds(build, advancement)).toEqual(['hardiness', 'cram']);
    expect(
      heroVirtueIds(build, advancement, { extraVirtues: ['stone-hard', 'Algo propio'] }),
    ).toEqual(['hardiness', 'cram', 'stone-hard']);
  });
});

describe('Virtudes que elige el jugador', () => {
  const own = (o: Partial<TorVirtueHero> = {}): TorVirtueHero => ({
    virtues: [...TOR_ROLL_VIRTUES],
    wisdom: 2,
    uses: {},
    brokenSpells: [],
    ...o,
  });
  const at = (o: Partial<TorVirtueMoment> = {}): TorVirtueMoment => ({
    attack: false,
    skill: null,
    scene: null,
    phase: 'adventuring',
    ...o,
  });

  it('«¡Elbereth Gilthoniel!»: tantas veces como SABIDURÍA en cada Fase de Aventuras', () => {
    let uses: Record<string, number> = {};
    for (let i = 0; i < 2; i += 1) {
      const spent = spendRollVirtue(own({ uses }), 'elbereth-gilthoniel', at());
      expect(spent.effect).toMatchObject({ inspired: true, magical: false, shadow: 0 });
      uses = spent.uses;
    }
    expect(() => spendRollVirtue(own({ uses }), 'elbereth-gilthoniel', at())).toThrow(
      /ya se gastó/,
    );
    expect(() =>
      spendRollVirtue(own(), 'elbereth-gilthoniel', at({ phase: 'fellowship' })),
    ).toThrow(/esta fase/);
    expect(refreshVirtueUses(uses, 'combat')).toEqual(uses);
    expect(refreshVirtueUses(uses, 'fellowship')).toEqual({});
  });

  it('«El lenguaje de los pájaros»: una vez por combate, consejo y viaje, al aire libre', () => {
    const { uses } = spendRollVirtue(own(), 'the-language-of-birds', at({ scene: 'combat' }));
    expect(uses).toEqual({ 'the-language-of-birds@combat': 1 });
    const again =
      (scene: TorVirtueMoment['scene'], o: Partial<TorVirtueMoment> = {}) =>
      () =>
        spendRollVirtue(own({ uses }), 'the-language-of-birds', at({ scene, ...o }));
    expect(again('combat')).toThrow(/ya se gastó/);
    expect(again('journey')).not.toThrow();
    expect(again('council', { cramped: true })).toThrow(/aire libre/);
    expect(again(null)).toThrow(/combate, un consejo o un viaje/);
    expect(refreshVirtueUses(uses, 'council')).toEqual(uses);
    expect(refreshVirtueUses(uses, 'combat')).toEqual({});
  });

  it('«Hechizos rotos»: la primera vez marca la habilidad de ese atributo', () => {
    const spent = spendRollVirtue(own(), 'broken-spells', at({ skill: 'awe' }));
    expect(spent.effect.magical).toBe(true);
    expect(spent.brokenSpells).toEqual(['awe']);
    const marked = own({ brokenSpells: ['awe'] });
    expect(spendRollVirtue(marked, 'broken-spells', at({ skill: 'awe' })).brokenSpells).toEqual([
      'awe',
    ]);
    // Otra de FUERZA ya no; una de INGENIO, sí.
    expect(() => spendRollVirtue(marked, 'broken-spells', at({ skill: 'craft' }))).toThrow(
      /otra habilidad marcada/,
    );
    expect(spendRollVirtue(marked, 'broken-spells', at({ skill: 'riddle' })).brokenSpells).toEqual([
      'awe',
      'riddle',
    ]);
    expect(() => spendRollVirtue(marked, 'broken-spells', at())).toThrow(/no sirve/);
  });

  it('cada una pide su tirada', () => {
    expect(usableRollVirtues(own(), at({ skill: 'travel', scene: 'journey' }))).toEqual([
      'desperate-courage',
      'elbereth-gilthoniel',
      'the-language-of-birds',
      'broken-spells',
      'ways-of-the-wild',
    ]);
    expect(
      usableRollVirtues(own(), at({ skill: 'riddle', scene: 'council', interaction: true })),
    ).toContain('dwarf-friend');
    expect(usableRollVirtues(own(), at({ skill: 'riddle', phase: 'fellowship' }))).toEqual([
      'desperate-courage',
      'broken-spells',
      'strange-as-news-from-bree',
    ]);
    expect(usableRollVirtues(own({ virtues: [] }), at({ skill: 'travel' }))).toEqual([]);
    expect(() => spendRollVirtue(own({ virtues: [] }), 'ways-of-the-wild', at())).toThrow(
      /no tiene esa Virtud/,
    );
    expect(() => spendRollVirtue(own(), 'ways-of-the-wild', at({ skill: 'awe' }))).toThrow(
      /no sirve/,
    );
    expect(() => spendRollVirtue(own(), 'baruk-khazad', at({ attack: true }))).toThrow(
      /Adelantada/,
    );
    expect(() => spendRollVirtue(own(), 'dwarf-friend', at())).toThrow(/Interacción/);
  });

  it('«Extraño como noticias de Bree»: una vez por Fase de Comunidad', () => {
    const moment = at({ skill: 'insight', phase: 'fellowship' });
    const spent = spendRollVirtue(own(), 'strange-as-news-from-bree', moment);
    expect(spent.effect.rumour).toBe(true);
    expect(() =>
      spendRollVirtue(own({ uses: spent.uses }), 'strange-as-news-from-bree', moment),
    ).toThrow(/ya se gastó/);
  });

  it('cuáles gastan Esperanza', () => {
    expect(TOR_ROLL_VIRTUES.filter(virtueNeedsHope)).toEqual([
      'desperate-courage',
      'elbereth-gilthoniel',
      'the-language-of-birds',
      'broken-spells',
      'ways-of-the-wild',
    ]);
  });
});

describe('Virtudes en el ataque de un héroe', () => {
  it('«Matadragones»: Favorecida contra Poder 2 o más', () => {
    const h = hero('a', ['dragon-slayer']);
    const big = heroAttack(rng(2, 9, 4), begin([h], foe({ might: 2 })), [h], { heroId: 'a' });
    expect(first(big).roll?.feat).toMatchObject({ mode: 'favoured', kept: 9 });
    expect(first(big).virtues).toEqual(['dragon-slayer']);
    const small = heroAttack(rng(2, 4), begin([h]), [h], { heroId: 'a' });
    expect(first(small).roll?.feat?.mode).toBe('normal');
    expect(first(small).virtues).toEqual([]);
    // Huir no es atacar.
    const flee = begin([h], foe({ might: 2 }), { stances: { a: 'defensive' } });
    expect(first(heroAttack(rng(2, 4), flee, [h], { heroId: 'a', escape: true })).virtues).toEqual(
      [],
    );
  });

  it('«Certero» y «Tiro feroz»: a distancia', () => {
    const h = hero('a', ['sure-at-the-mark', 'fierce-shot'], { weapons: ['bow'] });
    const combat = begin([h], foe(), { stances: { a: 'skirmish' } });
    // Proeza 3 y 10 (Favorecida) y un 5: perfora. La Protección, 8 y runa, se queda con la runa (0).
    const shot = heroAttack(rng(3, 10, 5, 8, 12, 2), combat, [h], { heroId: 'a', volley: true });
    const value = first(shot);
    expect(value.roll?.feat).toMatchObject({ mode: 'favoured', kept: 10 });
    expect(value.protection?.roll.feat).toMatchObject({ mode: 'illFavoured', kept: 'rune' });
    expect(value.virtues).toEqual(['sure-at-the-mark', 'fierce-shot']);
  });

  it('«Destello de ira»: quita Odio al acertar, y más con iconos', () => {
    const h = hero('a', ['gleam-of-wrath']);
    const combat = begin([h], foe({ poolMax: 4 }));
    const specials = ['heavy-blow'] as const;
    const hit = first(heroAttack(rng(9, 6), combat, [h], { heroId: 'a', specials }));
    expect(hit.change?.pool).toEqual({ from: 4, to: 2 });
    expect(hit.virtues).toEqual(['gleam-of-wrath']);
    const miss = first(heroAttack(rng(2, 1), combat, [h], { heroId: 'a' }));
    expect(miss.change?.pool).toEqual({ from: 4, to: 4 });
    // Sin Odio que quitar, no se anota.
    expect(
      first(heroAttack(rng(9, 6), begin([h]), [h], { heroId: 'a', specials })).virtues,
    ).toEqual([]);
  });

  it('Inspirado: por estar en apuros, por la oscuridad o por «Realeza revelada»', () => {
    const brave = hero('a', ['brave-at-a-pinch'], {}, { wounded: true });
    const spend = first(
      heroAttack(rng(5, 1, 2, 3), begin([brave]), [brave], { heroId: 'a', hope: 'hope' }),
    );
    expect(spend.roll?.hopeBonus).toBe(2);
    expect(spend.virtues).toEqual(['brave-at-a-pinch']);
    // Sin gastar Esperanza, estar Inspirado no cambia nada.
    expect(first(heroAttack(rng(5, 1), begin([brave]), [brave], { heroId: 'a' })).virtues).toEqual(
      [],
    );
    const dwarf = hero('a', ['dark-for-dark-business']);
    const dark = begin([dwarf], foe(), { darkness: true });
    expect(
      first(heroAttack(rng(5, 1, 2, 3), dark, [dwarf], { heroId: 'a', hope: 'hope' })).virtues,
    ).toEqual(['dark-for-dark-business']);
  });

  it('«Valor desesperado»: gasta Esperanza y gana 1 de Sombra', () => {
    const h = hero('a', ['desperate-courage']);
    const result = heroAttack(rng(5, 1, 2, 3), begin([h]), [h], {
      heroId: 'a',
      virtue: 'desperate-courage',
    });
    expect(first(result)).toMatchObject({ hopeSpent: 1, virtues: ['desperate-courage'] });
    expect(result.vitals['a']).toMatchObject({ hope: 7, shadow: 1 });
    expect(first(result).roll?.hopeBonus).toBe(2);
  });

  it('«¡Baruk Khazâd!»: ataque Favorecido e Intimidar en la misma ronda, una vez por combate', () => {
    const h = hero('a', ['baruk-khazad'], { culture: 'dwarves-of-durins-folk' });
    const combat = begin([h], foe(), { stances: { a: 'forward' } });
    const hit = heroAttack(rng(2, 9, 4, 4), combat, [h], { heroId: 'a', virtue: 'baruk-khazad' });
    expect(first(hit).roll?.feat?.mode).toBe('favoured');
    expect(hit.vitals['a']?.virtueUses).toEqual({ 'baruk-khazad': 1 });
    const after = { ...h, virtueUses: { 'baruk-khazad': 1 } };
    expect(secondaryTaskVirtue(hit.combat, [after], 'a', 'intimidate-foe')).toBe('baruk-khazad');
    const task = combatTask(rng(10, 6, 6), hit.combat, [after], {
      heroId: 'a',
      task: 'intimidate-foe',
      secondary: true,
    });
    expect(first(task)).toMatchObject({ secondary: true, virtues: ['baruk-khazad'] });
    // En la ronda siguiente ya está gastado, para el ataque y para la tarea.
    const next = nextRound(rng(1, 1, 1), task.combat, [after]).combat;
    expect(() =>
      heroAttack(rng(2, 9, 4, 4), next, [after], { heroId: 'a', virtue: 'baruk-khazad' }),
    ).toThrow(/ya se gastó/);
    expect(() =>
      combatTask(rng(9, 1, 1), next, [after], {
        heroId: 'a',
        task: 'intimidate-foe',
        secondary: true,
      }),
    ).toThrow(/acción secundaria/);
    // Otro combate lo devuelve.
    expect(startCombat([after], { foes: [{ stats: foe() }] }).vitals['a']?.virtueUses).toEqual({});
  });
});

describe('Virtudes en las tareas de combate', () => {
  it('«Realeza revelada»: reagrupa además de atacar e inspira a todos la ronda siguiente', () => {
    const a = hero('a', ['royalty-revealed']);
    const b = hero('b', []);
    const combat = begin([a, b]);
    const task = combatTask(rng(1, 1, 1), combat, [a, b], {
      heroId: 'a',
      task: 'rally-comrades',
      secondary: true,
    });
    // Falle o no la tirada, la Compañía queda Inspirada.
    expect(first(task).roll.success).toBe(false);
    expect(task.combat.inspiredRound).toBe(2);
    expect(task.vitals['a']?.virtueUses).toEqual({ 'royalty-revealed': 1 });
    const used = { ...a, virtueUses: { 'royalty-revealed': 1 } };
    expect(secondaryTaskVirtue(task.combat, [used, b], 'a', 'rally-comrades')).toBeNull();
    const second = nextRound(rng(1, 1, 1), task.combat, [used, b]).combat;
    const hit = heroAttack(rng(5, 1, 2, 3), second, [used, b], { heroId: 'b', hope: 'hope' });
    expect(first(hit)).toMatchObject({ virtues: ['royalty-revealed'] });
  });

  it('«Puntería mortal» pide un arco; «Amigo de los enanos», a su Foco enano en Defensiva', () => {
    const archer = hero('a', ['deadly-archery']);
    const rear = {
      round: 1,
      heroes: begin([archer], foe(), { stances: { a: 'rearward' } }).heroes,
    };
    expect(secondaryTaskVirtue(rear, [archer], 'a', 'prepare-shot')).toBe('deadly-archery');
    expect(
      secondaryTaskVirtue(rear, [{ ...archer, weapons: ['great-bow'] }], 'a', 'prepare-shot'),
    ).toBeNull();
    expect(secondaryTaskVirtue(rear, [archer], 'a', 'gain-ground')).toBeNull();

    const bardo = hero('a', ['dwarf-friend'], { focus: 'b' });
    const dwarf = hero('b', [], { culture: 'dwarves-of-durins-folk' });
    const both = begin([bardo, dwarf], foe(), { stances: { a: 'defensive', b: 'defensive' } });
    const can = (from: string, to: string | undefined, combat = both, pair = [bardo, dwarf]) =>
      secondaryTaskVirtue(combat, pair, from, 'protect-companion', to);
    expect(can('a', 'b')).toBe('dwarf-friend');
    expect(can('b', 'a')).toBe('dwarf-friend');
    expect(can('a', undefined)).toBeNull();
    expect(can('a', 'b', begin([bardo, dwarf], foe(), { stances: { a: 'defensive' } }))).toBeNull();
    expect(can('a', 'b', both, [{ ...bardo, focus: null }, dwarf])).toBeNull();
    expect(can('a', 'b', both, [bardo, { ...dwarf, culture: 'men-of-bree' }])).toBeNull();
  });

  it('«Hechizos rotos» en una tarea: éxito mágico por 1 de Esperanza', () => {
    const h = hero('a', ['broken-spells'], { weapons: ['bow'] });
    const combat = begin([h], foe(), { stances: { a: 'skirmish' } });
    const task = combatTask(rng(6, 2), combat, [h], {
      heroId: 'a',
      task: 'gain-ground',
      skill: 'athletics',
      virtue: 'broken-spells',
    });
    expect(first(task)).toMatchObject({ hopeSpent: 1, dice: 2, virtues: ['broken-spells'] });
    expect(first(task).roll).toMatchObject({ automatic: 'magical', feat: null });
    expect(task.vitals['a']).toMatchObject({ hope: 7, brokenSpells: ['athletics'] });
  });
});

describe('Virtudes cuando ataca el adversario', () => {
  const attack = (h: TorCombatHero, values: number[], extra: Partial<TorCombatStartInput> = {}) =>
    foeAttack(rng(...values), begin([h], foe(), extra), [h], { foeId: 'f1' });

  it('«Gente pequeña» y «La senda de Durin»: +2 a la Parada', () => {
    expect(first(attack(hero('a', []), [5, 1])).roll.tn).toBe(12);
    const hobbit = first(attack(hero('a', ['small-folk']), [5, 1]));
    expect(hobbit.roll.tn).toBe(14);
    expect(hobbit.virtues).toEqual(['small-folk']);
    const dwarf = hero('a', ['durins-way']);
    expect(first(attack(dwarf, [5, 1])).roll.tn).toBe(12);
    expect(first(attack(dwarf, [5, 1], { cramped: true })).roll.tn).toBe(14);
    // A distancia no importa el tamaño.
    const bow = { id: 'bow', rating: 1, damage: 3, injury: 14, specials: [], ranged: true };
    const archer = foe({ attacks: [bow] });
    const h = hero('a', ['small-folk']);
    expect(first(foeAttack(rng(5, 1), begin([h], archer), [h], { foeId: 'f1' })).roll.tn).toBe(12);
  });

  it('«Gente pequeña»: en Retaguardia con un solo compañero delante', () => {
    const others = [hero('b', [])];
    const stances = { a: 'rearward', b: 'open' } as const;
    const tall = [hero('a', []), ...others];
    const short = [hero('a', ['small-folk']), ...others];
    expect(() => setStances(begin(tall), tall, stances, { strider: true })).toThrow(/Retaguardia/);
    expect(() => setStances(begin(short), short, stances, { strider: true })).not.toThrow();
  });

  it('«Duro como la piedra»: Protección Favorecida, salvo Abatido', () => {
    // El Ojo acierta y perfora; Protección: dos dados de Proeza y tres de Éxito.
    const dwarf = first(attack(hero('a', ['stone-hard']), [11, 1, 2, 10, 4, 4, 4]));
    expect(dwarf.protection?.feat?.mode).toBe('favoured');
    expect(dwarf.virtues).toEqual(['stone-hard']);
    const miserable = hero('a', ['stone-hard'], {}, { shadow: 9 });
    expect(first(attack(miserable, [11, 1, 10, 4, 4, 4])).protection?.feat?.mode).toBe('normal');
  });

  it('«Duro como raíces de árbol viejo»: la mejor de dos para la gravedad', () => {
    const value = first(
      attack(hero('a', ['tough-as-old-tree-roots']), [11, 1, 1, 1, 1, 1, 11, 12]),
    );
    expect(value).toMatchObject({ wound: 'moderate', virtues: ['tough-as-old-tree-roots'] });
  });

  it('«Alto destino»: la Herida que lo mataría lo deja vivo, una sola vez', () => {
    const h = hero('a', ['high-destiny']);
    const saved = attack(h, [11, 1, 1, 1, 1, 1, 11]);
    expect(first(saved)).toMatchObject({
      wound: 'severe',
      injuryDays: 10,
      virtues: ['high-destiny'],
    });
    expect(saved.vitals['a']).toMatchObject({ wounded: true, highDestiny: true });
    expect(saved.vitals['a']?.endurance).toBeGreaterThan(0);
    expect(saved.combat.heroes[0]?.dying).toBe(false);
    // Segunda Herida: conserva los días que le quedaran.
    const again = attack(
      hero('a', ['high-destiny'], {}, { wounded: true, injuryDays: 4 }),
      [11, 1, 1, 1, 1, 1],
    );
    expect(first(again)).toMatchObject({ wound: 'severe', injuryDays: 4 });
    // Cumplido ya, muere como cualquiera.
    const done = attack({ ...h, highDestiny: false }, [11, 1, 1, 1, 1, 1, 11]);
    expect(first(done)).toMatchObject({ wound: 'grievous', virtues: [] });
  });

  it('contra el Miedo de un espectro: dados y Favorecida', () => {
    const h = hero('a', ['strength-of-will', 'against-the-unseen']);
    const wight = foe({
      abilities: ['strike-fear'],
      fearPoints: 3,
      family: 'undead',
      poolMax: 1,
    });
    const turn = foesAct(rng(2, 8, 6, 6, 1, 1, 5, 1), begin([h], wight), [h], { advance: false });
    const fell = turn.results[0]?.value;
    if (fell?.type !== 'fell') throw new Error('Sin prueba de Sombra');
    expect(fell.heroes[0]?.roll.feat?.mode).toBe('favoured');
    expect(fell.heroes[0]?.roll.dice).toBe(4);
    expect(fell.heroes[0]?.virtues).toEqual(['strength-of-will', 'against-the-unseen']);
  });

  it('el Ojo vale más que un 10 para la Sombra', () => {
    const h = hero('a', [], { parry: 18 });
    const hating = foe({ abilities: ['hatred'], hatred: 'bardings' });
    const value = first(
      foeAttack(rng(10, 11, 1, 10, 4, 4, 4), begin([h], hating), [h], { foeId: 'f1' }),
    );
    expect(value.roll).toMatchObject({ success: true, automatic: 'eye' });
  });
});

describe('«Desafío» al acabar el combate', () => {
  it('recupera CORAZÓN o VALOR si no está Herido ni Abatido', () => {
    const h = hero('a', ['defiance'], { valour: 5 }, { endurance: 12 });
    const end = endCombat(begin([h]), [h], 'victory');
    expect(first(end).recovered).toEqual([
      { heroId: 'a', heroName: 'A', endurance: { from: 12, to: 17 } },
    ]);
    expect(end.vitals['a']?.endurance).toBe(17);
    for (const vitals of [{ wounded: true }, { shadow: 9 }, { endurance: 20 }]) {
      const other = hero('a', ['defiance'], {}, { endurance: 12, ...vitals });
      expect(first(endCombat(begin([other]), [other], 'victory')).recovered).toEqual([]);
    }
  });
});

describe('Virtudes en viajes y consejos', () => {
  it('Fatiga: «Cram» quita 1 a cada suceso y el montaraz ligero no se cansa', () => {
    const none = { virtues: [], armour: null, shield: null };
    expect(journeyFatigue(none, 2)).toEqual({ fatigue: 2, virtue: null });
    expect(journeyFatigue({ ...none, virtues: ['cram'] }, 2)).toEqual({
      fatigue: 1,
      virtue: 'cram',
    });
    expect(journeyFatigue({ ...none, virtues: ['cram'] }, 2, 'march')).toEqual({
      fatigue: 2,
      virtue: null,
    });
    const ranger = { ...none, virtues: ['endurance-of-the-ranger'] as TorVirtue[] };
    expect(journeyFatigue(ranger, 3)).toEqual({ fatigue: 0, virtue: 'endurance-of-the-ranger' });
    expect(journeyFatigue({ ...ranger, armour: 'leather-corslet' }, 3).fatigue).toBe(0);
    expect(journeyFatigue({ ...ranger, armour: 'mail-shirt' }, 3).fatigue).toBe(3);
    expect(journeyFatigue({ ...ranger, shield: 'buckler' }, 3).fatigue).toBe(3);
    expect(journeyFatigue(ranger, 0)).toEqual({ fatigue: 0, virtue: null });
  });

  it('«Memoria de los días antiguos»: el suceso, como en Tierras Fronterizas', () => {
    const solo = journeyEvent(rng(2, 9, 3), 'dark', null, 0, 'solo', true).value;
    expect(solo).toMatchObject({ region: 'dark', face: 9, remembered: true });
    expect(journeyEvent(rng(2, 9, 3), 'border', null, 0, 'solo', true).value.remembered).toBe(
      false,
    );
    // Con papeles, solo si le toca al suyo (3-4: Vigía).
    const look = journeyEvent(rng(3, 2, 9, 3), 'wild', null, 0, 'company', ['lookout']).value;
    expect(look).toMatchObject({ role: 'lookout', face: 9, remembered: true });
    const hunt = journeyEvent(rng(5, 2, 3), 'wild', null, 0, 'company', ['lookout']).value;
    expect(hunt).toMatchObject({ role: 'hunter', face: 2, remembered: false });
  });

  it('«Amistoso y cercano»: una tirada más y la audiencia, amistosa', () => {
    const council: TorCouncilState = {
      goal: 'x',
      audience: 'y',
      resistance: 3,
      attitude: 'reluctant',
      timeLimit: null,
      attempts: 0,
      successes: 0,
      introductionFailed: false,
      spokespersonId: null,
    };
    expect(councilDice(council, true)).toBe(0);
    const intro = councilRoll(council, { success: true, icons: 1 }, 'a', { extraTime: 1 }).value;
    expect(intro.council.timeLimit).toBe(5);
    expect(councilDice(intro.council)).toBe(-1);
    expect(councilDice(intro.council, true)).toBe(1);
    const talk = councilRoll(intro.council, { success: true, icons: 0 }, 'a', { friendly: true });
    expect(talk.value.progress.attitudeDice).toBe(1);
  });
});
