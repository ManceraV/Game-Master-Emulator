/**
 * Dados de The One Ring 2e (reglas básicas, p. 16-23): el dado de Proeza (d12 con el Ojo de Sauron
 * y la runa de Gandalf) y los dados de Éxito (d6 con el icono en el 6).
 */
import { EngineError } from '../errors.ts';
import { Resolver } from '../resolver.ts';
import type { Rng } from '../rng.ts';
import type { Outcome } from '../types.ts';

/** Cara del dado de Proeza: 1-10, el Ojo (vale 0) o la runa de Gandalf (éxito automático). */
export type FeatFace = 'eye' | 'rune' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/** Con un d12 normal: 11 = Ojo, 12 = runa (p. 16). */
export function featFromD12(roll: number): FeatFace {
  if (roll === 11) return 'eye';
  if (roll === 12) return 'rune';
  if (Number.isInteger(roll) && roll >= 1 && roll <= 10) return roll as FeatFace;
  throw new EngineError('INVALID_ROLL', `Tirada imposible en el dado de Proeza: ${roll}.`, {
    roll,
  });
}

/** Valor numérico: el Ojo cuenta 0; la runa, 10 (es un éxito automático de todos modos). */
export const featValue = (face: FeatFace): number =>
  face === 'eye' ? 0 : face === 'rune' ? 10 : face;

/** Orden de "mejor": runa > 10 > … > 1 > Ojo (p. 20). */
export const featRank = (face: FeatFace): number =>
  face === 'eye' ? 0 : face === 'rune' ? 11 : face;

/** Índice de sección en tablas por dado de Proeza (Ojo 0, 1-10, runa 11). */
export const featIndex = featRank;

/** Texto estable para trazas y tablas: "eye", "rune" o el número. */
export const featKey = (face: FeatFace): string => String(face);

export type FeatMode = 'normal' | 'favoured' | 'illFavoured';

/**
 * Favorecida e Inmerecida se anulan entre sí (p. 20): con al menos una de cada, se tira un solo
 * dado.
 */
export function featMode(favoured: boolean, illFavoured: boolean): FeatMode {
  if (favoured === illFavoured) return 'normal';
  return favoured ? 'favoured' : 'illFavoured';
}

export interface FeatRoll {
  mode: FeatMode;
  rolled: FeatFace[];
  kept: FeatFace;
}

/**
 * Lo que menos duele, en las tiradas en las que el número es el daño (gravedad de una Herida, frío,
 * caídas…): la runa, luego el número más bajo, y el Ojo lo último.
 */
export const harmRank = (face: FeatFace): number =>
  face === 'rune' ? 11 : face === 'eye' ? 0 : 11 - face;

/**
 * Tira el dado de Proeza (dos si la tirada es Favorecida o Desfavorecida) y elige el que toca. `rank`
 * dice qué cara es mejor: por defecto, la más alta.
 */
export function rollFeat(
  r: Resolver,
  mode: FeatMode,
  purpose: string,
  rank: (face: FeatFace) => number = featRank,
): FeatRoll {
  const first = featFromD12(r.roll(12, purpose));
  if (mode === 'normal') {
    r.step('TOR.FEAT', { mode, kept: featKey(first), other: null });
    return { mode, rolled: [first], kept: first };
  }
  const second = featFromD12(r.roll(12, purpose));
  const better = rank(second) > rank(first) ? second : first;
  const worse = better === first ? second : first;
  const kept = mode === 'favoured' ? better : worse;
  const other = kept === better ? worse : better;
  r.step('TOR.FEAT', { mode, kept: featKey(kept), other: featKey(other) });
  return { mode, rolled: [first, second], kept };
}

/** Tira un solo dado de Proeza (tablas de Strider Mode). */
export function rollFeatDie(rng: Rng, mode: FeatMode = 'normal'): Outcome<FeatRoll> {
  const r = new Resolver(rng);
  return r.done(rollFeat(r, mode, 'tor.feat'));
}

export type TorDegree = 'success' | 'great' | 'extraordinary';

