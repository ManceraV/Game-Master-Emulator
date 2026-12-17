/**
 * Descansos y daño fuera de combate (reglas básicas p. 71 y 133-134): lo que recupera cada héroe al
 * parar un rato o dormir, y lo que pierde por el frío, una caída, el fuego, la asfixia o el veneno.
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Rng } from '../rng.ts';
import type { Outcome } from '../types.ts';
import { saveByDestiny, type TorWound, woundSeverity } from './combat.ts';
import type { TorVirtue } from './data.ts';
import { featKey, type FeatMode, type FeatRoll, harmRank, rollFeat } from './dice.ts';

const fail = (message: string): never => {
  throw new EngineError('RULE_VIOLATION', message);
};

// ── Descansos (p. 71) ──────────────────────────────────────────────────────

/** Corto: una hora a mediodía. Prolongado: dormir una noche. */
export const TOR_RESTS = ['short', 'prolonged'] as const;
export type TorRest = (typeof TOR_RESTS)[number];

export interface TorRestingHero {
  id: string;
  name: string;
  strength: number;
  wisdom: number;
  virtues: readonly TorVirtue[];
  endurance: number;
  maxEndurance: number;
  hope: number;
  maxHope: number;
  fatigue: number;
  wounded: boolean;
}

export interface TorRestInput {
  kind: TorRest;
  /** Un lugar seguro y resguardado, no al borde del camino: se va 1 de Fatiga (p. 111). */
  refuge: boolean;
  heroes: readonly TorRestingHero[];
  /** Puntos de Comunidad que se gastan en la Esperanza de cada héroe. */
  fellowship?: Readonly<Record<string, number>> | undefined;
}

export interface TorRestedHero {
  heroId: string;
  heroName: string;
  endurance: { from: number; to: number };
  hope: { from: number; to: number };
  fatigue: { from: number; to: number };
  virtues: TorVirtue[];
}

export interface TorRestValue {
  kind: TorRest;
  refuge: boolean;
  /** Puntos de Comunidad gastados. */
  fellowship: number;
  heroes: TorRestedHero[];
}

export function takeRest(input: TorRestInput): Outcome<TorRestValue> {
  const r = new Resolver(NO_DICE);
  const spend = input.fellowship ?? {};
  // «Cram»: en un Descanso Corto, toda la Compañía recupera además la SABIDURÍA de quien lo hornea.
  const cram = Math.max(
    0,
    ...input.heroes.filter((h) => h.virtues.includes('cram')).map((h) => h.wisdom),
  );
  let fellowship = 0;
  const heroes = input.heroes.map((h): TorRestedHero => {
    const virtues: TorVirtue[] = [];
    const use = (virtue: TorVirtue, effect: string) => {
      virtues.push(virtue);
      r.step('TOR.VIRTUE', { virtue, effect });
    };
    const dreams = input.kind === 'short' && h.virtues.includes('elvish-dreams');
    if (dreams) use('elvish-dreams', 'rest');
    const prolonged = input.kind === 'prolonged' || dreams;
    const missing = h.maxEndurance - h.endurance;
    const tough = h.virtues.includes('tough-as-old-tree-roots');
    const strength = tough ? 2 * h.strength : h.strength;
    let gain: number;
    if (prolonged && !h.wounded) {
      gain = missing;
    } else {
      gain = h.wounded && !prolonged ? 0 : strength;
      if (tough && gain > 0 && missing > h.strength) use('tough-as-old-tree-roots', 'rest');
      if (!prolonged && !h.wounded && cram > 0) {
        if (missing > gain) use('cram', 'rest');
        gain += cram;
      }
    }
    const endurance = Math.min(h.maxEndurance, h.endurance + gain);

    const points = Math.max(0, Math.trunc(spend[h.id] ?? 0));
    let hopeGain = points;
    // Quien está a 0 de Esperanza recupera 1 al dormir.
    if (prolonged && h.hope === 0) hopeGain += 1;
    if (hopeGain > 0 && h.hope + hopeGain < h.maxHope && h.virtues.includes('the-art-of-smoking')) {
      hopeGain += 1;
      use('the-art-of-smoking', 'rest');
    }
    if (points > h.maxHope - h.hope) {
      fail(`A ${h.name} no le cabe tanta Esperanza: gasten menos Comunidad.`);
    }
    fellowship += points;
    const hope = Math.min(h.maxHope, h.hope + hopeGain);
    const fatigue = prolonged && input.refuge ? Math.max(0, h.fatigue - 1) : h.fatigue;
    r.step('TOR.REST', {
      kind: prolonged ? 'prolonged' : 'short',
      hero: h.name,
      endurance: endurance - h.endurance,
      hope: hope - h.hope,
      fatigue: h.fatigue - fatigue,
      wounded: h.wounded,
    });
    return {
      heroId: h.id,
      heroName: h.name,
      endurance: { from: h.endurance, to: endurance },
      hope: { from: h.hope, to: hope },
      fatigue: { from: h.fatigue, to: fatigue },
      virtues,
    };
  });
  return r.done({ kind: input.kind, refuge: input.refuge, fellowship, heroes });
}

