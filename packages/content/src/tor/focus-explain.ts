/**
 * Explicación de la Sombra por el Foco de Comunidad (`systemRoll` con `action: 'focusShadow'`):
 * una línea, la historia, qué hacer ahora y el porqué. Redacción propia; la usan las funciones de
 * explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import type { Locale } from '../locale.ts';

type SystemRollEvent = Extract<OracleEvent, { kind: 'systemRoll' }>;
type SystemRollValue = SystemRollEvent['value'];
export type FocusValue = Extract<SystemRollValue, { action: 'focusShadow' }>;

export interface FocusStory {
  headline: string;
  hint: string | null;
}

const names = (v: FocusValue, locale: Locale) => {
  const list = v.heroes.map((h) => h.heroName);
  if (list.length <= 1) return list.join('');
  const last = list.pop() ?? '';
  return `${list.join(', ')} ${locale === 'es' ? 'y' : 'and'} ${last}`;
};

/** Qué le pasó al Foco, como frase: «quedó Herido», «sufrió un ataque de locura»… */
function what(v: FocusValue, locale: Locale): string {
  const es = locale === 'es';
  switch (v.reason) {
    case 'wounded':
      return es ? 'quedó Herido' : 'was Wounded';
    case 'madness':
      return es ? 'sufrió un ataque de locura' : 'suffered a bout of madness';
    case 'harm':
      return es ? 'sufrió un daño serio' : 'came to serious harm';
  }
}

/** Nivel 1: una frase. */
export function focusLine(v: FocusValue, locale: Locale): string {
  const es = locale === 'es';
  return es
    ? `${v.heroName} ${what(v, locale)}: ${names(v, locale)} gana${v.heroes.length > 1 ? 'n' : ''} 1 de Sombra por su Foco.`
    : `${v.heroName} ${what(v, locale)}: ${names(v, locale)} gain${v.heroes.length > 1 ? '' : 's'} 1 Shadow for their Focus.`;
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function focusStory(v: FocusValue, locale: Locale): FocusStory {
  const es = locale === 'es';
  return {
    headline: es
      ? `Sombra por el Foco: ${names(v, locale)}`
      : `Shadow for the Focus: ${names(v, locale)}`,
    hint: es
      ? `Lo que le pasó a ${v.heroName} ${v.heroes.length > 1 ? 'les' : 'le'} pesa en el ánimo. Cuenta cómo ${v.heroes.length > 1 ? 'lo viven' : 'lo vive'}.`
      : `What happened to ${v.heroName} weighs on their spirit. Tell how they take it.`,
  };
}

/** Qué hacer ahora. */
export function focusNext(locale: Locale): string {
  const es = locale === 'es';
  return es
    ? 'La Sombra ya está apuntada en sus fichas. Si alguno llega al límite, la Mesa avisará del ataque de locura.'
    : 'The Shadow is already on their sheets. If anyone reaches the edge, the Table will warn about the bout of madness.';
}

/** Capa 2: por qué salió así. */
export function focusWhy(v: FocusValue, locale: Locale): string[] {
  const es = locale === 'es';
  const out = [
    es
      ? `${v.heroName} es el Foco de Comunidad de ${names(v, locale)}. Cuando el Foco ${what(v, locale)}, quien lo tiene como Foco gana 1 de Sombra y no puede tirar para evitarla.`
      : `${v.heroName} is the Fellowship Focus of ${names(v, locale)}. When the Focus ${what(v, locale)}, whoever has them as Focus gains 1 Shadow and cannot roll to avoid it.`,
  ];
  for (const h of v.heroes) {
    out.push(
      es
        ? `${h.heroName}: Sombra ${h.shadow.from} → ${h.shadow.to}.`
        : `${h.heroName}: Shadow ${h.shadow.from} → ${h.shadow.to}.`,
    );
  }
  if (v.eye) {
    out.push(
      es
        ? `Fuera de combate, la Sombra ganada alerta al Enemigo: Conciencia del Ojo ${v.eye.from} → ${v.eye.to}.`
        : `Outside combat, the Shadow gained alerts the Enemy: Eye Awareness ${v.eye.from} → ${v.eye.to}.`,
    );
  }
  return out;
}
