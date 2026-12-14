import { describe, expect, it } from 'vitest';
import {
  findTolkienTerms,
  LOCALES,
  searchTolkienGlossary,
  TOLKIEN_CATEGORIES,
  tolkienCategoryCounts,
  tolkienEntry,
  tolkienGlossary,
} from '../src/index.ts';
import { TOLKIEN_DATA } from '../src/tolkien/index.ts';

describe('Glosario de la Tierra Media: datos', () => {
  it('tiene al menos 80 entradas, con ids únicos', () => {
    expect(TOLKIEN_DATA.length).toBeGreaterThanOrEqual(80);
    const ids = TOLKIEN_DATA.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('todas las categorías tienen entradas', () => {
    const counts = tolkienCategoryCounts();
    for (const c of TOLKIEN_CATEGORIES) expect(counts[c], c).toBeGreaterThan(0);
  });

  it('los relacionados existen y no se apuntan a sí mismos', () => {
    for (const e of TOLKIEN_DATA) {
      for (const r of e.rel ?? []) {
        expect(tolkienEntry(r, 'es'), `${e.id} → ${r}`).not.toBeNull();
        expect(r).not.toBe(e.id);
      }
    }
  });

  it('cada entrada tiene textos en ambos idiomas, con la frase corta breve', () => {
    for (const e of TOLKIEN_DATA) {
      for (const locale of LOCALES) {
        const t = e[locale];
        expect(t.name.trim(), `${e.id} ${locale}`).not.toBe('');
        expect(t.short.length, `${e.id} ${locale} short`).toBeLessThanOrEqual(160);
        expect(t.long.length, `${e.id} ${locale} long`).toBeGreaterThan(t.short.length / 2);
        expect(t.long.length, `${e.id} ${locale} long`).toBeLessThanOrEqual(600);
      }
      expect(Boolean(e.es.play), `${e.id} play`).toBe(Boolean(e.en.play));
    }
  });

  it('los enlaces van a Tolkien Gateway', () => {
    for (const entry of tolkienGlossary('en')) {
      if (entry.link) expect(entry.link).toMatch(/^https:\/\/tolkiengateway\.net\/wiki\//);
    }
    expect(tolkienEntry('the-shire', 'es')?.link).toContain('The%20Shire');
  });

  it('muestra el nombre en el idioma pedido y el original en inglés', () => {
    const shire = tolkienEntry('the-shire', 'es');
    expect(shire?.name).toBe('La Comarca');
    expect(shire?.originalName).toBe('The Shire');
    expect(tolkienEntry('the-shire', 'en')?.name).toBe('The Shire');
  });
});

describe('Glosario de la Tierra Media: búsqueda', () => {
  it('encuentra por nombre en ambos idiomas, sin tildes ni mayúsculas', () => {
    expect(searchTolkienGlossary('comarca', 'es')[0]?.id).toBe('the-shire');
    expect(searchTolkienGlossary('shire', 'es')[0]?.id).toBe('the-shire');
    expect(searchTolkienGlossary('BREE', 'en')[0]?.id).toBe('bree');
    expect(searchTolkienGlossary('dunedain', 'es')[0]?.id).toBe('dunedain');
    expect(searchTolkienGlossary('cirdan', 'en')[0]?.id).toBe('cirdan');
  });

  it('encuentra por alias', () => {
    expect(searchTolkienGlossary('Imladris', 'es')[0]?.id).toBe('rivendell');
    expect(searchTolkienGlossary('amon sul', 'es')[0]?.id).toBe('weathertop');
    expect(searchTolkienGlossary('trasgos', 'es')[0]?.id).toBe('orcs');
  });

  it('filtra por categoría y sin texto devuelve la categoría entera', () => {
    const places = searchTolkienGlossary('', 'es', 'places');
    expect(places.length).toBe(tolkienCategoryCounts().places);
    expect(places.every((e) => e.category === 'places')).toBe(true);
    expect(searchTolkienGlossary('bree', 'es', 'figures')).toEqual([]);
  });

  it('con 3 letras o más también busca en las descripciones', () => {
    const results = searchTolkienGlossary('dragón', 'es').map((e) => e.id);
    expect(results[0]).toBe('dragons');
    expect(results).toContain('smaug');
  });
});

describe('Glosario de la Tierra Media: términos en un texto', () => {
  it('enlaza nombres propios con sus posiciones', () => {
    const text = 'Partimos de Bree hacia Rivendel por el Camino del Este.';
    const found = findTolkienTerms(text);
    expect(found.map((m) => m.id)).toEqual(['bree', 'rivendell', 'east-road']);
    for (const m of found) expect(text.slice(m.start, m.end)).toBe(m.text);
  });

  it('prefiere la coincidencia más larga y no solapa', () => {
    const found = findTolkienTerms('Cenamos en El Poney Pisador.');
    expect(found).toHaveLength(1);
    expect(found[0]?.id).toBe('prancing-pony');
  });

  it('ignora tildes pero exige mayúscula inicial y palabra completa', () => {
    expect(findTolkienTerms('Cruzaron Amon Sul de noche.').map((m) => m.id)).toEqual([
      'weathertop',
    ]);
    expect(findTolkienTerms('Bajaron al valle.')).toEqual([]);
    expect(findTolkienTerms('Breeland y Brees')).toEqual([]);
  });

  it('respeta cada mayúscula del nombre, no solo la del principio de la frase', () => {
    expect(findTolkienTerms('El enemigo esquiva o detiene el golpe.')).toEqual([]);
    expect(findTolkienTerms('Temen al Enemigo.').map((m) => m.id)).toEqual(['the-enemy']);
    expect(findTolkienTerms('El Enemigo despierta.').map((m) => m.id)).toEqual(['the-enemy']);
  });

  it('no enlaza términos del juego ni palabras comunes', () => {
    expect(findTolkienTerms('Gasta Esperanza y gana Sombra. Hombres armados.')).toEqual([]);
  });

  it('cada entrada una sola vez salvo que se pidan todas', () => {
    const text = 'Bree es grande. Bree tiene posada.';
    expect(findTolkienTerms(text)).toHaveLength(1);
    expect(findTolkienTerms(text, { all: true })).toHaveLength(2);
  });
});
