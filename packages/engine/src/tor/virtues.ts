/**
 * Virtudes culturales en juego (reglas básicas p. 81-89). Las que siempre valen se aplican solas a la
 * tirada (`passiveVirtues`); las que se gastan o se deciden en el momento las elige el jugador, una
 * por tirada (`spendRollVirtue`). Las que solo suben un número ya están en la hoja (`computeTorSheet`)
 * y las del combate que no son de una tirada, en `combat.ts`.
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Outcome } from '../types.ts';
import {
  TOR_SKILL_ATTRIBUTE,
  TOR_VIRTUES,
  type TorArmour,
  type TorShield,
  type TorSkill,
  type TorVirtue,
} from './data.ts';
import { heroVirtues, type TorAdvancement, type TorHeroBuild, type TorHeroState } from './hero.ts';

/** Las Virtudes del héroe (ids): la de creación, las ganadas y las apuntadas a mano en su hoja. */
export function heroVirtueIds(
  build: TorHeroBuild,
  advancement: TorAdvancement,
  state?: Pick<TorHeroState, 'extraVirtues'>,
): TorVirtue[] {
  const extra = new Set(state?.extraVirtues ?? []);
  return [
    ...heroVirtues(build, advancement).map((v) => v.virtue),
    ...TOR_VIRTUES.filter((v) => extra.has(v)),
  ];
}

// ── Las que se aplican solas a una tirada ──────────────────────────────────

export interface TorPassiveRoll {
  kind: 'skill' | 'combat' | 'valour' | 'wisdom' | 'protection' | 'shadow';
  /** `shadow`: de dónde viene la Sombra. */
  shadowSource?: 'dread' | 'greed' | 'sorcery' | undefined;
  /** La causa un espíritu o un fantasma. */
  spirit?: boolean | undefined;
  /** Es de noche o están bajo tierra. */
  dark?: boolean | undefined;
  weary: boolean;
  miserable: boolean;
  wounded: boolean;
}

export interface TorVirtueHelp {
  dice: number;
  favoured: boolean;
  /** Las que dieron dados o hicieron Favorecida la tirada. */
  virtues: TorVirtue[];
  /** La que deja Inspirado al héroe (solo cuenta si gasta Esperanza). */
  inspiredBy: TorVirtue | null;
}

export function passiveVirtues(virtues: readonly TorVirtue[], roll: TorPassiveRoll): TorVirtueHelp {
  const has = (v: TorVirtue) => virtues.includes(v);
  const help: TorVirtueHelp = { dice: 0, favoured: false, virtues: [], inspiredBy: null };
  if (roll.kind === 'shadow' && roll.shadowSource === 'sorcery' && has('untameable-spirit')) {
    help.dice += 1;
    help.virtues.push('untameable-spirit');
  }
  if (roll.kind === 'shadow' && (roll.shadowSource ?? 'dread') === 'dread') {
    if (has('strength-of-will')) {
      help.dice += 1;
      help.virtues.push('strength-of-will');
    }
    if (has('against-the-unseen')) {
      help.favoured = true;
      if (roll.spirit) help.dice += 1;
      help.virtues.push('against-the-unseen');
    }
  }
  if (roll.kind === 'protection' && !roll.miserable && has('stone-hard')) {
    help.favoured = true;
    help.virtues.push('stone-hard');
  }
  if (has('brave-at-a-pinch') && (roll.weary || roll.miserable || roll.wounded)) {
    help.inspiredBy = 'brave-at-a-pinch';
  } else if (has('dark-for-dark-business') && roll.dark) {
    help.inspiredBy = 'dark-for-dark-business';
  }
  return help;
}

// ── Las que elige el jugador en una tirada ─────────────────────────────────

export const TOR_ROLL_VIRTUES = [
  'desperate-courage',
  'elbereth-gilthoniel',
  'the-language-of-birds',
  'broken-spells',
  'ways-of-the-wild',
  'baruk-khazad',
  'dwarf-friend',
  'strange-as-news-from-bree',
] as const satisfies readonly TorVirtue[];
export type TorRollVirtue = (typeof TOR_ROLL_VIRTUES)[number];

export const isRollVirtue = (virtue: string): virtue is TorRollVirtue =>
  (TOR_ROLL_VIRTUES as readonly string[]).includes(virtue);

/** Escenas en las que «El lenguaje de las aves» se usa una vez cada una. */
export type TorVirtueScene = 'combat' | 'council' | 'journey';

