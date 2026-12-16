/**
 * Experiencia y Fase de Comunidad de The One Ring 2e: hitos de Strider Mode (p. 7), recuperación,
 * mejoras con puntos de Habilidad y de Aventura, y empresas (reglas básicas p. 118-123; Strider
 * Mode p. 20). Funciones puras: la API aplica lo que devuelven y guarda la traza en el registro.
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Outcome } from '../types.ts';
import {
  TOR_CULTURAL_VIRTUES,
  TOR_REWARD_TARGETS,
  isGeneralVirtue,
  type TorCalling,
  type TorCulture,
  type TorFeature,
  type TorProficiency,
  type TorSkill,
  type TorVirtue,
} from './data.ts';
import {
  gearRewards,
  heroVirtues,
  ownsGear,
  rewardTargetKind,
  type TorAdvancement,
  type TorHeroBuild,
  type TorHeroState,
  type TorPatron,
  type TorRewardChoice,
  type TorSheet,
  type TorVirtueChoice,
} from './hero.ts';

function fail(message: string, details: Record<string, unknown> = {}): never {
  throw new EngineError('RULE_VIOLATION', message, details);
}

export interface FromTo {
  from: number;
  to: number;
}

// ── Costes ─────────────────────────────────────────────────────────────────

/** Puntos que cuesta alcanzar cada nivel (1-6) de habilidad, competencia, VALOR o SABIDURÍA (p. 119). */
export const TOR_LEVEL_COST = [0, 4, 8, 12, 20, 26, 30] as const;
export const TOR_MAX_LEVEL = 6;

export function levelCost(level: number): number {
  const cost = Number.isInteger(level) && level >= 1 ? TOR_LEVEL_COST[level] : undefined;
  if (cost === undefined) return fail(`El nivel máximo es ${TOR_MAX_LEVEL}.`, { level });
  return cost;
}

// ── Hitos (Strider Mode p. 7) ──────────────────────────────────────────────

export const TOR_MILESTONES = [
  'accept-patron-mission',
  'achieve-personal-goal',
  'complete-patron-mission',
  'complete-meaningful-journey',
  'noteworthy-encounter',
  'reveal-location-or-discovery',
  'overcome-tricky-obstacle',
  'participate-in-council',
  'survive-dangerous-combat',
  'face-revelation-episode',
] as const;
export type TorMilestone = (typeof TOR_MILESTONES)[number];

export interface TorMilestoneData {
  skillPoints: number;
  adventurePoints: number;
  /** Solo lo gana el héroe que logra su objetivo (el resto, todos los presentes). */
  personal: boolean;
}

export const TOR_MILESTONE_DATA: Readonly<Record<TorMilestone, TorMilestoneData>> = {
  'accept-patron-mission': { skillPoints: 0, adventurePoints: 1, personal: false },
  'achieve-personal-goal': { skillPoints: 1, adventurePoints: 1, personal: true },
  'complete-patron-mission': { skillPoints: 1, adventurePoints: 1, personal: false },
  'complete-meaningful-journey': { skillPoints: 2, adventurePoints: 0, personal: false },
  'noteworthy-encounter': { skillPoints: 1, adventurePoints: 0, personal: false },
  'reveal-location-or-discovery': { skillPoints: 0, adventurePoints: 1, personal: false },
  'overcome-tricky-obstacle': { skillPoints: 1, adventurePoints: 0, personal: false },
  'participate-in-council': { skillPoints: 1, adventurePoints: 0, personal: false },
  'survive-dangerous-combat': { skillPoints: 0, adventurePoints: 1, personal: false },
  'face-revelation-episode': { skillPoints: 0, adventurePoints: 1, personal: false },
};

export const TOR_MAX_POINTS = 1000;

export interface TorPointsHero {
  id: string;
  name: string;
  skillPoints: number;
  adventurePoints: number;
}

export interface TorMilestoneValue {
  milestone: TorMilestone;
  skillPoints: number;
  adventurePoints: number;
  heroes: {
    heroId: string;
    heroName: string;
    skillPoints: FromTo;
    adventurePoints: FromTo;
  }[];
}

