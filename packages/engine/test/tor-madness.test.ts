import { describe, expect, it } from 'vitest';
import {
  atMadness,
  boutOfMadness,
  fallenToShadow,
  hardenWill,
  pathFlaws,
  type TorShadowHero,
} from '../src/tor/madness.ts';

const pia = (patch: Partial<TorShadowHero> = {}): TorShadowHero => ({
  name: 'Pía',
  calling: 'treasure-hunter',
  flaws: [],
  shadow: 8,
  shadowScars: 2,
  maxHope: 10,
  ...patch,
});

describe('TOR: locura y Sendero de la Sombra', () => {
  it('al borde de la locura con la Sombra (puntos + cicatrices) en la Esperanza máxima', () => {
    expect(atMadness(pia())).toBe(true);
    expect(atMadness(pia({ shadow: 7 }))).toBe(false);
  });

  it('el ataque quita los puntos de Sombra y da el primer Defecto del Sendero', () => {
    const { value, trace } = boutOfMadness(pia(), 'greed');
    expect(value).toEqual({
      shadowPath: 'dragon-sickness',
      flaw: 'grasping',
      step: 1,
      removed: 8,
      source: 'greed',
      bout: 'lust',
      lastStep: false,
    });
    expect(trace.map((s) => s.rule)).toEqual(['TOR.MADNESS']);
  });

  it('avanza en orden, cuenta solo los Defectos de su Sendero y sin origen sugiere una agresión', () => {
    const { value } = boutOfMadness(pia({ flaws: ['grasping', 'Bocazas', 'mistrustful'] }), null);
    expect(value).toMatchObject({ flaw: 'deceitful', step: 3, bout: 'aggression' });
    expect(pathFlaws('treasure-hunter', ['Bocazas', 'grasping'])).toEqual(['grasping']);
    const last = boutOfMadness(pia({ flaws: ['grasping', 'mistrustful', 'deceitful'] }), 'dread');
    expect(last.value).toMatchObject({ flaw: 'thieving', step: 4, lastStep: true, bout: 'fear' });
  });

  it('no hay ataque antes del límite ni después de el Sendero completo: cae ante la Sombra', () => {
    expect(() => boutOfMadness(pia({ shadow: 3 }), null)).toThrow(/aún no está al borde/);
    const fallen = pia({ flaws: ['grasping', 'mistrustful', 'deceitful', 'thieving'] });
    expect(fallenToShadow(fallen)).toBe(true);
    expect(() => boutOfMadness(fallen, null)).toThrow(/cae ante la Sombra/);
    expect(fallenToShadow({ ...fallen, shadow: 0 })).toBe(false);
  });

  it('endurecer la voluntad cambia toda la Sombra por una cicatriz, solo antes del límite', () => {
    const { value, trace } = hardenWill(pia({ shadow: 5 }));
    expect(value).toEqual({ removed: 5, scars: 3 });
    expect(trace.map((s) => s.rule)).toEqual(['TOR.HARDEN_WILL']);
    expect(() => hardenWill(pia())).toThrow(/solo le queda un ataque/);
    expect(() => hardenWill(pia({ shadow: 0 }))).toThrow(/no tiene Sombra/);
  });
});
