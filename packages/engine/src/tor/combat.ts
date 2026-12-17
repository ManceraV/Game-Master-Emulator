/**
 * Combate de The One Ring 2e (reglas básicas pp. 93-104 y 143-144; Strider Mode p. 15) para una
 * mesa sin Loremaster: el motor elige y tira por los adversarios con las pautas de Strider Mode y
 * la propuesta de compañía sin GM (docs/07-the-one-ring.md).
 *
 * Todo es puro: cada operación recibe el estado del encuentro y una vista de los héroes, y devuelve
 * el estado nuevo, los cambios de Aguante/Esperanza/Sombra/Heridas de cada héroe y uno o varios
 * resultados con sus tiradas y su traza (un evento del registro cada uno).
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Rng } from '../rng.ts';
import type { Outcome } from '../types.ts';
import {
  adversaryStats,
  type TorAdversary,
  type TorFellAbility,
  type TorFoeAttack,
  type TorFoeSpecial,
  type TorFoeStats,
} from './adversaries.ts';
import {
  TOR_SKILLS,
  TOR_WEAPON_DATA,
  type TorCulture,
  type TorProficiency,
  type TorSkill,
  type TorVirtue,
  type TorWeapon,
} from './data.ts';
import {
  type FeatFace,
  type FeatRoll,
  featFromD12,
  featKey,
  featMode,
  harmRank,
  rollFeat,
  rollTor,
  type TorRollResult,
} from './dice.ts';
import {
  EMPTY_ADVANCEMENT,
  gearRewards,
  skillRoll,
  type TorAdvancement,
  type TorHeroBuild,
  type TorHeroState,
  type TorSheet,
} from './hero.ts';
import { type TellingChance, tellingTable } from './strider.ts';
import {
  heroVirtueIds,
  noteVirtues,
  passiveVirtues,
  refreshVirtueUses,
  type TorPassiveRoll,
  spendRollVirtue,
  type TorRollVirtue,
  type TorVirtueEffect,
  type TorVirtueHelp,
  virtueEffectName,
  virtueNeedsHope,
} from './virtues.ts';

// ── Posturas y tareas de combate (pp. 95-96, 102-103; Strider Mode p. 15) ──

export const TOR_STANCES = ['forward', 'open', 'defensive', 'rearward', 'skirmish'] as const;
export type TorStance = (typeof TOR_STANCES)[number];

export const TOR_COMBAT_TASKS = [
  'intimidate-foe',
  'rally-comrades',
  'protect-companion',
  'prepare-shot',
  'gain-ground',
  'dull-witted',
] as const;
export type TorCombatTask = (typeof TOR_COMBAT_TASKS)[number];

export interface TorStanceData {
  kind: 'close' | 'ranged';
  /** Orden de actuación de los héroes (Escaramuza actúa donde Retaguardia). */
  order: number;
  /** Dados en tus ataques. */
  ownAttackDice: number;
  /** Defensiva: pierdes (1d) por cada enemigo trabado contigo. */
  losesPerEngagedFoe: boolean;
  /** Dados de los ataques cuerpo a cuerpo / a distancia que te apuntan. */
  incomingCloseDice: number;
  incomingRangedDice: number;
  /** Retaguardia: solo te alcanzan armas a distancia. */
  closeTargetable: boolean;
  task: TorCombatTask;
  /** Escaramuza solo existe en Strider Mode (uno o dos héroes). */
  striderOnly: boolean;
}

const stance = (
  kind: 'close' | 'ranged',
  order: number,
  ownAttackDice: number,
  incomingCloseDice: number,
  task: TorCombatTask,
  extra: Partial<TorStanceData> = {},
): TorStanceData => ({
  kind,
  order,
  ownAttackDice,
  losesPerEngagedFoe: false,
  incomingCloseDice,
  incomingRangedDice: 0,
  closeTargetable: true,
  task,
  striderOnly: false,
  ...extra,
});

export const TOR_STANCE_DATA: Readonly<Record<TorStance, TorStanceData>> = {
  forward: stance('close', 1, 1, 1, 'intimidate-foe'),
  open: stance('close', 2, 0, 0, 'rally-comrades'),
  defensive: stance('close', 3, 0, -1, 'protect-companion', { losesPerEngagedFoe: true }),
  rearward: stance('ranged', 4, 0, 0, 'prepare-shot', { closeTargetable: false }),
  skirmish: stance('ranged', 4, -1, -1, 'gain-ground', { striderOnly: true }),
};

/** Habilidades que se tiran en cada tarea. */
export const TOR_TASK_SKILLS: Readonly<Record<TorCombatTask, readonly [TorSkill, ...TorSkill[]]>> =
  {
    'intimidate-foe': ['awe'],
    'rally-comrades': ['enhearten'],
    'protect-companion': ['battle'],
    'prepare-shot': ['scan'],
    'gain-ground': ['athletics', 'scan'],
    'dull-witted': ['riddle'],
  };

/** Postura que exige cada tarea («Corto de entendederas» de los trolls: Adelantada, p. 151). */
export const TOR_TASK_STANCE: Readonly<Record<TorCombatTask, TorStance>> = {
  'intimidate-foe': 'forward',
  'rally-comrades': 'open',
  'protect-companion': 'defensive',
  'prepare-shot': 'rearward',
  'gain-ground': 'skirmish',
  'dull-witted': 'forward',
};

/** Daño especial de los héroes (p. 99). */
export const TOR_HERO_SPECIALS = ['heavy-blow', 'fend-off', 'pierce', 'shield-thrust'] as const;
export type TorHeroSpecial = (typeof TOR_HERO_SPECIALS)[number];

/** Bonos por icono según la competencia: Desviar (Parada) y Perforar (dado de Proeza), p. 99. */
const FEND_OFF: Readonly<Record<TorProficiency | 'brawling', number>> = {
  axes: 1,
  brawling: 1,
  swords: 2,
  spears: 3,
  bows: 0,
};
const PIERCE: Readonly<Record<TorProficiency | 'brawling', number>> = {
  axes: 0,
  brawling: 0,
  swords: 1,
  bows: 2,
  spears: 3,
};

// ── Estado del encuentro ───────────────────────────────────────────────────

export const TOR_FOE_STATUSES = ['active', 'defeated', 'slain', 'fled', 'surrendered'] as const;
export type TorFoeStatus = (typeof TOR_FOE_STATUSES)[number];

export interface TorFoeState {
  id: string;
  /** Adversario del libro o `null` si es inventado. */
  adversary: TorAdversary | null;
  /** Nombre propio (vacío: el del libro). */
  name: string;
  /** Número dentro de su grupo (0 si va solo). */
  ordinal: number;
  stats: TorFoeStats;
  endurance: number;
  pool: number;
  wounds: number;
  status: TorFoeStatus;
  /** Héroe trabado con él (cuerpo a cuerpo) o `null` si se queda atrás. */
  engagedWith: string | null;
  /** Empezó la ronda sin Odio/Determinación (p. 143). */
  weary: boolean;
  /** «Intimidar al enemigo»: Fatigado en su próxima tirada de ataque. */
  intimidated: boolean;
  /** «Empujón con escudo»: pierde (1d) esta ronda. */
  shieldThrust: boolean;
  usedStrikeFear: boolean;
}

export interface TorCombatHeroState {
  heroId: string;
  stance: TorStance;
  /** Parada extra esta ronda por «Desviar». */
  fendOff: number;
  knockbackUsed: boolean;
  /** Ronda en que pierde su acción principal recuperándose del retroceso. */
  recoveringRound: number | null;
  /** «Proteger a un compañero»: el siguiente ataque contra él pierde estos dados. */
  protectDice: number;
  /** «Preparar el disparo» / «Ganar terreno»: dados para su siguiente ataque a distancia. */
  shotDice: number;
  shieldBroken: boolean;
  seizedBy: string | null;
  /** Falló la prueba de Sombra de «Infundir miedo»: no puede gastar Esperanza en este combate. */
  daunted: boolean;
  /** Dormido por «Hechizos terribles». */
  asleep: boolean;
  dying: boolean;
  left: boolean;
  moderateWound: boolean;
}

/** Combate de un libro reducido a una mesa pequeña (D35): lo que se quitó, para poder devolverlo. */
export interface TorCombatAdjustment {
  heroes: number;
  /** Héroes que pide el libro como mínimo. */
  table: number;
  /** Adversarios que el libro pone y no se han puesto. */
  missing: TorFoeSpec[];
  /** Jefes debilitados, con sus estadísticas del libro. */
  weakened: { foeId: string; stats: TorFoeStats }[];
}

export interface TorCombatState {
  round: number;
  description: string;
  darkness: boolean;
  sunlight: boolean;
  /** Los héroes llevan antorchas u otro fuego. */
  fire: boolean;
  /** Bajo tierra o en un sitio estrecho, como dentro de un edificio. */
  cramped: boolean;
  foes: TorFoeState[];
  heroes: TorCombatHeroState[];
  /** «Reagrupar a los compañeros»: (1d) en la ronda indicada para estas posturas. */
  rally: { round: number; stances: TorStance[] } | null;
  rallyUsedRound: number | null;
  /** «Realeza revelada»: ronda en la que toda la Compañía está Inspirada. */
  inspiredRound: number | null;
  adjusted?: TorCombatAdjustment | null | undefined;
}

export interface TorVitals {
  endurance: number;
  maxEndurance: number;
  load: number;
  fatigue: number;
  hope: number;
  maxHope: number;
  shadow: number;
  shadowScars: number;
  wounded: boolean;
  injuryDays: number | null;
}

/** Lo que el combate necesita saber de un héroe (lo arma la API desde su hoja). */
export interface TorCombatHero {
  id: string;
  name: string;
  culture: TorCulture;
  strength: number;
  strengthTn: number;
  heartTn: number;
  witsTn: number;
  parry: number;
  shieldParry: number;
  /** Escudo mejorado con una Recompensa: no se puede romper. */
  shieldEnhanced: boolean;
  protection: number;
  /** «Ajustada»: +2 a las tiradas de Protección. */
  protectionBonus: number;
  proficiencies: Record<TorProficiency, number>;
  weapons: TorWeapon[];
  /** Recompensas de cada arma: «Cruel» (+2 Herida), «Grave» (+1 Daño), «Afilada» (perforante con 9). */
  weaponRewards: Partial<Record<TorWeapon, readonly ('fell' | 'grievous' | 'keen')[]>>;
  /** Veces que tiene la virtud «Mano dura». */
  dourHanded: number;
  virtues: readonly TorVirtue[];
  /** Usos gastados de sus Virtudes y habilidades marcadas de «Hechizos rotos». */
  virtueUses: Readonly<Record<string, number>>;
  brokenSpells: readonly TorSkill[];
  /** «Alto destino» aún por cumplir. */
  highDestiny: boolean;
  heart: number;
  /** Foco de Comunidad. */
  focus: string | null;
  valour: number;
  valourFavoured: boolean;
  wisdom: number;
  wisdomFavoured: boolean;
  skills: Record<TorSkill, { dice: number; tn: number; favoured: boolean }>;
  vitals: TorVitals;
}

/** Cambios para guardar en el héroe. */
export interface TorVitalsPatch {
  endurance: number;
  hope: number;
  shadow: number;
  wounded: boolean;
  injuryDays: number | null;
  /** Solo si cambian. */
  virtueUses?: Record<string, number>;
  brokenSpells?: TorSkill[];
  /** Se cumplió su «Alto destino»: +2 a la Esperanza máxima. */
  highDestiny?: true;
}

