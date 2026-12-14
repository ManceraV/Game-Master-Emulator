/**
 * Géneros y sistemas de rol del onboarding, paso 2 (docs/03 §3.3). De los sistemas solo se guarda
 * el nombre y el género: la app no incluye reglas de otros juegos.
 */
import type { Locale } from './locale.ts';

export const ACCENTS = ['amber', 'cyan', 'crimson', 'emerald', 'violet', 'slate'] as const;
export type Accent = (typeof ACCENTS)[number];

export interface Genre {
  id: string;
  labels: Record<Locale, string>;
  accent: Accent;
  /** Slugs de tablas Elements (`undead-descriptors`), sin prefijo de pack. */
  suggestedTables: string[];
}

export const GENRES: readonly Genre[] = [
  {
    id: 'fantasy',
    labels: { es: 'Fantasía', en: 'Fantasy' },
    accent: 'amber',
    suggestedTables: [
      'dungeon-descriptors',
      'dungeon-traps',
      'magic-item-descriptors',
      'spell-effects',
      'creature-descriptors',
      'noble-house',
      'legends',
    ],
  },
  {
    id: 'sciFi',
    labels: { es: 'Ciencia ficción', en: 'Science fiction' },
    accent: 'cyan',
    suggestedTables: [
      'starship-descriptors',
      'alien-species-descriptors',
      'civilization-descriptors',
      'terrain-descriptors',
    ],
  },
  {
    id: 'horror',
    labels: { es: 'Horror', en: 'Horror' },
    accent: 'crimson',
    suggestedTables: [
      'undead-descriptors',
      'curses',
      'visions-and-dreams',
      'creature-descriptors',
      'sounds',
      'smells',
    ],
  },
  {
    id: 'noir',
    labels: { es: 'Noir', en: 'Noir' },
    accent: 'slate',
    suggestedTables: [
      'character-motivations',
      'character-conversations',
      'city-descriptors',
      'plot-twists',
      'cryptic-message',
    ],
  },
  {
    id: 'postApocalyptic',
    labels: { es: 'Postapocalíptico', en: 'Post-apocalyptic' },
    accent: 'emerald',
    suggestedTables: [
      'scavenging-results',
      'mutation-descriptors',
      'terrain-descriptors',
      'army-descriptors',
      'civilization-descriptors',
    ],
  },
  {
    id: 'superhero',
    labels: { es: 'Superhéroes', en: 'Superheroes' },
    accent: 'violet',
    suggestedTables: ['powers', 'character-identity', 'city-descriptors', 'plot-twists'],
  },
  {
    id: 'modern',
    labels: { es: 'Actual', en: 'Modern' },
    accent: 'slate',
    suggestedTables: [
      'city-descriptors',
      'domicile-descriptors',
      'character-background',
      'character-conversations',
    ],
  },
  {
    id: 'historical',
    labels: { es: 'Histórico', en: 'Historical' },
    accent: 'amber',
    suggestedTables: [
      'noble-house',
      'army-descriptors',
      'civilization-descriptors',
      'legends',
      'gods',
    ],
  },
  {
    id: 'mystery',
    labels: { es: 'Misterio', en: 'Mystery' },
    accent: 'violet',
    suggestedTables: [
      'cryptic-message',
      'plot-twists',
      'character-motivations',
      'objects',
      'adventure-tone',
    ],
  },
  {
    id: 'western',
    labels: { es: 'Western', en: 'Western' },
    accent: 'amber',
    suggestedTables: [
      'terrain-descriptors',
      'animal-actions',
      'character-traits-and-flaws',
      'domicile-descriptors',
    ],
  },
  {
    id: 'cyberpunk',
    labels: { es: 'Cyberpunk', en: 'Cyberpunk' },
    accent: 'cyan',
    suggestedTables: [
      'city-descriptors',
      'character-identity',
      'mutation-descriptors',
      'cryptic-message',
      'scavenging-results',
    ],
  },
  {
    id: 'pirates',
    labels: { es: 'Piratas', en: 'Pirates' },
    accent: 'emerald',
    suggestedTables: [
      'legends',
      'curses',
      'cavern-descriptors',
      'character-traits-and-flaws',
      'names',
    ],
  },
];

export interface SystemPreset {
  id: string;
  /** Solo el nombre: la app no incluye reglas de otros juegos. */
  name: string;
  genres: string[];
}

export const SYSTEMS: readonly SystemPreset[] = [
  { id: 'dnd5e', name: 'Dungeons & Dragons 5e', genres: ['fantasy'] },
  { id: 'pathfinder2e', name: 'Pathfinder 2e', genres: ['fantasy'] },
  { id: 'callOfCthulhu', name: 'Call of Cthulhu', genres: ['horror', 'mystery', 'historical'] },
  { id: 'bladesInTheDark', name: 'Blades in the Dark', genres: ['fantasy', 'noir'] },
  { id: 'ironsworn', name: 'Ironsworn', genres: ['fantasy'] },
  { id: 'starforged', name: 'Ironsworn: Starforged', genres: ['sciFi'] },
  { id: 'mothership', name: 'Mothership', genres: ['sciFi', 'horror'] },
  { id: 'cyberpunkRed', name: 'Cyberpunk RED', genres: ['cyberpunk'] },
  { id: 'vampireMasquerade', name: 'Vampire: The Masquerade', genres: ['horror', 'modern'] },
  { id: 'savageWorlds', name: 'Savage Worlds', genres: ['fantasy', 'sciFi', 'western'] },
  { id: 'fateCore', name: 'Fate Core', genres: [] },
  { id: 'morkBorg', name: 'Mörk Borg', genres: ['fantasy', 'horror'] },
  { id: 'alienRpg', name: 'Alien RPG', genres: ['sciFi', 'horror'] },
  { id: 'shadowrun', name: 'Shadowrun', genres: ['cyberpunk', 'fantasy'] },
  { id: 'traveller', name: 'Traveller', genres: ['sciFi'] },
  { id: 'deltaGreen', name: 'Delta Green', genres: ['horror', 'modern'] },
  { id: 'mutantYearZero', name: 'Mutant: Year Zero', genres: ['postApocalyptic'] },
  { id: 'other', name: 'Otro / sistema propio', genres: [] },
];

/** Ids de tablas disponibles que encajan con los géneros (`*.elements.<slug>`), sin repetir. */
export function resolveSuggestedTables(
  genreIds: readonly string[],
  availableTableIds: readonly string[],
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const genreId of genreIds) {
    const genre = GENRES.find((g) => g.id === genreId);
    if (!genre) continue;
    for (const slug of genre.suggestedTables) {
      const suffix = `.elements.${slug}`;
      for (const id of availableTableIds) {
        if (id.endsWith(suffix) && !seen.has(id)) {
          seen.add(id);
          result.push(id);
        }
      }
    }
  }
  return result;
}
