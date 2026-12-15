/**
 * Combate de The One Ring en la Mesa (docs/07 §9): lo que el panel y el escenario necesitan,
 * sacado del estado de la Compañía y del registro. Funciones puras, sin React.
 *
 * Las reglas las aplica el motor en la API. Aquí solo se adelanta lo justo para ofrecer las opciones
 * que tienen sentido (qué armas sirven en cada postura, qué tarea toca) y explicar por qué una
 * postura no se puede elegir antes de mandarla.
 */
import type { Locale } from '@gme/content';
import {
  heroOrder,
  TOR_ADVERSARIES,
  TOR_COMBAT_TASKS,
  TOR_STANCE_DATA,
  TOR_TASK_STANCE,
  TOR_WEAPON_DATA,
  type TorAdversary,
  type TorCombatOutcome,
  type TorCombatTask,
  type TorFoeFamily,
  type TorFoePool,
  type TorFoeStatus,
  type TorStance,
  type TorWeapon,
} from '@gme/engine';
import type { OracleEvent, TorCompany, TorHero } from '../../lib/types.ts';
import { foeName } from '../../tor/names.ts';

export type TorCombat = NonNullable<TorCompany['combat']>;
export type CombatFoe = TorCombat['foes'][number];
export type CombatHeroStatus = TorCombat['heroes'][number];

// ── Escenario: lo que se pinta (en 2D o en 3D) ─────────────────────────────────

/** Cómo está un héroe en la pelea. */
export type StageHeroState = 'fighting' | 'down' | 'dying' | 'asleep' | 'left';

export interface StageHero {
  id: string;
  name: string;
  stance: TorStance;
  state: StageHeroState;
  endurance: number;
  maxEndurance: number;
  hope: number;
  maxHope: number;
  wounded: boolean;
  /** Id del adversario que lo tiene agarrado. */
  seizedBy: string | null;
}

export interface StageFoe {
  id: string;
  name: string;
  /** Adversario del libro (`null` si es inventado). */
  adversary: TorAdversary | null;
  /** Familia (orcos, lobos…): la vista 3D elige la miniatura con esto. */
  family: TorFoeFamily | null;
  status: TorFoeStatus;
  endurance: number;
  maxEndurance: number;
  poolKind: TorFoePool;
  pool: number;
  poolMax: number;
  wounds: number;
  might: number;
  /** Héroe trabado con él cuerpo a cuerpo. */
  engagedWith: string | null;
  /** Su primer ataque es a distancia (se queda atrás disparando). */
  ranged: boolean;
  large: boolean;
  weary: boolean;
}

/**
 * Foto del combate para el escenario: todo lo que hace falta para pintarlo y nada más (sin acciones
 * ni llamadas). Los héroes van en orden de actuación.
 */
export interface CombatStageState {
  round: number;
  description: string;
  darkness: boolean;
  sunlight: boolean;
  fire: boolean;
  heroes: StageHero[];
  foes: StageFoe[];
}

export function heroFightState(
  status: CombatHeroStatus,
  hero: Pick<TorHero, 'state'> | undefined,
): StageHeroState {
  if (status.left) return 'left';
  if (status.dying) return 'dying';
  if (status.asleep) return 'asleep';
  if ((hero?.state.endurance ?? 0) <= 0) return 'down';
  return 'fighting';
}

export function combatStageState(company: TorCompany, locale: Locale): CombatStageState | null {
  const combat = company.combat;
  if (!combat) return null;
  const heroes = new Map(company.heroes.map((h) => [h.id, h]));
  const order = new Map(heroOrder(combat).map((id, index) => [id, index]));
  const position = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
  return {
    round: combat.round,
    description: combat.description,
    darkness: combat.darkness,
    sunlight: combat.sunlight,
    fire: combat.fire,
    heroes: [...combat.heroes]
      .sort((a, b) => position(a.heroId) - position(b.heroId))
      .flatMap((s) => {
        const hero = heroes.get(s.heroId);
        if (!hero) return [];
        return [
          {
            id: hero.id,
            name: hero.name,
            stance: s.stance,
            state: heroFightState(s, hero),
            endurance: hero.state.endurance,
            maxEndurance: hero.sheet.maxEndurance,
            hope: hero.state.hope,
            maxHope: hero.sheet.maxHope,
            wounded: hero.state.wounded,
            seizedBy: s.seizedBy,
          },
        ];
      }),
    foes: combat.foes.map((f) => ({
      id: f.id,
      name: foeName(f, locale),
      adversary: f.adversary,
      family: f.stats.family,
      status: f.status,
      endurance: f.endurance,
      maxEndurance: f.stats.endurance,
      poolKind: f.stats.pool,
      pool: f.pool,
      poolMax: f.stats.poolMax,
      wounds: f.wounds,
      might: f.stats.might,
      engagedWith: f.engagedWith,
      ranged: f.stats.attacks[0]?.ranged ?? false,
      large: f.stats.size === 'large',
      weary: f.weary,
    })),
  };
}