export interface TorCombatResult<T> {
  combat: TorCombatState;
  vitals: Record<string, TorVitalsPatch>;
  /** Uno o varios resultados, cada uno con sus tiradas y su traza. */
  results: Outcome<T>[];
}

/** Referencia estable a un adversario para el registro. */
export interface TorFoeRef {
  id: string;
  adversary: TorAdversary | null;
  name: string;
  ordinal: number;
}

const foeRef = (f: TorFoeState): TorFoeRef => ({
  id: f.id,
  adversary: f.adversary,
  name: f.name,
  ordinal: f.ordinal,
});

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const fail = (message: string, details: Record<string, unknown> = {}): never => {
  throw new EngineError('RULE_VIOLATION', message, details);
};

const has = (f: { stats: TorFoeStats }, a: TorFellAbility) => f.stats.abilities.includes(a);

function conditions(v: TorVitals) {
  const shadow = v.shadow + v.shadowScars;
  return {
    weary: v.endurance <= v.load + v.fatigue,
    miserable: shadow >= v.hope,
    illFavouredAll: shadow >= v.maxHope,
  };
}

const vitalsPatch = (v: TorVitals): TorVitalsPatch => ({
  endurance: v.endurance,
  hope: v.hope,
  shadow: v.shadow,
  wounded: v.wounded,
  injuryDays: v.injuryDays,
});

function newHeroState(heroId: string, stanceId: TorStance): TorCombatHeroState {
  return {
    heroId,
    stance: stanceId,
    fendOff: 0,
    knockbackUsed: false,
    recoveringRound: null,
    protectDice: 0,
    shotDice: 0,
    shieldBroken: false,
    seizedBy: null,
    daunted: false,
    asleep: false,
    dying: false,
    left: false,
    moderateWound: false,
  };
}

interface SpentVirtues {
  uses: Record<string, number>;
  brokenSpells: TorSkill[];
  /** Cumplió su «Alto destino» en esta operación. */
  destiny: boolean;
}

/** Contexto de trabajo de una operación: copia del estado y vitales que cambian. */
class Work {
  readonly c: TorCombatState;
  readonly heroes: Map<string, TorCombatHero>;
  readonly vitals: Map<string, TorVitals>;
  readonly spent: Map<string, SpentVirtues>;

  constructor(combat: TorCombatState, heroes: readonly TorCombatHero[]) {
    this.c = clone(combat);
    this.heroes = new Map(heroes.map((h) => [h.id, h]));
    this.vitals = new Map(heroes.map((h) => [h.id, { ...h.vitals }]));
    this.spent = new Map(
      heroes.map((h) => [
        h.id,
        { uses: { ...h.virtueUses }, brokenSpells: [...h.brokenSpells], destiny: false },
      ]),
    );
    // Héroes nuevos en la Compañía entran en Abierta; los que ya no están, salen.
    const known = new Set(this.c.heroes.map((s) => s.heroId));
    for (const h of heroes) if (!known.has(h.id)) this.c.heroes.push(newHeroState(h.id, 'open'));
    this.c.heroes = this.c.heroes.filter((s) => this.heroes.has(s.heroId));
  }

  hero(id: string): TorCombatHero {
    return this.heroes.get(id) ?? fail('Ese héroe no está en la Compañía.', { heroId: id });
  }

  state(id: string): TorCombatHeroState {
    this.hero(id);
    return this.c.heroes.find((x) => x.heroId === id) as TorCombatHeroState;
  }

  vital(id: string): TorVitals {
    this.hero(id);
    return this.vitals.get(id) as TorVitals;
  }

  spentBy(id: string): SpentVirtues {
    this.hero(id);
    return this.spent.get(id) as SpentVirtues;
  }

  foe(id: string): TorFoeState {
    return (
      this.c.foes.find((x) => x.id === id) ??
      fail('Ese adversario no está en el combate.', { foeId: id })
    );
  }

  /** Puede actuar y ser objetivo: no ha huido, no está inconsciente ni dormido. */
  standing(id: string): boolean {
    const s = this.state(id);
    return !s.left && !s.asleep && this.vital(id).endurance > 0;
  }

  activeFoes(): TorFoeState[] {
    return this.c.foes.filter((f) => f.status === 'active');
  }

  engagedWith(heroId: string): TorFoeState[] {
    return this.activeFoes().filter((f) => f.engagedWith === heroId);
  }

  patch(): Record<string, TorVitalsPatch> {
    const out: Record<string, TorVitalsPatch> = {};
    for (const h of this.heroes.values()) {
      const now = vitalsPatch(this.vital(h.id));
      const spent = this.spentBy(h.id);
      if (JSON.stringify(spent.uses) !== JSON.stringify(h.virtueUses)) now.virtueUses = spent.uses;
      if (spent.brokenSpells.length !== h.brokenSpells.length) {
        now.brokenSpells = spent.brokenSpells;
      }
      if (spent.destiny) now.highDestiny = true;
      if (JSON.stringify(now) !== JSON.stringify(vitalsPatch(h.vitals))) out[h.id] = now;
    }
    return out;
  }

  finish<T>(results: Outcome<T>[]): TorCombatResult<T> {
    engage(this);
    return { combat: this.c, vitals: this.patch(), results };
  }
}

// ── Virtudes (pp. 81-89) ───────────────────────────────────────────────────

const hasVirtue = (hero: TorCombatHero, virtue: TorVirtue) => hero.virtues.includes(virtue);

/** Lo que las Virtudes del héroe dan solas a una tirada de combate. */
function combatHelp(
  w: Work,
  heroId: string,
  roll: Pick<TorPassiveRoll, 'kind' | 'shadowSource' | 'spirit'>,
): TorVirtueHelp {
  const v = w.vital(heroId);
  const { weary, miserable } = conditions(v);
  const help = passiveVirtues(w.hero(heroId).virtues, {
    ...roll,
    dark: w.c.darkness,
    weary,
    miserable,
    wounded: v.wounded,
  });
  // «Realeza revelada» de cualquiera inspira a toda la Compañía durante la ronda siguiente.
  if (help.inspiredBy === null && w.c.inspiredRound === w.c.round) {
    help.inspiredBy = 'royalty-revealed';
  }
  return help;
}

/** La Virtud que el jugador elige para esta tirada: la gasta y dice qué hace. */
function chooseVirtue(
  w: Work,
  r: Resolver,
  heroId: string,
  virtue: TorRollVirtue | undefined,
  roll: { attack: boolean; skill: TorSkill | null },
  used: TorVirtue[],
): TorVirtueEffect | null {
  if (virtue === undefined) return null;
  const hero = w.hero(heroId);
  const spent = w.spentBy(heroId);
  const use = spendRollVirtue(
    {
      virtues: hero.virtues,
      wisdom: hero.wisdom,
      uses: spent.uses,
      brokenSpells: spent.brokenSpells,
    },
    virtue,
    {
      ...roll,
      scene: 'combat',
      phase: 'adventuring',
      forward: w.state(heroId).stance === 'forward',
      round: w.c.round,
      cramped: w.c.cramped,
    },
  );
  spent.uses = use.uses;
  spent.brokenSpells = use.brokenSpells;
  const v = w.vital(heroId);
  v.shadow = Math.min(v.maxHope, v.shadow + use.effect.shadow);
  used.push(virtue);
  r.step('TOR.VIRTUE', { virtue, effect: virtueEffectName(use.effect) });
  return use.effect;
}

// ── Trabado (pp. 96-97; propuesta sin GM §3) ───────────────────────────────

const engageWeight = (f: TorFoeState) => (f.stats.size === 'large' ? 1.5 : 1);

/**
 * Reparte a los adversarios entre los héroes en posturas cuerpo a cuerpo: cada uno se traba con el
 * héroe que tenga menos enemigos encima (hasta 3 de tamaño humano o 2 grandes). Los que atacan
 * primero a distancia, o no caben, se quedan atrás.
 */
function engage(w: Work): void {
  const close = w.c.heroes
    .filter((s) => w.standing(s.heroId) && TOR_STANCE_DATA[s.stance].kind === 'close')
    .sort((a, b) => TOR_STANCE_DATA[a.stance].order - TOR_STANCE_DATA[b.stance].order)
    .map((s) => s.heroId);
  const load = new Map<string, number>(close.map((id) => [id, 0]));
  const add = (id: string, f: TorFoeState) => {
    f.engagedWith = id;
    load.set(id, (load.get(id) as number) + engageWeight(f));
  };
  for (const f of w.c.foes) {
    const keep = f.status === 'active' && f.engagedWith !== null && load.has(f.engagedWith);
    if (keep) add(f.engagedWith as string, f);
    else f.engagedWith = null;
  }
  for (const f of w.activeFoes()) {
    if (f.engagedWith !== null || (f.stats.attacks[0] as TorFoeAttack).ranged) continue;
    const fits = close
      .filter((id) => (load.get(id) as number) + engageWeight(f) <= 3)
      .sort((a, b) => (load.get(a) as number) - (load.get(b) as number));
    if (fits[0] !== undefined) add(fits[0], f);
  }
  // Un adversario que ya no lucha no puede seguir agarrando a nadie.
  for (const s of w.c.heroes) {
    if (s.seizedBy !== null && w.foe(s.seizedBy).status !== 'active') s.seizedBy = null;
  }
}

// ── Inicio ─────────────────────────────────────────────────────────────────

export interface TorFoeSpec {
  adversary?: TorAdversary | undefined;
  /** Estadísticas propias (adversario inventado); obligatorio sin `adversary`. */
  stats?: TorFoeStats | undefined;
  name?: string | undefined;
  count?: number | undefined;
  /** «Odio» opcional de los orcos (p. 148). */
  hatred?: TorCulture | null | undefined;
  /** Jefe debilitado para una mesa pequeña: sus estadísticas del libro (D35). */
  booked?: TorFoeStats | undefined;
}

export interface TorCombatStartInput {
  foes: readonly TorFoeSpec[];
  description?: string | undefined;
  darkness?: boolean | undefined;
  sunlight?: boolean | undefined;
  fire?: boolean | undefined;
  cramped?: boolean | undefined;
  /** Postura inicial de cada héroe (por defecto Abierta). */
  stances?: Readonly<Record<string, TorStance>> | undefined;
  /** Solo si el combate se redujo a una mesa pequeña. */
  adjusted?: Omit<TorCombatAdjustment, 'weakened'> | null | undefined;
}

export interface TorCombatStartValue {
  round: number;
  foes: TorFoeRef[];
  /** Se sumaron a un combate que ya estaba en marcha. */
  joined?: true;
}

export const TOR_MAX_FOES = 20;

