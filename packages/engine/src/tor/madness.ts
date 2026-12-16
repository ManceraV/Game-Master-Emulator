/**
 * Sombra y locura de The One Ring 2e (reglas básicas pp. 137-141): endurecer la voluntad, el
 * ataque de locura y el Sendero de la Sombra de cada vocación. Funciones puras y sin dados: la mesa
 * narra el ataque; aquí se quita la Sombra y se añade el Defecto que toca.
 */
import { EngineError } from '../errors.ts';
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Outcome } from '../types.ts';
import { TOR_CALLING_DATA, type TorCalling } from './data.ts';

function fail(message: string): never {
  throw new EngineError('RULE_VIOLATION', message);
}

/** De dónde vino la última Sombra (p. 137): orienta cómo se pierde el control. */
export const TOR_MADNESS_SOURCES = ['dread', 'greed', 'misdeed', 'sorcery'] as const;
export type TorMadnessSource = (typeof TOR_MADNESS_SOURCES)[number];

/** Formas que puede tomar un ataque de locura (p. 139, redacción propia en content). */
export const TOR_BOUTS = ['fear', 'lust', 'rage', 'betrayal', 'aggression'] as const;
export type TorBout = (typeof TOR_BOUTS)[number];

/** La forma que más pega con cada origen; sin origen, una agresión contra quien esté más cerca. */
export const BOUT_FOR_SOURCE: Readonly<Record<TorMadnessSource, TorBout>> = {
  dread: 'fear',
  greed: 'lust',
  misdeed: 'rage',
  sorcery: 'betrayal',
};

/** Cuatro Defectos por Sendero (p. 140). */
export const TOR_SHADOW_PATH_STEPS = 4;

export interface TorShadowHero {
  name: string;
  calling: TorCalling;
  flaws: readonly string[];
  shadow: number;
  shadowScars: number;
  maxHope: number;
}

/** La Sombra (puntos + cicatrices) llegó a la Esperanza máxima: toca un ataque de locura. */
export const atMadness = (h: Pick<TorShadowHero, 'shadow' | 'shadowScars' | 'maxHope'>) =>
  h.shadow + h.shadowScars >= h.maxHope;

/** Defectos de su Sendero que ya tiene el héroe (los demás son de otras fuentes). */
export function pathFlaws(calling: TorCalling, flaws: readonly string[]): string[] {
  return TOR_CALLING_DATA[calling].flaws.filter((f) => flaws.includes(f));
}

/** Con los cuatro Defectos del Sendero, la próxima vez cae ante la Sombra (p. 140). */
export const shadowPathComplete = (calling: TorCalling, flaws: readonly string[]) =>
  pathFlaws(calling, flaws).length >= TOR_SHADOW_PATH_STEPS;

/** Al borde de la locura con el Sendero completo: el héroe cae ante la Sombra. */
export const fallenToShadow = (h: TorShadowHero) =>
  atMadness(h) && shadowPathComplete(h.calling, h.flaws);

export interface TorMadnessValue {
  shadowPath: string;
  /** Defecto nuevo y su paso en el Sendero (1-4). */
  flaw: string;
  step: number;
  /** Puntos de Sombra que se van (las cicatrices se quedan). */
  removed: number;
  source: TorMadnessSource | null;
  bout: TorBout;
  /** Con este Defecto el Sendero está completo: la próxima vez, cae ante la Sombra. */
  lastStep: boolean;
}

/**
 * Ataque de locura (p. 139): el héroe pierde el control un momento; después deja de estar
 * Desfavorecido, quita toda su Sombra (no las cicatrices) y avanza un paso en su Sendero.
 */
export function boutOfMadness(
  hero: TorShadowHero,
  source: TorMadnessSource | null,
): Outcome<TorMadnessValue> {
  if (!atMadness(hero)) {
    fail(
      `${hero.name} aún no está al borde de la locura: su Sombra no llega a su Esperanza máxima.`,
    );
  }
  if (shadowPathComplete(hero.calling, hero.flaws)) {
    fail(`${hero.name} ya tiene los cuatro Defectos de su Sendero: cae ante la Sombra.`);
  }
  const data = TOR_CALLING_DATA[hero.calling];
  const step = pathFlaws(hero.calling, hero.flaws).length;
  const flaw = data.flaws.find((f) => !hero.flaws.includes(f)) ?? fail('Sendero sin Defectos.');
  const r = new Resolver(NO_DICE);
  const bout = source ? BOUT_FOR_SOURCE[source] : 'aggression';
  r.step('TOR.MADNESS', {
    hero: hero.name,
    removed: hero.shadow,
    step: step + 1,
    lastStep: step + 1 >= TOR_SHADOW_PATH_STEPS,
  });
  return r.done({
    shadowPath: data.shadowPath,
    flaw,
    step: step + 1,
    removed: hero.shadow,
    source,
    bout,
    lastStep: step + 1 >= TOR_SHADOW_PATH_STEPS,
  });
}

export interface TorHardenWillValue {
  removed: number;
  /** Cicatrices tras endurecer la voluntad. */
  scars: number;
}

/**
 * Endurecer la voluntad (p. 137): antes de llegar a la Esperanza máxima, el héroe cambia toda su
 * Sombra por una sola cicatriz.
 */
export function hardenWill(hero: TorShadowHero): Outcome<TorHardenWillValue> {
  if (hero.shadow === 0) fail(`${hero.name} no tiene Sombra que quitar.`);
  if (atMadness(hero)) {
    fail(`${hero.name} ya está al borde de la locura: solo le queda un ataque de locura.`);
  }
  const r = new Resolver(NO_DICE);
  r.step('TOR.HARDEN_WILL', { hero: hero.name, removed: hero.shadow });
  return r.done({ removed: hero.shadow, scars: hero.shadowScars + 1 });
}
