import { describe, expect, it } from 'vitest';
import {
  adversaryStats,
  type FoeCount,
  fitFoes,
  foeCount,
  joinCombat,
  startCombat,
  TOR_SKILLS,
  type TorCombatHero,
  type TorFoeSpec,
  undoAdjustment,
  weakenFoe,
} from '../src/index.ts';

const fixed = (n: number): FoeCount => ({ base: n, perHero: 0, min: 0, max: null });
const perHero = (base = 0): FoeCount => ({ base, perHero: 1, min: 0, max: null });
const group = (count: FoeCount, leader = false) => ({ count, leader });

const hero = (id: string): TorCombatHero => ({
  id,
  name: id,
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
  valour: 1,
  valourFavoured: false,
  wisdom: 1,
  wisdomFavoured: false,
  skills: Object.fromEntries(
    TOR_SKILLS.map((s) => [s, { dice: 2, tn: 14, favoured: false }]),
  ) as TorCombatHero['skills'],
  vitals: {
    endurance: 25,
    maxEndurance: 25,
    load: 5,
    fatigue: 0,
    hope: 10,
    maxHope: 10,
    shadow: 0,
    shadowScars: 0,
    wounded: false,
    injuryDays: null,
  },
});

describe('foeCount', () => {
  it('cuenta según los héroes, con su mínimo y su máximo', () => {
    expect(foeCount(fixed(2), 1)).toBe(2);
    expect(foeCount(perHero(), 4)).toBe(4);
    expect(foeCount(perHero(-1), 1)).toBe(0);
    expect(foeCount({ base: -3, perHero: 1, min: 0, max: null }, 2)).toBe(0);
    expect(foeCount({ base: 0, perHero: 2, min: 3, max: 5 }, 1)).toBe(3);
    expect(foeCount({ base: 0, perHero: 2, min: 3, max: 5 }, 4)).toBe(5);
  });
});