// ── Daño fuera de combate (p. 134) ─────────────────────────────────────────

export const TOR_HARM_SOURCES = ['cold', 'falling', 'fire', 'suffocation', 'poison'] as const;
export type TorHarmSource = (typeof TOR_HARM_SOURCES)[number];

/** Moderado (dado Favorecido), severo (normal) o atroz (Desfavorecido). */
export const TOR_HARM_LEVELS = ['moderate', 'severe', 'grievous'] as const;
export type TorHarmLevel = (typeof TOR_HARM_LEVELS)[number];

export const HARM_FEAT_MODE: Readonly<Record<TorHarmLevel, FeatMode>> = {
  moderate: 'favoured',
  severe: 'normal',
  grievous: 'illFavoured',
};

/** Qué le pasa a quien llega a 0 de Aguante: una Herida (caída, fuego) o queda moribundo. */
export const HARM_AT_ZERO: Readonly<Record<TorHarmSource, 'wound' | 'dying'>> = {
  cold: 'dying',
  falling: 'wound',
  fire: 'wound',
  suffocation: 'dying',
  poison: 'dying',
};

/** Cada cuánto se repite la tirada mientras dure el peligro (`null`: solo una vez). */
export const HARM_REPEAT: Readonly<Record<TorHarmSource, 'half-hour' | 'round' | 'day' | null>> = {
  cold: 'half-hour',
  falling: null,
  fire: 'round',
  suffocation: 'round',
  poison: 'day',
};

export interface TorHarmedHero {
  id: string;
  name: string;
  virtues: readonly TorVirtue[];
  endurance: number;
  maxHope: number;
  wounded: boolean;
  injuryDays: number | null;
  /** «Alto destino» aún por cumplir. */
  highDestiny: boolean;
}

export interface TorHarmValue {
  heroId: string;
  heroName: string;
  source: TorHarmSource;
  level: TorHarmLevel;
  feat: FeatRoll;
  endurance: { from: number; to: number };
  /** Ileso: salió la runa. */
  unharmed: boolean;
  wound: TorWound | null;
  wounded: boolean;
  injuryDays: number | null;
  dying: boolean;
  virtues: TorVirtue[];
}

/** Pérdida de Aguante por una fuente de daño: un dado de Proeza, y lo que pasa al llegar a 0. */
export function sourceOfInjury(
  rng: Rng,
  hero: TorHarmedHero,
  source: TorHarmSource,
  level: TorHarmLevel,
): Outcome<TorHarmValue> {
  const r = new Resolver(rng);
  const feat = rollFeat(r, HARM_FEAT_MODE[level], 'tor.harm', harmRank);
  const unharmed = feat.kept === 'rune';
  const loss =
    feat.kept === 'rune'
      ? 0
      : feat.kept === 'eye'
        ? hero.endurance
        : Math.min(hero.endurance, feat.kept);
  const to = hero.endurance - loss;
  r.step('TOR.HARM', { source, level, face: featKey(feat.kept), loss, from: hero.endurance, to });
  const value: TorHarmValue = {
    heroId: hero.id,
    heroName: hero.name,
    source,
    level,
    feat,
    endurance: { from: hero.endurance, to },
    unharmed,
    wound: null,
    wounded: hero.wounded,
    injuryDays: hero.injuryDays,
    dying: false,
    virtues: [],
  };
  if (to > 0 || unharmed) return r.done(value);
  if (HARM_AT_ZERO[source] === 'dying') {
    value.dying = true;
    r.step('TOR.HARM.ZERO', { source, effect: 'dying' });
    return r.done(value);
  }
  let severity: TorWound = 'dying';
  let days: number | null = hero.injuryDays;
  if (!hero.wounded) {
    const tough = hero.virtues.includes('tough-as-old-tree-roots');
    if (tough) {
      value.virtues.push('tough-as-old-tree-roots');
      r.step('TOR.VIRTUE', { virtue: 'tough-as-old-tree-roots', effect: 'wound' });
    }
    ({ severity, days } = woundSeverity(r, tough));
  }
  if (severity !== 'moderate' && severity !== 'severe' && hero.highDestiny) {
    value.virtues.push('high-destiny');
    ({ severity, days } = saveByDestiny(r, {
      maxHope: hero.maxHope,
      injuryDays: hero.injuryDays,
    }));
  }
  value.wound = severity;
  value.wounded = true;
  value.injuryDays = days;
  value.dying = severity === 'grievous' || severity === 'dying';
  r.step('TOR.COMBAT.WOUND', { severity, days: severity === 'severe' ? days : null });
  return r.done(value);
}
