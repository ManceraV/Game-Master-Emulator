import { describe, expect, it } from 'vitest';
import {
  countPerilEvent,
  holdingPeril,
  journeyDays,
  journeyLegs,
  marchAdvance,
  marchStep,
  resolveJourneyEvent,
  terrainAt,
  type TorHexTerrain,
  type TorPerilousArea,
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
      fatigue: 0,
      halfDay: false,
      peril: null,
    });
    const leg = marchStep({ ...base, progress: 12 }, { success: false, icons: 0 });
    expect(leg).toMatchObject({ to: 14, arrived: true, finished: false });
    const end = marchStep({ ...base, progress: 14 }, { success: true, icons: 3 });
    expect(end).toMatchObject({ advance: 6, to: 20, arrived: false });
    const last = marchStep({ ...base, progress: 25 }, { success: true, icons: 0 });
    expect(last).toMatchObject({ to: 27, arrived: true, finished: true, days: 2 });
  });

  it('a caballo, la mitad de días: el medio día se arrastra y el total se redondea hacia arriba', () => {
    const terrain: TorHexTerrain[] = ['road', 'open', 'hard', 'road', 'road', 'road'];
    expect(journeyDays(terrain, 0, 3, { mounted: true })).toBe(2);
    const base = { hexes: 6, legs: [6], terrain, season: 'winter' as const, mounted: true };
    // Un hexágono por fallo: medio día cada uno, pero el total siempre es un número entero.
    const first = marchStep({ ...base, progress: 0, days: 0 }, { success: false, icons: 0 });
    expect(first).toMatchObject({ to: 1, days: 1, halfDay: true });
    const second = marchStep(
      { ...base, progress: 1, days: 1, halfDay: true },
      { success: false, icons: 0 },
    );
    expect(second).toMatchObject({ to: 2, days: 0, halfDay: false });
    const third = marchStep({ ...base, progress: 2, days: 1 }, { success: true, icons: 0 });
    expect(third).toMatchObject({ to: 5, days: 2, halfDay: false });
  });
});

describe('TOR: Zonas Peligrosas', () => {
  const terrain: TorHexTerrain[] = Array.from({ length: 16 }, () => 'open');
  const marsh: TorPerilousArea = { name: 'Las Ciénagas', from: 4, to: 6, rating: 2, left: 2 };
  const base = { hexes: 16, legs: [16], terrain, season: 'summer' as const };

  it('la Compañía se para al entrar, aunque la tirada dé para más', () => {
    const step = marchStep({ ...base, progress: 2, perils: [marsh] }, { success: true, icons: 2 });
    expect(step).toMatchObject({ advance: 5, to: 4, arrived: false, peril: marsh });
    // Entra en terreno difícil: el hexágono de la zona cuesta dos días.
    expect(step.days).toBe(3);
    // Si no llega a entrar, la marcha es normal.
    const short = marchStep(
      { ...base, progress: 1, perils: [marsh] },
      { success: false, icons: 0 },
    );
    expect(short).toMatchObject({ to: 3, peril: null });
  });

  it('cada suceso acerca la salida; hasta entonces, la zona retiene', () => {
    expect(holdingPeril([marsh], 3)).toBeUndefined();
    expect(holdingPeril([marsh], 4)).toEqual(marsh);
    const once = countPerilEvent([marsh], 4);
    expect(once).toEqual([{ ...marsh, left: 1 }]);
    const twice = countPerilEvent(once, 4);
    expect(holdingPeril(twice, 4)).toBeUndefined();
    expect(countPerilEvent(twice, 4)).toEqual(twice);
    expect(countPerilEvent([marsh], 9)).toEqual([marsh]);
  });

  it('al salir, la marcha se cuenta desde el primer hexágono de fuera', () => {
    const done = { ...marsh, left: 0 };
    const step = marchStep({ ...base, progress: 4, perils: [done] }, { success: false, icons: 0 });
    expect(step).toMatchObject({ advance: 2, from: 4, to: 9, peril: null });
    // Dos hexágonos de zona (a dos días) y tres de fuera.
    expect(step.days).toBe(7);
    const mounted = marchStep(
      { ...base, progress: 4, perils: [done], mounted: true },
      { success: false, icons: 0 },
    );
    expect(mounted).toMatchObject({ days: 6, halfDay: true });
  });

  it('el terreno de la zona es difícil, salvo por el camino', () => {
    expect(terrainAt(terrain, 5, [marsh])).toBe('hard');
    expect(terrainAt(terrain, 7, [marsh])).toBe('open');
    expect(terrainAt(['road', 'road', 'road', 'road', 'road'], 5, [marsh])).toBe('road');
  });

  it('al final de una etapa se llega antes de entrar en la zona', () => {
    const area: TorPerilousArea = { ...marsh, from: 8, to: 9 };
    const step = marchStep(
      { ...base, legs: [8, 16], progress: 5, perils: [area] },
      { success: true, icons: 2 },
    );
    expect(step).toMatchObject({ to: 8, arrived: true, peril: null });
  });
});

describe('TOR: resolver un suceso de viaje', () => {
  it('el Percance suma un día al fallar; el Atajo lo quita al acertar', () => {
    expect(resolveJourneyEvent('mishap', false)).toEqual({
      applies: true,
      days: 1,
      effect: 'fatigue',
      amount: 1,
    });
    expect(resolveJourneyEvent('mishap', true)).toMatchObject({ applies: false, days: 0 });
    expect(resolveJourneyEvent('short-cut', true)).toEqual({
      applies: true,
      days: -1,
      effect: null,
      amount: 0,
    });
    expect(resolveJourneyEvent('short-cut', false)).toMatchObject({ applies: false, days: 0 });
  });

  it('los demás sucesos no cambian los días', () => {
    expect(resolveJourneyEvent('terrible-misfortune', false)).toMatchObject({ effect: 'wound' });
    expect(resolveJourneyEvent('despair', false, 'solo')).toMatchObject({
      effect: 'shadow',
      amount: 2,
    });
    expect(resolveJourneyEvent('despair', false, 'company')).toMatchObject({ amount: 1 });
    expect(resolveJourneyEvent('chance-meeting', true)).toMatchObject({ effect: 'noFatigue' });
    expect(resolveJourneyEvent('joyful-sight', true)).toMatchObject({ effect: 'hope' });
  });
});
