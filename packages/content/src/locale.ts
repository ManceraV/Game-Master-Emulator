/** Idiomas de la app (docs/04-decisiones-abiertas.md, D7). */
export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** Número con el formato del idioma (1,25 en español; 1.25 en inglés). */
export function formatNumber(value: number, locale: Locale): string {
  return value.toLocaleString(locale === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: 2 });
}

/** Número con signo explícito: +2, +0, −1. */
export function formatSigned(value: number, locale: Locale): string {
  const abs = formatNumber(Math.abs(value), locale);
  return value < 0 ? `−${abs}` : `+${abs}`;
}

/** Primera letra en mayúscula. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Une una lista con la conjunción del idioma: "a, b y c" / "a, b and c". */
export function joinList(items: readonly string[], locale: Locale): string {
  const conjunction = locale === 'es' ? ' y ' : ' and ';
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')}${conjunction}${items.at(-1) ?? ''}`;
}
