import { describe, expect, it } from 'vitest';
import {
  journeyDays,
  journeyLegs,
  marchAdvance,
  marchStep,
  terrainAt,
  type TorHexTerrain,
} from '../src/index.ts';

describe('TOR: Tirada de Marcha', () => {
  it('fallo: 2 hexágonos en primavera o verano, 1 en otoño o invierno; éxito: 3 + iconos', () => {
    expect(marchAdvance({ success: false, icons: 0 }, 'summer')).toBe(2);
    expect(marchAdvance({ success: false, icons: 2 }, 'winter')).toBe(1);
    expect(marchAdvance({ success: true, icons: 0 }, 'winter')).toBe(3);
    expect(marchAdvance({ success: true, icons: 2 }, 'summer')).toBe(5);
  });

  it('un viaje corto es una sola etapa; uno largo se reparte en etapas de 20 como mucho', () => {
    expect(journeyLegs(0)).toEqual([]);
    expect(journeyLegs(12)).toEqual([12]);
    expect(journeyLegs(20)).toEqual([20]);
    expect(journeyLegs(27)).toEqual([14, 27]);
    const legs = journeyLegs(61);
    expect(legs).toHaveLength(4);
    expect(legs.at(-1)).toBe(61);
    legs.forEach((end, i) => {
      expect(end - (legs[i - 1] ?? 0)).toBeLessThanOrEqual(20);
    });
  });

  it('el corte prefiere un lugar del camino cercano', () => {
    expect(journeyLegs(27, [4, 10, 19, 27])).toEqual([10, 27]);
    // Ningún lugar cerca del reparto justo: corta por la mitad.
    expect(journeyLegs(27, [2, 25])).toEqual([14, 27]);
    // Un lugar a 20 de la salida sirve si lo que queda cabe en una etapa.
    expect(journeyLegs(36, [20])).toEqual([20, 36]);
  });

  it('cuenta los días: uno por hexágono y otro por cada hexágono difícil', () => {
    const terrain: TorHexTerrain[] = ['road', 'road', 'hard', 'hard', 'open'];
    expect(journeyDays(terrain, 0, 5)).toBe(7);
    expect(journeyDays(terrain, 2, 4)).toBe(4);
    expect(terrainAt(terrain, 0)).toBe('road');
    expect(terrainAt(terrain, 3)).toBe('hard');
    expect(terrainAt(terrain, 9)).toBe('open');
  });

  it('avanza hasta el suceso o llega al final de la etapa', () => {
    const terrain: TorHexTerrain[] = Array.from({ length: 27 }, () => 'road');
    const base = { hexes: 27, legs: [14, 27], terrain, season: 'summer' as const };
    expect(marchStep({ ...base, progress: 0 }, { success: true, icons: 1 })).toEqual({
      advance: 4,
      from: 0,
      to: 4,
      legEnd: 14,
      arrived: false,
      finished: false,
      days: 4,
    });
    const leg = marchStep({ ...base, progress: 12 }, { success: false, icons: 0 });
    expect(leg).toMatchObject({ to: 14, arrived: true, finished: false });
    const end = marchStep({ ...base, progress: 14 }, { success: true, icons: 3 });
    expect(end).toMatchObject({ advance: 6, to: 20, arrived: false });
    const last = marchStep({ ...base, progress: 25 }, { success: true, icons: 0 });
    expect(last).toMatchObject({ to: 27, arrived: true, finished: true, days: 2 });
  });
});