/** Los adversarios de unos grupos, numerados a partir de los que ya hay. */
function newFoes(specs: readonly TorFoeSpec[], already: number) {
  const foes: TorFoeState[] = [];
  const weakened: TorCombatAdjustment['weakened'] = [];
  for (const spec of specs) {
    const count = Math.max(1, Math.min(TOR_MAX_FOES, Math.trunc(spec.count ?? 1)));
    const stats = spec.adversary
      ? adversaryStats(spec.adversary)
      : clone(
          spec.stats ??
            fail('Cada grupo de adversarios necesita un adversario del libro o estadísticas.'),
        );
    if (stats.attacks.length === 0) fail('Cada adversario necesita al menos un ataque.');
    if (spec.hatred) {
      stats.hatred = spec.hatred;
      if (!has({ stats }, 'hatred-all')) stats.abilities.push('hatred');
    }
    for (let i = 0; i < count; i += 1) {
      const id = `f${String(already + foes.length + 1)}`;
      if (spec.booked) weakened.push({ foeId: id, stats: clone(spec.booked) });
      foes.push({
        id,
        adversary: spec.adversary ?? null,
        name: (spec.name ?? '').trim(),
        ordinal: count > 1 ? i + 1 : 0,
        stats: clone(stats),
        endurance: stats.endurance,
        pool: stats.poolMax,
        wounds: 0,
        status: 'active',
        engagedWith: null,
        weary: stats.poolMax === 0,
        intimidated: false,
        shieldThrust: false,
        usedStrikeFear: false,
      });
    }
  }
  if (already + foes.length > TOR_MAX_FOES) {
    fail(`Como mucho ${String(TOR_MAX_FOES)} adversarios por combate.`);
  }
  return { foes, weakened };
}

export function startCombat(
  heroes: readonly TorCombatHero[],
  input: TorCombatStartInput,
): TorCombatResult<TorCombatStartValue> {
  const { foes, weakened } = newFoes(input.foes, 0);
  if (foes.length === 0) fail('Un combate necesita al menos un adversario.');
  const stances = input.stances ?? {};
  const combat: TorCombatState = {
    round: 1,
    description: (input.description ?? '').trim(),
    darkness: input.darkness ?? false,
    sunlight: input.sunlight ?? false,
    fire: input.fire ?? false,
    cramped: input.cramped ?? false,
    foes,
    heroes: heroes.map((h) => newHeroState(h.id, stances[h.id] ?? 'open')),
    rally: null,
    rallyUsedRound: null,
    inspiredRound: null,
    adjusted: input.adjusted ? { ...clone(input.adjusted), weakened } : null,
  };
  const w = new Work(combat, heroes);
  // Lo que se usa una vez por combate vuelve a estar disponible.
  for (const spent of w.spent.values()) spent.uses = refreshVirtueUses(spent.uses, 'combat');
  const r = new Resolver(NO_DICE);
  r.step('TOR.COMBAT.ROUND', { round: 1 });
  return w.finish([r.done({ round: 1, foes: foes.map(foeRef) })]);
}

/** Suma adversarios al combate; los que se llaman igual siguen la cuenta («Lobo 2», «Lobo 3»). */
function addFoes(w: Work, foes: readonly TorFoeState[]): void {
  for (const foe of foes) {
    const same = w.c.foes.filter((f) => f.adversary === foe.adversary && f.name === foe.name);
    for (const f of same) if (f.ordinal === 0) f.ordinal = 1;
    if (same.length > 0) foe.ordinal = Math.max(...same.map((f) => f.ordinal)) + 1;
    w.c.foes.push(foe);
  }
}

/** Llegan más adversarios a un combate en curso: refuerzos, o quienes faltaban por venir. */
export function joinCombat(
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  input: Pick<TorCombatStartInput, 'foes' | 'adjusted'>,
): TorCombatResult<TorCombatStartValue> {
  const w = new Work(combat, heroes);
  const { foes, weakened } = newFoes(input.foes, w.c.foes.length);
  if (foes.length === 0) fail('Hace falta al menos un adversario que llegue.');
  addFoes(w, foes);
  if (input.adjusted) {
    const before = w.c.adjusted;
    w.c.adjusted = {
      ...clone(input.adjusted),
      missing: [...(before?.missing ?? []), ...clone(input.adjusted.missing)],
      weakened: [...(before?.weakened ?? []), ...weakened],
    };
  }
  const r = new Resolver(NO_DICE);
  r.step('TOR.COMBAT.ROUND', { round: w.c.round });
  return w.finish([r.done({ round: w.c.round, foes: foes.map(foeRef), joined: true })]);
}

/**
 * Deja el combate como lo pone el libro, aunque ya haya empezado: llegan los que faltaban y los jefes
 * recuperan su Poder, y el Aguante y el Odio que se les había quitado.
 */
export function undoAdjustment(
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
): TorCombatResult<TorCombatStartValue> {
  const adjusted = combat.adjusted ?? fail('Este combate no está ajustado.');
  const w = new Work(combat, heroes);
  for (const { foeId, stats } of adjusted.weakened) {
    const foe = w.foe(foeId);
    if (foe.status === 'active') {
      foe.endurance += stats.endurance - foe.stats.endurance;
      foe.pool += stats.poolMax - foe.stats.poolMax;
    }
    foe.stats = clone(stats);
  }
  const { foes } = newFoes(adjusted.missing, w.c.foes.length);
  addFoes(w, foes);
  w.c.adjusted = null;
  const r = new Resolver(NO_DICE);
  r.step('TOR.COMBAT.ROUND', { round: w.c.round });
  return w.finish([r.done({ round: w.c.round, foes: foes.map(foeRef), joined: true })]);
}

// ── Posturas ───────────────────────────────────────────────────────────────

export type TorStanceProblemCode = 'skirmishStriderOnly' | 'rearwardOutnumbered' | 'rearwardCover';

/**
 * Cambia posturas. Retaguardia exige (p. 96) que los enemigos no sean más del doble de los héroes y
 * dos compañeros en posturas cuerpo a cuerpo por cada héroe en Retaguardia; `force` lo salta (el
 * terreno lo permite). Escaramuza solo con reglas de Strider Mode.
 */
export function setStances(
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  changes: Readonly<Record<string, TorStance>>,
  opts: { strider: boolean; force?: boolean | undefined },
): TorCombatState {
  const w = new Work(combat, heroes);
  for (const [heroId, next] of Object.entries(changes)) {
    const s = w.state(heroId);
    if (s.seizedBy !== null && next !== 'forward') {
      fail(`${w.hero(heroId).name} está agarrado: solo puede luchar en postura Adelantada.`);
    }
    s.stance = next;
  }
  const inFight = w.c.heroes.filter((s) => w.standing(s.heroId));
  const close = inFight.filter((s) => TOR_STANCE_DATA[s.stance].kind === 'close').length;
  const rearward = inFight.filter((s) => s.stance === 'rearward');
  // «Gente pequeña»: a un hobbit con esa Virtud le basta un compañero delante.
  const cover = rearward.reduce(
    (n, s) => n + (hasVirtue(w.hero(s.heroId), 'small-folk') ? 1 : 2),
    0,
  );
  let code: TorStanceProblemCode | null = null;
  if (!opts.strider && inFight.some((s) => s.stance === 'skirmish')) code = 'skirmishStriderOnly';
  else if (rearward.length > 0 && !opts.force) {
    if (w.activeFoes().length > 2 * inFight.length) code = 'rearwardOutnumbered';
    else if (close < cover) code = 'rearwardCover';
  }
  if (code !== null) {
    fail(
      code === 'skirmishStriderOnly'
        ? 'La postura Escaramuza solo existe con las reglas de Strider Mode (uno o dos héroes).'
        : 'Retaguardia no está permitida ahora: hacen falta dos compañeros cuerpo a cuerpo por cada héroe atrás y no más del doble de enemigos que de héroes (usa «force» si el terreno lo permite).',
      { code },
    );
  }
  engage(w);
  return w.c;
}

// ── Tiradas de los adversarios (iconos invertidos, p. 144) ─────────────────

export interface TorFoeRoll {
  feat: FeatRoll;
  dice: number;
  successDice: number[];
  counted: number[];
  icons: number;
  total: number;
  tn: number;
  success: boolean;
  /** El Ojo: éxito automático para los siervos de la Sombra. */
  automatic: 'eye' | null;
}

/** Valor del dado de Proeza para un adversario: el Ojo es lo mejor (10) y la runa vale 0. */
export const foeFeatValue = (face: FeatFace): number =>
  face === 'eye' ? 10 : face === 'rune' ? 0 : face;

function rollFoe(
  r: Resolver,
  input: { dice: number; tn: number; favoured: boolean; illFavoured?: boolean; weary: boolean },
): TorFoeRoll {
  const dice = Math.max(0, input.dice);
  const mode = featMode(input.favoured, input.illFavoured ?? false);
  const rolled = [featFromD12(r.roll(12, 'tor.feat'))];
  if (mode !== 'normal') rolled.push(featFromD12(r.roll(12, 'tor.feat')));
  // Para la Sombra, el Ojo gana a un 10 (es éxito automático) y la runa es lo peor.
  const rank = (face: FeatFace) => (face === 'eye' ? 11 : foeFeatValue(face));
  const sorted = [...rolled].sort((a, b) => rank(b) - rank(a));
  const kept = (mode === 'illFavoured' ? sorted.at(-1) : sorted[0]) as FeatFace;
  const pick = foeFeatValue(kept);
  const successDice: number[] = [];
  for (let i = 0; i < dice; i += 1) successDice.push(r.roll(6, 'tor.success'));
  const counted = successDice.map((d) => (input.weary && d <= 3 ? 0 : d));
  const icons = successDice.filter((d) => d === 6).length;
  const total = pick + counted.reduce((a, b) => a + b, 0);
  const automatic = kept === 'eye' ? 'eye' : null;
  const success = automatic !== null || total >= input.tn;
  r.step('TOR.COMBAT.FOE_RESULT', {
    face: featKey(kept),
    mode,
    total,
    tn: input.tn,
    icons,
    outcome: success ? 'success' : 'failure',
    eye: automatic !== null,
    weary: input.weary,
  });
  return {
    feat: { mode, rolled, kept },
    dice,
    successDice,
    counted,
    icons,
    total,
    tn: input.tn,
    success,
    automatic,
  };
}

function spendPool(r: Resolver, f: TorFoeState, amount: number, ability: TorFellAbility | null) {
  const from = f.pool;
  f.pool = Math.max(0, f.pool - amount);
  r.step(ability ? 'TOR.COMBAT.FELL' : 'TOR.COMBAT.POOL', {
    ability,
    pool: f.stats.pool,
    from,
    to: f.pool,
  });
}

// ── Ataque de un héroe (pp. 98-101) ────────────────────────────────────────

export type TorAttackWeapon = TorWeapon | 'unarmed';

export interface TorHeroAttackInput {
  heroId: string;
  foeId?: string | undefined;
  weapon?: TorAttackWeapon | undefined;
  /** Armas de una o dos manos: empuñarla a dos manos (sin escudo). */
  twoHanded?: boolean | undefined;
  hope?: 'none' | 'hope' | 'inspired' | undefined;
  modifierDice?: number | undefined;
  favoured?: boolean | undefined;
  illFavoured?: boolean | undefined;
  /** Orden preferido para gastar iconos; el resto, por defecto. */
  specials?: readonly TorHeroSpecial[] | undefined;
  /** Huir (Defensiva o Escaramuza: tirada; Retaguardia: sin tirada). */
  escape?: boolean | undefined;
  /** Andanada inicial a distancia (antes de las rondas cuerpo a cuerpo). */
  volley?: boolean | undefined;
  /** Virtud que el jugador elige para esta tirada. */
  virtue?: TorRollVirtue | undefined;
}

export interface TorFoeProtection {
  roll: TorFoeRoll;
  /** Dados extra por Odio/Determinación o «Piel gruesa». */
  extraDice: number;
}

export interface TorFoeChange {
  endurance: { from: number; to: number };
  pool: { from: number; to: number };
  wounds: number;
  status: TorFoeStatus;
}