/** Un hito paga a cada héroe presente; «objetivo personal», solo a uno (propuesta de Compañía §1). */
export function awardMilestone(
  milestone: TorMilestone,
  heroes: readonly TorPointsHero[],
): Outcome<TorMilestoneValue> {
  const data = TOR_MILESTONE_DATA[milestone];
  if (heroes.length === 0) fail('Elige al menos un héroe para el hito.');
  if (data.personal && heroes.length !== 1) {
    fail('Un objetivo personal lo logra un solo héroe.');
  }
  const r = new Resolver(NO_DICE);
  r.step('TOR.MILESTONE', {
    milestone,
    skillPoints: data.skillPoints,
    adventurePoints: data.adventurePoints,
    heroes: heroes.length,
  });
  const cap = (n: number) => Math.min(TOR_MAX_POINTS, n);
  return r.done({
    milestone,
    skillPoints: data.skillPoints,
    adventurePoints: data.adventurePoints,
    heroes: heroes.map((h) => ({
      heroId: h.id,
      heroName: h.name,
      skillPoints: { from: h.skillPoints, to: cap(h.skillPoints + data.skillPoints) },
      adventurePoints: {
        from: h.adventurePoints,
        to: cap(h.adventurePoints + data.adventurePoints),
      },
    })),
  });
}

// ── Empezar la Fase de Comunidad (p. 118-120) ──────────────────────────────

/** Una Fase de Comunidad dura de una semana a una estación; la de Yule, el invierno entero. */
export const TOR_FELLOWSHIP_MIN_DAYS = 7;
export const TOR_FELLOWSHIP_MAX_DAYS = 120;
export const TOR_YULE_DAYS = 90;

export interface TorRestHero {
  id: string;
  name: string;
  culture: TorCulture;
  strength: number;
  heart: number;
  wits: number;
  virtues: readonly TorVirtue[];
  endurance: number;
  maxEndurance: number;
  hope: number;
  maxHope: number;
  fatigue: number;
  wounded: boolean;
  injuryDays: number | null;
  skillPoints: number;
  age: number | null;
}

export interface TorRestLine {
  heroId: string;
  heroName: string;
  hope: FromTo;
  endurance: FromTo;
  fatigue: FromTo;
  /** Sigue herido al acabar el descanso (la herida necesita más días). */
  wounded: boolean;
  injuryDays: number | null;
  /** Yule: puntos de Habilidad extra iguales a INGENIO. */
  skillPoints: FromTo;
  /** Yule: un año más (si se conoce la edad). */
  age: FromTo | null;
}

export interface TorFellowshipStartValue {
  yule: boolean;
  days: number;
  heroes: TorRestLine[];
}

/**
 * Descanso de la Fase de Comunidad: Esperanza (CORAZÓN, o toda en Yule; los Montaraces, como mucho
 * la mitad de CORAZÓN), Aguante y Fatiga (un Descanso Prolongado al día en un refugio seguro) y
 * heridas que sanan si bastan los días. En Yule, +INGENIO puntos de Habilidad y un año más.
 */
export function startFellowshipPhase(input: {
  yule: boolean;
  days: number;
  heroes: readonly TorRestHero[];
}): Outcome<TorFellowshipStartValue> {
  const days = input.yule
    ? TOR_YULE_DAYS
    : Math.max(TOR_FELLOWSHIP_MIN_DAYS, Math.min(TOR_FELLOWSHIP_MAX_DAYS, Math.trunc(input.days)));
  const r = new Resolver(NO_DICE);
  r.step('TOR.FELLOWSHIP', { yule: input.yule, days });
  const heroes = input.heroes.map((h): TorRestLine => {
    let gain = input.yule ? h.maxHope - h.hope : h.heart;
    const ranger = h.culture === 'rangers-of-the-north';
    if (ranger) gain = Math.min(gain, Math.ceil(h.heart / 2));
    // El arte de fumar: quien recupera Esperanza recupera 1 más.
    if (gain > 0 && h.virtues.includes('the-art-of-smoking')) gain += 1;
    const hope = Math.min(h.maxHope, h.hope + Math.max(0, gain));
    const heals = h.wounded && (h.injuryDays === null || h.injuryDays <= days);
    const wounded = h.wounded && !heals;
    const injuryDays = wounded && h.injuryDays !== null ? h.injuryDays - days : null;
    // Duro como raíces viejas: FUERZA doble al recuperar Aguante descansando.
    const strength = h.virtues.includes('tough-as-old-tree-roots') ? h.strength * 2 : h.strength;
    const endurance = wounded
      ? Math.min(h.maxEndurance, h.endurance + strength * days)
      : h.maxEndurance;
    const fatigue = Math.max(0, h.fatigue - days);
    const skillPoints = input.yule
      ? Math.min(TOR_MAX_POINTS, h.skillPoints + h.wits)
      : h.skillPoints;
    r.step('TOR.FELLOWSHIP.REST', {
      hero: h.name,
      hope: hope - h.hope,
      ranger,
      endurance,
      fatigue,
      wounded,
    });
    if (input.yule) r.step('TOR.FELLOWSHIP.YULE', { hero: h.name, wits: h.wits });
    return {
      heroId: h.id,
      heroName: h.name,
      hope: { from: h.hope, to: hope },
      endurance: { from: h.endurance, to: endurance },
      fatigue: { from: h.fatigue, to: fatigue },
      wounded,
      injuryDays,
      skillPoints: { from: h.skillPoints, to: skillPoints },
      age: input.yule && h.age !== null ? { from: h.age, to: h.age + 1 } : null,
    };
  });
  return r.done({ yule: input.yule, days, heroes });
}