/** Lo que el héroe tiene y ha gastado de sus Virtudes. */
export interface TorVirtueHero {
  virtues: readonly TorVirtue[];
  wisdom: number;
  /** Usos gastados, por clave (ver `virtueUseKey`). */
  uses: Readonly<Record<string, number>>;
  /** «Hechizos rotos»: las habilidades marcadas, una por atributo. */
  brokenSpells: readonly TorSkill[];
}

/** La tirada en la que se quiere usar. */
export interface TorVirtueMoment {
  /** Ataque en un combate, o tirada de habilidad, VALOR, SABIDURÍA… */
  attack: boolean;
  skill: TorSkill | null;
  scene: TorVirtueScene | null;
  phase: 'adventuring' | 'fellowship';
  /** Combate: postura del héroe y ronda en curso. */
  forward?: boolean | undefined;
  round?: number | undefined;
  /** Combate bajo tierra o en un sitio cerrado (no es al aire libre). */
  cramped?: boolean | undefined;
  /** Consejo, en la etapa de Interacción. */
  interaction?: boolean | undefined;
}

export type TorVirtueProblem =
  'missing' | 'used' | 'noScene' | 'indoors' | 'skill' | 'marked' | 'attack' | 'council' | 'phase';

/** Clave con la que se cuentan los usos: los pájaros, uno por combate, consejo y viaje. */
export const virtueUseKey = (virtue: TorVirtue, scene: TorVirtueScene | null): string =>
  virtue === 'the-language-of-birds' && scene ? `${virtue}@${scene}` : virtue;

const WILD_SKILLS: readonly TorSkill[] = ['explore', 'hunting', 'travel'];
const RUMOUR_SKILLS: readonly TorSkill[] = ['insight', 'riddle'];

/** Por qué no se puede usar esa Virtud en esta tirada, o `null` si se puede. */
export function rollVirtueProblem(
  hero: TorVirtueHero,
  virtue: TorRollVirtue,
  moment: TorVirtueMoment,
): TorVirtueProblem | null {
  if (!hero.virtues.includes(virtue)) return 'missing';
  const used = hero.uses[virtueUseKey(virtue, moment.scene)] ?? 0;
  const { skill } = moment;
  switch (virtue) {
    case 'desperate-courage':
      return null;
    case 'elbereth-gilthoniel':
      if (moment.phase !== 'adventuring') return 'phase';
      return used >= hero.wisdom ? 'used' : null;
    case 'the-language-of-birds':
      if (moment.scene === null) return 'noScene';
      if (moment.cramped) return 'indoors';
      return used >= 1 ? 'used' : null;
    case 'broken-spells': {
      if (skill === null) return 'skill';
      if (hero.brokenSpells.includes(skill)) return null;
      // La primera vez con cada atributo, la habilidad queda marcada.
      const taken = hero.brokenSpells.some(
        (s) => TOR_SKILL_ATTRIBUTE[s] === TOR_SKILL_ATTRIBUTE[skill],
      );
      return taken ? 'marked' : null;
    }
    case 'ways-of-the-wild':
      return skill !== null && WILD_SKILLS.includes(skill) ? null : 'skill';
    case 'baruk-khazad':
      if (!moment.attack || !moment.forward) return 'attack';
      // El grito vale para el ataque y la intimidación de la misma ronda.
      return used > 0 && used !== moment.round ? 'used' : null;
    case 'dwarf-friend':
      return moment.interaction ? null : 'council';
    case 'strange-as-news-from-bree':
      if (moment.phase !== 'fellowship') return 'phase';
      if (skill === null || !RUMOUR_SKILLS.includes(skill)) return 'skill';
      return used >= 1 ? 'used' : null;
  }
}

/** Las Virtudes que el héroe puede elegir en esta tirada. */
export const usableRollVirtues = (hero: TorVirtueHero, moment: TorVirtueMoment): TorRollVirtue[] =>
  TOR_ROLL_VIRTUES.filter((v) => rollVirtueProblem(hero, v, moment) === null);

export interface TorVirtueEffect {
  /** Inspirado: la Esperanza da (2d). */
  inspired: boolean;
  /** Gasta 1 de Esperanza y la tirada es un éxito mágico. */
  magical: boolean;
  favoured: boolean;
  /** La audiencia del consejo le es amistosa. */
  friendly: boolean;
  /** Con éxito, la mesa recibe un rumor. */
  rumour: boolean;
  /** Sombra que gana al usarla. */
  shadow: number;
}

