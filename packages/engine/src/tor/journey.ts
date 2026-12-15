/**
 * La marcha de un viaje (reglas básicas p. 109-111; Strider Mode p. 16-17): el camino se cuenta en
 * hexágonos de 10 millas, cada Tirada de Marcha (VIAJAR) dice cuántos se avanzan hasta el próximo
 * suceso, y un viaje de más de 20 hexágonos se parte en etapas. Aquí solo hay cuentas: la ruta
 * sobre el mapa sale de @gme/content y el suceso de cada parada, de `journeyEvent` (strider.ts).
 */

/** Primavera y verano, u otoño e invierno: con mal tiempo una marcha fallida avanza menos. */
export const TOR_SEASONS = ['summer', 'winter'] as const;
export type TorSeason = (typeof TOR_SEASONS)[number];

/** Terreno de cada hexágono: el camino da (1d) al suceso; el difícil lo quita y alarga el día. */
export const TOR_HEX_TERRAINS = ['road', 'open', 'hard'] as const;
export type TorHexTerrain = (typeof TOR_HEX_TERRAINS)[number];

/** Una etapa no pasa de 20 hexágonos (p. 109). */
export const JOURNEY_LEG_HEXES = 20;
/** Un viaje no pasa de 200 hexágonos: cruzar Eriador entero son unos 80. */
export const JOURNEY_MAX_HEXES = 200;

/** Hexágonos que avanza una Tirada de Marcha: fallo 2 (1 en otoño o invierno); éxito 3 + iconos. */
export function marchAdvance(roll: { success: boolean; icons: number }, season: TorSeason): number {
  if (roll.success) return 3 + Math.max(0, roll.icons);
  return season === 'summer' ? 2 : 1;
}

/**
 * Dónde acaba cada etapa (hexágono acumulado; el último es el total). Si el viaje pasa de 20
 * hexágonos se reparte en etapas parecidas y, si puede, cada corte cae en un lugar del camino
 * (`places`: hexágono de cada lugar), a no más de 4 hexágonos del reparto justo.
 */
export function journeyLegs(hexes: number, places: readonly number[] = []): number[] {
  if (hexes <= 0) return [];
  const count = Math.ceil(hexes / JOURNEY_LEG_HEXES);
  const ends: number[] = [];
  let start = 0;
  for (let k = 1; k < count; k++) {
    const left = count - k;
    const ideal = start + (hexes - start) / (left + 1);
    const fits = (end: number) =>
      end > start && end - start <= JOURNEY_LEG_HEXES && hexes - end <= JOURNEY_LEG_HEXES * left;
    let end = Math.round(ideal);
    let best = Infinity;
    for (const place of places) {
      const gap = Math.abs(place - ideal);
      if (fits(place) && gap <= 4 && gap < best) {
        best = gap;
        end = place;
      }
    }
    if (!fits(end)) end = Math.min(start + JOURNEY_LEG_HEXES, Math.ceil(ideal));
    ends.push(end);
    start = end;
  }
  ends.push(hexes);
  return ends;
}

/** Días que cuesta recorrer los hexágonos `from`..`to`: uno por hexágono y otro más si es difícil. */
export function journeyDays(terrain: readonly TorHexTerrain[], from: number, to: number): number {
  let days = 0;
  for (let hex = from + 1; hex <= to; hex++) days += terrain[hex - 1] === 'hard' ? 2 : 1;
  return days;
}

export interface MarchState {
  hexes: number;
  progress: number;
  legs: readonly number[];
  terrain: readonly TorHexTerrain[];
  season: TorSeason;
}

export interface MarchStep {
  /** Lo que da la tirada (aunque sobre camino). */
  advance: number;
  from: number;
  to: number;
  /** Fin de la etapa en curso. */
  legEnd: number;
  /** La tirada llega al final de la etapa: no hay suceso, toca la Fatiga de la llegada. */
  arrived: boolean;
  /** Y era la última etapa: el viaje termina. */
  finished: boolean;
  /** Días de camino de este tramo. */
  days: number;
}

/** Aplica una Tirada de Marcha: si el avance llega al final de la etapa, se llega (p. 111). */
export function marchStep(state: MarchState, roll: { success: boolean; icons: number }): MarchStep {
  const advance = marchAdvance(roll, state.season);
  const legEnd = state.legs.find((end) => end > state.progress) ?? state.hexes;
  const arrived = state.progress + advance >= legEnd;
  const to = Math.min(state.progress + advance, legEnd);
  return {
    advance,
    from: state.progress,
    to,
    legEnd,
    arrived,
    finished: arrived && legEnd >= state.hexes,
    days: journeyDays(state.terrain, state.progress, to),
  };
}

/** Terreno del hexágono donde está la Compañía (el siguiente, si aún no ha salido). */
export function terrainAt(terrain: readonly TorHexTerrain[], progress: number): TorHexTerrain {
  return terrain[Math.max(0, progress - 1)] ?? 'open';
}
