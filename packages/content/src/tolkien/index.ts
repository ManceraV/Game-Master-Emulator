/**
 * Glosario de la Tierra Media para quien no conoce el mundo de Tolkien (docs/07 §Glosario).
 *
 * Fuentes: la ambientación del libro básico de The One Ring 2e (Eriador hacia el año 2965 de la
 * Tercera Edad) y Tolkien Gateway para verificar y ampliar. Redacción propia es/en (política D1),
 * sin spoilers de El Señor de los Anillos. Lo usan la web (panel "Glosario") y el MCP
 * (`tor_glossary`).
 */
import type { Locale } from '../locale.ts';
import { CREATURES } from './data/creatures.ts';
import { CULTURE } from './data/culture.ts';
import { FIGURES } from './data/figures.ts';
import { GAME } from './data/game.ts';
import { HISTORY } from './data/history.ts';
import { PEOPLES } from './data/peoples.ts';
import { PLACES } from './data/places.ts';
import { TOLKIEN_CATEGORIES, type TolkienCategory, type TolkienEntryData } from './types.ts';

export { TOLKIEN_CATEGORIES, type TolkienCategory } from './types.ts';

/** Entrada lista para mostrar en un idioma. */
export interface TolkienEntry {
  id: string;
  category: TolkienCategory;
  /** Nombre en el idioma pedido ("La Comarca"). */
  name: string;
  /** Nombre original en inglés ("The Shire"); igual que `name` si no cambia. */
  originalName: string;
  short: string;
  long: string;
  inPlay: string | null;
  aliases: string[];
  related: string[];
  /** "Leer más" en Tolkien Gateway (puede contener spoilers), o null. */
  link: string | null;
}

/** Datos crudos, en el orden de las categorías. */
export const TOLKIEN_DATA: readonly TolkienEntryData[] = [
  ...PEOPLES,
  ...PLACES,
  ...FIGURES,
  ...CREATURES,
  ...CULTURE,
  ...HISTORY,
  ...GAME,
];

const BY_ID = new Map(TOLKIEN_DATA.map((e) => [e.id, e]));

export const TOLKIEN_CATEGORY_NAMES: Readonly<Record<Locale, Record<TolkienCategory, string>>> = {
  es: {
    peoples: 'Pueblos y culturas',
    places: 'Lugares',
    figures: 'Personajes',
    creatures: 'Criaturas y enemigos',
    culture: 'Objetos, lenguas y costumbres',
    history: 'Historia y conceptos',
    game: 'Términos del juego',
  },
  en: {
    peoples: 'Peoples and cultures',
    places: 'Places',
    figures: 'Notable figures',
    creatures: 'Creatures and foes',
    culture: 'Objects, tongues and customs',
    history: 'History and concepts',
    game: 'Game terms',
  },
};

/** Enlace a Tolkien Gateway: va al artículo si existe con ese título, o a sus resultados. */
export function tolkienGatewayUrl(title: string): string {
  return `https://tolkiengateway.net/wiki/Special:Search?search=${encodeURIComponent(title)}&go=Go`;
}

function toEntry(data: TolkienEntryData, locale: Locale): TolkienEntry {
  const text = data[locale];
  return {
    id: data.id,
    category: data.cat,
    name: text.name,
    originalName: data.en.name,
    short: text.short,
    long: text.long,
    inPlay: text.play ?? null,
    aliases: [...(data.aka ?? [])],
    related: [...(data.rel ?? [])],
    link: data.tg ? tolkienGatewayUrl(data.tg) : null,
  };
}

const byName =
  (locale: Locale) =>
  (a: TolkienEntry, b: TolkienEntry): number =>
    fold(a.name).localeCompare(fold(b.name), locale);

/** Todas las entradas (o las de una categoría), ordenadas por nombre. */
export function tolkienGlossary(locale: Locale, category?: TolkienCategory): TolkienEntry[] {
  return TOLKIEN_DATA.filter((e) => !category || e.cat === category)
    .map((e) => toEntry(e, locale))
    .sort(byName(locale));
}

export function tolkienEntry(id: string, locale: Locale): TolkienEntry | null {
  const data = BY_ID.get(id);
  return data ? toEntry(data, locale) : null;
}

export function tolkienCategoryCounts(): Record<TolkienCategory, number> {
  const counts = Object.fromEntries(TOLKIEN_CATEGORIES.map((c) => [c, 0])) as Record<
    TolkienCategory,
    number
  >;
  for (const e of TOLKIEN_DATA) counts[e.cat] += 1;
  return counts;
}

// ── Búsqueda ────────────────────────────────────────────────────────────────

/** Un carácter sin tildes y en minúsculas; si cambiaría de longitud, se deja como está. */
function foldChar(c: string): string {
  const f = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return f.length === 1 ? f : c;
}