export interface TorHeroAttackValue {
  heroId: string;
  heroName: string;
  foe: TorFoeRef | null;
  weapon: TorAttackWeapon | null;
  stance: TorStance;
  escape: boolean;
  escaped: boolean;
  roll: TorRollResult | null;
  hopeSpent: number;
  /** «Rapidez de serpiente»: el adversario volvió Desfavorecida la tirada. */
  snakeSpeed: boolean;
  specials: (TorHeroSpecial | 'free')[];
  piercing: boolean;
  damage: number;
  /** «Dureza espantosa»: el golpe que lo habría tumbado fue un Golpe Perforante. */
  toughness: boolean;
  protection: TorFoeProtection | null;
  change: TorFoeChange | null;
  /** Virtudes del héroe que contaron en este ataque. */
  virtues: TorVirtue[];
}

const weaponProficiency = (weapon: TorAttackWeapon): TorProficiency | 'brawling' =>
  weapon === 'unarmed' ? 'brawling' : TOR_WEAPON_DATA[weapon].proficiency;

const isRanged = (weapon: TorAttackWeapon) =>
  weapon !== 'unarmed' && TOR_WEAPON_DATA[weapon].ranged;

const attackDice = (hero: TorCombatHero, prof: TorProficiency | 'brawling') =>
  prof === 'brawling' ? Math.max(...Object.values(hero.proficiencies)) : hero.proficiencies[prof];

/**
 * Daño especial que se puede comprar con los iconos de un ataque (p. 99): Desviar solo cuerpo a
 * cuerpo, Perforar según el arma y Empujón con escudo si se lleva escudo, con una mano libre para él
 * y más FUERZA que el Nivel de Atributo del adversario.
 */
export function heroSpecialsFor(input: {
  weapon: TorAttackWeapon;
  ranged: boolean;
  /** Lleva escudo, sin romper. */
  shield: boolean;
  twoHanded: boolean;
  strength: number;
  attributeLevel: number;
}): TorHeroSpecial[] {
  const valid: Record<TorHeroSpecial, boolean> = {
    'heavy-blow': true,
    'fend-off': !input.ranged,
    pierce: PIERCE[weaponProficiency(input.weapon)] > 0,
    'shield-thrust': input.shield && !input.twoHanded && input.strength > input.attributeLevel,
  };
  return TOR_HERO_SPECIALS.filter((s) => valid[s]);
}

/** El arma que mejor le va: más dados y, a igualdad, más Daño. */
function pickWeapon(
  hero: TorCombatHero,
  s: TorCombatHeroState,
  ranged: boolean,
): TorAttackWeapon | null {
  const allowed = hero.weapons.filter(
    (wp) =>
      TOR_WEAPON_DATA[wp].ranged === ranged &&
      (s.seizedBy === null || TOR_WEAPON_DATA[wp].proficiency === 'brawling'),
  );
  const score = (wp: TorWeapon) =>
    attackDice(hero, TOR_WEAPON_DATA[wp].proficiency) * 100 + TOR_WEAPON_DATA[wp].damage;
  allowed.sort((a, b) => score(b) - score(a));
  return allowed[0] ?? (ranged ? null : 'unarmed');
}

function mustAct(w: Work, heroId: string): void {
  const hero = w.hero(heroId);
  if (!w.standing(heroId)) fail(`${hero.name} no puede actuar: está fuera de combate.`);
  if (w.state(heroId).recoveringRound === w.c.round) {
    fail(`${hero.name} pierde esta acción recuperándose del retroceso.`);
  }
}

function spendHope(w: Work, heroId: string, hope: 'none' | 'hope' | 'inspired'): number {
  if (hope === 'none') return 0;
  const hero = w.hero(heroId);
  const v = w.vital(heroId);
  if (w.state(heroId).daunted) {
    fail(`${hero.name} está sobrecogido: no puede gastar Esperanza en este combate.`);
  }
  if (v.hope < 1) fail(`${hero.name} no tiene Esperanza que gastar.`);
  v.hope -= 1;
  return 1;
}

/** La Esperanza de una tirada: la Virtud elegida puede gastarla o dejar al héroe Inspirado. */
function hopeFor(
  asked: 'none' | 'hope' | 'inspired' | undefined,
  virtue: TorRollVirtue | undefined,
  chosen: TorVirtueEffect | null,
): 'none' | 'hope' | 'inspired' {
  if (chosen?.inspired) return 'inspired';
  if (virtue !== undefined && virtueNeedsHope(virtue)) return 'hope';
  return asked ?? 'none';
}

export function heroAttack(
  rng: Rng,
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  input: TorHeroAttackInput,
): TorCombatResult<TorHeroAttackValue> {
  const w = new Work(combat, heroes);
  const r = new Resolver(rng);
  mustAct(w, input.heroId);
  const hero = w.hero(input.heroId);
  const s = w.state(input.heroId);
  const st = TOR_STANCE_DATA[s.stance];
  const escape = input.escape ?? false;
  const volley = input.volley ?? false;
  const value: TorHeroAttackValue = {
    heroId: hero.id,
    heroName: hero.name,
    foe: null,
    weapon: null,
    stance: s.stance,
    escape,
    escaped: false,
    roll: null,
    hopeSpent: 0,
    snakeSpeed: false,
    specials: [],
    piercing: false,
    damage: 0,
    toughness: false,
    protection: null,
    change: null,
    virtues: [],
  };

  if (escape && s.stance === 'rearward') {
    // Desde Retaguardia se huye sin tirada (p. 104).
    s.left = true;
    value.escaped = true;
    r.step('TOR.COMBAT.ESCAPE', { roll: false, success: true });
    return w.finish([r.done(value)]);
  }
  if (escape && s.stance !== 'defensive' && s.stance !== 'skirmish') {
    fail('Para huir hay que estar en postura Defensiva, Retaguardia o Escaramuza (p. 104).');
  }

  // Objetivo: el que tiene trabado, o el primero en pie.
  const foe = input.foeId
    ? w.foe(input.foeId)
    : (w.engagedWith(hero.id)[0] ?? w.activeFoes()[0] ?? fail('No quedan adversarios en pie.'));
  if (foe.status !== 'active') fail('Ese adversario ya no está en el combate.');

  const ranged = st.kind === 'ranged' || volley;
  const weapon =
    input.weapon ?? pickWeapon(hero, s, ranged) ?? fail(`${hero.name} no lleva arma a distancia.`);
  if (weapon !== 'unarmed' && !hero.weapons.includes(weapon)) {
    fail(`${hero.name} no lleva esa arma.`, { weapon });
  }
  const prof = weaponProficiency(weapon);
  if (s.seizedBy !== null && prof !== 'brawling') {
    fail(`${hero.name} está agarrado: solo puede atacar sin armas o con daga, porra o garrote.`);
  }
  if (ranged !== isRanged(weapon)) {
    fail(
      ranged
        ? 'En esta postura solo se ataca con armas a distancia.'
        : 'En una postura cuerpo a cuerpo no se dispara (salvo en la andanada inicial).',
    );
  }

  const data = weapon === 'unarmed' ? null : TOR_WEAPON_DATA[weapon];
  const shield = hero.shieldParry > 0 && !s.shieldBroken;
  const twoHanded =
    data !== null &&
    (data.hands === 'two' || (data.hands === 'one-or-two' && (input.twoHanded ?? !shield)));
  const rewards = weapon === 'unarmed' ? [] : (hero.weaponRewards[weapon] ?? []);
  const stanceDice = volley
    ? 0
    : st.losesPerEngagedFoe
      ? -w.engagedWith(hero.id).length
      : escape
        ? 0
        : st.ownAttackDice;
  const rally = w.c.rally;
  const rallyDice =
    rally !== null && rally.round === w.c.round && rally.stances.includes(s.stance) ? 1 : 0;
  const shotDice = ranged ? s.shotDice : 0;
  s.shotDice -= shotDice;
  const bonusDice = rallyDice + shotDice - (prof === 'brawling' ? 1 : 0);
  const tn = hero.strengthTn + foe.stats.parry;
  r.step('TOR.COMBAT.ATTACK', { tn, parry: foe.stats.parry, stanceDice, bonusDice, foe: false });

  const poolBefore = foe.pool;
  const enduranceBefore = foe.endurance;
  // «Rapidez de serpiente»: el adversario gasta 1 para volver Desfavorecida la tirada.
  const snakeSpeed = !escape && has(foe, 'snake-like-speed') && foe.pool >= 1;
  if (snakeSpeed) spendPool(r, foe, 1, 'snake-like-speed');

  const chosen = chooseVirtue(
    w,
    r,
    hero.id,
    input.virtue,
    { attack: !escape, skill: null },
    value.virtues,
  );
  let hope = hopeFor(input.hope, input.virtue, chosen);
  value.hopeSpent = spendHope(w, hero.id, hope);
  const cond = conditions(w.vital(hero.id));
  const help = combatHelp(w, hero.id, { kind: 'combat' });
  // «Matadragones»: contra criaturas de Poder 2 o más; «Certero»: los ataques a distancia.
  if (!escape && foe.stats.might >= 2 && hasVirtue(hero, 'dragon-slayer')) {
    help.favoured = true;
    help.virtues.push('dragon-slayer');
  }
  if (!escape && ranged && hasVirtue(hero, 'sure-at-the-mark')) {
    help.favoured = true;
    help.virtues.push('sure-at-the-mark');
  }
  hope = noteVirtues(r, help, hope, value.virtues);
  const roll = r.absorb(
    rollTor(rng, {
      baseDice: attackDice(hero, prof),
      modifierDice: stanceDice + bonusDice + help.dice + (input.modifierDice ?? 0),
      hope,
      tn,
      favoured: (input.favoured ?? false) || help.favoured || (chosen?.favoured ?? false),
      illFavoured: (input.illFavoured ?? false) || snakeSpeed || cond.illFavouredAll,
      weary: cond.weary,
      miserable: cond.miserable,
    }),
  );
  Object.assign(value, { foe: foeRef(foe), weapon, roll, snakeSpeed });

  if (escape) {
    s.left = roll.success;
    value.escaped = roll.success;
    r.step('TOR.COMBAT.ESCAPE', { roll: true, success: roll.success });
    return w.finish([r.done(value)]);
  }

  if (roll.success) {
    if (foe.pool > 0 && hasVirtue(hero, 'gleam-of-wrath')) {
      // «Destello de ira»: 1 de Odio o Determinación, y 1 más por icono.
      value.virtues.push('gleam-of-wrath');
      r.step('TOR.VIRTUE', { virtue: 'gleam-of-wrath', effect: 'pool' });
      spendPool(r, foe, 1 + roll.icons, null);
    }
    let icons = roll.icons;
    if (s.seizedBy !== null && icons > 0) {
      // Soltarse cuesta un icono de un ataque con éxito (p. 144).
      icons -= 1;
      s.seizedBy = null;
      value.specials.push('free');
      r.step('TOR.COMBAT.SPECIAL', { option: 'free' });
    }
    // Sin éxito mágico siempre hay dado de Proeza.
    const kept = (roll.feat as FeatRoll).kept;
    const threshold = rewards.includes('keen') ? 9 : 10;
    const pierceStep = PIERCE[prof] > 0 ? PIERCE[prof] + hero.dourHanded : 0;
    let featNumber = kept === 'eye' ? 0 : kept === 'rune' ? 10 : kept;
    const pierces = () => kept === 'rune' || (kept !== 'eye' && featNumber >= threshold);
    let heavy = 0;
    let thrust = false;
    const preferred = input.specials ?? [];
    const allowed = heroSpecialsFor({
      weapon,
      ranged,
      shield,
      twoHanded,
      strength: hero.strength,
      attributeLevel: foe.stats.attributeLevel,
    });
    for (let i = 0; i < icons; i += 1) {
      // Por defecto: Perforar si basta para un Golpe Perforante; si no, Golpe Fuerte.
      const auto: TorHeroSpecial =
        pierceStep > 0 && kept !== 'eye' && !pierces() && featNumber + pierceStep >= threshold
          ? 'pierce'
          : 'heavy-blow';
      let pick = preferred[i] ?? auto;
      // El Empujón con escudo solo cuenta una vez.
      if (!allowed.includes(pick) || (pick === 'shield-thrust' && thrust)) pick = 'heavy-blow';
      if (pick === 'heavy-blow') heavy += hero.strength + (twoHanded ? 1 : 0) + hero.dourHanded;
      if (pick === 'fend-off') s.fendOff += FEND_OFF[prof];
      if (pick === 'pierce') featNumber += pierceStep;
      if (pick === 'shield-thrust') thrust = foe.shieldThrust = true;
      value.specials.push(pick);
      r.step('TOR.COMBAT.SPECIAL', { option: pick });
    }
    // Sin arma no hay Golpe Perforante: no tiene Herida (p. 47).
    const piercing = data !== null && pierces();
    if (piercing) r.step('TOR.COMBAT.PIERCING', { face: featKey(kept), value: featNumber });
    const injury =
      data === null
        ? 0
        : (twoHanded && data.injuryTwoHanded !== null ? data.injuryTwoHanded : data.injury) +
          (rewards.includes('fell') ? 2 : 0);
    const damage =
      (data === null ? 1 : data.damage) + (rewards.includes('grievous') ? 1 : 0) + heavy;
    const fierce = ranged && piercing && hasVirtue(hero, 'fierce-shot');
    if (fierce) {
      value.virtues.push('fierce-shot');
      r.step('TOR.VIRTUE', { virtue: 'fierce-shot', effect: 'foeProtection' });
    }
    const hit = hitFoe(r, w, foe, { damage, piercing, injury, fierce, attacker: hero });
    Object.assign(value, {
      damage,
      piercing: piercing || hit.toughness,
      toughness: hit.toughness,
      protection: hit.protection,
    });
  }
  value.change = {
    endurance: { from: enduranceBefore, to: foe.endurance },
    pool: { from: poolBefore, to: foe.pool },
    wounds: foe.wounds,
    status: foe.status,
  };
  return w.finish([r.done(value)]);
}