/** Grado del éxito por iconos (p. 18): 0 éxito, 1 gran éxito, 2+ éxito extraordinario. */
export const degreeFor = (icons: number): TorDegree =>
  icons >= 2 ? 'extraordinary' : icons === 1 ? 'great' : 'success';

export interface TorRollInput {
  /** Dados de Éxito antes de modificadores (rango de la habilidad, Valor, Protección…). */
  baseDice: number;
  /** Dados extra netos de otras fuentes (apoyo, objeto útil, terreno…); puede ser negativo. */
  modifierDice?: number;
  /** Gastar 1 de Esperanza: +1 dado, o +2 si el héroe está Inspirado (p. 20). */
  hope?: 'none' | 'hope' | 'inspired';
  tn: number;
  favoured?: boolean;
  illFavoured?: boolean;
  /** Fatigado: los dados de Éxito con 1-3 cuentan 0 (p. 22). */
  weary?: boolean;
  /** Abatido: el Ojo en el dado de Proeza es un fallo automático (p. 22). */
  miserable?: boolean;
  /** Éxito mágico (p. 21): sin dado de Proeza; solo cuentan los iconos. */
  magical?: boolean;
}

export type TorAutomatic = 'rune' | 'eyeMiserable' | 'magical' | null;

export interface TorRollResult {
  feat: FeatRoll | null;
  /** Dados de Éxito finales tras sumar Esperanza y modificadores (mínimo 0). */
  dice: number;
  successDice: number[];
  /** Valor con que cuenta cada dado (0 si está Fatigado y sacó 1-3). */
  counted: number[];
  icons: number;
  total: number;
  tn: number;
  success: boolean;
  automatic: TorAutomatic;
  degree: TorDegree | null;
  hopeBonus: number;
}

/** Tirada de The One Ring: dado de Proeza + dados de Éxito contra un Número Objetivo (p. 17-23). */
export function rollTor(rng: Rng, input: TorRollInput): Outcome<TorRollResult> {
  const r = new Resolver(rng);
  const hope = input.hope ?? 'none';
  const hopeBonus = hope === 'inspired' ? 2 : hope === 'hope' ? 1 : 0;
  if (hope !== 'none') r.step('TOR.HOPE', { inspired: hope === 'inspired', bonus: hopeBonus });
  const dice = Math.max(0, input.baseDice + (input.modifierDice ?? 0) + hopeBonus);
  r.step('TOR.POOL', {
    base: input.baseDice,
    modifier: input.modifierDice ?? 0,
    hope: hopeBonus,
    dice,
    tn: input.tn,
  });

  let feat: FeatRoll | null = null;
  if (!input.magical) {
    feat = rollFeat(r, featMode(input.favoured ?? false, input.illFavoured ?? false), 'tor.feat');
  } else {
    r.step('TOR.MAGICAL', {});
  }
  const successDice: number[] = [];
  for (let i = 0; i < dice; i += 1) successDice.push(r.roll(6, 'tor.success'));
  const weary = input.weary ?? false;
  const counted = successDice.map((d) => (weary && d <= 3 ? 0 : d));
  if (weary) r.step('TOR.WEARY', { lost: successDice.filter((d) => d <= 3).length });
  const icons = successDice.filter((d) => d === 6).length;
  const total = (feat ? featValue(feat.kept) : 0) + counted.reduce((a, b) => a + b, 0);

  let success: boolean;
  let automatic: TorAutomatic = null;
  if (input.magical) {
    success = true;
    automatic = 'magical';
  } else if (feat?.kept === 'rune') {
    success = true;
    automatic = 'rune';
  } else if (feat?.kept === 'eye' && input.miserable) {
    success = false;
    automatic = 'eyeMiserable';
    r.step('TOR.MISERABLE', {});
  } else {
    success = total >= input.tn;
  }
  const degree = success ? degreeFor(icons) : null;
  r.step('TOR.RESULT', {
    total,
    tn: input.tn,
    icons,
    outcome: success ? (degree ?? 'success') : 'failure',
    automatic,
  });
  return r.done({
    feat,
    dice,
    successDice,
    counted,
    icons,
    total,
    tn: input.tn,
    success,
    automatic,
    degree,
    hopeBonus,
  });
}
