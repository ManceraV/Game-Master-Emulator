/**
 * Tipos del glosario de la Tierra Media (docs/07 §Glosario). Redacción propia es/en (política D1);
 * sin spoilers: todo se describe como lo conocen los héroes hacia el año 2965 de la Tercera Edad.
 */

export const TOLKIEN_CATEGORIES = [
  'peoples',
  'places',
  'figures',
  'creatures',
  'culture',
  'history',
  'game',
] as const;
export type TolkienCategory = (typeof TOLKIEN_CATEGORIES)[number];

/** Textos de una entrada en un idioma. */
export interface TolkienText {
  /** Nombre en ese idioma ("La Comarca"). */
  name: string;
  /** Una frase para el tooltip (≤ 160 caracteres). */
  short: string;
  /** De 2 a 4 frases para alguien que no conoce el mundo. */
  long: string;
  /** Opcional: por qué le importa a tu héroe en la partida. */
  play?: string;
}

/** Entrada tal como se escribe en los datos. */
export interface TolkienEntryData {
  id: string;
  cat: TolkienCategory;
  es: TolkienText;
  en: TolkienText;
  /** Otros nombres para buscar y enlazar, en cualquier idioma. */
  aka?: readonly string[];
  /** Ids de entradas relacionadas. */
  rel?: readonly string[];
  /** Título del artículo en Tolkien Gateway; sin él, la entrada no lleva enlace. */
  tg?: string;
  /** No enlazar en textos: palabras comunes ("Hombres") o términos del juego ("Esperanza"). */
  noLink?: boolean;
}