// ── Turno: quién ha actuado y qué toca ─────────────────────────────────────

export interface RoundProgress {
  /** Héroes que ya atacaron, intentaron una tarea o huir en esta ronda. */
  acted: ReadonlySet<string>;
  /** Algún adversario ya actuó en esta ronda (uno a uno, sin pasar de ronda). */
  foesActed: boolean;
}

/** Lo hecho desde el último inicio de ronda, leyendo el registro de atrás hacia delante. */
export function roundProgress(events: readonly OracleEvent[]): RoundProgress {
  const acted = new Set<string>();
  let foesActed = false;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (event?.kind !== 'systemRoll' || event.retconnedBy !== null) continue;
    const v = event.value;
    if (v.action === 'combatRound' || v.action === 'combatStart' || v.action === 'combatEnd') break;
    if (v.action === 'combatAttack' || v.action === 'combatTask') acted.add(v.heroId);
    if (v.action === 'combatFoeAttack' || v.action === 'combatFell') foesActed = true;
  }
  return { acted, foesActed };
}

const statusOf = (combat: TorCombat, heroId: string) =>
  combat.heroes.find((s) => s.heroId === heroId);

/** Sigue en pie: no ha huido, no está dormido ni moribundo y le queda Aguante. */
export function isStanding(company: TorCompany, heroId: string): boolean {
  const status = company.combat ? statusOf(company.combat, heroId) : undefined;
  if (!status) return false;
  return (
    heroFightState(
      status,
      company.heroes.find((h) => h.id === heroId),
    ) === 'fighting'
  );
}

/** Pierde la acción de esta ronda recuperándose de un retroceso. */
export function isRecovering(company: TorCompany, heroId: string): boolean {
  const combat = company.combat;
  return combat !== null && statusOf(combat, heroId)?.recoveringRound === combat.round;
}

export const canAct = (company: TorCompany, heroId: string): boolean =>
  isStanding(company, heroId) && !isRecovering(company, heroId);

/** El siguiente héroe que debería actuar, por orden de postura. */
export function nextHero(company: TorCompany, acted: ReadonlySet<string>): string | null {
  if (!company.combat) return null;
  return heroOrder(company.combat).find((id) => !acted.has(id) && canAct(company, id)) ?? null;
}

export type CombatStep =
  | { step: 'hero'; heroId: string; first: boolean }
  | { step: 'foes' }
  | { step: 'round' }
  | { step: 'victory' }
  | { step: 'fallen' };

/** Qué toca ahora, para guiar a quien no conoce el orden de una ronda. */
export function combatStep(company: TorCompany, progress: RoundProgress): CombatStep | null {
  const combat = company.combat;
  if (!combat) return null;
  if (!combat.foes.some((f) => f.status === 'active')) return { step: 'victory' };
  if (!company.heroes.some((h) => isStanding(company, h.id))) return { step: 'fallen' };
  const heroId = progress.foesActed ? null : nextHero(company, progress.acted);
  if (heroId !== null) return { step: 'hero', heroId, first: progress.acted.size === 0 };
  return progress.foesActed ? { step: 'round' } : { step: 'foes' };
}

/** Lo que propondría la app al terminar (la misma regla que el motor). */
export function suggestedOutcome(company: TorCompany): TorCombatOutcome | null {
  const combat = company.combat;
  if (!combat) return null;
  if (!combat.foes.some((f) => f.status === 'active')) return 'victory';
  if (combat.heroes.some((s) => isStanding(company, s.heroId))) return null;
  return combat.heroes.some((s) => s.left) ? 'escape' : 'defeat';
}

// ── Posturas ───────────────────────────────────────────────────────────────

export type StanceProblem =
  'seized' | 'skirmishStriderOnly' | 'rearwardOutnumbered' | 'rearwardCover';

/** Escaramuza solo existe en Strider Mode: uno o dos héroes. */
export const isStrider = (company: Pick<TorCompany, 'mode'>): boolean => company.mode !== 'company';

/**
 * Lo mismo que comprueba el motor (p. 96): Escaramuza solo en Strider Mode; Retaguardia exige no
 * más del doble de enemigos que de héroes y dos compañeros cuerpo a cuerpo por cada héroe atrás.
 */