// ── Recuperación espiritual (p. 119; Strider Mode p. 20) ───────────────────

export interface TorShadowValue {
  amount: number;
  heroes: { heroId: string; heroName: string; removed: number; shadow: FromTo }[];
}

/**
 * La mesa decide cuánto estorbó a la Sombra la aventura (1, 2 o 3) y cada héroe quita esos puntos
 * de Sombra (no las cicatrices). Los Elfos de Lindon, como mucho 1 (La larga derrota).
 */
export function spiritualRecovery(
  amount: number,
  heroes: readonly { id: string; name: string; culture: TorCulture; shadow: number }[],
): Outcome<TorShadowValue> {
  if (!Number.isInteger(amount) || amount < 0 || amount > 3) {
    fail('La Sombra que se quita va de 0 a 3 puntos.', { amount });
  }
  const r = new Resolver(NO_DICE);
  return r.done({
    amount,
    heroes: heroes.map((h) => {
      const elf = h.culture === 'elves-of-lindon';
      const removed = Math.min(h.shadow, elf ? Math.min(1, amount) : amount);
      r.step('TOR.FELLOWSHIP.SHADOW', { hero: h.name, removed, amount, elf: elf && amount > 1 });
      return {
        heroId: h.id,
        heroName: h.name,
        removed,
        shadow: { from: h.shadow, to: h.shadow - removed },
      };
    }),
  });
}

// ── Mejoras (p. 119) ───────────────────────────────────────────────────────

/** Lo que ya subió un héroe en esta Fase: +1 por habilidad y competencia; VALOR o SABIDURÍA. */
export interface TorPhaseRaised {
  skills: readonly TorSkill[];
  proficiencies: readonly TorProficiency[];
  trait: 'valour' | 'wisdom' | null;
}

export const NOTHING_RAISED: TorPhaseRaised = { skills: [], proficiencies: [], trait: null };

export interface TorUpgradeRequest {
  skills?: readonly TorSkill[] | undefined;
  proficiencies?: readonly TorProficiency[] | undefined;
  /** Subir VALOR y la Recompensa que trae. */
  valour?: TorRewardChoice | null | undefined;
  /** Subir SABIDURÍA y la Virtud que trae. */
  wisdom?: TorVirtueChoice | null | undefined;
}

export interface TorAdvanceValue {
  heroId: string;
  heroName: string;
  skills: { skill: TorSkill; from: number; to: number; cost: number }[];
  proficiencies: { proficiency: TorProficiency; from: number; to: number; cost: number }[];
  valour: (FromTo & { cost: number; reward: TorRewardChoice }) | null;
  wisdom: (FromTo & { cost: number; virtue: TorVirtueChoice }) | null;
  skillPoints: FromTo;
  adventurePoints: FromTo;
}

export interface TorAdvanceHero {
  id: string;
  build: TorHeroBuild;
  sheet: TorSheet;
  state: TorHeroState;
  advancement: TorAdvancement;
  raised: TorPhaseRaised;
}

export interface TorAdvanceResult {
  value: TorAdvanceValue;
  state: TorHeroState;
  advancement: TorAdvancement;
  raised: TorPhaseRaised;
}

