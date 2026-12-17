import { describe, expect, it } from 'vitest';
import {
  adversaryStats,
  combatTask,
  computeTorSheet,
  EMPTY_ADVANCEMENT,
  initialTorState,
  TOR_CALLING_DATA,
  TOR_CULTURE_DATA,
  torCombatHero,
  type TorHeroBuild,
  endCombat,
  EngineError,
  foeAttack,
  foeFeatValue,
  foesAct,
  heroAttack,
  heroOrder,
  nextRound,
  RULE_IDS,
  scriptedRng,
  setStances,
  startCombat,
  suggestedOutcome,
  TOR_ADVERSARIES,
  TOR_ADVERSARY_DATA,
  TOR_FAMILY_ABILITIES,
  TOR_RULE_IDS,
  TOR_SKILLS,
  TOR_STANCE_DATA,
  type TorCombatHero,
  type TorCombatState,
  type TorFoeSpec,
  type TorFoeStats,
  type TorFoeTurnValue,
  type TorStance,
} from '../src/index.ts';

// ── Ayudas ──────────────────────────────────────────────────────────────────

const SKILLS = Object.fromEntries(
  TOR_SKILLS.map((s) => [s, { dice: 2, tn: 14, favoured: false }]),
) as TorCombatHero['skills'];

function hero(id: string, o: Partial<TorCombatHero> = {}): TorCombatHero {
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
    proficiencies: { axes: 1, bows: 1, spears: 1, swords: 2 },
    weapons: ['sword'],
    weaponRewards: {},
    dourHanded: 0,
    virtues: [],
    virtueUses: {},
    brokenSpells: [],
    highDestiny: false,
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
      hope: 10,
      maxHope: 10,
      shadow: 0,
      shadowScars: 0,
      wounded: false,
      injuryDays: null,
    },
    ...o,
  };
}

const withVitals = (h: TorCombatHero, v: Partial<TorCombatHero['vitals']>): TorCombatHero => ({
  ...h,
  vitals: { ...h.vitals, ...v },
});

const CLUB = { id: 'club', rating: 2, damage: 3, injury: 12, specials: [], ranged: false };
const BOW = { id: 'bow', rating: 2, damage: 3, injury: 14, specials: [], ranged: true };

/** Adversario inventado: sin Odio (Fatigado desde el principio), Parada 0, sin armadura. */
const foeStats = (o: Partial<TorFoeStats> = {}): TorFoeStats => ({
  attributeLevel: 3,
  endurance: 10,
  might: 1,
  pool: 'hate',
  poolMax: 0,
  parry: 0,
  armour: 0,
  attacks: [CLUB],
  abilities: [],
  family: 'orcs',
  size: 'normal',
  fearPoints: 0,
  hatred: null,
  ...o,
});

function begin(
  heroes: TorCombatHero[],
  foes: TorFoeSpec[],
  stances: Record<string, TorStance> = {},
  extra: { darkness?: boolean; sunlight?: boolean; fire?: boolean } = {},
): TorCombatState {
  return startCombat(heroes, { foes, stances, ...extra }).combat;
}

const rng = (...values: number[]) => scriptedRng(values);
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('falta un valor');
  return value;
}
const foeOf = (c: TorCombatState, id: string) => must(c.foes.find((f) => f.id === id));
const stateOf = (c: TorCombatState, id: string) => must(c.heroes.find((h) => h.heroId === id));
const rules = (o: { trace: { rule: string }[] }) => o.trace.map((t) => t.rule);

function codeOf(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    if (e instanceof EngineError) return e.details['code'];
    throw e;
  }
  return 'no error';
}

/** Valor de un resultado del turno de los adversarios, del tipo pedido. */
function turn<K extends TorFoeTurnValue['type']>(
  v: TorFoeTurnValue,
  type: K,
): Extract<TorFoeTurnValue, { type: K }> {
  expect(v.type).toBe(type);
  return v as Extract<TorFoeTurnValue, { type: K }>;
}

// ── Datos ───────────────────────────────────────────────────────────────────

describe('TOR combate: datos', () => {
  it('las posturas tienen sus efectos', () => {
    expect(TOR_STANCE_DATA.forward).toMatchObject({ ownAttackDice: 1, incomingCloseDice: 1 });
    expect(TOR_STANCE_DATA.defensive).toMatchObject({
      losesPerEngagedFoe: true,
      incomingCloseDice: -1,
    });
    expect(TOR_STANCE_DATA.rearward.closeTargetable).toBe(false);
    expect(TOR_STANCE_DATA.skirmish).toMatchObject({
      striderOnly: true,
      ownAttackDice: -1,
      incomingCloseDice: -1,
      incomingRangedDice: 0,
    });
  });

  it('el catálogo de adversarios lleva las habilidades de su familia', () => {
    expect(TOR_ADVERSARIES).toHaveLength(21);
    for (const key of TOR_ADVERSARIES) {
      const d = TOR_ADVERSARY_DATA[key];
      expect(d.attacks.length).toBeGreaterThan(0);
      for (const a of TOR_FAMILY_ABILITIES[must(d.family)]) expect(d.abilities).toContain(a);
    }
    const copy = adversaryStats('orc-soldier');
    must(copy.attacks[0]).specials.push('seize');
    copy.abilities.push('craven');
    expect(must(TOR_ADVERSARY_DATA['orc-soldier'].attacks[0]).specials).toEqual([]);
    expect(TOR_ADVERSARY_DATA['orc-soldier'].abilities).not.toContain('craven');
  });

  it('para los adversarios el Ojo es lo mejor y la runa vale 0', () => {
    expect(foeFeatValue('eye')).toBe(10);
    expect(foeFeatValue('rune')).toBe(0);
    expect(foeFeatValue(7)).toBe(7);
  });

  it('las reglas de combate están registradas', () => {
    const combat = TOR_RULE_IDS.filter((id) => id.startsWith('TOR.COMBAT.'));
    expect(combat).toHaveLength(12);
    for (const id of combat) expect(RULE_IDS).toContain(id);
  });
});

// ── Inicio y posturas ───────────────────────────────────────────────────────

describe('TOR combate: inicio', () => {
  it('crea a los adversarios y los traba con los héroes cuerpo a cuerpo', () => {
    const { combat, results, vitals } = startCombat([hero('a'), hero('b')], {
      foes: [
        { adversary: 'orc-soldier', count: 3, hatred: 'dwarves-of-durins-folk' },
        { stats: foeStats({ attacks: [BOW, CLUB] }), name: '  Arquero  ' },
        { adversary: 'stone-troll-robber', hatred: 'bardings' },
      ],
      description: '  Emboscada ',
      darkness: true,
      sunlight: true,
      fire: true,
      stances: { a: 'forward' },
    });
    expect(combat.foes.map((f) => [f.id, f.ordinal, f.engagedWith])).toEqual([
      ['f1', 1, 'a'],
      ['f2', 2, 'b'],
      ['f3', 3, 'a'],
      ['f4', 0, null],
      ['f5', 0, 'b'],
    ]);
    expect(foeOf(combat, 'f1').stats.abilities).toContain('hatred');
    expect(foeOf(combat, 'f1').stats.hatred).toBe('dwarves-of-durins-folk');
    expect(foeOf(combat, 'f1').weary).toBe(false);
    expect(foeOf(combat, 'f4')).toMatchObject({ name: 'Arquero', adversary: null, weary: true });
    expect(foeOf(combat, 'f5').stats.hatred).toBe('bardings');
    expect(foeOf(combat, 'f5').stats.abilities).not.toContain('hatred');
    expect(combat).toMatchObject({
      round: 1,
      description: 'Emboscada',
      darkness: true,
      sunlight: true,
      fire: true,
    });
    expect(combat.heroes.map((h) => h.stance)).toEqual(['forward', 'open']);
    expect(vitals).toEqual({});
    expect(must(results[0]).rolls).toEqual([]);
    expect(rules(must(results[0]))).toEqual(['TOR.COMBAT.ROUND']);
    expect(must(results[0]).value.foes).toHaveLength(5);
  });

  it('acota el número y usa valores por defecto', () => {
    const one = startCombat([hero('a')], { foes: [{ adversary: 'footpad', count: 0 }] }).combat;
    expect(one.foes).toHaveLength(1);
    expect(one.foes[0]).toMatchObject({ ordinal: 0, name: '', adversary: 'footpad' });
    expect(one).toMatchObject({ description: '', darkness: false, sunlight: false, fire: false });
    expect(must(one.heroes[0]).stance).toBe('open');
    const many = startCombat([hero('a')], { foes: [{ adversary: 'footpad', count: 99 }] });
    expect(many.combat.foes).toHaveLength(20);
  });

  it('rechaza combates imposibles', () => {
    expect(() => startCombat([hero('a')], { foes: [] })).toThrow(/al menos un adversario/);
    expect(() => startCombat([hero('a')], { foes: [{}] })).toThrow(/necesita un adversario/);
    expect(() =>
      startCombat([hero('a')], { foes: [{ stats: foeStats({ attacks: [] }) }] }),
    ).toThrow(/al menos un ataque/);
    expect(() =>
      startCombat([hero('a')], {
        foes: [
          { adversary: 'footpad', count: 15 },
          { adversary: 'footpad', count: 10 },
        ],
      }),
    ).toThrow(/Como mucho 20/);
  });
});