/** Daño a un adversario: Aguante, Golpe Perforante, Protección, Heridas y habilidades (pp. 143-157). */
function hitFoe(
  r: Resolver,
  w: Work,
  foe: TorFoeState,
  hit: {
    damage: number;
    piercing: boolean;
    injury: number;
    /** «Tiro feroz»: la Protección del adversario es Desfavorecida. */
    fierce: boolean;
    attacker: TorCombatHero;
  },
): { toughness: boolean; protection: TorFoeProtection | null } {
  const from = foe.endurance;
  let to = Math.max(0, from - hit.damage);
  // «Dureza espantosa»: en vez de caer, recibe un Golpe Perforante (y luego, si vive, se recupera).
  const toughness = to === 0 && has(foe, 'hideous-toughness');
  let effect: string | null = to === 0 ? 'out' : null;
  if (toughness) {
    to = from;
    effect = 'toughness';
  } else if (to === 0 && has(foe, 'deathless') && foe.pool >= 1) {
    spendPool(r, foe, 1, 'deathless');
    to = foe.stats.endurance;
    effect = 'deathless';
  }
  foe.endurance = to;
  r.step('TOR.COMBAT.DAMAGE', { loss: hit.damage, from, to, effect });

  let protection: TorFoeProtection | null = null;
  if ((hit.piercing || toughness) && hit.injury > 0) {
    let extraDice = 0;
    if (foe.pool >= 1) {
      // Sin GM: gasta 1 en cada tirada de Protección (propuesta §3); con «Piel gruesa», (2d).
      const thick = has(foe, 'thick-hide');
      spendPool(r, foe, 1, thick ? 'thick-hide' : null);
      extraDice = thick ? 2 : 1;
    }
    const roll = rollFoe(r, {
      dice: foe.stats.armour + extraDice,
      tn: hit.injury,
      favoured: has(foe, 'hatred-all') && foe.stats.hatred === hit.attacker.culture,
      illFavoured: hit.fierce,
      weary: foe.weary,
    });
    protection = { roll, extraDice };
    if (!roll.success && has(foe, 'deathless') && foe.pool >= 1) {
      spendPool(r, foe, 1, 'deathless');
      r.step('TOR.COMBAT.WOUND', { severity: 'cancelled', days: null });
    } else if (!roll.success) {
      foe.wounds += 1;
      if (foe.wounds >= foe.stats.might) foe.status = 'slain';
      r.step('TOR.COMBAT.WOUND', {
        severity: foe.status === 'slain' ? 'slain' : 'wounded',
        days: null,
      });
    }
  }
  if (foe.status === 'active' && foe.endurance === 0) foe.status = 'defeated';
  if (toughness && foe.status === 'active') foe.endurance = foe.stats.endurance;
  return { toughness, protection };
}

// ── Ataques de los adversarios (pp. 98-101, 144; Strider Mode p. 15) ───────

export const TOR_WOUNDS = ['moderate', 'severe', 'grievous', 'dying'] as const;
export type TorWound = (typeof TOR_WOUNDS)[number];

export interface TorFoeAttackValue {
  foe: TorFoeRef;
  heroId: string;
  heroName: string;
  attack: string;
  ranged: boolean;
  roll: TorFoeRoll;
  /** Habilidades terribles que intervinieron en este ataque. */
  fell: TorFellAbility[];
  poolSpent: number;
  specials: (TorFoeSpecial | 'heavy-blow')[];
  piercing: boolean;
  damage: number;
  knockback: boolean;
  endurance: { from: number; to: number };
  protection: TorRollResult | null;
  wound: TorWound | null;
  injuryDays: number | null;
  poisoned: boolean;
  seized: boolean;
  shieldBroken: boolean;
  /** Virtudes del héroe que lo protegieron. */
  virtues: TorVirtue[];
}

export interface TorFoeAttackInput {
  foeId: string;
  heroId?: string | undefined;
  attack?: string | undefined;
  modifierDice?: number | undefined;
  volley?: boolean | undefined;
  /** El héroe acepta retroceder para reducir a la mitad la pérdida de Aguante. */
  knockback?: boolean | undefined;
  /** El héroe gasta Esperanza en su tirada de Protección. */
  protectionHope?: boolean | undefined;
}

interface AttackOptions {
  knockback: ReadonlySet<string>;
  protectionHope: ReadonlySet<string>;
  modifierDice: number;
  volley: boolean;
}

const bestAttack = (attacks: readonly TorFoeAttack[]): TorFoeAttack | undefined =>
  [...attacks].sort((a, b) => b.rating - a.rating || b.damage - a.damage)[0];

interface FoePlan {
  target: string;
  attack: TorFoeAttack;
  greatLeap: boolean;
}

/**
 * Elige arma y objetivo como manda Strider Mode p. 15: la que mejor encaja con la postura. Sin
 * objetivo trabado, va a por el héroe más fácil de herir a su alcance (menor Parada); así el
 * resultado no depende de una tirada oculta.
 */
function planFoeAttack(
  w: Work,
  foe: TorFoeState,
  targetId: string | undefined,
  attackId: string | undefined,
): FoePlan | null {
  const close = foe.stats.attacks.filter((a) => !a.ranged);
  const ranged = foe.stats.attacks.filter((a) => a.ranged);
  const canLeap = has(foe, 'great-leap') && foe.pool >= 1;
  const reach = ranged.length > 0 || canLeap;
  const parry = (id: string) =>
    w.hero(id).parry + (w.state(id).shieldBroken ? 0 : w.hero(id).shieldParry);
  const target =
    targetId ??
    foe.engagedWith ??
    w.c.heroes
      .filter((s) => w.standing(s.heroId) && (reach || TOR_STANCE_DATA[s.stance].closeTargetable))
      .sort((a, b) => parry(a.heroId) - parry(b.heroId))[0]?.heroId;
  if (target === undefined) return null;
  const closeTargetable = TOR_STANCE_DATA[w.state(target).stance].closeTargetable;
  if (attackId !== undefined) {
    const chosen =
      foe.stats.attacks.find((a) => a.id === attackId) ??
      fail('Ese adversario no tiene ese ataque.', { attack: attackId });
    const greatLeap = !chosen.ranged && !closeTargetable;
    if (greatLeap && !canLeap) {
      fail('Un ataque cuerpo a cuerpo no alcanza a un héroe en Retaguardia.');
    }
    return { target, attack: chosen, greatLeap };
  }
  const shot = bestAttack(ranged);
  const swing = bestAttack(close);
  // Trabado con el objetivo, golpea cuerpo a cuerpo; desde lejos, dispara si puede.
  if (shot && foe.engagedWith !== target) return { target, attack: shot, greatLeap: false };
  if (!closeTargetable) {
    // Retaguardia: solo con «Gran salto».
    // Sin arma a distancia (ya habría disparado), siempre tiene uno cuerpo a cuerpo.
    return canLeap ? { target, attack: swing as TorFoeAttack, greatLeap: true } : null;
  }
  // Aquí no dispara: o está trabado con el objetivo (ataca cuerpo a cuerpo) o no tiene arco.
  return { target, attack: swing as TorFoeAttack, greatLeap: false };
}