/** Por qué no se puede elegir una Recompensa sobre una pieza (o `null`). */
export function rewardProblem(
  build: TorHeroBuild,
  advancement: TorAdvancement,
  choice: TorRewardChoice,
): 'rewardTargetKind' | 'rewardTargetNotOwned' | 'rewardRepeated' | null {
  if (!TOR_REWARD_TARGETS[choice.reward].includes(rewardTargetKind(choice.target))) {
    return 'rewardTargetKind';
  }
  if (!ownsGear(build, choice.target)) return 'rewardTargetNotOwned';
  if (gearRewards(build, advancement, choice.target).includes(choice.reward)) {
    return 'rewardRepeated';
  }
  return null;
}

/** Por qué no se puede elegir una Virtud al llegar a `wisdom` (o `null`). */
export function virtueProblem(
  build: TorHeroBuild,
  sheet: TorSheet,
  advancement: TorAdvancement,
  choice: TorVirtueChoice,
  wisdom: number,
):
  | 'virtueOtherCulture'
  | 'virtueTooEarly'
  | 'virtueRepeated'
  | 'prowessRequired'
  | 'masteryCount'
  | 'masteryAlreadyFavoured'
  | null {
  if (!isGeneralVirtue(choice.virtue)) {
    const own: readonly string[] = TOR_CULTURAL_VIRTUES[build.culture];
    if (!own.includes(choice.virtue)) return 'virtueOtherCulture';
    if (wisdom < 2) return 'virtueTooEarly';
    if (heroVirtues(build, advancement).some((v) => v.virtue === choice.virtue)) {
      return 'virtueRepeated';
    }
    return null;
  }
  if (choice.virtue === 'prowess' && !choice.prowess) return 'prowessRequired';
  if (choice.virtue === 'mastery') {
    const skills = new Set(choice.mastery ?? []);
    if (skills.size !== 2) return 'masteryCount';
    for (const s of skills) if (sheet.skills[s].favoured) return 'masteryAlreadyFavoured';
  }
  return null;
}

const VIRTUE_MESSAGES: Record<NonNullable<ReturnType<typeof virtueProblem>>, string> = {
  virtueOtherCulture: 'Esa Virtud cultural es de otra cultura.',
  virtueTooEarly: 'Las Virtudes culturales se eligen a partir de SABIDURÍA 2.',
  virtueRepeated: 'Esa Virtud cultural ya la tiene.',
  prowessRequired: 'Destreza: elige el atributo cuyo NO baja.',
  masteryCount: 'Maestría: elige dos habilidades.',
  masteryAlreadyFavoured: 'Maestría: elige habilidades que aún no sean Favorecidas.',
};

const REWARD_MESSAGES: Record<NonNullable<ReturnType<typeof rewardProblem>>, string> = {
  rewardTargetKind: 'Esa Recompensa no se aplica a esa pieza de equipo.',
  rewardTargetNotOwned: 'El héroe no lleva esa pieza de equipo.',
  rewardRepeated: 'Esa pieza ya tiene esa Recompensa (cada una se aplica una sola vez).',
};

/**
 * Compra mejoras: habilidades con puntos de Habilidad; competencias, VALOR y SABIDURÍA con puntos de
 * Aventura. Como mucho +1 por habilidad y por competencia en cada Fase, y VALOR o SABIDURÍA (no los
 * dos). Subir VALOR trae una Recompensa y subir SABIDURÍA una Virtud.
 */
