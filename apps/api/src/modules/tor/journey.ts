/**
 * Preparar el viaje de la Compañía (docs/09 §6): con dos lugares del mapa de Eriador, la ruta más
 * corta en días; si no, los hexágonos que cuente la mesa. Cambiar el origen o el destino empieza un
 * viaje nuevo; el resto (estación, días, dónde va la Compañía) se corrige sin perder lo andado.
 */
import { findRoute, resolveMapPlace } from '@gme/content';
import { TorJourney, type TorJourneyUpdate } from '@gme/contracts';
import * as engine from '@gme/engine';
import type { z } from 'zod';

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

export function updateJourney(current: Journey | null, body: JourneyUpdate): Journey {
  const base = current ?? TorJourney.parse({ from: '', to: '', days: 0, nextTargetIndex: 0 });
  const from = body.from ?? base.from;
  const to = body.to ?? base.to;
  let next: Journey = { ...base, from, to, season: body.season ?? base.season };
  if (current === null || from !== base.from || to !== base.to) {
    const route = mapRoute(from, to);
    next = {
      ...next,
      ...(route ?? manualRoute(body.hexes ?? 0, body.hardHexes ?? 0)),
      progress: 0,
      days: 0,
      stops: [],
    };
  } else if (
    next.waypoints.length === 0 &&
    (body.hexes !== undefined || body.hardHexes !== undefined)
  ) {
    const hard = body.hardHexes ?? next.terrain.filter((t) => t === 'hard').length;
    next = { ...next, ...manualRoute(body.hexes ?? next.hexes, hard) };
  }
  if (body.days !== undefined) next.days = body.days;
  if (body.progress !== undefined) next.progress = body.progress;
  next.progress = Math.min(next.progress, next.hexes);
  next.stops = next.stops.filter((s) => s.hex <= next.hexes);
  return next;
}