function foeAttackOnce(
  rng: Rng,
  r: Resolver,
  w: Work,
  foe: TorFoeState,
  plan: FoePlan,
  opts: AttackOptions,
): TorFoeAttackValue {
  const hero = w.hero(plan.target);
  const s = w.state(plan.target);
  const v = w.vital(plan.target);
  const st = TOR_STANCE_DATA[s.stance];
  const fell: TorFellAbility[] = [];
  const poolStart = foe.pool;
  if (plan.greatLeap) {
    spendPool(r, foe, 1, 'great-leap');
    fell.push('great-leap');
  }

  const stanceDice = plan.attack.ranged ? st.incomingRangedDice : st.incomingCloseDice;
  let bonus = -s.protectDice - (foe.shieldThrust ? 1 : 0);
  s.protectDice = 0;
  let favoured = false;
  if (has(foe, 'fierce-folk') && foe.pool >= 1) {
    spendPool(r, foe, 1, 'fierce-folk');
    fell.push('fierce-folk');
    bonus += 1;
    favoured = true;
  } else if (foe.pool >= 2) {
    // Sin GM: gasta en ataques mientras le queden 2 o más (propuesta §3).
    spendPool(r, foe, 1, null);
    bonus += 1;
  }
  const hatred = foe.stats.abilities.find((a) => a === 'hatred' || a === 'hatred-all');
  if (hatred && foe.stats.hatred === hero.culture) {
    favoured = true;
    fell.push(hatred);
  }
  if (has(foe, 'denizen-of-the-dark') && w.c.darkness) {
    favoured = true;
    fell.push('denizen-of-the-dark');
  }
  const shieldParry = s.shieldBroken ? 0 : hero.shieldParry * (opts.volley ? 2 : 1);
  const virtues: TorVirtue[] = [];
  // «Gente pequeña»: casi todo es más grande que un hobbit; «La senda de Durin»: en sitios estrechos.
  if (st.kind === 'close' && !plan.attack.ranged && hasVirtue(hero, 'small-folk')) {
    virtues.push('small-folk');
  }
  if (w.c.cramped && hasVirtue(hero, 'durins-way')) virtues.push('durins-way');
  for (const virtue of virtues) r.step('TOR.VIRTUE', { virtue, effect: 'parry' });
  const tn = hero.parry + shieldParry + s.fendOff + 2 * virtues.length;
  r.step('TOR.COMBAT.ATTACK', { tn, parry: tn, stanceDice, bonusDice: bonus, foe: true });
  const weary = foe.weary || foe.intimidated;
  foe.intimidated = false;
  const roll = rollFoe(r, {
    dice: plan.attack.rating + stanceDice + bonus + opts.modifierDice,
    tn,
    favoured,
    weary,
  });

  const value: TorFoeAttackValue = {
    foe: foeRef(foe),
    heroId: hero.id,
    heroName: hero.name,
    attack: plan.attack.id,
    ranged: plan.attack.ranged,
    roll,
    fell,
    poolSpent: 0,
    specials: [],
    piercing: false,
    damage: 0,
    knockback: false,
    endurance: { from: v.endurance, to: v.endurance },
    protection: null,
    wound: null,
    injuryDays: null,
    poisoned: false,
    seized: false,
    shieldBroken: false,
    virtues,
  };

  if (roll.success) {
    // Iconos: Perforar si da Golpe Perforante, Romper escudo, Agarrar; si no, Golpe Fuerte.
    let featNumber = foeFeatValue(roll.feat.kept);
    const sp = plan.attack.specials;
    let heavy = 0;
    for (let i = 0; i < roll.icons; i += 1) {
      const breakable = hero.shieldParry > 0 && !s.shieldBroken && !hero.shieldEnhanced;
      let pick: TorFoeSpecial | 'heavy-blow' = 'heavy-blow';
      if (sp.includes('pierce') && featNumber < 10 && featNumber + 2 >= 10) pick = 'pierce';
      else if (sp.includes('break-shield') && breakable) pick = 'break-shield';
      else if (sp.includes('seize') && s.seizedBy === null && !plan.attack.ranged) pick = 'seize';
      if (pick === 'pierce') featNumber += 2;
      if (pick === 'break-shield') s.shieldBroken = value.shieldBroken = true;
      if (pick === 'seize') {
        s.seizedBy = foe.id;
        s.stance = 'forward';
        value.seized = true;
      }
      if (pick === 'heavy-blow') heavy += foe.stats.attributeLevel;
      value.specials.push(pick);
      r.step('TOR.COMBAT.SPECIAL', { option: pick });
    }
    const damage = plan.attack.damage + heavy;
    const piercing = featNumber >= 10;
    if (piercing) {
      r.step('TOR.COMBAT.PIERCING', { face: featKey(roll.feat.kept), value: featNumber });
    }
    const wearyBefore = conditions(v).weary;
    const knockback = opts.knockback.has(hero.id) && !s.knockbackUsed;
    const loss = knockback ? Math.ceil(damage / 2) : damage;
    if (knockback) {
      s.knockbackUsed = true;
      s.recoveringRound = w.c.round + 1;
    }
    v.endurance = Math.max(0, v.endurance - loss);
    r.step('TOR.COMBAT.DAMAGE', {
      loss,
      from: value.endurance.from,
      to: v.endurance,
      effect: knockback ? 'knockback' : v.endurance === 0 ? 'out' : null,
    });
    Object.assign(value, { damage, piercing, knockback });

    if (piercing) {
      // Protección del héroe (p. 99): NO = Herida del arma; antes de aplicar la Fatiga del golpe.
      let illFavoured = conditions(v).illFavouredAll;
      if (has(foe, 'horrible-strength') && !plan.attack.ranged && foe.pool >= 1) {
        spendPool(r, foe, 1, 'horrible-strength');
        fell.push('horrible-strength');
        illFavoured = true;
      }
      const spends = opts.protectionHope.has(hero.id) && !s.daunted && v.hope >= 1;
      if (spends) v.hope -= 1;
      const help = combatHelp(w, hero.id, { kind: 'protection' });
      const hope = noteVirtues(r, help, spends ? 'hope' : 'none', value.virtues);
      const protection = r.absorb(
        rollTor(rng, {
          baseDice: hero.protection,
          modifierDice: help.dice,
          hope,
          tn: plan.attack.injury - hero.protectionBonus,
          favoured: help.favoured,
          illFavoured,
          weary: wearyBefore,
          miserable: conditions(v).miserable,
        }),
      );
      value.protection = protection;
      if (!protection.success) wound(r, w, foe, hero.id, value);
    }
    value.endurance.to = v.endurance;
  }
  value.poolSpent = poolStart - foe.pool;
  return value;
}

/** Herida a un héroe (p. 101): gravedad con el dado de Proeza; segunda herida = moribundo. */
function wound(r: Resolver, w: Work, foe: TorFoeState, heroId: string, value: TorFoeAttackValue) {
  const v = w.vital(heroId);
  const s = w.state(heroId);
  const hero = w.hero(heroId);
  value.poisoned = has(foe, 'orc-poison');
  if (value.poisoned) value.fell.push('orc-poison');
  let days: number | null = null;
  let severity: TorWound = 'dying';
  if (!v.wounded) {
    const deadly = has(foe, 'deadly-wound');
    if (deadly) value.fell.push('deadly-wound');
    const tough = hasVirtue(hero, 'tough-as-old-tree-roots');
    if (tough) {
      value.virtues.push('tough-as-old-tree-roots');
      r.step('TOR.VIRTUE', { virtue: 'tough-as-old-tree-roots', effect: 'wound' });
    }
    ({ severity, days } = woundSeverity(r, tough, deadly));
  }
  if (severity !== 'moderate' && severity !== 'severe' && destinyLeft(w, hero)) {
    // «Alto destino»: la primera Herida que lo mataría lo deja Herido, pero vivo.
    ({ severity, days } = saveByDestiny(r, v));
    w.spentBy(heroId).destiny = true;
    value.virtues.push('high-destiny');
  }
  v.wounded = true;
  v.injuryDays = days;
  s.moderateWound = severity === 'moderate';
  if (severity === 'grievous' || severity === 'dying') {
    v.endurance = 0;
    s.dying = true;
  }
  value.wound = severity;
  value.injuryDays = severity === 'severe' ? days : null;
  r.step('TOR.COMBAT.WOUND', { severity, days: value.injuryDays });
}

/** Días de una Herida que debía matar al héroe y no lo hizo (los de un moribundo salvado, p. 101). */
export const DESTINY_INJURY_DAYS = 10;

/** Gravedad de una Herida con el dado de Proeza (p. 101): runa leve, 1-10 grave (días), Ojo mortal. */
export function woundSeverity(
  r: Resolver,
  tough: boolean,
  deadly = false,
): { severity: TorWound; days: number | null } {
  const { kept } = rollFeat(r, featMode(tough, deadly), 'tor.feat', harmRank);
  if (kept === 'rune') return { severity: 'moderate', days: 0 };
  if (kept === 'eye') return { severity: 'grievous', days: null };
  return { severity: 'severe', days: kept };
}

const destinyLeft = (w: Work, hero: TorCombatHero) =>
  hero.highDestiny && !w.spentBy(hero.id).destiny;

/** «Alto destino»: sigue vivo, con la Herida que tuviera, y sube 2 su Esperanza máxima. */
export function saveByDestiny(
  r: Resolver,
  vitals: { maxHope: number; injuryDays: number | null },
): { severity: 'severe'; days: number } {
  r.step('TOR.VIRTUE', { virtue: 'high-destiny', effect: 'destiny' });
  vitals.maxHope += 2;
  return { severity: 'severe', days: vitals.injuryDays ?? DESTINY_INJURY_DAYS };
}

/** Un ataque concreto de un adversario (la mesa decide quién, a quién o con qué). */
export function foeAttack(
  rng: Rng,
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  input: TorFoeAttackInput,
): TorCombatResult<TorFoeAttackValue> {
  const w = new Work(combat, heroes);
  const foe = w.foe(input.foeId);
  if (foe.status !== 'active') fail('Ese adversario ya no está en el combate.');
  if (input.heroId !== undefined && !w.standing(input.heroId)) {
    fail('Ese héroe ya no está en el combate.');
  }
  const plan =
    planFoeAttack(w, foe, input.heroId, input.attack) ??
    fail('Ese adversario no tiene a nadie a su alcance.');
  const r = new Resolver(rng);
  const value = foeAttackOnce(rng, r, w, foe, plan, {
    knockback: new Set(input.knockback ? [plan.target] : []),
    protectionHope: new Set(input.protectionHope ? [plan.target] : []),
    modifierDice: input.modifierDice ?? 0,
    volley: input.volley ?? false,
  });
  return w.finish([r.done(value)]);
}

// ── Turno de los adversarios y paso de ronda ───────────────────────────────

export interface TorFellHero {
  heroId: string;
  heroName: string;
  roll: TorRollResult;
  shadowGained: number;
  daunted: boolean;
  asleep: boolean;
  virtues: TorVirtue[];
}

export interface TorFellValue {
  foe: TorFoeRef;
  ability: TorFellAbility;
  pool: { from: number; to: number };
  /** Pruebas de Sombra de los héroes afectados. */
  heroes: TorFellHero[];
  /** «Grito/Aullido de triunfo»: compañeros que recuperan 1. */
  restored: TorFoeRef[];
}

export const TOR_ROUND_CHANGES = ['fire', 'sunlight', 'weary', 'fled'] as const;
export type TorRoundChange = (typeof TOR_ROUND_CHANGES)[number];

export interface TorRoundValue {
  round: number;
  /** Pérdidas y cambios al empezar la ronda. */
  changes: { foe: TorFoeRef; change: TorRoundChange; pool: number }[];
  morale: {
    pool: 'hate' | 'resolve';
    chance: TellingChance;
    face: FeatFace;
    answer: 'yes' | 'no';
    result: 'fled' | 'surrendered' | 'hold';
    foes: TorFoeRef[];
  }[];
}

export type TorFoeTurnValue =
  | ({ type: 'attack' } & TorFoeAttackValue)
  | ({ type: 'fell' } & TorFellValue)
  | ({ type: 'round' } & TorRoundValue);

/** Pruebas de Sombra por Miedo o Hechicería (p. 137): éxito = 1 menos y 1 menos por icono. */
function shadowTest(
  rng: Rng,
  r: Resolver,
  w: Work,
  heroId: string,
  points: number,
  dread: boolean,
  spirit: boolean,
): TorFellHero {
  const hero = w.hero(heroId);
  const v = w.vital(heroId);
  const cond = conditions(v);
  const virtues: TorVirtue[] = [];
  const help = combatHelp(w, heroId, {
    kind: 'shadow',
    shadowSource: dread ? 'dread' : 'sorcery',
    spirit,
  });
  noteVirtues(r, help, 'none', virtues);
  const roll = r.absorb(
    rollTor(rng, {
      baseDice: dread ? hero.valour : hero.wisdom,
      modifierDice: help.dice,
      tn: dread ? hero.heartTn : hero.witsTn,
      favoured: (dread ? hero.valourFavoured : hero.wisdomFavoured) || help.favoured,
      illFavoured: cond.illFavouredAll,
      weary: cond.weary,
      miserable: cond.miserable,
    }),
  );
  const gained = roll.success ? Math.max(0, points - (1 + roll.icons)) : points;
  v.shadow = Math.min(v.maxHope, v.shadow + gained);
  return {
    heroId,
    heroName: hero.name,
    roll,
    shadowGained: gained,
    daunted: false,
    asleep: false,
    virtues,
  };
}