export function advanceHero(
  hero: TorAdvanceHero,
  request: TorUpgradeRequest,
): Outcome<TorAdvanceResult> {
  const { build, sheet, state, advancement, raised } = hero;
  const skills = request.skills ?? [];
  const proficiencies = request.proficiencies ?? [];
  const valour = request.valour ?? null;
  const wisdom = request.wisdom ?? null;
  if (skills.length + proficiencies.length === 0 && !valour && !wisdom) {
    fail('Elige al menos una mejora.');
  }
  if (
    new Set(skills).size !== skills.length ||
    new Set(proficiencies).size !== proficiencies.length
  ) {
    fail('Cada habilidad o competencia sube un solo rango por Fase de Comunidad.');
  }
  if (valour && wisdom) fail('En cada Fase de Comunidad se sube VALOR o SABIDURÍA, no los dos.');
  if ((valour || wisdom) && raised.trait) {
    fail('En esta Fase de Comunidad ya subió VALOR o SABIDURÍA.');
  }

  const r = new Resolver(NO_DICE);
  const name = build.name;
  const nextSkills = { ...advancement.skills };
  const nextProficiencies = { ...advancement.proficiencies };

  let skillCost = 0;
  const skillLines = skills.map((skill) => {
    if (raised.skills.includes(skill)) {
      fail('Esa habilidad ya subió un rango en esta Fase de Comunidad.', { skill });
    }
    const from = sheet.skills[skill].rank;
    const to = from + 1;
    if (to > TOR_MAX_LEVEL)
      fail(`Las habilidades llegan como mucho a ${TOR_MAX_LEVEL}.`, { skill });
    const cost = levelCost(to);
    skillCost += cost;
    nextSkills[skill] = (nextSkills[skill] ?? 0) + 1;
    r.step('TOR.ADVANCE', { hero: name, what: skill, kind: 'skill', from, to, cost });
    return { skill, from, to, cost };
  });

  let adventureCost = 0;
  const proficiencyLines = proficiencies.map((proficiency) => {
    if (raised.proficiencies.includes(proficiency)) {
      fail('Esa competencia ya subió un rango en esta Fase de Comunidad.', { proficiency });
    }
    const from = sheet.proficiencies[proficiency];
    const to = from + 1;
    if (to > TOR_MAX_LEVEL) {
      fail(`Las competencias llegan como mucho a ${TOR_MAX_LEVEL}.`, { proficiency });
    }
    const cost = levelCost(to);
    adventureCost += cost;
    nextProficiencies[proficiency] = (nextProficiencies[proficiency] ?? 0) + 1;
    r.step('TOR.ADVANCE', { hero: name, what: proficiency, kind: 'proficiency', from, to, cost });
    return { proficiency, from, to, cost };
  });

  let valourLine: TorAdvanceValue['valour'] = null;
  if (valour) {
    const from = state.valour;
    const to = from + 1;
    if (to > TOR_MAX_LEVEL) fail(`VALOR llega como mucho a ${TOR_MAX_LEVEL}.`);
    const problem = rewardProblem(build, advancement, valour);
    if (problem) fail(REWARD_MESSAGES[problem], { reward: valour.reward, target: valour.target });
    const cost = levelCost(to);
    adventureCost += cost;
    valourLine = { from, to, cost, reward: { reward: valour.reward, target: valour.target } };
    r.step('TOR.ADVANCE', { hero: name, what: 'valour', kind: 'valour', from, to, cost });
  }

  let wisdomLine: TorAdvanceValue['wisdom'] = null;
  if (wisdom) {
    const from = state.wisdom;
    const to = from + 1;
    if (to > TOR_MAX_LEVEL) fail(`SABIDURÍA llega como mucho a ${TOR_MAX_LEVEL}.`);
    const problem = virtueProblem(build, sheet, advancement, wisdom, to);
    if (problem) fail(VIRTUE_MESSAGES[problem], { virtue: wisdom.virtue });
    const cost = levelCost(to);
    adventureCost += cost;
    const virtue: TorVirtueChoice = {
      virtue: wisdom.virtue,
      ...(wisdom.virtue === 'prowess' ? { prowess: wisdom.prowess ?? null } : {}),
      ...(wisdom.virtue === 'mastery' ? { mastery: [...(wisdom.mastery ?? [])] } : {}),
    };
    wisdomLine = { from, to, cost, virtue };
    r.step('TOR.ADVANCE', { hero: name, what: 'wisdom', kind: 'wisdom', from, to, cost });
  }

  if (skillCost > state.skillPoints) {
    fail(`Hacen falta ${skillCost} puntos de Habilidad y ${name} tiene ${state.skillPoints}.`);
  }
  if (adventureCost > state.adventurePoints) {
    fail(
      `Hacen falta ${adventureCost} puntos de Aventura y ${name} tiene ${state.adventurePoints}.`,
    );
  }

  const nextState: TorHeroState = {
    ...state,
    skillPoints: state.skillPoints - skillCost,
    adventurePoints: state.adventurePoints - adventureCost,
    valour: valourLine ? valourLine.to : state.valour,
    wisdom: wisdomLine ? wisdomLine.to : state.wisdom,
  };
  const nextAdvancement: TorAdvancement = {
    ...advancement,
    skills: nextSkills,
    proficiencies: nextProficiencies,
    rewards: valourLine ? [...advancement.rewards, valourLine.reward] : advancement.rewards,
    virtues: wisdomLine ? [...advancement.virtues, wisdomLine.virtue] : advancement.virtues,
  };
  return r.done({
    value: {
      heroId: hero.id,
      heroName: name,
      skills: skillLines,
      proficiencies: proficiencyLines,
      valour: valourLine,
      wisdom: wisdomLine,
      skillPoints: { from: state.skillPoints, to: nextState.skillPoints },
      adventurePoints: { from: state.adventurePoints, to: nextState.adventurePoints },
    },
    state: nextState,
    advancement: nextAdvancement,
    raised: {
      skills: [...raised.skills, ...skills],
      proficiencies: [...raised.proficiencies, ...proficiencies],
      trait: valourLine ? 'valour' : wisdomLine ? 'wisdom' : raised.trait,
    },
  });
}

