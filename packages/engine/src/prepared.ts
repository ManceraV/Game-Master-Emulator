/**
 * Aventuras preparadas (docs/02 §2.12, p. 157–158): el Disminuidor reduce los retos de una aventura
 * escrita para un grupo hasta la medida de quien la juega. Es una guía, no una tirada.
 */

/** Disminuidores que propone el libro (p. 158). */
export const DIMINISHERS = ['1/2', '1/3', '1/4', '1/5'] as const;

const FRACTION = /^(\d{1,3})\s*\/\s*(\d{1,3})$/;
const DECIMAL = /^(\d{0,3})(?:[.,](\d{1,4}))?\s*(%?)$/;

/** Valor entre 0 y 1 de «1/3», «0,33» o «33 %»; `null` si no es un Disminuidor. */
export function parseDiminisher(text: string | null): number | null {
  const clean = (text ?? '').trim();
  const fraction = FRACTION.exec(clean);
  let value: number;
  if (fraction) {
    value = Number(fraction[1]) / Number(fraction[2]);
  } else {
    const decimal = DECIMAL.exec(clean);
    if (clean === '' || !decimal) return null;
    value = Number(`${decimal[1] || '0'}.${decimal[2] ?? '0'}`) / (decimal[3] ? 100 : 1);
  }
  return Number.isFinite(value) && value > 0 && value <= 1 ? value : null;
}

/** Cifra del libro reducida: redondeada, y nunca menos de 1 si había algo que reducir. */
export function scaleDown(value: number, diminisher: number): number {
  if (value <= 0) return 0;
  return Math.max(1, Math.round(value * diminisher));
}