function fellResult(
  r: Resolver,
  foe: TorFoeState,
  ability: TorFellAbility,
  from: number,
  heroes: TorFellHero[],
  restored: TorFoeRef[],
): Outcome<TorFoeTurnValue> {
  return r.done({
    type: 'fell',
    foe: foeRef(foe),
    ability,
    pool: { from, to: foe.pool },
    heroes,
    restored,
  });
}

/** Habilidades que el adversario usa antes de atacar, si le compensan (Strider Mode p. 15). */
function foeFellBefore(rng: Rng, w: Work, foe: TorFoeState): Outcome<TorFoeTurnValue>[] {
  const out: Outcome<TorFoeTurnValue>[] = [];
  const standing = w.c.heroes.filter((s) => w.standing(s.heroId));
  const spirit = foe.stats.family === 'undead';
  // «Infundir miedo»: una vez por combate, al principio.
  if (has(foe, 'strike-fear') && !foe.usedStrikeFear && foe.pool >= 1) {
    const r = new Resolver(rng);
    const from = foe.pool;
    spendPool(r, foe, 1, 'strike-fear');
    foe.usedStrikeFear = true;
    const tests = standing.map((s) => {
      const test = shadowTest(rng, r, w, s.heroId, foe.stats.fearPoints, true, spirit);
      test.daunted = !test.roll.success;
      s.daunted ||= test.daunted;
      return test;
    });
    out.push(fellResult(r, foe, 'strike-fear', from, tests, []));
  }
  // «Hechizos terribles»: cada ronda contra el héroe trabado, si le quedan 2 o más.
  const target = foe.engagedWith;
  if (has(foe, 'dreadful-spells') && foe.pool >= 2 && target !== null && w.standing(target)) {
    const r = new Resolver(rng);
    const from = foe.pool;
    spendPool(r, foe, 1, 'dreadful-spells');
    const test = shadowTest(rng, r, w, target, 3, false, spirit);
    test.asleep = !test.roll.success || conditions(w.vital(target)).miserable;
    w.state(target).asleep = test.asleep;
    out.push(fellResult(r, foe, 'dreadful-spells', from, [test], []));
  }
  // «Grito / Aullido de triunfo»: devuelve 1 a los de su familia si alguno lo necesita.
  const yell = foe.stats.abilities.find((a) => a === 'yell-of-triumph' || a === 'howl-of-triumph');
  const kin = w
    .activeFoes()
    .filter((f) => f !== foe && f.stats.family === foe.stats.family && f.pool < f.stats.poolMax);
  if (yell && foe.pool >= 2 && kin.length > 0) {
    const r = new Resolver(rng);
    const from = foe.pool;
    spendPool(r, foe, 1, yell);
    for (const f of kin) f.pool += 1;
    out.push(fellResult(r, foe, yell, from, [], kin.map(foeRef)));
  }
  return out;
}

export interface TorFoesActInput {
  /** Solo este adversario (sin pasar de ronda salvo que se pida). */
  foeId?: string | undefined;
  /** Héroes que aceptan retroceder para reducir a la mitad la pérdida de Aguante. */
  knockback?: readonly string[] | undefined;
  /** Héroes que gastan Esperanza en su tirada de Protección. */
  protectionHope?: readonly string[] | undefined;
  /** Pasar a la ronda siguiente al terminar (por defecto, si actúan todos). */
  advance?: boolean | undefined;
}

/**
 * Turno de los adversarios: cada uno en el orden de la postura del héroe al que ataca (los que
 * disparan desde atrás, al final), con tantos ataques como su Poder. Luego, nueva ronda.
 */
export function foesAct(
  rng: Rng,
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  input: TorFoesActInput = {},
): TorCombatResult<TorFoeTurnValue> {
  const w = new Work(combat, heroes);
  engage(w);
  const order = (f: TorFoeState) =>
    f.engagedWith === null ? 99 : TOR_STANCE_DATA[w.state(f.engagedWith).stance].order;
  const only = input.foeId === undefined ? null : w.foe(input.foeId);
  if (only !== null && only.status !== 'active') fail('Ese adversario ya no está en el combate.');
  const acting = only ? [only] : w.activeFoes().sort((a, b) => order(a) - order(b));
  const opts: AttackOptions = {
    knockback: new Set(input.knockback ?? []),
    protectionHope: new Set(input.protectionHope ?? []),
    modifierDice: 0,
    volley: false,
  };
  const results: Outcome<TorFoeTurnValue>[] = [];
  for (const foe of acting) {
    results.push(...foeFellBefore(rng, w, foe));
    for (let i = 0; i < foe.stats.might; i += 1) {
      // Si su héroe ha caído (o se ha dormido), busca a otro.
      engage(w);
      const plan = planFoeAttack(w, foe, undefined, undefined);
      if (plan === null) break;
      const r = new Resolver(rng);
      results.push(r.done({ type: 'attack', ...foeAttackOnce(rng, r, w, foe, plan, opts) }));
    }
  }
  if (input.advance ?? only === null) results.push(advanceRound(rng, w));
  return w.finish(results);
}

/** Pasa de ronda sin que actúen los adversarios (p. ej. si la mesa los ha resuelto a mano). */
export function nextRound(
  rng: Rng,
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
): TorCombatResult<TorFoeTurnValue> {
  const w = new Work(combat, heroes);
  return w.finish([advanceRound(rng, w)]);
}

/** Empieza una ronda nueva (p. 95): efectos de inicio, moral (propuesta §3) y trabado. */
function advanceRound(rng: Rng, w: Work): Outcome<TorFoeTurnValue> {
  const r = new Resolver(rng);
  const c = w.c;
  c.round += 1;
  r.step('TOR.COMBAT.ROUND', { round: c.round });
  for (const s of c.heroes) {
    s.fendOff = 0;
    s.knockbackUsed = false;
  }
  const changes: TorRoundValue['changes'] = [];
  const note = (f: TorFoeState, change: TorRoundChange) =>
    changes.push({ foe: foeRef(f), change, pool: f.pool });
  for (const f of w.activeFoes()) {
    f.shieldThrust = false;
    if (has(f, 'fear-of-fire') && c.fire && f.engagedWith !== null && f.pool > 0) {
      spendPool(r, f, 1, 'fear-of-fire');
      note(f, 'fire');
    }
    if (has(f, 'hate-sunlight') && c.sunlight && f.pool > 0) {
      spendPool(r, f, 1, 'hate-sunlight');
      note(f, 'sunlight');
    }
    if (f.pool === 0 && !f.weary) note(f, 'weary');
    f.weary = f.pool === 0;
    if (has(f, 'craven-flee') && f.weary && f.engagedWith === null) {
      f.status = 'fled';
      spendPool(r, f, 0, 'craven-flee');
      note(f, 'fled');
    }
  }

  // Moral: si los héroes doblan a los enemigos o ha caído la mitad, una vez por ronda.
  const morale: TorRoundValue['morale'] = [];
  const active = w.activeFoes();
  const standing = c.heroes.filter((s) => w.standing(s.heroId)).length;
  const down = c.foes.length - active.length;
  const shaken = standing >= 2 * active.length || down * 2 >= c.foes.length;
  for (const pool of ['resolve', 'hate'] as const) {
    const group = active.filter((f) => f.stats.pool === pool);
    if (!shaken || group.length === 0) continue;
    const chance: TellingChance = pool === 'resolve' ? 'likely' : 'middling';
    const answer = r.absorb(tellingTable(rng, chance));
    const breaks = pool === 'resolve' ? 'surrendered' : 'fled';
    const result = answer.answer === 'yes' ? breaks : 'hold';
    for (const f of group) if (result !== 'hold') f.status = result;
    morale.push({
      pool,
      chance,
      face: answer.face,
      answer: answer.answer,
      result,
      foes: group.map(foeRef),
    });
  }
  return r.done({ type: 'round', round: c.round, changes, morale });
}

// ── Tareas de combate (pp. 102-103; Strider Mode p. 15; trolls p. 151) ──────

export interface TorCombatTaskInput {
  heroId: string;
  task: TorCombatTask;
  skill?: TorSkill | undefined;
  targetHeroId?: string | undefined;
  foeId?: string | undefined;
  hope?: 'none' | 'hope' | 'inspired' | undefined;
  modifierDice?: number | undefined;
  favoured?: boolean | undefined;
  illFavoured?: boolean | undefined;
  /** Virtud que el jugador elige para esta tirada. */
  virtue?: TorRollVirtue | undefined;
  /** Como acción secundaria, además del ataque: una Virtud se lo permite. */
  secondary?: boolean | undefined;
}

/** Virtudes que dejan hacer una tarea como acción secundaria. */
export const TOR_SECONDARY_VIRTUES: Partial<Readonly<Record<TorCombatTask, TorVirtue>>> = {
  'intimidate-foe': 'baruk-khazad',
  'rally-comrades': 'royalty-revealed',
  'prepare-shot': 'deadly-archery',
  'protect-companion': 'dwarf-friend',
};

/** Con qué Virtud puede ese héroe hacer esa tarea como acción secundaria, o `null`. */
export function secondaryTaskVirtue(
  combat: Pick<TorCombatState, 'round' | 'heroes'>,
  heroes: readonly Pick<
    TorCombatHero,
    'id' | 'culture' | 'virtues' | 'virtueUses' | 'weapons' | 'focus'
  >[],
  heroId: string,
  task: TorCombatTask,
  targetHeroId?: string,
): TorVirtue | null {
  const hero = heroes.find((h) => h.id === heroId);
  const virtue = TOR_SECONDARY_VIRTUES[task];
  if (!hero || !virtue) return null;
  if (task === 'protect-companion') {
    // «Amigo de los Enanos»: el bardo y su Foco enano, los dos en Defensiva, cada uno al otro.
    const target = heroes.find((h) => h.id === targetHeroId);
    if (!target) return null;
    const stanceOf = (id: string) => combat.heroes.find((s) => s.heroId === id)?.stance;
    const pair = (bardo: typeof hero, dwarf: typeof hero) =>
      bardo.virtues.includes(virtue) &&
      bardo.focus === dwarf.id &&
      dwarf.culture === 'dwarves-of-durins-folk';
    const both = stanceOf(hero.id) === 'defensive' && stanceOf(target.id) === 'defensive';
    return both && (pair(hero, target) || pair(target, hero)) ? virtue : null;
  }
  if (!hero.virtues.includes(virtue)) return null;
  if (virtue === 'deadly-archery') return hero.weapons.includes('bow') ? virtue : null;
  // Una vez por combate; el grito de «¡Baruk Khazâd!» vale también para el ataque de esa ronda.
  const used = hero.virtueUses[virtue] ?? 0;
  if (used === 0) return virtue;
  return virtue === 'baruk-khazad' && used === combat.round ? virtue : null;
}

export interface TorCombatTaskValue {
  heroId: string;
  heroName: string;
  task: TorCombatTask;
  skill: TorSkill;
  roll: TorRollResult;
  hopeSpent: number;
  /** Adversarios afectados (Intimidar, Corto de entendederas). */
  foes: TorFoeRef[];
  /** Héroe protegido. */
  targetHeroId: string | null;
  /** Posturas reagrupadas. */
  stances: TorStance[];
  /** Dados ganados o quitados (Proteger, Preparar el disparo, Ganar terreno, Corto de entendederas). */
  dice: number;
  /** Fue una acción secundaria: aún puede atacar. */
  secondary: boolean;
  virtues: TorVirtue[];
}