const EFFECTS: Readonly<Record<TorRollVirtue, Partial<TorVirtueEffect>>> = {
  'desperate-courage': { inspired: true, shadow: 1 },
  'elbereth-gilthoniel': { inspired: true },
  'the-language-of-birds': { inspired: true },
  'broken-spells': { magical: true },
  'ways-of-the-wild': { magical: true },
  'baruk-khazad': { favoured: true },
  'dwarf-friend': { friendly: true },
  'strange-as-news-from-bree': { rumour: true },
};

/** Las que solo sirven gastando Esperanza (Inspirado o éxito mágico). */
export const virtueNeedsHope = (virtue: TorRollVirtue): boolean =>
  EFFECTS[virtue].inspired === true || EFFECTS[virtue].magical === true;

export const rollVirtueEffect = (virtue: TorRollVirtue): TorVirtueEffect => ({
  inspired: false,
  magical: false,
  favoured: false,
  friendly: false,
  rumour: false,
  shadow: 0,
  ...EFFECTS[virtue],
});

const PROBLEM_MESSAGES: Readonly<Record<TorVirtueProblem, string>> = {
  missing: 'El héroe no tiene esa Virtud.',
  used: 'Esa Virtud ya se gastó: hay que esperar a que se recupere.',
  noScene: 'Esa Virtud se usa en un combate, un consejo o un viaje.',
  indoors: 'Esa Virtud solo sirve al aire libre.',
  skill: 'Esa Virtud no sirve para esta tirada.',
  marked: 'Ya hay otra habilidad marcada para ese atributo.',
  attack: 'Esa Virtud se usa en un ataque en postura Adelantada.',
  council: 'Esa Virtud se usa en la Interacción de un consejo.',
  phase: 'Esa Virtud no se puede usar en esta fase.',
};

export interface TorVirtueUse {
  effect: TorVirtueEffect;
  uses: Record<string, number>;
  brokenSpells: TorSkill[];
}

/** Gasta la Virtud elegida: su efecto en la tirada y cómo quedan los usos del héroe. */
export function spendRollVirtue(
  hero: TorVirtueHero,
  virtue: TorRollVirtue,
  moment: TorVirtueMoment,
): TorVirtueUse {
  const problem = rollVirtueProblem(hero, virtue, moment);
  if (problem) {
    throw new EngineError('RULE_VIOLATION', PROBLEM_MESSAGES[problem], { virtue, code: problem });
  }
  const uses = { ...hero.uses };
  const brokenSpells = [...hero.brokenSpells];
  const key = virtueUseKey(virtue, moment.scene);
  if (virtue === 'elbereth-gilthoniel') uses[key] = (uses[key] ?? 0) + 1;
  if (virtue === 'the-language-of-birds' || virtue === 'strange-as-news-from-bree') uses[key] = 1;
  if (virtue === 'baruk-khazad') uses[key] = Math.max(1, moment.round ?? 1);
  if (virtue === 'broken-spells' && moment.skill && !brokenSpells.includes(moment.skill)) {
    brokenSpells.push(moment.skill);
  }
  return { effect: rollVirtueEffect(virtue), uses, brokenSpells };
}

/** Cómo cuenta la Esperanza: nada, un dado o, si el héroe está Inspirado, dos. */
export const hopeUse = (spend: boolean, inspired: boolean): 'none' | 'hope' | 'inspired' =>
  spend ? (inspired ? 'inspired' : 'hope') : 'none';

/** Cómo se cuenta en la traza el efecto de una Virtud elegida. */
export const virtueEffectName = (effect: TorVirtueEffect): string =>
  effect.magical
    ? 'magical'
    : effect.shadow > 0
      ? 'shadowInspired'
      : effect.inspired
        ? 'inspired'
        : effect.friendly
          ? 'friendly'
          : effect.rumour
            ? 'rumour'
            : 'favoured';

/** Apunta las Virtudes que dieron dados o hicieron Favorecida la tirada, y si está Inspirado. */
export function noteVirtues(
  r: Resolver,
  help: TorVirtueHelp,
  hope: 'none' | 'hope' | 'inspired',
  used: TorVirtue[],
): 'none' | 'hope' | 'inspired' {
  for (const virtue of help.virtues) {
    used.push(virtue);
    r.step('TOR.VIRTUE', { virtue, effect: 'roll' });
  }
  if (hope !== 'hope' || help.inspiredBy === null) return hope;
  used.push(help.inspiredBy);
  r.step('TOR.VIRTUE', { virtue: help.inspiredBy, effect: 'inspired' });
  return 'inspired';
}