// ── Empresas (p. 121-123) ──────────────────────────────────────────────────

export const TOR_UNDERTAKINGS = [
  'gather-rumours',
  'heal-scars',
  'meet-patron',
  'ponder-maps',
  'raise-heir',
  'recount-story',
  'strengthen-fellowship',
  'study-magical-items',
  'write-a-song',
] as const;
export type TorUndertaking = (typeof TOR_UNDERTAKINGS)[number];

export interface TorUndertakingData {
  /** Vocación que permite elegirla como empresa gratuita. */
  free: TorCalling | null;
  /** Solo en Yule (y la pueden repetir varios héroes). */
  yule: boolean;
  /** Cambia la hoja de un héroe: hay que decir quién la hace. */
  hero: boolean;
}

export const TOR_UNDERTAKING_DATA: Readonly<Record<TorUndertaking, TorUndertakingData>> = {
  'gather-rumours': { free: 'warden', yule: false, hero: false },
  'heal-scars': { free: null, yule: true, hero: true },
  'meet-patron': { free: 'messenger', yule: false, hero: false },
  'ponder-maps': { free: 'scholar', yule: false, hero: false },
  'raise-heir': { free: null, yule: true, hero: true },
  'recount-story': { free: null, yule: true, hero: true },
  'strengthen-fellowship': { free: 'captain', yule: false, hero: false },
  'study-magical-items': { free: 'treasure-hunter', yule: false, hero: false },
  'write-a-song': { free: 'champion', yule: false, hero: false },
};

/** Canciones de la Compañía: Balada (consejos), Canción de victoria (combate) y de camino (viajes). */
export const TOR_SONG_KINDS = ['lay', 'victory', 'walking'] as const;
export type TorSongKind = (typeof TOR_SONG_KINDS)[number];

export const TOR_HEAL_SCARS_COST = 5;
/** Criar un heredero: hasta 5 de Tesoro y otros tantos puntos de Aventura por empresa. */
export const TOR_HEIR_STEP = 5;
/** Con 10 puntos de reserva el heredero está listo; la reserva llega como mucho a 20. */
export const TOR_HEIR_READY = 10;
export const TOR_HEIR_MAX = 20;
/** Reliquias que hereda según la reserva: 1 desde 15, 2 con 20. */
export const heirloomsFor = (reserve: number): number =>
  reserve >= 20 ? 2 : reserve >= 15 ? 1 : 0;

export interface TorUndertakingPick {
  undertaking: TorUndertaking;
  heroId: string | null;
  free: boolean;
}

export type TorUndertakingProblem =
  | 'yuleOnly'
  | 'freeNotAvailable'
  | 'freeUsed'
  | 'regularUsed'
  | 'heroRequired'
  | 'heroUsed'
  | 'alreadyChosen';

/**
 * Por qué no se puede elegir una empresa (o `null`). En una Fase normal la Compañía elige una; en
 * Yule, una cada héroe. Además, una gratuita si en la Compañía hay alguien de su vocación. Todas
 * distintas, salvo las de Yule.
 */