export function stanceProblem(input: {
  strider: boolean;
  /** Postura de cada héroe que sigue en pie, ya con los cambios. */
  stances: readonly TorStance[];
  activeFoes: number;
  force?: boolean;
}): StanceProblem | null {
  const { stances } = input;
  if (!input.strider && stances.includes('skirmish')) return 'skirmishStriderOnly';
  const rearward = stances.filter((s) => s === 'rearward').length;
  if (rearward === 0 || input.force === true) return null;
  if (input.activeFoes > 2 * stances.length) return 'rearwardOutnumbered';
  const close = stances.filter((s) => TOR_STANCE_DATA[s].kind === 'close').length;
  return close < 2 * rearward ? 'rearwardCover' : null;
}

/** ¿Qué pasaría si este héroe cambia a esta postura en el combate en curso? */
export function stanceChangeProblem(
  company: TorCompany,
  heroId: string,
  next: TorStance,
  force = false,
): StanceProblem | null {
  const combat = company.combat;
  if (!combat) return null;
  const seized = (statusOf(combat, heroId)?.seizedBy ?? null) !== null;
  if (seized && next !== 'forward') return 'seized';
  const stances = combat.heroes
    .filter((s) => s.heroId === heroId || isStanding(company, s.heroId))
    .map((s) => (s.heroId === heroId ? next : s.stance));
  return stanceProblem({
    strider: isStrider(company),
    stances,
    activeFoes: combat.foes.filter((f) => f.status === 'active').length,
    force,
  });
}

export const isRangedStance = (stance: TorStance): boolean =>
  TOR_STANCE_DATA[stance].kind === 'ranged';

/** Huir: con tirada desde Defensiva o Escaramuza; desde Retaguardia, sin tirada (p. 104). */
export const canEscape = (stance: TorStance): boolean =>
  stance === 'defensive' || stance === 'skirmish' || stance === 'rearward';

// ── Ataques y tareas ───────────────────────────────────────────────────────

export type AttackWeapon = TorWeapon | 'unarmed';

export const hasRangedWeapon = (hero: TorHero): boolean =>
  hero.build.weapons.some((w) => TOR_WEAPON_DATA[w].ranged);

/**
 * Armas con las que puede atacar ahora: a distancia en Retaguardia, Escaramuza o la andanada
 * inicial; cuerpo a cuerpo (o sin armas) en el resto. Agarrado, solo pelea (daga, porra, garrote).
 */
export function attackWeapons(
  hero: TorHero,
  stance: TorStance,
  opts: { volley?: boolean; seized?: boolean } = {},
): AttackWeapon[] {
  const ranged = isRangedStance(stance) || opts.volley === true;
  const own = [...new Set(hero.build.weapons)].filter(
    (w) =>
      TOR_WEAPON_DATA[w].ranged === ranged &&
      (opts.seized !== true || TOR_WEAPON_DATA[w].proficiency === 'brawling'),
  );
  return ranged ? own : [...own, 'unarmed'];
}

/** Número Objetivo de un ataque: NO de FUERZA del héroe + Parada del adversario. */
export const attackTn = (hero: TorHero, foe: CombatFoe): number =>
  hero.sheet.tn.strength + foe.stats.parry;

/** El adversario al que atacaría por defecto: el que tiene trabado o el primero en pie. */
export function defaultTarget(combat: TorCombat, heroId: string): CombatFoe | undefined {
  const active = combat.foes.filter((f) => f.status === 'active');
  return active.find((f) => f.engagedWith === heroId) ?? active[0];
}

/** Tareas de combate de una postura («Liar al troll» solo si hay un troll corto de entendederas). */
export function stanceTasks(stance: TorStance, combat: TorCombat): TorCombatTask[] {
  const dullTroll = combat.foes.some(
    (f) => f.status === 'active' && f.stats.abilities.includes('dull-witted'),
  );
  return TOR_COMBAT_TASKS.filter(
    (task) => TOR_TASK_STANCE[task] === stance && (task !== 'dull-witted' || dullTroll),
  );
}

// ── Inicio ─────────────────────────────────────────────────────────────────

/** Grupos de adversarios que admite la petición de inicio. */
export const MAX_FOE_GROUPS = 10;

export type FoeCounts = Readonly<Partial<Record<TorAdversary, number>>>;

/** Grupos para `torCombatStart`, en el orden del libro. */
export function foeSpecs(counts: FoeCounts): { adversary: TorAdversary; count: number }[] {
  return TOR_ADVERSARIES.flatMap((adversary) => {
    const count = counts[adversary] ?? 0;
    return count > 0 ? [{ adversary, count }] : [];
  });
}

export const totalFoes = (counts: FoeCounts): number =>
  Object.values(counts).reduce((sum, n) => sum + n, 0);
