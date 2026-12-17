import { ERIADOR_BOUNDS, ERIADOR_PLACES, findRoute } from '@gme/content';
import { describe, expect, it } from 'vitest';
import type { OracleEvent } from '../src/lib/types.ts';
import {
  type Journey,
  journeyLeg,
  journeyStep,
  namedWaypoints,
  shownJourney,
} from '../src/table/tor/journey-state.ts';
import {
  edgeArrow,
  frameBox,
  perilPath,
  perilStain,
  pointAtHex,
  routePath,
} from '../src/three/map/route.ts';
import {
  coastDistance,
  riverAt,
  sample,
  terrainMesh,
  treeSpots,
} from '../src/three/map/terrain.ts';
import { fateEvent } from './fixtures.ts';

const id = (seq: number) => `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;

function tor(value: object, seq: number): OracleEvent {
  return {
    ...fateEvent({ id: id(seq), seq }),
    kind: 'systemRoll',
    input: { action: (value as { action: string }).action },
    value,
    rolls: [],
  } as unknown as OracleEvent;
}

const route = findRoute('bree', 'rivendell');
if (!route) throw new Error('Sin ruta de Bree a Rivendel');

const journey = (over: Partial<Journey> = {}): Journey => ({
  from: 'Bree',
  to: 'Rivendel',
  days: 0,
  nextTargetIndex: 0,
  waypoints: route.waypoints,
  hexes: route.hexes,
  terrain: route.terrain,
  legs: route.legs,
  progress: 0,
  season: 'summer',
  stops: [],
  mounted: false,
  forced: false,
  halfDay: false,
  perils: [],
  pending: null,
  ...over,
});

const march = (from: number, to: number, seq: number) =>
  tor(
    {
      action: 'roll',
      march: {
        advance: to - from,
        from,
        to,
        hexes: route.hexes,
        legEnd: 15,
        arrived: false,
        finished: false,
        days: to - from,
        totalDays: to,
      },
    },
    seq,
  );

describe('viaje: lo que se enseña mientras ruedan los dados', () => {
  it('sin dados rodando, el viaje tal cual', () => {
    const j = journey({ progress: 4, days: 4 });
    expect(shownJourney(j, [], new Set())).toBe(j);
  });

  it('la Compañía espera en su sitio hasta que paran los dados de la Marcha', () => {
    const j = journey({ progress: 8, days: 8 });
    const events = [march(4, 8, 2)];
    expect(shownJourney(j, events, new Set([id(2)]))).toMatchObject({ progress: 4, days: 4 });
    expect(shownJourney(j, events, new Set())).toMatchObject({ progress: 8, days: 8 });
  });

  it('el alfiler del suceso espera también', () => {
    const j = journey({
      progress: 4,
      stops: [
        { hex: 2, event: 'mishap', eventId: id(1) },
        { hex: 4, event: 'short-cut', eventId: id(3) },
      ],
    });
    const events = [tor({ action: 'journeyEvent', event: 'short-cut' }, 3)];
    expect(shownJourney(j, events, new Set([id(3)])).stops.map((s) => s.hex)).toEqual([2]);
  });

  it('ni los días, ni el suceso por resolver, ni la Zona Peligrosa se adelantan', () => {
    const area = { name: 'Las Ciénagas', from: 4, to: 6, rating: 2, left: 1 };
    const j = journey({
      progress: 4,
      days: 5,
      perils: [area],
      stops: [{ hex: 4, event: 'short-cut', eventId: id(3) }],
      pending: {
        eventId: id(3),
        event: 'short-cut',
        skill: 'explore',
        dice: -1,
        heroId: null,
        targets: [],
      },
    });
    const rolling = shownJourney(
      j,
      [tor({ action: 'journeyEvent', event: 'short-cut', hex: 4 }, 3)],
      new Set([id(3)]),
    );
    expect(rolling).toMatchObject({ pending: null, stops: [], perils: [{ left: 2 }] });

    const resolved = { eventId: id(3), event: 'short-cut', applies: true, days: -1, totalDays: 4 };
    const solved = journey({ progress: 4, days: 4 });
    const roll = tor({ action: 'roll', march: null, journeyEvent: resolved }, 5);
    expect(shownJourney(solved, [roll], new Set([id(5)])).days).toBe(5);
    expect(shownJourney(solved, [roll], new Set()).days).toBe(4);
  });
});

describe('viaje: qué toca ahora', () => {
  it('sale, marcha, suceso, fin de etapa y llegada', () => {
    expect(journeyStep(journey({ hexes: 0, terrain: [], legs: [] }))).toBe('unset');
    expect(journeyStep(journey())).toBe('start');
    expect(journeyStep(journey({ progress: 4 }))).toBe('event');
    expect(
      journeyStep(journey({ progress: 4, stops: [{ hex: 4, event: 'mishap', eventId: id(1) }] })),
    ).toBe('road');
    expect(journeyStep(journey({ progress: route.legs[0] ?? 0 }))).toBe('legEnd');
    expect(journeyStep(journey({ progress: route.hexes }))).toBe('arrived');
  });

  it('una Zona Peligrosa pide todos sus sucesos, y cada suceso su tirada', () => {
    const area = { name: '', from: 3, to: 5, rating: 2, left: 1 };
    const stops = [{ hex: 3, event: 'mishap' as const, eventId: id(1) }];
    expect(journeyStep(journey({ progress: 3, stops, perils: [area] }))).toBe('event');
    expect(journeyStep(journey({ progress: 3, stops, perils: [{ ...area, left: 0 }] }))).toBe(
      'road',
    );
    const pending = {
      eventId: id(1),
      event: 'mishap' as const,
      skill: 'explore' as const,
      dice: 0,
      heroId: null,
      targets: [],
    };
    expect(journeyStep(journey({ progress: 3, stops, perils: [area], pending }))).toBe('resolve');
  });

  it('dice en qué etapa va', () => {
    expect(journeyLeg(journey())).toEqual({ leg: 1, legs: 2 });
    expect(journeyLeg(journey({ progress: (route.legs[0] ?? 0) + 1 }))).toEqual({
      leg: 2,
      legs: 2,
    });
    expect(journeyLeg(journey({ progress: route.hexes }))).toEqual({ leg: 2, legs: 2 });
  });

  it('nombra los lugares de la ruta, sin los cruces', () => {
    const names = namedWaypoints(journey(), 'es');
    expect(names[0]).toMatchObject({ name: 'Bree', hex: 0 });
    expect(names.at(-1)).toMatchObject({ name: 'Rivendel', hex: route.hexes });
    expect(names.some((w) => w.place.startsWith('east-road'))).toBe(false);
  });
});

describe('maqueta: ruta', () => {
  const path = routePath(route.waypoints);

  it('pasa por cada lugar del camino, con sus hexágonos en orden', () => {
    expect(path[0]).toMatchObject({ x: 0, y: 0, hex: 0 });
    expect(path.at(-1)?.hex).toBe(route.hexes);
    for (let i = 1; i < path.length; i += 1) {
      expect(path[i]?.hex ?? 0).toBeGreaterThanOrEqual(path[i - 1]?.hex ?? 0);
    }
  });

  it('pone a la Compañía en su hexágono, mirando hacia donde va', () => {
    const start = pointAtHex(path, 0);
    expect(start.x).toBeCloseTo(0);
    const end = pointAtHex(path, route.hexes);
    expect(end.x).toBeCloseTo(27);
    // De Bree a Rivendel se va hacia el este.
    expect(Math.cos(pointAtHex(path, 10).heading)).toBeGreaterThan(0.5);
  });

  it('encuadra la ruta con margen, dentro del mapa', () => {
    const box = frameBox(path);
    expect(box.minX).toBeLessThan(0);
    expect(box.maxX).toBeGreaterThan(27);
    expect(box.maxX - box.minX).toBeGreaterThanOrEqual(14);
    expect(box.minY).toBeGreaterThanOrEqual(ERIADOR_BOUNDS.minY);
    expect(frameBox([])).toEqual({ ...ERIADOR_BOUNDS });
  });

  it('una Zona Peligrosa ocupa sus hexágonos, sin salirse del camino', () => {
    const zone = perilPath(path, 4, 6);
    const start = pointAtHex(path, 3.5);
    const end = pointAtHex(path, 6.5);
    expect(zone[0]).toMatchObject({ x: start.x, y: start.y });
    expect(zone.at(-1)).toMatchObject({ x: end.x, y: end.y });
    const tail = perilPath(path, route.hexes, route.hexes);
    expect(tail.at(-1)?.x).toBeCloseTo(27);
    expect(perilPath([], 1, 2)).toEqual([]);
    expect(perilPath(path, 90, 92)).toEqual([]);
  });

  it('la mancha es plena en el camino y se acaba a los lados', () => {
    const zone = perilPath(path, 4, 6);
    const inside = pointAtHex(path, 5);
    const outside = pointAtHex(path, 12);
    expect(perilStain(zone, inside.x, inside.y, 0)).toBe(1);
    expect(perilStain(zone, inside.x, inside.y - 4, 1)).toBe(0);
    expect(perilStain(zone, outside.x, outside.y, 1)).toBe(0);
    expect(perilStain([], 0, 0, 1)).toBe(0);
  });

  it('las flechas hacia lo lejano quedan en el borde', () => {
    const east = edgeArrow({ x: 80, y: 20 });
    expect(east.x).toBeGreaterThan(ERIADOR_BOUNDS.maxX - 3);
    expect(east.x).toBeLessThan(ERIADOR_BOUNDS.maxX);
    const west = edgeArrow({ x: -90, y: 0 });
    expect(west.x).toBeLessThan(ERIADOR_BOUNDS.minX + 3);
  });
});

describe('maqueta: relieve', () => {
  it('los lugares están en tierra firme, sobre el agua', () => {
    const wet = ERIADOR_PLACES.filter(
      (p) => p.kind !== 'crossing' && (coastDistance(p.x, p.y) <= 0 || sample(p.x, p.y).water),
    ).map((p) => p.id);
    expect(wet).toEqual([]);
  });

  it('los puentes y vados cruzan un río', () => {
    const dry = ERIADOR_PLACES.filter((p) => p.kind === 'crossing' && riverAt(p.x, p.y) < 0.5);
    expect(dry.map((p) => p.id)).toEqual([]);
  });

  it('hay mar al oeste y montañas al este', () => {
    expect(sample(-37, 10).water).toBe(true);
    expect(sample(31.5, 0).height).toBeGreaterThan(1.5);
    expect(sample(31.5, 0).rock).toBeGreaterThan(0.5);
  });

  it('la malla y los árboles salen siempre iguales', () => {
    const mesh = terrainMesh(2);
    expect(mesh.positions.length % 9).toBe(0);
    expect(mesh.colors.length).toBe(mesh.positions.length);
    expect(Number.isFinite(mesh.positions.reduce((a, b) => a + b, 0))).toBe(true);
    const trees = treeSpots();
    expect(trees.length).toBeGreaterThan(100);
    expect(trees.length).toBeLessThan(2500);
    expect(treeSpots()[0]).toEqual(trees[0]);
  });
});