describe('TOR combate: posturas', () => {
  const three = [hero('a'), hero('b'), hero('c')];

  it('Retaguardia necesita cobertura salvo que se fuerce', () => {
    const c = begin(three, [{ adversary: 'orc-soldier', count: 2 }]);
    const ok = setStances(c, three, { c: 'rearward' }, { strider: false });
    expect(stateOf(ok, 'c').stance).toBe('rearward');
    expect(codeOf(() => setStances(ok, three, { b: 'rearward' }, { strider: false }))).toBe(
      'rearwardCover',
    );
    const forced = setStances(ok, three, { b: 'rearward' }, { strider: false, force: true });
    expect(forced.foes.every((f) => f.engagedWith === 'a')).toBe(true);
  });

  it('Retaguardia no vale si los enemigos doblan a los héroes', () => {
    const c = begin(three, [{ adversary: 'orc-soldier', count: 7 }]);
    expect(codeOf(() => setStances(c, three, { c: 'rearward' }, { strider: false }))).toBe(
      'rearwardOutnumbered',
    );
  });

  it('Escaramuza solo existe en Strider Mode', () => {
    const a = [hero('a')];
    const c = begin(a, [{ adversary: 'orc-soldier' }]);
    expect(codeOf(() => setStances(c, a, { a: 'skirmish' }, { strider: false }))).toBe(
      'skirmishStriderOnly',
    );
    const s = setStances(c, a, { a: 'skirmish' }, { strider: true });
    expect(stateOf(s, 'a').stance).toBe('skirmish');
    expect(must(s.foes[0]).engagedWith).toBeNull();
  });

  it('un héroe agarrado solo puede ir a Adelantada', () => {
    const a = [hero('a')];
    const c = begin(a, [{ adversary: 'orc-soldier' }]);
    stateOf(c, 'a').seizedBy = 'f1';
    expect(() => setStances(c, a, { a: 'open' }, { strider: false })).toThrow(/agarrado/);
    expect(stateOf(setStances(c, a, { a: 'forward' }, { strider: false }), 'a').stance).toBe(
      'forward',
    );
    // Si quien lo agarra cae, queda libre.
    foeOf(c, 'f1').status = 'slain';
    expect(stateOf(setStances(c, a, {}, { strider: false }), 'a').seizedBy).toBeNull();
  });

  it('sigue a la Compañía: entra quien llega y sale quien ya no está', () => {
    const c = begin([hero('a'), hero('b')], [{ adversary: 'orc-soldier' }]);
    const next = setStances(c, [hero('a'), hero('c')], {}, { strider: false });
    expect(next.heroes.map((h) => [h.heroId, h.stance])).toEqual([
      ['a', 'open'],
      ['c', 'open'],
    ]);
    expect(() => setStances(c, [hero('a')], { z: 'open' }, { strider: false })).toThrow(
      /no está en la Compañía/,
    );
  });

  it('ordena a los héroes por postura', () => {
    const heroes = [hero('a'), hero('b'), hero('c'), hero('d')];
    const c = begin(heroes, [{ adversary: 'orc-soldier' }], {
      a: 'rearward',
      b: 'defensive',
      c: 'forward',
      d: 'open',
    });
    stateOf(c, 'd').left = true;
    expect(heroOrder(c)).toEqual(['c', 'b', 'a']);
  });
});

// ── Ataque de un héroe ──────────────────────────────────────────────────────

