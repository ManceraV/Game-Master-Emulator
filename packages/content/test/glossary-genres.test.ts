import { RULE_IDS } from '@gme/engine';
import { describe, expect, it } from 'vitest';
import {
  ACCENTS,
  GENRES,
  glossary,
  LOCALES,
  ORIGINAL_PACKS,
  resolveSuggestedTables,
  RULE_SHAPES,
  SYSTEMS,
} from '../src/index.ts';

/**
 * Slugs de las tablas Elements del pack privado (`tools/extract-mythic-pack.ts` los deriva de los
 * títulos). Solo los nombres: el contenido del libro no entra en el repo.
 */
const PRIVATE_ELEMENT_SLUGS = [
  'adventure-tone',
  'alien-species-descriptors',
  'animal-actions',
  'army-descriptors',
  'cavern-descriptors',
  'characters',
  'character-actions-combat',
  'character-actions-general',
  'character-appearance',
  'character-background',
  'character-conversations',
  'character-descriptors',
  'character-identity',
  'character-motivations',
  'character-personality',
  'character-skills',
  'character-traits-and-flaws',
  'city-descriptors',
  'civilization-descriptors',
  'creature-abilities',
  'creature-descriptors',
  'cryptic-message',
  'curses',
  'domicile-descriptors',
  'dungeon-descriptors',
  'dungeon-traps',
  'forest-descriptors',
  'gods',
  'legends',
  'locations',
  'magic-item-descriptors',
  'mutation-descriptors',
  'names',
  'noble-house',
  'objects',
  'plot-twists',
  'powers',
  'scavenging-results',
  'smells',
  'sounds',
  'spell-effects',
  'starship-descriptors',
  'terrain-descriptors',
  'undead-descriptors',
  'visions-and-dreams',
];

const ORIGINAL_ELEMENT_SLUGS = ORIGINAL_PACKS.flatMap((p) =>
  p.tables.filter((t) => t.family === 'elements').map((t) => t.id.split('.').at(-1) ?? ''),
);
const KNOWN_SLUGS = new Set([...PRIVATE_ELEMENT_SLUGS, ...ORIGINAL_ELEMENT_SLUGS]);

describe('glosario', () => {
  const [es, en] = LOCALES.map((l) => glossary(l));

  it('tiene unas 20 entradas o más, con los mismos ids en los dos idiomas', () => {
    expect(es?.length).toBeGreaterThanOrEqual(20);
    expect(es?.map((e) => e.id)).toEqual(en?.map((e) => e.id));
    expect(new Set(es?.map((e) => e.id)).size).toBe(es?.length);
  });

  it('incluye todas las entradas que citan las reglas', () => {
    const ids = new Set(es?.map((e) => e.id));
    for (const ruleId of RULE_IDS) {
      const id = RULE_SHAPES[ruleId].glossaryId;
      if (id !== null) expect(ids, ruleId).toContain(id);
    }
  });

  for (const locale of LOCALES) {
    it(`entradas completas en ${locale}`, () => {
      for (const entry of glossary(locale)) {
        expect(entry.id).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
        expect(entry.term.trim(), entry.id).not.toBe('');
        expect(entry.bookTerm.trim(), entry.id).not.toBe('');
        expect(entry.summary.length, entry.id).toBeGreaterThan(20);
        expect(entry.body.length, entry.id).toBeGreaterThan(entry.summary.length);
        expect(entry.body, entry.id).not.toMatch(/undefined|\{|\}/);
        for (const ruleId of entry.ruleIds) expect(RULE_IDS, entry.id).toContain(ruleId);
        for (const page of entry.pages) expect(Number.isInteger(page) && page > 0).toBe(true);
      }
    });
  }

  it('el término del libro no cambia con el idioma', () => {
    expect(es?.map((e) => e.bookTerm)).toEqual(en?.map((e) => e.bookTerm));
    expect(es?.find((e) => e.id === 'chaos-factor')?.term).toBe('Factor de Caos');
    expect(en?.find((e) => e.id === 'chaos-factor')?.term).toBe('Chaos Factor');
  });
});