export function combatTask(
  rng: Rng,
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  input: TorCombatTaskInput,
): TorCombatResult<TorCombatTaskValue> {
  const w = new Work(combat, heroes);
  const r = new Resolver(rng);
  mustAct(w, input.heroId);
  const hero = w.hero(input.heroId);
  const s = w.state(input.heroId);
  const needed = TOR_TASK_STANCE[input.task];
  if (s.stance !== needed) fail('Esa tarea de combate se hace en otra postura.', { needed });
  const skills = TOR_TASK_SKILLS[input.task];
  const skill = input.skill ?? skills[0];
  if (!skills.includes(skill)) fail('Esa habilidad no sirve para esta tarea.', { skill });
  let target: TorCombatHeroState | null = null;
  if (input.task === 'protect-companion') {
    const id = input.targetHeroId ?? fail('Indica a qué compañero proteges.');
    target = w.state(id);
    if (id === hero.id || TOR_STANCE_DATA[target.stance].kind !== 'close' || !w.standing(id)) {
      fail('Solo se protege a otro compañero que luche cuerpo a cuerpo.');
    }
  }
  let troll: TorFoeState | null = null;
  if (input.task === 'dull-witted') {
    troll =
      (input.foeId === undefined
        ? w.activeFoes().find((f) => has(f, 'dull-witted'))
        : w.foe(input.foeId)) ?? null;
    if (troll === null || !has(troll, 'dull-witted') || troll.status !== 'active') {
      fail('No hay ningún troll corto de entendederas a quien liar.');
    }
  }
  if (input.task === 'rally-comrades') {
    if (w.c.rallyUsedRound === w.c.round) fail('Solo un héroe por ronda puede reagrupar.');
    w.c.rallyUsedRound = w.c.round;
  }

  const virtues: TorVirtue[] = [];
  if (input.secondary) {
    const allowing =
      secondaryTaskVirtue(
        w.c,
        [...w.heroes.values()].map((h) => ({ ...h, virtueUses: w.spentBy(h.id).uses })),
        hero.id,
        input.task,
        input.targetHeroId,
      ) ?? fail(`${hero.name} no puede hacer esa tarea como acción secundaria.`);
    virtues.push(allowing);
    r.step('TOR.VIRTUE', { virtue: allowing, effect: 'secondary' });
    if (allowing === 'baruk-khazad' || allowing === 'royalty-revealed') {
      w.spentBy(hero.id).uses[allowing] = w.c.round;
    }
    if (allowing === 'royalty-revealed') w.c.inspiredRound = w.c.round + 1;
  }
  const chosen = chooseVirtue(w, r, hero.id, input.virtue, { attack: false, skill }, virtues);
  let hope = hopeFor(input.hope, input.virtue, chosen);
  const hopeSpent = spendHope(w, hero.id, hope);
  const line = hero.skills[skill];
  const cond = conditions(w.vital(hero.id));
  const magical = chosen?.magical ?? false;
  const help = combatHelp(w, hero.id, { kind: 'skill' });
  // Un éxito mágico ya gasta la Esperanza de la tirada: no da dados.
  hope = magical ? 'none' : noteVirtues(r, help, hope, virtues);
  const roll = r.absorb(
    rollTor(rng, {
      baseDice: line.dice,
      modifierDice: help.dice + (input.modifierDice ?? 0),
      hope,
      magical,
      tn: line.tn,
      favoured: (input.favoured ?? false) || line.favoured,
      illFavoured: (input.illFavoured ?? false) || cond.illFavouredAll,
      weary: cond.weary,
      miserable: cond.miserable,
    }),
  );
  const value: TorCombatTaskValue = {
    heroId: hero.id,
    heroName: hero.name,
    task: input.task,
    skill,
    roll,
    hopeSpent,
    foes: [],
    targetHeroId: target === null ? null : target.heroId,
    stances: [],
    dice: 0,
    secondary: input.secondary ?? false,
    virtues,
  };
  const icons = roll.icons;
  if (roll.success && input.task === 'intimidate-foe') {
    const maxMight = icons >= 2 ? Infinity : icons + 1;
    for (const f of w.activeFoes()) {
      if (f.stats.might > maxMight || has(f, 'heartless')) continue;
      f.intimidated = true;
      if (has(f, 'craven')) spendPool(r, f, 1, 'craven');
      value.foes.push(foeRef(f));
    }
  }
  if (roll.success && input.task === 'rally-comrades') {
    value.stances = (['forward', 'open', 'defensive'] as const).slice(0, Math.min(3, icons + 1));
    w.c.rally = { round: w.c.round + 1, stances: value.stances };
    value.dice = 1;
  }
  if (roll.success && target !== null) {
    value.dice = 1 + icons;
    target.protectDice += value.dice;
  }
  if (roll.success && (input.task === 'prepare-shot' || input.task === 'gain-ground')) {
    value.dice = 1 + icons;
    s.shotDice += value.dice;
  }
  if (roll.success && troll !== null) {
    value.dice = 1 + icons;
    spendPool(r, troll, value.dice, 'dull-witted');
    value.foes.push(foeRef(troll));
  }
  r.step('TOR.COMBAT.TASK', { task: input.task, success: roll.success, dice: value.dice });
  return w.finish([r.done(value)]);
}

// ── Final ──────────────────────────────────────────────────────────────────

export const TOR_COMBAT_OUTCOMES = ['victory', 'escape', 'defeat', 'parley', 'other'] as const;
export type TorCombatOutcome = (typeof TOR_COMBAT_OUTCOMES)[number];

export interface TorCombatEndValue {
  outcome: TorCombatOutcome;
  rounds: number;
  foes: (TorFoeRef & { status: TorFoeStatus })[];
  /** Héroes con una Herida leve que se curan tras el combate (p. 101). */
  healed: string[];
  dying: string[];
  /** «Desafío»: Aguante que recuperan al acabar. */
  recovered: { heroId: string; heroName: string; endurance: { from: number; to: number } }[];
}

/** Qué ha pasado si nadie lo dice: todos fuera = victoria; ningún héroe en pie = derrota/huida. */
export function suggestedOutcome(
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
): TorCombatOutcome | null {
  const w = new Work(combat, heroes);
  if (w.activeFoes().length === 0) return 'victory';
  if (w.c.heroes.some((s) => w.standing(s.heroId))) return null;
  return w.c.heroes.some((s) => s.left) ? 'escape' : 'defeat';
}

export function endCombat(
  combat: TorCombatState,
  heroes: readonly TorCombatHero[],
  outcome?: TorCombatOutcome,
): TorCombatResult<TorCombatEndValue> {
  const final = outcome ?? suggestedOutcome(combat, heroes) ?? 'other';
  const w = new Work(combat, heroes);
  const r = new Resolver(NO_DICE);
  const healed = w.c.heroes.filter((s) => s.moderateWound).map((s) => s.heroId);
  for (const id of healed) Object.assign(w.vital(id), { wounded: false, injuryDays: null });
  const recovered: TorCombatEndValue['recovered'] = [];
  for (const { heroId, dying } of w.c.heroes) {
    const hero = w.hero(heroId);
    const v = w.vital(heroId);
    if (!hasVirtue(hero, 'defiance') || dying || v.wounded || conditions(v).miserable) continue;
    const from = v.endurance;
    v.endurance = Math.min(v.maxEndurance, from + Math.max(hero.heart, hero.valour));
    if (v.endurance === from) continue;
    recovered.push({ heroId, heroName: hero.name, endurance: { from, to: v.endurance } });
    r.step('TOR.VIRTUE', { virtue: 'defiance', effect: 'recover' });
  }
  r.step('TOR.COMBAT.END', { outcome: final, rounds: w.c.round });
  return w.finish([
    r.done({
      outcome: final,
      rounds: w.c.round,
      foes: w.c.foes.map((f) => ({ ...foeRef(f), status: f.status })),
      healed,
      dying: w.c.heroes.filter((s) => s.dying).map((s) => s.heroId),
      recovered,
    }),
  ]);
}

/** Orden de actuación de los héroes esta ronda (p. 97). */
export function heroOrder(combat: TorCombatState): string[] {
  return combat.heroes
    .filter((s) => !s.left)
    .sort((a, b) => TOR_STANCE_DATA[a.stance].order - TOR_STANCE_DATA[b.stance].order)
    .map((s) => s.heroId);
}

/**
 * Lo que el combate necesita de un héroe, sacado de su construcción, su hoja y su estado: Recompensas
 * de arma («Cruel», «Grave», «Afilada»), «Ajustada», escudo «Reforzado» y la virtud «Mano dura».
 */
export function torCombatHero(
  id: string,
  build: TorHeroBuild,
  sheet: TorSheet,
  state: TorHeroState,
  advancement: TorAdvancement = EMPTY_ADVANCEMENT,
): TorCombatHero {
  const weaponRewards: TorCombatHero['weaponRewards'] = {};
  for (const weapon of build.weapons) {
    const rewards = gearRewards(build, advancement, weapon).filter(
      (r) => r === 'fell' || r === 'grievous' || r === 'keen',
    );
    if (rewards.length > 0) weaponRewards[weapon] = rewards;
  }
  // «Ajustada» en la armadura y en el yelmo: +2 por pieza.
  const closeFitting = (['armour', 'helm'] as const).filter((slot) =>
    gearRewards(build, advancement, slot).includes('close-fitting'),
  ).length;
  const skills = Object.fromEntries(
    TOR_SKILLS.map((skill) => {
      const line = skillRoll(sheet, skill);
      return [skill, { dice: line.dice, tn: line.tn, favoured: line.favoured }];
    }),
  ) as TorCombatHero['skills'];
  const virtues = heroVirtueIds(build, advancement, state);
  return {
    id,
    name: build.name,
    culture: build.culture,
    strength: sheet.attributes.strength,
    strengthTn: sheet.tn.strength,
    heartTn: sheet.tn.heart,
    witsTn: sheet.tn.wits,
    parry: sheet.parry,
    shieldParry: sheet.shieldParry,
    shieldEnhanced: gearRewards(build, advancement, 'shield').length > 0,
    protection: sheet.protection,
    protectionBonus: 2 * closeFitting,
    proficiencies: { ...sheet.proficiencies },
    weapons: [...build.weapons],
    weaponRewards,
    dourHanded: virtues.filter((v) => v === 'dour-handed').length,
    virtues,
    virtueUses: state.virtueUses,
    brokenSpells: state.brokenSpells,
    highDestiny: virtues.includes('high-destiny') && !advancement.highDestiny,
    heart: sheet.attributes.heart,
    focus: state.fellowshipFocus,
    valour: state.valour,
    valourFavoured: sheet.favouredRolls.includes('valour'),
    wisdom: state.wisdom,
    wisdomFavoured: sheet.favouredRolls.includes('wisdom'),
    skills,
    vitals: {
      endurance: state.endurance,
      maxEndurance: sheet.maxEndurance,
      load: sheet.load,
      fatigue: state.fatigue,
      hope: state.hope,
      maxHope: sheet.maxHope,
      shadow: state.shadow,
      shadowScars: state.shadowScars,
      wounded: state.wounded,
      injuryDays: state.injuryDays,
    },
  };
}