describe('fitFoes', () => {
  // Un jefe, uno por héroe y un lobo: con 3 héroes, 5 adversarios.
  const raid = [group(fixed(1), true), group(perHero()), group(fixed(1))];

  it('con los héroes que pide el libro no toca nada', () => {
    expect(fitFoes(raid, 3, 3)).toEqual({
      booked: [1, 3, 1],
      counts: [1, 3, 1],
      adjusted: false,
    });
    expect(fitFoes(raid, 4, 3).counts).toEqual([1, 4, 1]);
  });

  it('con menos, reparte los de la mesa más pequeña y el jefe se queda', () => {
    expect(fitFoes(raid, 2, 3)).toEqual({ booked: [1, 2, 1], counts: [1, 2, 0], adjusted: true });
    expect(fitFoes(raid, 1, 3)).toEqual({ booked: [1, 1, 1], counts: [1, 1, 0], adjusted: true });
  });

  it('nunca pone más de lo que dice el libro ni deja el combate vacío', () => {
    const pack = [group(perHero(-1))];
    expect(fitFoes(pack, 1, 3).counts).toEqual([1]);
    expect(fitFoes(pack, 2, 3).counts).toEqual([1]);
    const guards = [group(fixed(2)), group(perHero(-1))];
    expect(fitFoes(guards, 1, 3).counts).toEqual([1, 0]);
    expect(fitFoes(guards, 2, 3).counts).toEqual([2, 1]);
    for (let heroes = 1; heroes <= 2; heroes++) {
      for (let table = 3; table <= 5; table++) {
        for (const groups of [raid, pack, guards]) {
          const { counts, booked } = fitFoes(groups, heroes, table);
          expect(counts.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
          counts.forEach((n, i) => {
            expect(n).toBeLessThanOrEqual(booked[i] ?? 0);
          });
        }
      }
    }
  });

  it('lo que sobra va, de uno en uno, a los grupos que más se quedaron cortos', () => {
    // Tres grupos de 1 y dos héroes de tres: quedan 2, los dos primeros.
    const trio = [group(fixed(1)), group(fixed(1)), group(fixed(1))];
    expect(fitFoes(trio, 2, 3)).toEqual({ booked: [1, 1, 1], counts: [1, 1, 0], adjusted: true });
  });

  it('si ningún grupo admite más, se queda con los que hay', () => {
    // Con 2 de 4 tocarían 2, pero el primer grupo no pone a nadie con 2 héroes.
    const few = [group(perHero(-2)), group(fixed(1))];
    expect(fitFoes(few, 2, 4)).toEqual({ booked: [0, 1], counts: [0, 1], adjusted: false });
  });

  it('si ningún grupo pone a nadie, queda uno del primero', () => {
    const empty = [group(perHero(-1)), group(perHero(-1))];
    expect(fitFoes(empty, 1, 3).counts).toEqual([1, 0]);
    expect(fitFoes(empty, 1, 1).counts).toEqual([1, 0]);
  });

  it('un combate sin cambios de cantidad ni jefe no se da por ajustado', () => {
    expect(fitFoes([group(fixed(1))], 1, 3)).toEqual({
      booked: [1],
      counts: [1],
      adjusted: false,
    });
  });
});

describe('weakenFoe', () => {
  const chief = { ...adversaryStats('orc-chieftain'), endurance: 30, poolMax: 6, might: 2 };

  it('baja Aguante y Odio a medio camino, y 1 de Poder con la mitad de héroes o menos', () => {
    expect(weakenFoe(chief, 2, 3)).toMatchObject({ endurance: 25, poolMax: 5, might: 2 });
    expect(weakenFoe(chief, 1, 3)).toMatchObject({ endurance: 20, poolMax: 4, might: 1 });
    expect(weakenFoe(chief, 3, 3)).toEqual(chief);
    expect(weakenFoe(chief, 1, 3).attacks).toEqual(chief.attacks);
  });
});

describe('combate ajustado', () => {
  const chief = { ...adversaryStats('orc-chieftain'), endurance: 30, poolMax: 6, might: 2 };
  const archer: TorFoeSpec = { stats: adversaryStats('goblin-archer'), name: 'Arquero' };
  const start = () =>
    startCombat([hero('a')], {
      foes: [{ name: 'Jefe', stats: weakenFoe(chief, 1, 3), booked: chief }, archer],
      adjusted: { heroes: 1, table: 3, missing: [{ ...archer, count: 2 }] },
    }).combat;

  it('guarda lo que se quitó y lo devuelve aunque ya haya empezado', () => {
    const combat = start();
    expect(combat.adjusted).toMatchObject({ heroes: 1, table: 3, weakened: [{ foeId: 'f1' }] });
    const boss = combat.foes[0];
    if (!boss) throw new Error('sin jefe');
    boss.endurance -= 7;
    boss.pool -= 1;
    const { combat: full, results } = undoAdjustment(combat, [hero('a')]);
    expect(full.adjusted).toBeNull();
    expect(full.foes[0]).toMatchObject({ endurance: 23, pool: 5, stats: { might: 2 } });
    expect(full.foes.map((f) => [f.id, f.name, f.ordinal])).toEqual([
      ['f1', 'Jefe', 0],
      ['f2', 'Arquero', 1],
      ['f3', 'Arquero', 2],
      ['f4', 'Arquero', 3],
    ]);
    expect(results[0]?.value).toMatchObject({ joined: true, foes: [{ id: 'f3' }, { id: 'f4' }] });
    expect(() => undoAdjustment(full, [hero('a')])).toThrow(/no está ajustado/);
  });

  it('un jefe caído recupera su ficha, no la vida', () => {
    const combat = start();
    const boss = combat.foes[0];
    if (!boss) throw new Error('sin jefe');
    boss.endurance = 0;
    boss.status = 'slain';
    const { combat: full } = undoAdjustment(combat, [hero('a')]);
    expect(full.foes[0]).toMatchObject({ endurance: 0, status: 'slain' });
  });

  it('los refuerzos se suman a la ronda en curso', () => {
    const combat = { ...start(), round: 3 };
    const { combat: next, results } = joinCombat(combat, [hero('a')], {
      foes: [{ ...archer, count: 2 }],
      adjusted: { heroes: 1, table: 3, missing: [archer] },
    });
    expect(next.round).toBe(3);
    expect(next.foes.map((f) => f.ordinal)).toEqual([0, 1, 2, 3]);
    expect(next.adjusted?.missing).toHaveLength(2);
    expect(results[0]?.value).toMatchObject({ round: 3, joined: true });
  });

  it('no deja pasar de 20 adversarios', () => {
    expect(() => joinCombat(start(), [hero('a')], { foes: [{ ...archer, count: 19 }] })).toThrow(
      /20/,
    );
  });
});