describe('géneros', () => {
  it('son unos 12, con ids únicos, etiquetas en los dos idiomas y acento válido', () => {
    expect(GENRES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(GENRES.map((g) => g.id)).size).toBe(GENRES.length);
    for (const genre of GENRES) {
      for (const locale of LOCALES) expect(genre.labels[locale].trim()).not.toBe('');
      expect(ACCENTS).toContain(genre.accent);
      expect(genre.suggestedTables.length).toBeGreaterThan(0);
      expect(new Set(genre.suggestedTables).size).toBe(genre.suggestedTables.length);
    }
  });

  it('solo sugieren tablas que existen en el pack privado o en los originales', () => {
    for (const genre of GENRES) {
      for (const slug of genre.suggestedTables) expect(KNOWN_SLUGS, genre.id).toContain(slug);
    }
  });

  it('cada pack original aporta alguna sugerencia', () => {
    const suggested = new Set(GENRES.flatMap((g) => g.suggestedTables));
    for (const slug of ORIGINAL_ELEMENT_SLUGS) {
      if (slug !== 'characters' && slug !== 'locations') expect(suggested, slug).toContain(slug);
    }
  });
});

describe('sistemas', () => {
  it('son unos 15 con géneros conocidos y terminan en "Otro"', () => {
    const genreIds = new Set(GENRES.map((g) => g.id));
    expect(SYSTEMS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(SYSTEMS.map((s) => s.id)).size).toBe(SYSTEMS.length);
    for (const system of SYSTEMS) {
      expect(system.name.trim()).not.toBe('');
      for (const genre of system.genres) expect(genreIds, system.id).toContain(genre);
    }
    expect(SYSTEMS.at(-1)).toEqual({ id: 'other', name: 'Otro / sistema propio', genres: [] });
  });
});

describe('resolveSuggestedTables', () => {
  const available = [
    'mythic-2e.actions',
    'mythic-2e.elements.undead-descriptors',
    'mythic-2e.elements.curses',
    'mythic-2e.elements.starship-descriptors',
    'gme-core-es.elements.undead-descriptors',
    'gme-core-es.elements.starship-descriptors',
    'otro.elements.undead-descriptors-extra',
  ];

  it('devuelve los ids disponibles que encajan, en el orden de géneros y slugs', () => {
    const horror = GENRES.find((g) => g.id === 'horror')?.suggestedTables ?? [];
    expect(horror.indexOf('undead-descriptors')).toBeLessThan(horror.indexOf('curses'));
    expect(resolveSuggestedTables(['horror', 'sciFi'], available)).toEqual([
      'mythic-2e.elements.undead-descriptors',
      'gme-core-es.elements.undead-descriptors',
      'mythic-2e.elements.curses',
      'mythic-2e.elements.starship-descriptors',
      'gme-core-es.elements.starship-descriptors',
    ]);
  });

  it('no repite ids aunque varios géneros sugieran la misma tabla', () => {
    const result = resolveSuggestedTables(['horror', 'horror', 'mystery', 'pirates'], available);
    expect(new Set(result).size).toBe(result.length);
    expect(result).toContain('mythic-2e.elements.curses');
  });

  it('ignora géneros desconocidos y tablas que no son Elements', () => {
    expect(resolveSuggestedTables(['nope'], available)).toEqual([]);
    expect(resolveSuggestedTables([], available)).toEqual([]);
    expect(resolveSuggestedTables(['horror'], ['mythic-2e.actions'])).toEqual([]);
  });

  it('funciona con los packs originales', () => {
    const ids = ORIGINAL_PACKS.flatMap((p) => p.tables.map((t) => t.id));
    expect(resolveSuggestedTables(['fantasy'], ids)).toEqual([
      'gme-core-es.elements.dungeon-descriptors',
      'gme-core-en.elements.dungeon-descriptors',
    ]);
  });
});