/** Texto sin tildes ni mayúsculas, con la misma longitud que el original. */
export function fold(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) out += foldChar(text.charAt(i));
  return out;
}

const keysOf = (e: TolkienEntryData): string[] =>
  [...new Set([e.es.name, e.en.name, ...(e.aka ?? [])])].map(fold);

const isWordChar = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** 0 = nombre exacto, 1 = empieza igual, 2 = alguna palabra empieza igual, 3 = contiene. */
function nameScore(keys: readonly string[], q: string): number | null {
  let best: number | null = null;
  for (const key of keys) {
    let score: number | null = null;
    if (key === q) score = 0;
    else if (key.startsWith(q)) score = 1;
    else {
      const at = key.indexOf(q);
      if (at > 0) score = isWordChar(key.charAt(at - 1)) ? 3 : 2;
    }
    if (score !== null && (best === null || score < best)) best = score;
  }
  return best;
}

/**
 * Busca por nombre (en español o en inglés) o por alias, sin distinguir tildes ni mayúsculas. Con
 * 3 letras o más también mira en las descripciones. Sin texto, devuelve la categoría entera.
 */
export function searchTolkienGlossary(
  query: string,
  locale: Locale,
  category?: TolkienCategory,
): TolkienEntry[] {
  const q = fold(query.trim().replace(/\s+/g, ' '));
  if (!q) return tolkienGlossary(locale, category);
  const scored: { entry: TolkienEntry; score: number }[] = [];
  for (const data of TOLKIEN_DATA) {
    if (category && data.cat !== category) continue;
    let score = nameScore(keysOf(data), q);
    if (score === null && q.length >= 3) {
      const text = fold(`${data[locale].short} ${data[locale].long}`);
      if (text.includes(q)) score = 4;
    }
    if (score !== null) scored.push({ entry: toEntry(data, locale), score });
  }
  const order = byName(locale);
  return scored
    .sort((a, b) => a.score - b.score || order(a.entry, b.entry))
    .map(({ entry }) => entry);
}

// ── Términos dentro de un texto ─────────────────────────────────────────────

export interface TolkienMatch {
  id: string;
  /** Posición en el texto original (índices de `String.prototype.slice`). */
  start: number;
  end: number;
  text: string;
}

interface Term {
  id: string;
  folded: string;
  /** Posiciones que en el nombre van en mayúscula (también tienen que ir así en el texto). */
  capitals: number[];
}

const isUpper = (c: string): boolean => c !== c.toLowerCase();

let terms: Term[] | null = null;

/** Nombres que se enlazan solos: propios (empiezan por mayúscula) y de 3 letras o más. */
function linkTerms(): Term[] {
  if (terms) return terms;
  const out: Term[] = [];
  for (const data of TOLKIEN_DATA) {
    if (data.noLink) continue;
    const names = new Set([data.es.name, data.en.name, ...(data.aka ?? [])]);
    for (const name of names) {
      const first = name.charAt(0);
      if (name.length < 3 || first === first.toLowerCase()) continue;
      const capitals: number[] = [];
      for (let i = 0; i < name.length; i += 1) if (isUpper(name.charAt(i))) capitals.push(i);
      out.push({ id: data.id, folded: fold(name), capitals });
    }
  }
  // Primero los más largos: "El Poney Pisador" gana a "Poney".
  out.sort((a, b) => b.folded.length - a.folded.length);
  terms = out;
  return out;
}

/**
 * Nombres del glosario que aparecen en un texto, para enlazarlos. Solo nombres propios: la
 * coincidencia ignora tildes, pero exige mayúscula inicial ("Valle" sí, "valle" no). Por defecto,
 * cada entrada solo una vez (la primera), sin solapes.
 */
export function findTolkienTerms(text: string, options: { all?: boolean } = {}): TolkienMatch[] {
  if (!text) return [];
  const folded = fold(text);
  const found: TolkienMatch[] = [];
  for (const term of linkTerms()) {
    let from = 0;
    for (;;) {
      const at = folded.indexOf(term.folded, from);
      if (at < 0) break;
      from = at + 1;
      const end = at + term.folded.length;
      if (isWordChar(text.charAt(at - 1)) || isWordChar(text.charAt(end))) continue;
      // «El enemigo esquiva…» no es «El Enemigo»: cada mayúscula del nombre cuenta, no solo la
      // primera, que al empezar una frase va en mayúscula de todos modos.
      if (!term.capitals.every((i) => isUpper(text.charAt(at + i)))) continue;
      found.push({ id: term.id, start: at, end, text: text.slice(at, end) });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const picked: TolkienMatch[] = [];
  const seen = new Set<string>();
  let cursor = 0;
  for (const m of found) {
    if (m.start < cursor) continue;
    if (!options.all && seen.has(m.id)) continue;
    picked.push(m);
    seen.add(m.id);
    cursor = m.end;
  }
  return picked;
}
