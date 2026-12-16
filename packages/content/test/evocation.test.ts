import { describe, expect, it } from 'vitest';
import { EVOCATIONS, evocationOf } from '../src/evocation.ts';
import { PACK_EN } from '../src/packs/en.ts';
import { PACK_ES } from '../src/packs/es.ts';

describe('lo que evoca una palabra de inspiración', () => {
  it.each([
    ['Quemar', 'fire'],
    ['El mar', 'water'],
    ['Furiosamente', 'storm'],
    ['Un juramento', 'bind'],
    ['Cañón', 'earth'],
    ['Oculto', 'shadow'],
    ['Sin esperanza', 'decay'],
    ['Esperanzadamente', 'light'],
    ['Brújula', 'road'],
    ['Bruja', 'magic'],
    ['Una promesa', 'bind'],
    ['Las armas', 'steel'],
  ] as const)('%s → %s', (word, expected) => {
    expect(evocationOf(word, 'es')).toBe(expected);
  });

  it.each([
    ['Burn', 'fire'],
    ['Forget', 'sand'],
    ['Forge', 'steel'],
    ['Explore', 'road'],
    ['Loyalty', 'warmth'],
    ['Treasure', 'gold'],
  ] as const)('%s → %s', (word, expected) => {
    expect(evocationOf(word, 'en')).toBe(expected);
  });

  it('distingue raíces de palabras enteras: «Marchito» no es el mar', () => {
    expect(evocationOf('Marchito', 'es')).toBe('decay');
    expect(evocationOf('Mar', 'es')).toBe('water');
  });

  it('con tablas en inglés en una partida en español también acierta', () => {
    expect(evocationOf('Storm', 'es')).toBe('storm');
  });

  it('lo que no conoce no evoca nada en particular', () => {
    expect(evocationOf('Zzz', 'es')).toBeNull();
    expect(evocationOf('', 'en')).toBeNull();
  });

  it('cubre casi todas las palabras de las tablas propias, con todos los temas', () => {
    for (const [pack, locale] of [
      [PACK_ES, 'es'],
      [PACK_EN, 'en'],
    ] as const) {
      const words = [...new Set(pack.tables.flatMap((t) => t.columns.flat()))];
      const themes = words.map((w) => evocationOf(w, locale));
      const known = themes.filter((x) => x !== null);
      expect(known.length / words.length).toBeGreaterThan(0.85);
      expect(new Set(known)).toEqual(new Set(EVOCATIONS));
    }
  });
});