export function undertakingProblem(
  context: {
    yule: boolean;
    picks: readonly TorUndertakingPick[];
    callings: readonly TorCalling[];
  },
  pick: TorUndertakingPick,
): TorUndertakingProblem | null {
  const data = TOR_UNDERTAKING_DATA[pick.undertaking];
  if (data.yule && !context.yule) return 'yuleOnly';
  if (pick.free) {
    if (!data.free || !context.callings.includes(data.free)) return 'freeNotAvailable';
    if (context.picks.some((p) => p.free)) return 'freeUsed';
  } else if (context.yule) {
    if (!pick.heroId) return 'heroRequired';
    if (context.picks.some((p) => !p.free && p.heroId === pick.heroId)) return 'heroUsed';
  } else if (context.picks.some((p) => !p.free)) {
    return 'regularUsed';
  }
  if (data.hero && !pick.heroId) return 'heroRequired';
  if (!data.yule && context.picks.some((p) => p.undertaking === pick.undertaking)) {
    return 'alreadyChosen';
  }
  return null;
}

const UNDERTAKING_MESSAGES: Record<TorUndertakingProblem, string> = {
  yuleOnly: 'Esa empresa solo se puede elegir en Yule.',
  freeNotAvailable: 'Esa empresa solo es gratuita si en la Compañía hay alguien de su vocación.',
  freeUsed: 'La empresa gratuita de esta Fase ya está elegida.',
  regularUsed:
    'En una Fase de Comunidad normal la Compañía elige una sola empresa (más la gratuita).',
  heroRequired: 'Di qué héroe hace esta empresa.',
  heroUsed: 'En Yule cada héroe elige una sola empresa (más la gratuita de la Compañía).',
  alreadyChosen: 'Esa empresa ya se eligió en esta Fase: tienen que ser distintas.',
};

export interface TorUndertakingParams {
  patron?: TorPatron | undefined;
  /** Criar un heredero: su nombre la primera vez y cuánto Tesoro (y puntos de Aventura) se invierte. */
  heirName?: string | undefined;
  amount?: number | undefined;
  /** Contar una historia: rasgo que se cambia y el nuevo. */
  featureFrom?: TorFeature | undefined;
  featureTo?: TorFeature | undefined;
  /** Escribir una canción. */
  songKind?: TorSongKind | undefined;
  songTitle?: string | undefined;
}

export interface TorUndertakingValue {
  undertaking: TorUndertaking;
  free: boolean;
  heroId: string | null;
  heroName: string | null;
  patron: TorPatron | null;
  heir: { name: string; amount: number; reserve: FromTo } | null;
  feature: { from: TorFeature; to: TorFeature } | null;
  song: { kind: TorSongKind; title: string } | null;
  shadowScars: FromTo | null;
  adventurePoints: FromTo | null;
  treasure: FromTo | null;
}

export interface TorUndertakingHero {
  id: string;
  build: TorHeroBuild;
  sheet: TorSheet;
  state: TorHeroState;
  advancement: TorAdvancement;
}

export interface TorUndertakingResult {
  value: TorUndertakingValue;
  /** Héroe cambiado (curar cicatrices, heredero, historia). */
  state: TorHeroState | null;
  advancement: TorAdvancement | null;
}

/**
 * Hace una empresa: comprueba que se pueda elegir y aplica lo que cambia en la hoja del héroe. Lo
 * que cambia en la Compañía (Mecenas, canción, Comunidad, mapas) lo guarda la API con el valor.
 */