describe('TOR combate: ataque de un héroe', () => {
  const a = hero('a');
  const orc = (): TorCombatState => begin([a], [{ adversary: 'orc-soldier' }], { a: 'forward' });

  it('elige el arma con más dados', () => {
    const h = hero('a', { weapons: ['dagger', 'sword', 'axe'] });
    expect(
      must(heroAttack(rng(1, 1, 1, 1), orc(), [h], { heroId: 'a' }).results[0]).value.weapon,
    ).toBe('sword');
  });

  it('impacta, resta Aguante y deja traza', () => {
    const dice = rng(5, 4, 4, 3);
    const { combat, results } = heroAttack(dice, orc(), [a], { heroId: 'a' });
    const v = must(results[0]).value;
    expect(v).toMatchObject({ weapon: 'sword', piercing: false, damage: 4, protection: null });
    expect(v.roll).toMatchObject({ dice: 3, tn: 16, success: true });
    expect(v.change).toEqual({
      endurance: { from: 12, to: 8 },
      pool: { from: 3, to: 3 },
      wounds: 0,
      status: 'active',
    });
    expect(rules(must(results[0]))).toContain('TOR.COMBAT.ATTACK');
    expect(rules(must(results[0]))).toContain('TOR.COMBAT.DAMAGE');
    expect(foeOf(combat, 'f1').endurance).toBe(8);
    expect(dice.remaining()).toBe(0);
  });

  it('un Golpe Perforante que no para la armadura lo mata', () => {
    const dice = rng(10, 6, 5, 2, 2, 1, 1, 1);
    const { combat, results } = heroAttack(dice, orc(), [a], { heroId: 'a' });
    const v = must(results[0]).value;
    expect(v.specials).toEqual(['heavy-blow']);
    expect(v.damage).toBe(9);
    expect(v.piercing).toBe(true);
    expect(v.protection).toMatchObject({ extraDice: 1, roll: { dice: 3, tn: 16, success: false } });
    expect(v.change).toMatchObject({ pool: { from: 3, to: 2 }, wounds: 1, status: 'slain' });
    expect(rules(must(results[0]))).toEqual(
      expect.arrayContaining(['TOR.COMBAT.PIERCING', 'TOR.COMBAT.POOL', 'TOR.COMBAT.WOUND']),
    );
    expect(foeOf(combat, 'f1').engagedWith).toBeNull();
    expect(suggestedOutcome(combat, [a])).toBe('victory');
    expect(dice.remaining()).toBe(0);
  });

  it('con el Ojo el adversario aguanta el Golpe Perforante', () => {
    const { results } = heroAttack(rng(10, 6, 5, 2, 11, 1, 1, 1), orc(), [a], { heroId: 'a' });
    expect(must(results[0]).value.change).toMatchObject({ wounds: 0, status: 'active' });
    expect(must(must(results[0]).value.protection).roll.automatic).toBe('eye');
  });

  it('falla', () => {
    const { results } = heroAttack(rng(1, 1, 1, 1), orc(), [a], { heroId: 'a' });
    expect(must(results[0]).value.specials).toEqual([]);
    expect(must(must(results[0]).value.change).endurance).toEqual({ from: 12, to: 12 });
  });

  it('elige Perforar si basta para un Golpe Perforante (lanza a dos manos)', () => {
    const b = hero('b', {
      weapons: ['spear'],
      proficiencies: { axes: 1, bows: 1, spears: 2, swords: 1 },
    });
    const c = begin([b], [{ stats: foeStats() }]);
    const dice = rng(8, 6, 3, 3);
    const v = must(heroAttack(dice, c, [b], { heroId: 'b' }).results[0]).value;
    expect(v.specials).toEqual(['pierce']);
    expect(v.piercing).toBe(true);
    expect(v.protection).toMatchObject({ extraDice: 0, roll: { dice: 0, tn: 16 } });
    expect(must(v.change).status).toBe('slain');
    expect(dice.remaining()).toBe(0);
    // Con escudo, la lanza va a una mano: Herida 14.
    const shielded = { ...b, shieldParry: 2 };
    const w = must(heroAttack(rng(8, 6, 3, 3), c, [shielded], { heroId: 'b' }).results[0]).value;
    expect(must(w.protection).roll.tn).toBe(14);
  });

  it('respeta el orden de iconos pedido y corrige los que no valen', () => {
    const s = hero('a', { shieldParry: 2 });
    const { combat, results } = heroAttack(rng(3, 6, 6, 6), orc(), [s], {
      heroId: 'a',
      specials: ['fend-off', 'shield-thrust', 'shield-thrust'],
    });
    const v = must(results[0]).value;
    expect(v.specials).toEqual(['fend-off', 'shield-thrust', 'heavy-blow']);
    expect(v.damage).toBe(9);
    expect(stateOf(combat, 'a').fendOff).toBe(2);
    expect(foeOf(combat, 'f1').shieldThrust).toBe(true);
  });

  it('a distancia no se desvía ni se empuja con escudo', () => {
    const r = hero('r', {
      weapons: ['bow'],
      proficiencies: { axes: 1, bows: 2, spears: 1, swords: 1 },
    });
    const c = begin([r], [{ stats: foeStats() }], { r: 'rearward' });
    const v = must(
      heroAttack(rng(4, 6, 6), c, [r], {
        heroId: 'r',
        specials: ['fend-off', 'shield-thrust'],
      }).results[0],
    ).value;
    expect(v.weapon).toBe('bow');
    expect(v.specials).toEqual(['heavy-blow', 'heavy-blow']);
    expect(v.damage).toBe(15);
    expect(must(v.change).status).toBe('defeated');
  });

  it('agarrado: sin armas, y un icono sirve para soltarse', () => {
    const c = orc();
    stateOf(c, 'a').seizedBy = 'f1';
    const { combat, results } = heroAttack(rng(12, 6, 1), c, [a], { heroId: 'a' });
    const v = must(results[0]).value;
    expect(v).toMatchObject({ weapon: 'unarmed', specials: ['free'], piercing: false, damage: 1 });
    expect(must(v.roll).dice).toBe(2);
    expect(stateOf(combat, 'a').seizedBy).toBeNull();
    expect(() => heroAttack(rng(), c, [a], { heroId: 'a', weapon: 'sword' })).toThrow(/agarrado/);
    const knife = hero('a', { weapons: ['sword', 'dagger'] });
    expect(
      must(heroAttack(rng(1, 1, 1), c, [knife], { heroId: 'a' }).results[0]).value.weapon,
    ).toBe('dagger');
  });

  it('sin arma no hay Golpe Perforante ni con la runa', () => {
    const t = begin([a], [{ stats: foeStats({ abilities: ['hideous-toughness'], endurance: 1 }) }]);
    const v = must(
      heroAttack(rng(12, 1, 1), t, [a], { heroId: 'a', weapon: 'unarmed' }).results[0],
    ).value;
    expect(v).toMatchObject({ toughness: true, piercing: true, protection: null });
    expect(must(v.change).endurance).toEqual({ from: 1, to: 1 });
  });

  it.each([
    ['keen', 9, 16, 4],
    ['fell', 10, 18, 4],
    ['grievous', 10, 16, 5],
  ] as const)('recompensa %s', (reward, feat, injury, damage) => {
    const h = hero('a', { weaponRewards: { sword: [reward] } });
    const v = must(
      heroAttack(rng(feat, 4, 4, 1, 1, 1, 1, 1), orc(), [h], { heroId: 'a' }).results[0],
    ).value;
    expect(v.piercing).toBe(true);
    expect(v.damage).toBe(damage);
    expect(must(v.protection).roll.tn).toBe(injury);
  });

  it('el Ojo vale 0 para el héroe: nunca perfora', () => {
    const v = must(heroAttack(rng(11, 6, 6, 6), orc(), [a], { heroId: 'a' }).results[0]).value;
    expect(v.specials).toEqual(['heavy-blow', 'heavy-blow', 'heavy-blow']);
    expect(v.piercing).toBe(false);
    expect(must(v.change).status).toBe('defeated');
  });

  it('a dos manos y con Mano dura', () => {
    const h = hero('a', { weapons: ['long-sword'], shieldParry: 1, dourHanded: 1 });
    const v = must(
      heroAttack(rng(8, 6, 2, 2, 2, 1, 1, 1), orc(), [h], {
        heroId: 'a',
        twoHanded: true,
      }).results[0],
    ).value;
    expect(v.specials).toEqual(['pierce']);
    expect(must(v.protection).roll.tn).toBe(18);
    const heavy = must(
      heroAttack(rng(8, 6, 2, 2), orc(), [h], {
        heroId: 'a',
        twoHanded: true,
        specials: ['heavy-blow'],
      }).results[0],
    ).value;
    expect(heavy.damage).toBe(12);
  });

  it('huye desde Retaguardia sin tirada', () => {
    const r = hero('r', { weapons: ['bow'] });
    const c = begin([a, r], [{ adversary: 'orc-soldier' }], { a: 'forward', r: 'rearward' });
    const dice = rng();
    const { combat, results } = heroAttack(dice, c, [a, r], { heroId: 'r', escape: true });
    expect(must(results[0]).value).toMatchObject({ escape: true, escaped: true, roll: null });
    expect(rules(must(results[0]))).toEqual(['TOR.COMBAT.ESCAPE']);
    expect(stateOf(combat, 'r').left).toBe(true);
    expect(heroOrder(combat)).toEqual(['a']);
    expect(() => heroAttack(rng(), c, [a, r], { heroId: 'a', escape: true })).toThrow(/huir/);
  });

  it('huye desde Defensiva o Escaramuza con una tirada', () => {
    const c = begin([a], [{ adversary: 'orc-soldier' }], { a: 'defensive' });
    const out = heroAttack(rng(10, 6), c, [a], { heroId: 'a', escape: true });
    expect(must(must(out.results[0]).value.roll).dice).toBe(1);
    expect(stateOf(out.combat, 'a').left).toBe(true);
    const stay = heroAttack(rng(1, 1), c, [a], { heroId: 'a', escape: true });
    expect(must(stay.results[0]).value.escaped).toBe(false);
    const s = hero('s', {
      weapons: ['bow'],
      proficiencies: { axes: 1, bows: 2, spears: 1, swords: 1 },
    });
    const sk = begin([s], [{ stats: foeStats() }], { s: 'skirmish' });
    const run = heroAttack(rng(10, 3, 3), sk, [s], { heroId: 's', escape: true });
    expect(must(run.results[0]).value).toMatchObject({ escaped: true, roll: { dice: 2 } });
  });

  it('Rapidez de serpiente vuelve Desfavorecida la tirada', () => {
    const c = begin([a], [{ adversary: 'orc-chieftain' }], { a: 'forward' });
    const { results } = heroAttack(rng(10, 2, 4, 4, 4), c, [a], { heroId: 'a' });
    const v = must(results[0]).value;
    expect(v.snakeSpeed).toBe(true);
    expect(v.roll).toMatchObject({ success: false, feat: { mode: 'illFavoured', kept: 2 } });
    expect(must(v.change).pool).toEqual({ from: 5, to: 4 });
    expect(rules(must(results[0]))).toContain('TOR.COMBAT.FELL');
  });

  it('andanada con arco y errores de arma', () => {
    const h = hero('a', { weapons: ['sword', 'bow'] });
    const v = must(
      heroAttack(rng(9, 6), orc(), [h], { heroId: 'a', volley: true }).results[0],
    ).value;
    expect(v.weapon).toBe('bow');
    expect(must(v.roll).dice).toBe(1);
    expect(() => heroAttack(rng(), orc(), [a], { heroId: 'a', volley: true })).toThrow(
      /arma a distancia/,
    );
    expect(() => heroAttack(rng(), orc(), [h], { heroId: 'a', weapon: 'bow' })).toThrow(
      /no se dispara/,
    );
    expect(() => heroAttack(rng(), orc(), [a], { heroId: 'a', weapon: 'axe' })).toThrow(
      /no lleva esa arma/,
    );
    const r = begin([h], [{ stats: foeStats() }], { a: 'rearward' });
    expect(() => heroAttack(rng(), r, [h], { heroId: 'a', weapon: 'sword' })).toThrow(
      /solo se ataca con armas a distancia/,
    );
  });

  it('suma Reagrupar y Preparar el disparo', () => {
    const c = orc();
    c.rally = { round: 1, stances: ['forward'] };
    expect(
      must(must(heroAttack(rng(1, 1, 1, 1, 1), c, [a], { heroId: 'a' }).results[0]).value.roll)
        .dice,
    ).toBe(4);
    const r = hero('r', {
      weapons: ['bow'],
      proficiencies: { axes: 1, bows: 2, spears: 1, swords: 1 },
    });
    const s = begin([r], [{ stats: foeStats() }], { r: 'rearward' });
    stateOf(s, 'r').shotDice = 2;
    const out = heroAttack(rng(1, 1, 1, 1, 1), s, [r], { heroId: 'r' });
    expect(must(must(out.results[0]).value.roll).dice).toBe(4);
    expect(stateOf(out.combat, 'r').shotDice).toBe(0);
  });

  it('elige objetivo y pierde dados en Defensiva', () => {
    const r = hero('r', { weapons: ['bow'] });
    const c = begin([r], [{ adversary: 'orc-soldier' }, { adversary: 'footpad' }], {
      r: 'rearward',
    });
    expect(must(must(heroAttack(rng(1, 1), c, [r], { heroId: 'r' }).results[0]).value.foe).id).toBe(
      'f1',
    );
    foeOf(c, 'f1').status = 'slain';
    expect(() => heroAttack(rng(), c, [r], { heroId: 'r', foeId: 'f1' })).toThrow(/ya no está/);
    foeOf(c, 'f2').status = 'fled';
    expect(() => heroAttack(rng(), c, [r], { heroId: 'r' })).toThrow(/No quedan/);
    expect(() => heroAttack(rng(), c, [r], { heroId: 'r', foeId: 'zz' })).toThrow(
      /no está en el combate/,
    );
    const d = begin([a], [{ adversary: 'orc-soldier', count: 2 }], { a: 'defensive' });
    expect(
      must(must(heroAttack(rng(1), d, [a], { heroId: 'a', foeId: 'f2' }).results[0]).value.roll)
        .dice,
    ).toBe(0);
  });

  it('quien no está en pie o se recupera no actúa', () => {
    const c = orc();
    expect(() => heroAttack(rng(), c, [withVitals(a, { endurance: 0 })], { heroId: 'a' })).toThrow(
      /fuera de combate/,
    );
    stateOf(c, 'a').recoveringRound = 1;
    expect(() => heroAttack(rng(), c, [a], { heroId: 'a' })).toThrow(/retroceso/);
  });

  it('gasta Esperanza si puede', () => {
    const out = heroAttack(rng(1, 1, 1, 1, 1), orc(), [a], { heroId: 'a', hope: 'hope' });
    expect(must(out.results[0]).value.hopeSpent).toBe(1);
    expect(must(out.vitals['a']).hope).toBe(9);
    const insp = heroAttack(rng(1, 1, 1, 1, 1, 1), orc(), [a], { heroId: 'a', hope: 'inspired' });
    expect(must(must(insp.results[0]).value.roll).dice).toBe(5);
    const c = orc();
    stateOf(c, 'a').daunted = true;
    expect(() => heroAttack(rng(), c, [a], { heroId: 'a', hope: 'hope' })).toThrow(/sobrecogido/);
    expect(() =>
      heroAttack(rng(), orc(), [withVitals(a, { hope: 0 })], { heroId: 'a', hope: 'hope' }),
    ).toThrow(/no tiene Esperanza/);
  });

  it('Fatigado y con la Sombra al máximo', () => {
    const tired = withVitals(a, { endurance: 5, shadow: 10 });
    const out = heroAttack(rng(10, 3, 3, 3, 2), orc(), [tired], {
      heroId: 'a',
      modifierDice: -1,
      favoured: false,
    });
    const v = must(out.results[0]).value;
    expect(must(must(v.roll).feat).mode).toBe('illFavoured');
    expect(must(v.roll).counted).toEqual([0, 0]);
    expect(rules(must(out.results[0]))).toContain('TOR.WEARY');
  });
});

