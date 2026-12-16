import { describe, expect, it } from 'vitest';
import { DIMINISHERS, parseDiminisher, scaleDown } from '../src/prepared.ts';

describe('Disminuidor (p. 157–158)', () => {
  it('entiende fracciones, decimales y porcentajes', () => {
    expect(DIMINISHERS.map(parseDiminisher)).toEqual([1 / 2, 1 / 3, 1 / 4, 1 / 5]);
    expect(parseDiminisher(' 2 / 3 ')).toBeCloseTo(2 / 3);
    expect(parseDiminisher('0,5')).toBe(0.5);
    expect(parseDiminisher('.25')).toBe(0.25);
    expect(parseDiminisher('33%')).toBeCloseTo(0.33);
    expect(parseDiminisher('1')).toBe(1);
  });

  it('rechaza lo que no reduce', () => {
    for (const bad of [null, '', '3/2', '1/0', '0', 'un tercio', '50', '-1/2', '%'])
      expect(parseDiminisher(bad)).toBeNull();
  });

  it('reduce las cifras del libro sin dejarlas en nada', () => {
    const third = 1 / 3;
    expect(scaleDown(70, third)).toBe(23);
    expect(scaleDown(6, third)).toBe(2);
    expect(scaleDown(1, third)).toBe(1);
    expect(scaleDown(0, third)).toBe(0);
  });
});