export function undertake(
  context: {
    yule: boolean;
    picks: readonly TorUndertakingPick[];
    callings: readonly TorCalling[];
  },
  pick: TorUndertakingPick,
  hero: TorUndertakingHero | null,
  params: TorUndertakingParams,
): Outcome<TorUndertakingResult> {
  const problem = undertakingProblem(context, pick);
  if (problem) fail(UNDERTAKING_MESSAGES[problem], { undertaking: pick.undertaking });
  const r = new Resolver(NO_DICE);
  const value: TorUndertakingValue = {
    undertaking: pick.undertaking,
    free: pick.free,
    heroId: hero?.id ?? null,
    heroName: hero?.build.name ?? null,
    patron: null,
    heir: null,
    feature: null,
    song: null,
    shadowScars: null,
    adventurePoints: null,
    treasure: null,
  };
  let state: TorHeroState | null = null;
  let advancement: TorAdvancement | null = null;
  const needHero = (): TorUndertakingHero =>
    hero ?? fail(UNDERTAKING_MESSAGES.heroRequired, { undertaking: pick.undertaking });

  switch (pick.undertaking) {
    case 'heal-scars': {
      const h = needHero();
      if (h.state.shadowScars < 1) fail(`${h.build.name} no tiene cicatrices de Sombra.`);
      if (h.state.adventurePoints < TOR_HEAL_SCARS_COST) {
        fail(`Curar una cicatriz cuesta ${TOR_HEAL_SCARS_COST} puntos de Aventura.`);
      }
      state = {
        ...h.state,
        shadowScars: h.state.shadowScars - 1,
        adventurePoints: h.state.adventurePoints - TOR_HEAL_SCARS_COST,
      };
      value.shadowScars = { from: h.state.shadowScars, to: state.shadowScars };
      value.adventurePoints = { from: h.state.adventurePoints, to: state.adventurePoints };
      break;
    }
    case 'raise-heir': {
      const h = needHero();
      const amount = params.amount ?? TOR_HEIR_STEP;
      if (!Number.isInteger(amount) || amount < 1 || amount > TOR_HEIR_STEP) {
        fail(`Se invierten de 1 a ${TOR_HEIR_STEP} puntos.`);
      }
      const current = h.advancement.heir;
      const name = params.heirName?.trim() || current?.name || '';
      if (!name) fail('La primera vez hay que darle un nombre al heredero.');
      const reserve = current?.reserve ?? 0;
      if (reserve >= TOR_HEIR_MAX) fail(`La reserva del heredero ya está en ${TOR_HEIR_MAX}.`);
      const spend = Math.min(amount, TOR_HEIR_MAX - reserve);
      if (h.state.treasure < spend) fail(`${h.build.name} no tiene ${spend} de Tesoro.`);
      if (h.state.adventurePoints < spend) {
        fail(`${h.build.name} no tiene ${spend} puntos de Aventura.`);
      }
      state = {
        ...h.state,
        treasure: h.state.treasure - spend,
        adventurePoints: h.state.adventurePoints - spend,
      };
      advancement = { ...h.advancement, heir: { name, reserve: reserve + spend } };
      value.heir = { name, amount: spend, reserve: { from: reserve, to: reserve + spend } };
      value.treasure = { from: h.state.treasure, to: state.treasure };
      value.adventurePoints = { from: h.state.adventurePoints, to: state.adventurePoints };
      break;
    }
    case 'recount-story': {
      const h = needHero();
      const { featureFrom: from, featureTo: to } = params;
      if (!from || !to) fail('Elige el rasgo que cambia y el nuevo.');
      if (!h.sheet.features.includes(from)) fail('El héroe no tiene ese rasgo.');
      if (h.sheet.features.includes(to)) fail('El héroe ya tiene el rasgo nuevo.');
      advancement = {
        ...h.advancement,
        featureSwaps: [...h.advancement.featureSwaps, { from, to }],
      };
      value.feature = { from, to };
      break;
    }
    case 'meet-patron':
      if (!params.patron) fail('Elige a qué Mecenas visita la Compañía.');
      value.patron = params.patron;
      break;
    case 'write-a-song': {
      const title = params.songTitle?.trim() ?? '';
      if (!params.songKind || !title) fail('Elige el tipo de canción y ponle un título.');
      value.song = { kind: params.songKind, title };
      break;
    }
    default:
      break;
  }
  r.step('TOR.UNDERTAKING', {
    undertaking: pick.undertaking,
    hero: value.heroName,
    free: pick.free,
  });
  return r.done({ value, state, advancement });
}

/** Fin de la Fase de Comunidad: vuelve la aventura y el Ojo, a su valor inicial (Strider Mode p. 13). */
export function endFellowshipPhase(startingEye: number): Outcome<{ eyeAfter: number }> {
  const r = new Resolver(NO_DICE);
  r.step('TOR.FELLOWSHIP.END', { eye: startingEye });
  return r.done({ eyeAfter: startingEye });
}

/** Virtudes que tiene el héroe (las ids), para efectos que dependen de ellas. */
export const virtueIds = (build: TorHeroBuild, advancement: TorAdvancement): TorVirtue[] =>
  heroVirtues(build, advancement).map((v) => v.virtue);