// ── Habilidades de los adversarios al recibir daño ─────────────────────────

describe('TOR combate: daño a los adversarios', () => {
  const a = hero('a');

  it('Dureza espantosa: en vez de caer recibe un Golpe Perforante', () => {
    const c = begin(
      [a],
      [{ stats: foeStats({ abilities: ['hideous-toughness'], endurance: 4, might: 2 }) }],
      { a: 'forward' },
    );
    const v = must(heroAttack(rng(5, 4, 4, 3, 1), c, [a], { heroId: 'a' }).results[0]).value;
    expect(v).toMatchObject({ toughness: true, piercing: true });
    expect(v.change).toMatchObject({ endurance: { from: 4, to: 4 }, wounds: 1, status: 'active' });
    const one = begin(
      [a],
      [{ stats: foeStats({ abilities: ['hideous-toughness'], endurance: 4 }) }],
      {
        a: 'forward',
      },
    );
    const w = must(heroAttack(rng(5, 4, 4, 3, 1), one, [a], { heroId: 'a' }).results[0]).value;
    expect(w.change).toMatchObject({ endurance: { from: 4, to: 4 }, status: 'slain' });
  });

  it('Inmortal: vuelve a levantarse y anula heridas mientras tenga Odio', () => {
    const wight = (): TorCombatState =>
      begin([a], [{ adversary: 'barrow-wight' }], { a: 'forward' });
    const c = wight();
    foeOf(c, 'f1').endurance = 3;
    const up = must(heroAttack(rng(5, 4, 4, 3), c, [a], { heroId: 'a' }).results[0]);
    expect(up.value.change).toMatchObject({
      endurance: { from: 3, to: 24 },
      pool: { from: 6, to: 5 },
    });
    const w = must(
      heroAttack(rng(10, 4, 4, 3, 1, 1, 1, 1, 1), wight(), [a], {
        heroId: 'a',
      }).results[0],
    );
    expect(w.value.change).toMatchObject({ wounds: 0, pool: { from: 6, to: 4 }, status: 'active' });
    expect(must(w.trace.find((t) => t.rule === 'TOR.COMBAT.WOUND')).params['severity']).toBe(
      'cancelled',
    );
    const empty = wight();
    Object.assign(foeOf(empty, 'f1'), { endurance: 3, pool: 0 });
    expect(
      must(must(heroAttack(rng(5, 4, 4, 3), empty, [a], { heroId: 'a' }).results[0]).value.change)
        .status,
    ).toBe('defeated');
  });

  it('Piel gruesa y Odio a los enanos en la Protección', () => {
    const dwarf = hero('d', { culture: 'dwarves-of-durins-folk' });
    const c = begin([dwarf], [{ adversary: 'stone-troll-robber' }], { d: 'forward' });
    const dice = rng(10, 4, 4, 3, 1, 2, 1, 1, 1, 1);
    const v = must(heroAttack(dice, c, [dwarf], { heroId: 'd' }).results[0]).value;
    expect(v.protection).toMatchObject({
      extraDice: 1,
      roll: { dice: 4, feat: { mode: 'favoured', kept: 2 } },
    });
    expect(v.change).toMatchObject({ wounds: 1, status: 'active', pool: { from: 8, to: 7 } });
    expect(dice.remaining()).toBe(0);
    const cave = begin([dwarf], [{ adversary: 'great-cave-troll' }], { d: 'forward' });
    const thick = rng(10, 4, 4, 3, 2, 1, 1, 1, 1, 1);
    const t = must(heroAttack(thick, cave, [dwarf], { heroId: 'd' }).results[0]).value;
    expect(t.protection).toMatchObject({
      extraDice: 2,
      roll: { dice: 5, feat: { mode: 'normal' } },
    });
    expect(thick.remaining()).toBe(0);
  });
});

