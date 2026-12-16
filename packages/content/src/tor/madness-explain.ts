/**
 * Explicación de la Sombra y la locura de The One Ring (`systemRoll` con `action: 'madness' |
 * 'hardenWill'`): una línea, la historia, qué hacer ahora y el porqué. Redacción propia; la usan
 * las funciones de explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import type { Locale } from '../locale.ts';
import { torDescription, torName } from './names.ts';

type SystemRollValue = Extract<OracleEvent, { kind: 'systemRoll' }>['value'];
export type ShadowValue = Extract<SystemRollValue, { action: 'madness' | 'hardenWill' }>;

export interface ShadowStory {
  headline: string;
  hint: string | null;
}

/** Nivel 1: una frase. */
export function shadowLine(v: ShadowValue, locale: Locale): string {
  const es = locale === 'es';
  if (v.action === 'hardenWill') {
    return es
      ? `${v.heroName} endurece su voluntad: quita ${v.removed} de Sombra y queda con ${v.scars} ${v.scars === 1 ? 'cicatriz' : 'cicatrices'}.`
      : `${v.heroName} hardens their will: ${v.removed} Shadow removed, ${v.scars} ${v.scars === 1 ? 'scar' : 'scars'} now.`;
  }
  const flaw = torName('flaws', v.flaw, locale);
  return es
    ? `Ataque de locura de ${v.heroName}: quita ${v.removed} de Sombra y se vuelve ${flaw} (${torName('shadowPaths', v.shadowPath, locale)}, paso ${v.step} de 4).`
    : `${v.heroName}'s bout of madness: ${v.removed} Shadow removed; they become ${flaw} (${torName('shadowPaths', v.shadowPath, locale)}, step ${v.step} of 4).`;
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function shadowStory(v: ShadowValue, locale: Locale): ShadowStory {
  const es = locale === 'es';
  if (v.action === 'hardenWill') {
    return {
      headline: es ? `${v.heroName} endurece su voluntad` : `${v.heroName} hardens their will`,
      hint: es
        ? 'Un momento de claridad en lo más oscuro: la Sombra se va, pero deja una cicatriz.'
        : 'A moment of clarity in the darkest hour: the Shadow leaves, but a scar remains.',
    };
  }
  const flaw = torName('flaws', v.flaw, locale);
  return {
    headline: es ? `${v.heroName} se vuelve ${flaw}` : `${v.heroName} becomes ${flaw}`,
    hint: `${torName('bouts', v.bout, locale)}: ${torDescription('bouts', v.bout, locale)} ${torDescription('flaws', v.flaw, locale)}`,
  };
}

/** Qué hacer ahora (panel «¿Por qué?»). */
export function shadowNext(v: ShadowValue, locale: Locale): string {
  const es = locale === 'es';
  if (v.action === 'hardenWill') {
    return es
      ? 'Narren de dónde saca fuerzas y sigan con la escena.'
      : 'Narrate where they find the strength and go on with the scene.';
  }
  const narrate = es
    ? 'Narren cómo pierde el control un momento y hace algo de lo que luego se arrepentirá; después recupera el dominio de sí.'
    : 'Narrate how they lose control for a moment and do something they will regret; then they come back to themselves.';
  const flaw = es
    ? `A partir de ahora, si su Defecto «${torName('flaws', v.flaw, locale)}» empeora una tirada, márquenlo: la tirada es Desfavorecida.`
    : `From now on, if their “${torName('flaws', v.flaw, locale)}” Flaw makes a roll worse, tick it: the roll is Ill-favoured.`;
  const last = v.lastStep
    ? es
      ? ' Su Sendero está completo: si la Sombra vuelve a llegar al límite, caerá ante ella.'
      : ' Their Shadow Path is complete: if their Shadow reaches the limit again, they will fall to it.'
    : '';
  return `${narrate} ${flaw}${last}`;
}

/** Capa 2 de plain.ts: por qué salió así. */
export function shadowWhy(v: ShadowValue, locale: Locale): string[] {
  const es = locale === 'es';
  if (v.action === 'hardenWill') {
    return [
      es
        ? 'Antes de llegar a su Esperanza máxima, un héroe puede cambiar toda su Sombra por una cicatriz.'
        : 'Before reaching their maximum Hope, a hero may trade all their Shadow for one scar.',
    ];
  }
  const out = [
    es
      ? 'Su Sombra llegó a su Esperanza máxima: solo un ataque de locura la quita.'
      : 'Their Shadow reached their maximum Hope: only a bout of madness clears it.',
    es
      ? `Su vocación sigue el Sendero «${torName('shadowPaths', v.shadowPath, locale)}»: este es su Defecto número ${v.step}.`
      : `Their calling follows the “${torName('shadowPaths', v.shadowPath, locale)}” Shadow Path: this is Flaw number ${v.step}.`,
  ];
  if (v.source) {
    out.push(
      es
        ? `La última Sombra vino de ${torName('shadowSources', v.source, locale).toLowerCase()}: de ahí la idea de ${torName('bouts', v.bout, locale).toLowerCase()}.`
        : `The last Shadow came from ${torName('shadowSources', v.source, locale).toLowerCase()}: hence the idea of ${torName('bouts', v.bout, locale).toLowerCase()}.`,
    );
  }
  return out;
}