export interface TorRollVirtueInput {
  hero: TorVirtueHero;
  roll: TorPassiveRoll;
  /** La Virtud elegida y el momento en el que se usa. */
  chosen?: { virtue: TorRollVirtue; moment: TorVirtueMoment } | undefined;
  hope: 'none' | 'hope' | 'inspired';
}

export interface TorRollVirtueValue {
  dice: number;
  favoured: boolean;
  /** Cómo cuenta la Esperanza en la tirada; la elegida puede gastarla sola. */
  hope: 'none' | 'hope' | 'inspired';
  /** Esperanza que gasta el héroe (también en un éxito mágico). */
  hopeSpent: 0 | 1;
  effect: TorVirtueEffect | null;
  virtues: TorVirtue[];
  uses: Record<string, number>;
  brokenSpells: TorSkill[];
}

/** Todo lo que las Virtudes del héroe ponen en una tirada fuera del combate. */
export function rollVirtues(input: TorRollVirtueInput): Outcome<TorRollVirtueValue> {
  const r = new Resolver(NO_DICE);
  const { hero, chosen } = input;
  const virtues: TorVirtue[] = [];
  let { hope } = input;
  let effect: TorVirtueEffect | null = null;
  let uses: Record<string, number> = { ...hero.uses };
  let brokenSpells = [...hero.brokenSpells];
  if (chosen) {
    const use = spendRollVirtue(hero, chosen.virtue, chosen.moment);
    ({ effect, uses, brokenSpells } = use);
    virtues.push(chosen.virtue);
    r.step('TOR.VIRTUE', { virtue: chosen.virtue, effect: virtueEffectName(effect) });
    if (effect.inspired) hope = 'inspired';
  }
  if (effect?.magical) {
    // Un éxito mágico no tira los dados: la Esperanza se gasta en el hechizo.
    return r.done({
      dice: 0,
      favoured: false,
      hope: 'none',
      hopeSpent: 1,
      effect,
      virtues,
      uses,
      brokenSpells,
    });
  }
  const help = passiveVirtues(hero.virtues, input.roll);
  hope = noteVirtues(r, help, hope, virtues);
  return r.done({
    dice: help.dice,
    favoured: help.favoured || (effect?.favoured ?? false),
    hope,
    hopeSpent: hope === 'none' ? 0 : 1,
    effect,
    virtues,
    uses,
    brokenSpells,
  });
}

/** Claves que se recuperan al empezar un combate, un consejo, un viaje o una Fase de Comunidad. */
export function refreshVirtueUses(
  uses: Readonly<Record<string, number>>,
  moment: TorVirtueScene | 'fellowship',
): Record<string, number> {
  if (moment === 'fellowship') return {};
  const gone = new Set<string>([virtueUseKey('the-language-of-birds', moment)]);
  if (moment === 'combat') {
    gone.add('baruk-khazad');
    gone.add('royalty-revealed');
  }
  return Object.fromEntries(Object.entries(uses).filter(([key]) => !gone.has(key)));
}

// ── Viajes ─────────────────────────────────────────────────────────────────

export interface TorFatigueRelief {
  fatigue: number;
  virtue: TorVirtue | null;
}

/**
 * Fatiga que gana de verdad un héroe en un viaje. «Resistencia del montaraz»: ninguna, con armadura
 * de cuero o sin ella y sin escudo. «Cram»: 1 menos por cada suceso (no en la marcha forzada).
 */
export function journeyFatigue(
  hero: {
    virtues: readonly TorVirtue[];
    armour: TorArmour | null;
    shield: TorShield | null;
  },
  amount: number,
  source: 'event' | 'march' = 'event',
): TorFatigueRelief {
  if (amount <= 0) return { fatigue: 0, virtue: null };
  const light =
    hero.armour === null || hero.armour === 'leather-shirt' || hero.armour === 'leather-corslet';
  if (hero.virtues.includes('endurance-of-the-ranger') && light && hero.shield === null) {
    return { fatigue: 0, virtue: 'endurance-of-the-ranger' };
  }
  if (source === 'event' && hero.virtues.includes('cram')) {
    return { fatigue: amount - 1, virtue: 'cram' };
  }
  return { fatigue: amount, virtue: null };
}