// ── Ataques de los adversarios ──────────────────────────────────────────────

describe('TOR combate: ataque de un adversario', () => {
  const a = hero('a', { shieldParry: 2 });
  const orc = (): TorCombatState => begin([a], [{ adversary: 'orc-soldier' }], { a: 'forward' });

  it('el Ojo acierta siempre; la Protección fallida deja una herida grave', () => {
    const dice = rng(11, 6, 1, 1, 1, 1, 2, 1, 1, 1, 7);
    const { results, vitals, combat } = foeAttack(dice, orc(), [a], { foeId: 'f1' });
    const v = must(results[0]).value;
    expect(v).toMatchObject({
      attack: 'scimitar',
      heroId: 'a',
      specials: ['heavy-blow'],
      damage: 6,
      piercing: true,
      endurance: { from: 20, to: 14 },
      wound: 'severe',
      injuryDays: 7,
      poolSpent: 1,
    });
    expect(v.roll).toMatchObject({ automatic: 'eye', dice: 5, tn: 14 });
    expect(vitals['a']).toEqual({
      endurance: 14,
      hope: 10,
      shadow: 0,
      wounded: true,
      injuryDays: 7,
    });
    expect(foeOf(combat, 'f1').pool).toBe(2);
    expect(dice.remaining()).toBe(0);
  });

  it('una segunda herida deja moribundo; el Ojo, herida mortal; la runa, leve', () => {
    const hurt = withVitals(a, { wounded: true });
    const dying = foeAttack(rng(11, 6, 1, 1, 1, 1, 2, 1, 1, 1), orc(), [hurt], { foeId: 'f1' });
    expect(must(dying.results[0]).value.wound).toBe('dying');
    expect(must(dying.vitals['a']).endurance).toBe(0);
    expect(stateOf(dying.combat, 'a').dying).toBe(true);
    const lost = endCombat(dying.combat, [withVitals(a, must(dying.vitals['a']))]);
    expect(must(lost.results[0]).value).toMatchObject({ outcome: 'defeat', dying: ['a'] });
    const grievous = foeAttack(rng(11, 6, 1, 1, 1, 1, 2, 1, 1, 1, 11), orc(), [a], { foeId: 'f1' });
    expect(must(grievous.results[0]).value).toMatchObject({ wound: 'grievous', injuryDays: null });
    expect(must(grievous.vitals['a']).endurance).toBe(0);
    const moderate = foeAttack(rng(11, 6, 1, 1, 1, 1, 2, 1, 1, 1, 12), orc(), [a], { foeId: 'f1' });
    expect(must(moderate.results[0]).value.wound).toBe('moderate');
    expect(stateOf(moderate.combat, 'a').moderateWound).toBe(true);
    const end = endCombat(moderate.combat, [withVitals(a, must(moderate.vitals['a']))]);
    expect(must(end.results[0]).value).toMatchObject({
      outcome: 'other',
      healed: ['a'],
      dying: [],
    });
    expect(end.vitals['a']).toMatchObject({ wounded: false, injuryDays: null });
  });

  it('retroceder reduce a la mitad la pérdida, una vez por ronda', () => {
    const first = foeAttack(rng(9, 6, 1, 1, 1, 1), orc(), [a], { foeId: 'f1', knockback: true });
    expect(must(first.results[0]).value).toMatchObject({ knockback: true, endurance: { to: 17 } });
    expect(stateOf(first.combat, 'a')).toMatchObject({ knockbackUsed: true, recoveringRound: 2 });
    const h = withVitals(a, must(first.vitals['a']));
    const again = foeAttack(rng(9, 6, 1, 1, 1, 1), first.combat, [h], {
      foeId: 'f1',
      knockback: true,
    });
    expect(must(again.results[0]).value).toMatchObject({ knockback: false, endurance: { to: 11 } });
  });

  it('Romper escudo salvo si es mejorado; Agarrar obliga a Adelantada; Perforar', () => {
    const guard = begin([a], [{ adversary: 'great-orc-bodyguard' }], { a: 'forward' });
    const broke = foeAttack(rng(1, 6, 6, 1, 1, 1), guard, [a], { foeId: 'f1', attack: 'orc-axe' });
    expect(must(broke.results[0]).value).toMatchObject({
      shieldBroken: true,
      specials: ['break-shield', 'heavy-blow'],
    });
    expect(stateOf(broke.combat, 'a').shieldBroken).toBe(true);
    const strong = { ...a, shieldEnhanced: true };
    const kept = foeAttack(rng(1, 6, 6, 1, 1, 1), guard, [strong], {
      foeId: 'f1',
      attack: 'orc-axe',
    });
    expect(must(kept.results[0]).value.specials).toEqual(['heavy-blow', 'heavy-blow']);

    const troll = begin([hero('b')], [{ adversary: 'great-cave-troll' }]);
    const seized = foeAttack(rng(1, 6, 6, 1, 1), troll, [hero('b')], {
      foeId: 'f1',
      attack: 'crush',
    });
    expect(must(seized.results[0]).value).toMatchObject({
      seized: true,
      specials: ['seize', 'heavy-blow'],
    });
    expect(stateOf(seized.combat, 'b')).toMatchObject({ seizedBy: 'f1', stance: 'forward' });

    const spear = foeAttack(rng(8, 6, 1, 1, 1, 6, 1, 1, 1, 7), orc(), [a], {
      foeId: 'f1',
      attack: 'spear',
    });
    expect(must(spear.results[0]).value).toMatchObject({ specials: ['pierce'], piercing: true });
  });

  it('Gente feroz, Odio y Habitante de la oscuridad dan Favorecida', () => {
    const raider = begin([a], [{ adversary: 'southerner-raider' }], { a: 'open' });
    const r = must(foeAttack(rng(1, 2, 1, 1, 1, 1), raider, [a], { foeId: 'f1' }).results[0]).value;
    expect(r.fell).toEqual(['fierce-folk']);
    expect(r.roll).toMatchObject({ dice: 4, feat: { mode: 'favoured', kept: 2 } });

    const hated = begin([a], [{ adversary: 'orc-guard', hatred: 'bardings' }], { a: 'open' });
    const h = must(foeAttack(rng(1, 2, 1, 1, 1, 1), hated, [a], { foeId: 'f1' }).results[0]).value;
    expect(h.fell).toEqual(['hatred']);
    expect(h.roll.feat.mode).toBe('favoured');

    const dark = begin([a], [{ adversary: 'fell-wraith' }], { a: 'open' }, { darkness: true });
    const d = must(foeAttack(rng(1, 2, 1, 1, 1, 1), dark, [a], { foeId: 'f1' }).results[0]).value;
    expect(d.fell).toEqual(['denizen-of-the-dark']);

    const other = begin([a], [{ adversary: 'orc-guard', hatred: 'elves-of-lindon' }], {
      a: 'open',
    });
    expect(
      must(foeAttack(rng(1, 1, 1, 1, 1), other, [a], { foeId: 'f1' }).results[0]).value.fell,
    ).toEqual([]);
  });

  it('Fuerza horrible vuelve Desfavorecida la Protección; Veneno orco; Herida mortal', () => {
    const chief = begin([a], [{ adversary: 'great-orc-chief' }], { a: 'forward' });
    const v = must(
      foeAttack(rng(10, 1, 1, 1, 1, 1, 12, 1, 1, 1, 1, 5), chief, [a], {
        foeId: 'f1',
        attack: 'heavy-scimitar',
      }).results[0],
    ).value;
    expect(v.fell).toEqual(['horrible-strength']);
    expect(must(v.protection).feat).toMatchObject({ mode: 'illFavoured', kept: 1 });
    expect(v.wound).toBe('severe');

    const goblin = begin([a], [{ adversary: 'goblin-archer' }], { a: 'open' });
    const g = must(
      foeAttack(rng(10, 1, 1, 1, 1, 1, 1, 1, 1, 5), goblin, [a], { foeId: 'f1' }).results[0],
    ).value;
    expect(g).toMatchObject({
      attack: 'bow-of-horn',
      ranged: true,
      poisoned: true,
      wound: 'severe',
    });
    expect(g.fell).toContain('orc-poison');

    const hound = begin([a], [{ adversary: 'hound-of-sauron' }], { a: 'open' });
    const hd = must(
      foeAttack(rng(10, 1, 1, 1, 1, 1, 1, 1, 1, 3, 9), hound, [a], {
        foeId: 'f1',
      }).results[0],
    ).value;
    expect(hd.fell).toContain('deadly-wound');
    // «Herida mortal»: la peor de dos, los más días.
    expect(hd.injuryDays).toBe(9);
  });

  it('andanada, Intimidado, Proteger, Empujón y Esperanza en la Protección', () => {
    const c = begin([a], [{ adversary: 'orc-soldier' }], { a: 'forward' });
    Object.assign(foeOf(c, 'f1'), { intimidated: true, shieldThrust: true });
    stateOf(c, 'a').protectDice = 2;
    const v = foeAttack(rng(10, 3, 6, 1, 1, 1, 1, 1, 1, 7), c, [a], {
      foeId: 'f1',
      volley: true,
      modifierDice: 1,
      protectionHope: true,
    });
    const value = must(v.results[0]).value;
    expect(value.roll).toMatchObject({ tn: 16, dice: 3, counted: [0, 6, 0] });
    expect(must(value.protection).dice).toBe(4);
    expect(must(v.vitals['a']).hope).toBe(9);
    expect(foeOf(v.combat, 'f1').intimidated).toBe(false);
    expect(stateOf(v.combat, 'a').protectDice).toBe(0);
  });

  it('el escudo roto no cuenta y quien está sobrecogido no gasta Esperanza', () => {
    const c = orc();
    Object.assign(stateOf(c, 'a'), { shieldBroken: true, daunted: true });
    const v = foeAttack(rng(10, 6, 1, 1, 1, 1, 1, 1, 1, 1, 6), c, [a], {
      foeId: 'f1',
      protectionHope: true,
    });
    expect(must(v.results[0]).value.roll.tn).toBe(12);
    expect(must(must(v.results[0]).value.protection).dice).toBe(3);
  });

  it('elige objetivo y ataque', () => {
    const r = hero('r', { weapons: ['bow'] });
    const heroes = [hero('a'), hero('b', { parry: 10 }), r];
    const c = begin(heroes, [{ adversary: 'footpad' }, { adversary: 'orc-chieftain' }], {
      a: 'forward',
      b: 'forward',
      r: 'rearward',
    });
    // El ratero trabado con «a» golpea con la porra; si apunta a otro, dispara.
    expect(foeOf(c, 'f1').engagedWith).toBe('a');
    expect(
      must(foeAttack(rng(1, 1, 1, 1, 1), c, heroes, { foeId: 'f1' }).results[0]).value.attack,
    ).toBe('cudgel');
    const shot = must(
      foeAttack(rng(1, 1, 1, 1), c, heroes, { foeId: 'f1', heroId: 'r' }).results[0],
    ).value;
    expect(shot).toMatchObject({ attack: 'bow', heroId: 'r' });
    // El cabecilla orco salta hasta la Retaguardia.
    const leap = foeAttack(rng(1, 1, 1, 1, 1), c, heroes, { foeId: 'f2', heroId: 'r' });
    expect(must(leap.results[0]).value.fell).toContain('great-leap');
    expect(
      must(
        foeAttack(rng(1, 1, 1, 1, 1), c, heroes, { foeId: 'f2', heroId: 'r', attack: 'spear' })
          .results[0],
      ).value.fell,
    ).toContain('great-leap');
    expect(() => foeAttack(rng(), c, heroes, { foeId: 'f2', attack: 'bite' })).toThrow(
      /no tiene ese ataque/,
    );
    expect(() =>
      foeAttack(rng(), c, heroes, { foeId: 'f1', heroId: 'r', attack: 'cudgel' }),
    ).toThrow(/no alcanza/);
  });

  it('sin trabar, apunta al héroe con menos Parada', () => {
    const heroes = [hero('a'), hero('b', { parry: 10, shieldParry: 3 })];
    const c = begin(heroes, [{ adversary: 'goblin-archer' }], { a: 'forward', b: 'forward' });
    expect(
      must(foeAttack(rng(1, 1, 1, 1, 1), c, heroes, { foeId: 'f1' }).results[0]).value.heroId,
    ).toBe('a');
    stateOf(c, 'b').shieldBroken = true;
    expect(
      must(foeAttack(rng(1, 1, 1, 1, 1), c, heroes, { foeId: 'f1' }).results[0]).value.heroId,
    ).toBe('b');
  });

  it('sin alcance no hay ataque', () => {
    const r = hero('r', { weapons: ['bow'] });
    const c = begin([r], [{ adversary: 'orc-soldier' }], { r: 'rearward' });
    expect(() => foeAttack(rng(), c, [r], { foeId: 'f1' })).toThrow(/a nadie a su alcance/);
    expect(() => foeAttack(rng(), c, [r], { foeId: 'f1', heroId: 'r' })).toThrow(
      /a nadie a su alcance/,
    );
    foeOf(c, 'f1').status = 'fled';
    expect(() => foeAttack(rng(), c, [r], { foeId: 'f1' })).toThrow(/ya no está/);
    const d = begin([hero('a')], [{ adversary: 'orc-soldier' }]);
    expect(() =>
      foeAttack(rng(), d, [withVitals(hero('a'), { endurance: 0 })], { foeId: 'f1', heroId: 'a' }),
    ).toThrow(/ya no está/);
  });
});

