/**
 * Foco de Comunidad y apoyo (reglas básicas p. 20-21 y 55). Con dos héroes o más, cada uno puede
 * elegir a otro como Foco. Apoyar una tirada de habilidad cuesta 1 de Esperanza al que apoya y da
 * (1d), o (2d) si el que tira es su Foco. Y quien ve a su Foco Herido, presa de la locura o en un
 * daño serio gana 1 de Sombra sin tirada. En solitario no hay Foco (Strider Mode p. 5).
 */
import { NO_DICE, Resolver } from '../resolver.ts';
import type { Outcome } from '../types.ts';

/** Qué le pasó al Foco: Herido, un ataque de locura u otro daño serio. */
export const TOR_FOCUS_HARMS = ['wounded', 'madness', 'harm'] as const;
export type TorFocusHarm = (typeof TOR_FOCUS_HARMS)[number];

export interface TorSupport {
  /** Dados de Éxito que gana la tirada: 1, o 2 si el que tira es el Foco del que apoya. */
  dice: 1 | 2;
  focus: boolean;
}

/** Apoyo de otro héroe a una tirada de habilidad (1 de Esperanza; solo uno por tirada). */
export function support(supporterFocus: string | null, activeHeroId: string): Outcome<TorSupport> {
  const r = new Resolver(NO_DICE);
  const focus = supporterFocus === activeHeroId;
  const dice = focus ? 2 : 1;
  r.step('TOR.SUPPORT', { dice, ...(focus ? { focus: true } : {}) });
  return r.done({ dice, focus });
}

export interface TorFocusShadow {
  reason: TorFocusHarm;
  /** Héroes que tienen al dañado como Foco: cada uno gana 1 de Sombra. */
  heroIds: string[];
}

/** Quién gana 1 de Sombra (sin tirada) porque su Foco sufrió un daño. */
export function focusShadow(
  heroes: readonly { id: string; focus: string | null }[],
  harmedId: string,
  reason: TorFocusHarm,
): Outcome<TorFocusShadow> {
  const r = new Resolver(NO_DICE);
  const heroIds = heroes.filter((h) => h.id !== harmedId && h.focus === harmedId).map((h) => h.id);
  r.step('TOR.FOCUS.SHADOW', { reason, heroes: heroIds.length });
  return r.done({ reason, heroIds });
}
