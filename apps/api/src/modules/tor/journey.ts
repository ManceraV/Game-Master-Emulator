/**
 * Preparar el viaje de la Compañía (docs/09 §6): con dos lugares del mapa de Eriador, la ruta más
 * corta en días; si no, los hexágonos que cuente la mesa. Cambiar el origen o el destino empieza un
 * viaje nuevo; el resto (estación, días, dónde va la Compañía) se corrige sin perder lo andado.
 */
import { findRoute, resolveMapPlace } from '@gme/content';
import { TorJourney, type TorJourneyUpdate } from '@gme/contracts';
import * as engine from '@gme/engine';
import type { z } from 'zod';
import { ruleViolation } from '../../http/errors.ts';

export type Journey = z.output<typeof TorJourney>;
type JourneyUpdate = z.output<typeof TorJourneyUpdate>;

/** Hexágonos contados a mano: los difíciles, repartidos por el camino. */
function manualRoute(hexes: number, hardHexes: number) {
  const hard = Math.min(hardHexes, hexes);
  const terrain: engine.TorHexTerrain[] = Array.from({ length: hexes }, (_, i) =>
    Math.floor(((i + 1) * hard) / hexes) > Math.floor((i * hard) / hexes) ? 'hard' : 'open',
  );
  return { waypoints: [], hexes, terrain, legs: engine.journeyLegs(hexes) };
}

/** La ruta del mapa entre dos textos libres, si los dos nombran lugares del mapa. */
export function mapRoute(from: string, to: string) {
  const a = resolveMapPlace(from);
  const b = resolveMapPlace(to);
  return a && b ? findRoute(a, b) : null;
}

/**
 * Las Zonas Peligrosas nuevas, en orden de camino. Una que sigue igual conserva los sucesos que ya se
 * vivieron en ella. No pueden solaparse: en cada hexágono hay como mucho una.
 */
function updatePerils(
  current: Journey['perils'],
  perils: NonNullable<JourneyUpdate['perils']>,
): Journey['perils'] {
  const sorted = perils
    .map((p) => ({ ...p, to: Math.max(p.from, p.to) }))
    .sort((a, b) => a.from - b.from);
  if (sorted.some((p, i) => i > 0 && p.from <= (sorted[i - 1]?.to ?? 0))) {
    throw ruleViolation('Dos Zonas Peligrosas no pueden ocupar el mismo hexágono.');
  }
  return sorted.map((p) => {
    const same = current.find((c) => c.from === p.from && c.to === p.to && c.rating === p.rating);
    return { ...p, left: same?.left ?? p.rating };
  });
}

/** El camino dado hexágono a hexágono (el de una aventura pre-hecha, D35). */
const knownRoute = (terrain: engine.TorHexTerrain[]) => ({
  waypoints: [],
  hexes: terrain.length,
  terrain,
  legs: engine.journeyLegs(terrain.length),
});

/** La región por la que va la Compañía, si el viaje las lleva apuntadas. */
export function regionAt(journey: Journey | null): engine.TorRegion | undefined {
  const regions = journey?.regions ?? [];
  if (!journey || regions.length === 0) return undefined;
  return regions[Math.max(0, Math.min(journey.progress, regions.length) - 1)];
}

/** Cambiar el origen, el destino o el camino empieza un viaje nuevo. */
export const startsJourney = (current: Journey | null, body: JourneyUpdate): boolean =>
  current === null ||
  body.terrain !== undefined ||
  (body.from !== undefined && body.from !== current.from) ||
  (body.to !== undefined && body.to !== current.to);

export function updateJourney(current: Journey | null, body: JourneyUpdate): Journey {
  const base = current ?? TorJourney.parse({ from: '', to: '', days: 0, nextTargetIndex: 0 });
  const from = body.from ?? base.from;
  const to = body.to ?? base.to;
  let next: Journey = { ...base, from, to, season: body.season ?? base.season };
  if (startsJourney(current, body)) {
    const route = body.terrain ? knownRoute(body.terrain) : mapRoute(from, to);
    next = {
      ...next,
      ...(route ?? manualRoute(body.hexes ?? 0, body.hardHexes ?? 0)),
      regions: body.regions ?? [],
      progress: 0,
      days: 0,
      halfDay: false,
      stops: [],
      perils: [],
      pending: null,
    };
  } else if (
    next.waypoints.length === 0 &&
    (body.hexes !== undefined || body.hardHexes !== undefined)
  ) {
    const hard = body.hardHexes ?? next.terrain.filter((t) => t === 'hard').length;
    next = { ...next, ...manualRoute(body.hexes ?? next.hexes, hard) };
  }
  if (body.days !== undefined) next = { ...next, days: body.days, halfDay: false };
  // A caballo no hay marcha forzada: activar una quita la otra.
  if (body.mounted !== undefined) {
    next.mounted = body.mounted;
    if (body.mounted) next.forced = false;
  }
  if (body.forced !== undefined) {
    next.forced = body.forced;
    if (body.forced) next.mounted = false;
  }
  if (body.progress !== undefined) next.progress = body.progress;
  next.progress = Math.min(next.progress, next.hexes);
  next.stops = next.stops.filter((s) => s.hex <= next.hexes);
  if (body.perils) next.perils = updatePerils(next.perils, body.perils);
  next.perils = next.perils
    .filter((p) => p.from <= next.hexes)
    .map((p) => ({ ...p, to: Math.min(p.to, next.hexes) }));
  return next;
}