// ── Turno de los adversarios y rondas ───────────────────────────────────────

describe('TOR combate: turno de los adversarios', () => {
  it('cada uno ataca en el orden de su objetivo y la ronda avanza', () => {
    const heroes = [hero('a'), hero('b')];
    const c = begin(heroes, [{ adversary: 'orc-soldier', count: 2 }], { a: 'open', b: 'forward' });
    const dice = rng(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1);
    const { combat, results } = foesAct(dice, c, heroes);
    const attacks = results.filter((x) => x.value.type === 'attack');
    expect(attacks.map((x) => turn(x.value, 'attack').heroId)).toEqual(['b', 'a']);
    const round = turn(must(results.at(-1)).value, 'round');
    expect(round).toMatchObject({ round: 2, changes: [], morale: [] });
    expect(combat.round).toBe(2);
    expect(dice.remaining()).toBe(0);
  });

  it('los que no están trabados actúan al final', () => {
    const heroes = [hero('a')];
    const c = begin(heroes, [{ adversary: 'goblin-archer' }, { adversary: 'orc-soldier' }], {
      a: 'forward',
    });
    const dice = rng(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1);
    const out = foesAct(dice, c, heroes, { advance: false });
    expect(out.results.map((x) => turn(x.value, 'attack').foe.id)).toEqual(['f2', 'f1']);
    expect(dice.remaining()).toBe(0);
  });

  it('solo uno, sin pasar de ronda, y con retroceso y Esperanza', () => {
    const heroes = [hero('a')];
    const c = begin(heroes, [{ adversary: 'orc-soldier', count: 2 }], { a: 'forward' });
    const out = foesAct(rng(9, 6, 1, 1, 1, 1), c, heroes, {
      foeId: 'f2',
      knockback: ['a'],
      protectionHope: ['a'],
    });
    expect(out.results).toHaveLength(1);
    expect(turn(must(out.results[0]).value, 'attack').knockback).toBe(true);
    expect(out.combat.round).toBe(1);
    foeOf(c, 'f1').status = 'slain';
    expect(() => foesAct(rng(), c, heroes, { foeId: 'f1' })).toThrow(/ya no está/);
  });

  it('deja de atacar si ya no queda nadie en pie', () => {
    const heroes = [withVitals(hero('a'), { endurance: 3 })];
    const c = begin(heroes, [{ adversary: 'great-orc-chief' }], { a: 'forward' });
    foeOf(c, 'f1').pool = 0;
    const out = foesAct(rng(10, 1, 1, 1, 6, 12, 1, 1, 1), c, heroes, { advance: false });
    expect(out.results).toHaveLength(1);
    expect(must(out.vitals['a']).endurance).toBe(0);
  });

  it('Infundir miedo, Hechizos terribles y Grito de triunfo', () => {
    const heroes = [hero('a', { valourFavoured: true }), hero('b')];
    const c = begin(heroes, [{ adversary: 'barrow-wight' }], { a: 'forward', b: 'open' });
    // Miedo: «a» (Favorecida) supera con un icono; «b» falla. Hechizo contra «a»: lo supera.
    const dice = rng(10, 2, 6, 1, 1, 1, 1, 10, 6, 6, 1, 1, 1, 1, 1, 1);
    const out = foesAct(dice, c, heroes, { advance: false });
    const fear = turn(must(out.results[0]).value, 'fell');
    expect(fear.ability).toBe('strike-fear');
    expect(fear.heroes.map((h) => [h.heroId, h.shadowGained, h.daunted])).toEqual([
      ['a', 1, false],
      ['b', 3, true],
    ]);
    expect(stateOf(out.combat, 'b').daunted).toBe(true);
    const spell = turn(must(out.results[1]).value, 'fell');
    expect(spell).toMatchObject({ ability: 'dreadful-spells', pool: { from: 5, to: 4 } });
    expect(spell.heroes[0]).toMatchObject({ heroId: 'a', asleep: false, shadowGained: 0 });
    expect(foeOf(out.combat, 'f1').usedStrikeFear).toBe(true);
    expect(must(out.vitals['b']).shadow).toBe(3);

    const sleepy = rng(1, 1, 1);
    const c2 = begin([hero('a')], [{ adversary: 'barrow-wight' }], { a: 'forward' });
    foeOf(c2, 'f1').usedStrikeFear = true;
    const slept = foesAct(sleepy, c2, [hero('a')], { advance: false });
    expect(must(turn(must(slept.results[0]).value, 'fell').heroes[0]).asleep).toBe(true);
    expect(stateOf(slept.combat, 'a').asleep).toBe(true);
    expect(slept.results).toHaveLength(1);

    const orcs = begin(
      [hero('a'), hero('b')],
      [{ adversary: 'orc-chieftain' }, { adversary: 'orc-guard' }],
      {
        a: 'forward',
        b: 'forward',
      },
    );
    foeOf(orcs, 'f2').pool = 1;
    const yell = foesAct(rng(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1), orcs, [hero('a'), hero('b')], {
      advance: false,
    });
    const y = turn(must(yell.results[0]).value, 'fell');
    expect(y).toMatchObject({ ability: 'yell-of-triumph', restored: [{ id: 'f2' }] });
    expect(foeOf(yell.combat, 'f2').pool).toBe(1);
  });

  it('empieza una ronda: fuego, sol, cansancio, huida y moral', () => {
    const heroes = [hero('a'), hero('b'), hero('c'), hero('d')];
    const c = begin(
      heroes,
      [{ adversary: 'wild-wolf' }, { adversary: 'orc-soldier' }, { adversary: 'footpad' }],
      { a: 'forward', b: 'forward', c: 'open', d: 'rearward' },
      { fire: true, sunlight: true },
    );
    foeOf(c, 'f1').pool = 1;
    Object.assign(foeOf(c, 'f2'), { pool: 1, engagedWith: null });
    // Moral: los de Determinación (el ratero) se rinden con 4+; los de Odio aguantan con 1.
    const dice = rng(4, 1);
    const out = nextRound(dice, c, heroes);
    const round = turn(must(out.results[0]).value, 'round');
    expect(round.changes.map((x) => [x.foe.id, x.change])).toEqual([
      ['f1', 'fire'],
      ['f1', 'weary'],
      ['f2', 'sunlight'],
      ['f2', 'weary'],
      ['f2', 'fled'],
    ]);
    expect(round.morale.map((m) => [m.pool, m.chance, m.answer, m.result])).toEqual([
      ['resolve', 'likely', 'yes', 'surrendered'],
      ['hate', 'middling', 'no', 'hold'],
    ]);
    expect(out.combat.foes.map((f) => f.status)).toEqual(['active', 'fled', 'surrendered']);
    expect(foeOf(out.combat, 'f1').weary).toBe(true);
    expect(dice.remaining()).toBe(0);
  });
});

