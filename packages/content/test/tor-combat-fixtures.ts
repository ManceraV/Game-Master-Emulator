/**
 * Combates de The One Ring con dados guionizados: cada jugada recorre una rama distinta de las
 * reglas TOR.COMBAT.* (ver packages/engine/test/tor-combat.test.ts).
 */
import {
  combatTask,
  endCombat,
  foeAttack,
  heroAttack,
  nextRound,
  type Outcome,
  scriptedRng,
  startCombat,
  type TorCombatHero,
  type TorCombatResult,
  type TorCombatState,
  type TorFoeSpec,
  type TorFoeStats,
  TOR_SKILLS,
  type TorStance,
} from '@gme/engine';

const SKILLS = Object.fromEntries(
  TOR_SKILLS.map((s) => [s, { dice: 2, tn: 14, favoured: false }]),
) as TorCombatHero['skills'];

export function combatHero(id: string, o: Partial<TorCombatHero> = {}): TorCombatHero {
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

const toughStats = (o: Partial<TorFoeStats>): TorFoeStats => ({
  attributeLevel: 3,
  endurance: 4,
  might: 2,
  pool: 'hate',
  poolMax: 0,
  parry: 0,
  armour: 0,
  attacks: [{ id: 'club', rating: 2, damage: 3, injury: 12, specials: [], ranged: false }],
  abilities: [],
  family: null,
  size: 'normal',
  fearPoints: 0,
  hatred: null,
  ...o,
});

export const begin = (
  heroes: TorCombatHero[],
  foes: TorFoeSpec[],
  stances: Record<string, TorStance> = {},
  extra: { fire?: boolean; sunlight?: boolean } = {},
): TorCombatState => startCombat(heroes, { foes, stances, ...extra }).combat;

/** El primer resultado de una operación de combate. */
export function first<T>(r: TorCombatResult<T>): Outcome<T> {
  const out = r.results[0];
  if (!out) throw new Error('La operación no dio resultado.');
  return out;
}

const rng = (...values: number[]) => scriptedRng(values);

/** Una jugada de cada tipo, con trazas reales del motor. */
export function combatOutcomes(): Outcome<unknown>[] {
  const out: Outcome<unknown>[] = [];
  const push = <T>(r: TorCombatResult<T>) => out.push(...r.results);
  const a = combatHero('a');
  const shielded = combatHero('a', { shieldParry: 2 });
  const orc = () => begin([a], [{ adversary: 'orc-soldier' }], { a: 'forward' });

  push(startCombat([a], { foes: [{ adversary: 'orc-soldier' }] }));
  // Golpe Perforante, Protección fallida: el orco muere.
  push(heroAttack(rng(10, 6, 5, 2, 2, 1, 1, 1), orc(), [a], { heroId: 'a' }));
  // Tres iconos con el Ojo: queda fuera de combate.
  push(heroAttack(rng(11, 6, 6, 6), orc(), [a], { heroId: 'a' }));
  // Dureza espantosa y una Herida que no lo mata.
  push(
    heroAttack(
      rng(5, 4, 4, 3, 1),
      begin([a], [{ stats: toughStats({ abilities: ['hideous-toughness'] }) }], { a: 'forward' }),
      [a],
      { heroId: 'a' },
    ),
  );
  // Inmortal: vuelve a levantarse, y anula una Herida.
  const wight = () => begin([a], [{ adversary: 'barrow-wight' }], { a: 'forward' });
  const low = wight();
  low.foes.forEach((f) => (f.endurance = 3));
  push(heroAttack(rng(5, 4, 4, 3), low, [a], { heroId: 'a' }));
  push(heroAttack(rng(10, 4, 4, 3, 1, 1, 1, 1, 1), wight(), [a], { heroId: 'a' }));

  // El adversario acierta con el Ojo: Herida grave, leve, gravísima y moribundo.
  for (const severity of [7, 12, 11]) {
    push(
      foeAttack(rng(11, 6, 1, 1, 1, 1, 2, 1, 1, 1, severity), orc(), [shielded], { foeId: 'f1' }),
    );
  }
  const hurt = { ...shielded, vitals: { ...shielded.vitals, wounded: true } };
  push(foeAttack(rng(11, 6, 1, 1, 1, 1, 2, 1, 1, 1), orc(), [hurt], { foeId: 'f1' }));
  push(foeAttack(rng(9, 6, 1, 1, 1, 1), orc(), [shielded], { foeId: 'f1', knockback: true }));

  // Huidas: sin tirada desde Retaguardia, y con tirada desde Defensiva.
  const r = combatHero('r', { weapons: ['bow'] });
  push(
    heroAttack(
      rng(),
      begin([a, r], [{ adversary: 'orc-soldier' }], { a: 'forward', r: 'rearward' }),
      [a, r],
      {
        heroId: 'r',
        escape: true,
      },
    ),
  );
  const defensive = begin([a], [{ adversary: 'orc-soldier' }], { a: 'defensive' });
  push(heroAttack(rng(10, 6), defensive, [a], { heroId: 'a', escape: true }));
  push(heroAttack(rng(1, 1), defensive, [a], { heroId: 'a', escape: true }));

  // Tareas de combate.
  push(combatTask(rng(10, 4, 1), orc(), [a], { heroId: 'a', task: 'intimidate-foe' }));
  push(combatTask(rng(1, 1, 1), orc(), [a], { heroId: 'a', task: 'intimidate-foe' }));

  // Nueva ronda: fuego, sol, huida del cobarde y moral.
  const four = ['a', 'b', 'c', 'd'].map((id) => combatHero(id));
  const round = begin(
    four,
    [{ adversary: 'wild-wolf' }, { adversary: 'orc-soldier' }, { adversary: 'footpad' }],
    { a: 'forward', b: 'forward', c: 'open', d: 'rearward' },
    { fire: true, sunlight: true },
  );
  round.foes.forEach((f) => (f.pool = Math.min(f.pool, 1)));
  const fleeing = round.foes[1];
  if (fleeing) fleeing.engagedWith = null;
  push(nextRound(rng(4, 1), round, four));

  push(endCombat(orc(), [a], 'victory'));
  return out;
}
