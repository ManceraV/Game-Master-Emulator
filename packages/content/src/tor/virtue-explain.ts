/**
 * Virtudes que contaron en una jugada de The One Ring, en una frase para el «¿Por qué?» (docs/07 §7).
 * La usan explain.ts, combat-explain.ts, journey-explain.ts y rest-explain.ts.
 */
import type { Locale } from '../locale.ts';
import { torName } from './names.ts';

const quoted = (name: string, locale: Locale) => (locale === 'es' ? `«${name}»` : `“${name}”`);

/** «A», «A y B», «A, B y C». */
export function joinNames(names: readonly string[], locale: Locale): string {
  const head = names.slice(0, -1);
  const last = names.at(-1) ?? '';
  return head.length === 0 ? last : `${head.join(', ')} ${locale === 'es' ? 'y' : 'and'} ${last}`;
}

/** «Duro como la piedra» y «Alto destino». */
export const virtueNames = (virtues: readonly string[], locale: Locale): string =>
  joinNames(
    virtues.map((v) => quoted(torName('virtues', v, locale), locale)),
    locale,
  );

/** Una frase con las Virtudes que contaron, o ninguna. `who` nombra al héroe si hace falta. */
export function virtuesWhy(
  virtues: readonly string[],
  locale: Locale,
  who: string | null = null,
): string[] {
  if (virtues.length === 0) return [];
  const es = locale === 'es';
  const names = virtueNames(virtues, locale);
  const one = virtues.length === 1;
  if (who !== null) {
    return [
      es
        ? `${who}: ${one ? 'contó su Virtud' : 'contaron sus Virtudes'} ${names}.`
        : `${who}: their ${one ? 'Virtue' : 'Virtues'} ${names} counted.`,
    ];
  }
  return [
    es
      ? `${one ? 'Contó la Virtud' : 'Contaron las Virtudes'} ${names}.`
      : `The ${one ? 'Virtue' : 'Virtues'} ${names} counted.`,
  ];
}

export interface FatigueRelief {
  heroName: string;
  fatigue: number;
  virtue: string;
}

/** « Beorn no gana ninguna («Aguante del Montaraz»).» por cada héroe que gana menos Fatiga. */
export function reliefText(reliefs: readonly FatigueRelief[], locale: Locale): string {
  const es = locale === 'es';
  return reliefs
    .map((r) => {
      const virtue = virtueNames([r.virtue], locale);
      const gain =
        r.fatigue === 0
          ? es
            ? 'no gana ninguna'
            : 'gains none'
          : es
            ? `solo gana ${r.fatigue}`
            : `only gains ${r.fatigue}`;
      return ` ${r.heroName} ${gain} (${virtue}).`;
    })
    .join('');
}