// ── Tareas de combate ───────────────────────────────────────────────────────

describe('TOR combate: tareas', () => {
  const heroes = [hero('a'), hero('b'), hero('c'), hero('r', { weapons: ['bow'] })];
  const base = (): TorCombatState =>
    begin(
      heroes,
      [
        { adversary: 'orc-soldier' },
        { adversary: 'footpad' },
        { adversary: 'great-orc-bodyguard' },
        { adversary: 'barrow-wight' },
      ],
      { a: 'forward', b: 'open', c: 'defensive', r: 'rearward' },
    );

  it('Intimidar: Poder 1, 2 o todos según los iconos; Cobarde pierde 1', () => {
    const one = combatTask(rng(10, 4, 1), base(), heroes, { heroId: 'a', task: 'intimidate-foe' });
    expect(must(one.results[0]).value.foes.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(foeOf(one.combat, 'f2').pool).toBe(1);
    expect(rules(must(one.results[0]))).toContain('TOR.COMBAT.TASK');
    const two = combatTask(rng(10, 6, 1), base(), heroes, { heroId: 'a', task: 'intimidate-foe' });
    expect(must(two.results[0]).value.foes.map((f) => f.id)).toEqual(['f1', 'f2', 'f3']);
    const all = combatTask(rng(10, 6, 6), base(), heroes, { heroId: 'a', task: 'intimidate-foe' });
    expect(must(all.results[0]).value.foes.map((f) => f.id)).toEqual(['f1', 'f2', 'f3']);
    const fail = combatTask(rng(1, 1, 1), base(), heroes, { heroId: 'a', task: 'intimidate-foe' });
    expect(must(fail.results[0]).value).toMatchObject({ foes: [], dice: 0 });
  });

  it('Reagrupar: una vez por ronda, más posturas con iconos', () => {
    const out = combatTask(rng(10, 6, 1), base(), heroes, { heroId: 'b', task: 'rally-comrades' });
    expect(must(out.results[0]).value.stances).toEqual(['forward', 'open']);
    expect(out.combat.rally).toEqual({ round: 2, stances: ['forward', 'open'] });
    expect(() =>
      combatTask(rng(), out.combat, heroes, { heroId: 'b', task: 'rally-comrades' }),
    ).toThrow(/un héroe por ronda/);
  });

  it('Proteger a un compañero cuerpo a cuerpo', () => {
    const out = combatTask(rng(10, 6, 1), base(), heroes, {
      heroId: 'c',
      task: 'protect-companion',
      targetHeroId: 'a',
    });
    expect(must(out.results[0]).value).toMatchObject({ targetHeroId: 'a', dice: 2 });
    expect(stateOf(out.combat, 'a').protectDice).toBe(2);
    expect(() =>
      combatTask(rng(), base(), heroes, { heroId: 'c', task: 'protect-companion' }),
    ).toThrow(/a qué compañero/);
    for (const target of ['c', 'r']) {
      expect(() =>
        combatTask(rng(), base(), heroes, {
          heroId: 'c',
          task: 'protect-companion',
          targetHeroId: target,
        }),
      ).toThrow(/otro compañero/);
    }
    const fail = combatTask(rng(1, 1, 1), base(), heroes, {
      heroId: 'c',
      task: 'protect-companion',
      targetHeroId: 'a',
    });
    expect(stateOf(fail.combat, 'a').protectDice).toBe(0);
  });

  it('Preparar el disparo y Ganar terreno', () => {
    const out = combatTask(rng(10, 6, 6), base(), heroes, { heroId: 'r', task: 'prepare-shot' });
    expect(stateOf(out.combat, 'r').shotDice).toBe(3);
    const s = [hero('s')];
    const sk = begin(s, [{ adversary: 'orc-soldier' }], { s: 'skirmish' });
    const g = combatTask(rng(10, 4, 1), sk, s, { heroId: 's', task: 'gain-ground', skill: 'scan' });
    expect(must(g.results[0]).value).toMatchObject({ skill: 'scan', dice: 1 });
    expect(() =>
      combatTask(rng(), sk, s, { heroId: 's', task: 'gain-ground', skill: 'awe' }),
    ).toThrow(/habilidad no sirve/);
  });

  it('Corto de entendederas: el troll pierde Odio', () => {
    const t = [hero('a')];
    const c = begin(t, [{ adversary: 'orc-soldier' }, { adversary: 'great-cave-troll' }], {
      a: 'forward',
    });
    const out = combatTask(rng(10, 6, 1, 1), c, t, {
      heroId: 'a',
      task: 'dull-witted',
      hope: 'hope',
    });
    expect(must(out.results[0]).value).toMatchObject({
      dice: 2,
      hopeSpent: 1,
      foes: [{ id: 'f2' }],
    });
    expect(foeOf(out.combat, 'f2').pool).toBe(8);
    const failed = combatTask(rng(1, 1, 1), c, t, {
      heroId: 'a',
      task: 'dull-witted',
      foeId: 'f2',
    });
    expect(foeOf(failed.combat, 'f2').pool).toBe(10);
    expect(() =>
      combatTask(rng(), c, t, { heroId: 'a', task: 'dull-witted', foeId: 'f1' }),
    ).toThrow(/troll/);
    const none = begin(t, [{ adversary: 'orc-soldier' }], { a: 'forward' });
    expect(() => combatTask(rng(), none, t, { heroId: 'a', task: 'dull-witted' })).toThrow(/troll/);
    foeOf(c, 'f2').status = 'defeated';
    expect(() =>
      combatTask(rng(), c, t, { heroId: 'a', task: 'dull-witted', foeId: 'f2' }),
    ).toThrow(/troll/);
  });

  it('cada tarea en su postura', () => {
    expect(() =>
      combatTask(rng(), base(), heroes, { heroId: 'b', task: 'intimidate-foe' }),
    ).toThrow(/otra postura/);
    const tired = heroes.map((h) =>
      h.id === 'a' ? withVitals(h, { endurance: 4, shadow: 10 }) : h,
    );
    const out = combatTask(rng(10, 2, 1, 1, 1), base(), tired, {
      heroId: 'a',
      task: 'intimidate-foe',
      modifierDice: 1,
      favoured: true,
      illFavoured: true,
    });
    expect(must(must(out.results[0]).value.roll.feat).mode).toBe('normal');
  });
});

// ── Final ───────────────────────────────────────────────────────────────────

describe('TOR combate: final', () => {
  it('propone el resultado', () => {
    const a = [hero('a')];
    const c = begin(a, [{ adversary: 'orc-soldier' }]);
    expect(suggestedOutcome(c, a)).toBeNull();
    stateOf(c, 'a').left = true;
    expect(suggestedOutcome(c, a)).toBe('escape');
    expect(must(endCombat(c, a).results[0]).value.outcome).toBe('escape');
    stateOf(c, 'a').left = false;
    stateOf(c, 'a').asleep = true;
    expect(suggestedOutcome(c, a)).toBe('defeat');
    const end = endCombat(c, a, 'parley');
    expect(must(end.results[0]).value).toMatchObject({
      outcome: 'parley',
      rounds: 1,
      foes: [{ id: 'f1', status: 'active' }],
    });
    expect(rules(must(end.results[0]))).toEqual(['TOR.COMBAT.END']);
  });
});

// ── De la hoja al combate ───────────────────────────────────────────────────

describe('TOR combate: héroe a partir de su hoja', () => {
  const culture = TOR_CULTURE_DATA['hobbits-of-the-shire'];
  const base: TorHeroBuild = {
    name: 'Pía',
    culture: 'hobbits-of-the-shire',
    attributeRow: 1,
    cultureFavoured: must(culture.favouredOptions[0]),
    combatPrimary: must(culture.combatOptions[0]),
    combatSecondary: 'swords',
    features: culture.features.slice(0, 2),
    calling: 'treasure-hunter',
    callingFavoured: TOR_CALLING_DATA['treasure-hunter'].favouredOptions.slice(0, 2),
    experienceSkills: {},
    experienceProficiencies: {},
    weapons: ['short-sword', 'bow'],
    armour: 'leather-shirt',
    helm: true,
    shield: 'buckler',
    virtue: 'dour-handed',
    reward: 'close-fitting',
    rewardTarget: 'armour',
  };
  const make = (o: Partial<TorHeroBuild>) => {
    const build = { ...base, ...o };
    const sheet = computeTorSheet(build);
    const state = { ...initialTorState(sheet), extraVirtues: ['dour-handed'] };
    return { sheet, hero: torCombatHero('h', build, sheet, state) };
  };

  it('copia la hoja y aplica Ajustada y Mano dura', () => {
    const { sheet, hero } = make({});
    expect(hero).toMatchObject({
      name: 'Pía',
      strengthTn: sheet.tn.strength,
      parry: sheet.parry,
      shieldParry: sheet.shieldParry,
      protection: sheet.protection,
      protectionBonus: 2,
      dourHanded: 2,
      weaponRewards: {},
      shieldEnhanced: false,
    });
    expect(hero.vitals).toMatchObject({ maxEndurance: sheet.maxEndurance, load: sheet.load });
    expect(hero.skills.riddle.dice).toBe(sheet.skills.riddle.rank);
    expect(make({ rewardTarget: 'helm' }).hero.protectionBonus).toBe(2);
    expect(make({ rewardTarget: 'helm', helm: false }).hero.protectionBonus).toBe(0);
    expect(make({ armour: null }).hero.protectionBonus).toBe(0);
  });

  it('las Recompensas de arma solo cuentan sobre un arma', () => {
    expect(make({ reward: 'keen', rewardTarget: 'short-sword' }).hero.weaponRewards).toEqual({
      'short-sword': ['keen'],
    });
    expect(make({ reward: 'fell', rewardTarget: 'bow' }).hero.weaponRewards).toEqual({
      bow: ['fell'],
    });
    expect(make({ reward: 'grievous', rewardTarget: 'bow' }).hero.weaponRewards).toEqual({
      bow: ['grievous'],
    });
    for (const rewardTarget of ['armour', 'helm', 'shield'] as const) {
      expect(make({ reward: 'keen', rewardTarget }).hero.weaponRewards).toEqual({});
    }
    expect(make({ reward: 'reinforced', rewardTarget: 'shield' }).hero.shieldEnhanced).toBe(true);
    expect(make({ reward: 'reinforced', rewardTarget: 'armour' }).hero.shieldEnhanced).toBe(false);
  });

  it('suma lo ganado en las Fases de Comunidad', () => {
    const build = { ...base, reward: 'keen' as const, rewardTarget: 'short-sword' as const };
    const advancement = {
      ...EMPTY_ADVANCEMENT,
      virtues: [{ virtue: 'dour-handed' as const }],
      rewards: [
        { reward: 'fell' as const, target: 'short-sword' as const },
        { reward: 'close-fitting' as const, target: 'armour' as const },
        { reward: 'close-fitting' as const, target: 'helm' as const },
        { reward: 'cunning-make' as const, target: 'shield' as const },
      ],
    };
    const sheet = computeTorSheet(build, 'company', advancement);
    const hero = torCombatHero('h', build, sheet, initialTorState(sheet), advancement);
    expect(hero.weaponRewards).toEqual({ 'short-sword': ['keen', 'fell'] });
    expect(hero.protectionBonus).toBe(4);
    expect(hero.dourHanded).toBe(2);
    // Cualquier Recompensa en el escudo impide romperlo (p. 133).
    expect(hero.shieldEnhanced).toBe(true);
  });
});
