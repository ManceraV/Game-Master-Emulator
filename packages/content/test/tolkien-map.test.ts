import { describe, expect, it } from 'vitest';
import {
  ERIADOR_BEYOND,
  ERIADOR_BOUNDS,
  ERIADOR_LINKS,
  ERIADOR_PLACES,
  findRoute,
  MAP_DESTINATIONS,
  mapPlaceName,
  resolveMapPlace,
  tolkienEntry,
} from '../src/index.ts';

describe('Mapa de Eriador', () => {
  it('cada lugar está dentro del mapa y tiene nombre (salvo los cruces)', () => {
    const ids = new Set<string>();
    for (const place of ERIADOR_PLACES) {
      expect(ids.has(place.id), place.id).toBe(false);
      ids.add(place.id);
      expect(place.x).toBeGreaterThanOrEqual(ERIADOR_BOUNDS.minX);
      expect(place.x).toBeLessThanOrEqual(ERIADOR_BOUNDS.maxX);
      expect(place.y).toBeGreaterThanOrEqual(ERIADOR_BOUNDS.minY);
      expect(place.y).toBeLessThanOrEqual(ERIADOR_BOUNDS.maxY);
      if (place.kind === 'junction') expect(mapPlaceName(place.id, 'es')).toBeNull();
      else {
        expect(mapPlaceName(place.id, 'es'), place.id).toBeTruthy();
        expect(mapPlaceName(place.id, 'en'), place.id).toBeTruthy();
      }
    }
    for (const [a, b] of ERIADOR_LINKS) {
      expect(ids.has(a), a).toBe(true);
      expect(ids.has(b), b).toBe(true);
    }
    for (const far of ERIADOR_BEYOND) expect(tolkienEntry(far.id, 'es'), far.id).toBeTruthy();
  });

  it('todos los lugares se alcanzan desde Bree', () => {
    for (const id of MAP_DESTINATIONS) {
      if (id === 'bree') continue;
      expect(findRoute('bree', id), id).not.toBeNull();
    }
  });

  it('de Bree a Rivendel va por el Camino del Este y se parte en dos etapas', () => {
    const route = findRoute('bree', 'rivendell');
    expect(route).not.toBeNull();
    if (!route) return;
    expect(route.waypoints.map((w) => w.place)).toEqual([
      'bree',
      'east-road-midgewater',
      'east-road-weathertop',
      'lone-lands',
      'last-bridge',
      'east-road-trollshaws',
      'ford-of-bruinen',
      'rivendell',
    ]);
    expect(route.hexes).toBeGreaterThanOrEqual(25);
    expect(route.hexes).toBeLessThanOrEqual(32);
    expect(route.terrain).toHaveLength(route.hexes);
    expect(route.terrain.filter((t) => t === 'road').length).toBeGreaterThan(20);
    expect(route.legs).toHaveLength(2);
    expect(route.legs.at(-1)).toBe(route.hexes);
    // El corte cae en un lugar con nombre del camino.
    const cut = route.waypoints.find((w) => w.hex === route.legs[0]);
    expect(cut?.place).toBeDefined();
  });

  it('prefiere el camino aunque el atajo por el pantano tenga menos hexágonos', () => {
    const route = findRoute('bree', 'weathertop');
    expect(route?.waypoints.map((w) => w.place)).not.toContain('midgewater');
    expect(findRoute('bree', 'bree')).toBeNull();
    expect(findRoute('bree', 'erebor')).toBeNull();
  });

  it('reconoce los nombres en los dos idiomas, sin tildes ni artículo', () => {
    expect(resolveMapPlace('Rivendel')).toBe('rivendell');
    expect(resolveMapPlace('rivendell')).toBe('rivendell');
    expect(resolveMapPlace('La Comarca')).toBe('hobbiton');
    expect(resolveMapPlace('the shire')).toBe('hobbiton');
    expect(resolveMapPlace('Cima de los Vientos')).toBe('weathertop');
    expect(resolveMapPlace('annuminas')).toBe('annuminas');
    expect(resolveMapPlace('Puente del Brandivino')).toBe('brandywine-bridge');
    expect(resolveMapPlace('Vado del Bruinen')).toBe('ford-of-bruinen');
    expect(resolveMapPlace('El Poney Pisador')).toBe('bree');
    expect(resolveMapPlace('last-bridge')).toBe('last-bridge');
    expect(resolveMapPlace('Erebor')).toBeNull();
    expect(resolveMapPlace('una cueva cualquiera')).toBeNull();
    expect(resolveMapPlace('')).toBeNull();
  });
});
