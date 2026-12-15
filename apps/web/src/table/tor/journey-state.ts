/**
 * Estado del viaje para el panel «Viaje» (docs/09 §6): en qué punto está y qué toca ahora.
 *
 * La Compañía llega ya movida en la respuesta de la tirada, pero sus dados 3D aún ruedan: mientras
 * tanto, el mapa y el panel enseñan el viaje como estaba (`shownJourney`), para no adelantar el
 * resultado. Todo es puro: se prueba sin navegador.
 */
import { type Locale, mapPlaceName } from '@gme/content';
import type { JourneyEvent } from '@gme/engine';
import type { OracleEvent, TorCompany } from '../../lib/types.ts';

export type Journey = NonNullable<TorCompany['journey']>;

/** El viaje sin lo que aún esconden los dados que ruedan. */
export function shownJourney(
  journey: Journey,
  events: readonly OracleEvent[],
  veiled: ReadonlySet<string>,
): Journey {
  if (veiled.size === 0) return journey;
  let { progress, days, stops } = journey;
  for (const event of events) {
    if (event.kind !== 'systemRoll' || !veiled.has(event.id)) continue;
    const v = event.value;
    if (v.action === 'roll' && v.march) {
      progress = Math.min(progress, v.march.from);
      days = Math.min(days, v.march.totalDays - v.march.days);
    } else if (v.action === 'journeyEvent') {
      stops = stops.filter((s) => s.eventId !== event.id);
    }
  }
  if (progress === journey.progress && days === journey.days && stops === journey.stops) {
    return journey;
  }
  return { ...journey, progress, days, stops };
}

/**
 * Qué toca ahora: contar el camino (`unset`), salir (`start`), el suceso de este hexágono
 * (`event`), la siguiente marcha (`road`), la Fatiga al final de una etapa (`legEnd`) o la del
 * final del viaje (`arrived`).
 */
export type JourneyStep = 'unset' | 'start' | 'event' | 'road' | 'legEnd' | 'arrived';

export function journeyStep(j: Journey): JourneyStep {
  if (j.hexes === 0) return 'unset';
  if (j.progress >= j.hexes) return 'arrived';
  if (j.progress === 0) return 'start';
  if (j.legs.includes(j.progress)) return 'legEnd';
  return j.stops.some((s) => s.hex === j.progress) ? 'road' : 'event';
}

/** La etapa en curso (desde 1) y cuántas hay. */
export function journeyLeg(j: Journey): { leg: number; legs: number } {
  const legs = Math.max(1, j.legs.length);
  const index = j.legs.findIndex((end) => end > j.progress);
  return { leg: index === -1 ? legs : index + 1, legs };
}

/** Sucesos que ayudan (verde) o estorban (rojo), para marcarlos en el mapa y en la tira. */
export const GOOD_EVENTS: ReadonlySet<JourneyEvent> = new Set([
  'short-cut',
  'chance-meeting',
  'joyful-sight',
]);

/** Los lugares con nombre de la ruta, con su hexágono. */
export function namedWaypoints(
  j: Pick<Journey, 'waypoints'>,
  locale: Locale,
): { place: string; name: string; hex: number }[] {
  return j.waypoints.flatMap((w) => {
    const name = mapPlaceName(w.place, locale);
    return name ? [{ place: w.place, name, hex: w.hex }] : [];
  });
}
