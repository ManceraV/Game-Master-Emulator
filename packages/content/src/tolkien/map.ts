/**
 * Mapa de viaje de Eriador (docs/09 §6): lugares, caminos entre ellos y la ruta más corta en días.
 *
 * Es un mapa nuestro, no el del libro: coordenadas aproximadas en hexágonos de 10 millas (x hacia
 * el este, y hacia el norte, Bree en el origen), trazadas a partir de la geografía conocida del
 * mundo. Los nombres salen del glosario (data/places.ts) y, si un lugar no tiene entrada, de aquí.
 * La web dibuja la maqueta 3D con estos datos; la API y el MCP cuentan los hexágonos del viaje.
 */
import { JOURNEY_MAX_HEXES, journeyLegs, type TorHexTerrain } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { PLACES } from './data/places.ts';

/** Ciudad o pueblo; ruina; sitio notable; región (se viaja a su centro); vado o puente; cruce. */
export type MapPlaceKind = 'town' | 'ruin' | 'site' | 'region' | 'crossing' | 'junction';

export interface MapPlace {
  id: string;
  x: number;
  y: number;
  kind: MapPlaceKind;
  /** Nombre propio si no hay entrada en el glosario con este id. */
  name?: Readonly<Record<Locale, string>>;
}

/** Tramo entre dos lugares: camino, campo abierto o terreno difícil (bosque, colinas, pantano). */
export type MapLink = readonly [string, string, TorHexTerrain];

export const ERIADOR_BOUNDS = { minX: -38, maxX: 36, minY: -30, maxY: 24 } as const;

export const ERIADOR_PLACES: readonly MapPlace[] = [
  // Oeste: Lindon, los Puertos y las Montañas Azules.
  { id: 'lindon', x: -31, y: 6, kind: 'region' },
  { id: 'thorins-halls', x: -27, y: 9.5, kind: 'town' },
  { id: 'grey-havens', x: -24.5, y: 1.5, kind: 'town' },
  { id: 'tower-hills', x: -19.5, y: 1, kind: 'site' },
  // La Comarca.
  { id: 'michel-delving', x: -15.5, y: 0.2, kind: 'town' },
  { id: 'tuckborough', x: -12.8, y: -1.8, kind: 'town' },
  { id: 'hobbiton', x: -11.5, y: 1, kind: 'town' },
  {
    id: 'brandywine-bridge',
    x: -5,
    y: 0.3,
    kind: 'crossing',
    name: { es: 'Puente del Brandivino', en: 'Brandywine Bridge' },
  },
  { id: 'buckland', x: -4.2, y: -1.6, kind: 'town' },
  { id: 'sarn-ford', x: -7, y: -9, kind: 'crossing', name: { es: 'Vado Sarn', en: 'Sarn Ford' } },
  // Entre la Comarca y Bree.
  { id: 'old-forest', x: -3.2, y: -2.6, kind: 'region' },
  { id: 'barrow-downs', x: -1.5, y: -4.2, kind: 'region' },
  // Tierras de Bree.
  { id: 'bree', x: 0, y: 0, kind: 'town' },
  { id: 'staddle', x: 1.2, y: -0.8, kind: 'town' },
  { id: 'combe', x: 1.8, y: 0.4, kind: 'town' },
  { id: 'archet', x: 1.2, y: 1.6, kind: 'town' },
  { id: 'chetwood', x: 2.6, y: 2.4, kind: 'region' },
  // El Camino del Este hacia Rivendel.
  { id: 'east-road-midgewater', x: 5.5, y: -0.6, kind: 'junction' },
  { id: 'midgewater', x: 5.5, y: 2, kind: 'region' },
  { id: 'east-road-weathertop', x: 9.5, y: -0.2, kind: 'junction' },
  { id: 'weathertop', x: 10, y: 1.8, kind: 'site' },
  { id: 'lone-lands', x: 14, y: -0.4, kind: 'region' },
  {
    id: 'last-bridge',
    x: 19,
    y: 0,
    kind: 'crossing',
    name: { es: 'Último Puente', en: 'Last Bridge' },
  },
  { id: 'trollshaws', x: 21.5, y: 2.8, kind: 'region' },
  { id: 'east-road-trollshaws', x: 22, y: 0.4, kind: 'junction' },
  {
    id: 'ford-of-bruinen',
    x: 25,
    y: 1,
    kind: 'crossing',
    name: { es: 'Vado del Bruinen', en: 'Ford of Bruinen' },
  },
  { id: 'rivendell', x: 27, y: 2, kind: 'town' },
  // Norte: Fornost, Evendim y el antiguo Angmar.
  { id: 'fornost', x: 1, y: 11, kind: 'ruin' },
  { id: 'annuminas', x: -10, y: 11, kind: 'ruin' },
  { id: 'ettenmoors', x: 25, y: 8, kind: 'region' },
  { id: 'mount-gram', x: 27, y: 14, kind: 'site' },
  { id: 'angmar', x: 23.5, y: 18.5, kind: 'region' },
  // Sur: el Camino Verde hacia Tharbad, y Moria al pie de las Montañas Nubladas.
  { id: 'greenway-south', x: 0.6, y: -8, kind: 'junction' },
  { id: 'south-downs', x: 4, y: -6.5, kind: 'region' },
  { id: 'tharbad', x: 2, y: -24, kind: 'ruin' },
  { id: 'moria', x: 27.5, y: -21, kind: 'site' },
];

export const ERIADOR_LINKS: readonly MapLink[] = [
  // Camino del Este.
  ['grey-havens', 'tower-hills', 'road'],
  ['tower-hills', 'michel-delving', 'road'],
  ['michel-delving', 'hobbiton', 'road'],
  ['hobbiton', 'brandywine-bridge', 'road'],
  ['brandywine-bridge', 'bree', 'road'],
  ['bree', 'east-road-midgewater', 'road'],
  ['east-road-midgewater', 'east-road-weathertop', 'road'],
  ['east-road-weathertop', 'lone-lands', 'road'],
  ['lone-lands', 'last-bridge', 'road'],
  ['last-bridge', 'east-road-trollshaws', 'road'],
  ['east-road-trollshaws', 'ford-of-bruinen', 'road'],
  ['ford-of-bruinen', 'rivendell', 'open'],
  // La Comarca y Los Gamos.
  ['hobbiton', 'tuckborough', 'road'],
  ['michel-delving', 'tuckborough', 'road'],
  ['brandywine-bridge', 'buckland', 'road'],
  ['tuckborough', 'sarn-ford', 'open'],
  // Tierras de Bree.
  ['bree', 'staddle', 'road'],
  ['staddle', 'combe', 'road'],
  ['combe', 'archet', 'road'],
  ['bree', 'archet', 'road'],
  ['archet', 'chetwood', 'open'],
  // Atajos por tierras difíciles.
  ['buckland', 'old-forest', 'hard'],
  ['old-forest', 'barrow-downs', 'hard'],
  ['barrow-downs', 'bree', 'hard'],
  ['chetwood', 'midgewater', 'hard'],
  ['midgewater', 'weathertop', 'hard'],
  ['east-road-weathertop', 'weathertop', 'open'],
  // Norte.
  ['bree', 'fornost', 'road'],
  ['fornost', 'annuminas', 'open'],
  ['hobbiton', 'annuminas', 'open'],
  ['weathertop', 'fornost', 'hard'],
  // Este.
  ['last-bridge', 'trollshaws', 'hard'],
  ['trollshaws', 'east-road-trollshaws', 'hard'],
  ['trollshaws', 'ettenmoors', 'hard'],
  ['rivendell', 'ettenmoors', 'hard'],
  ['ettenmoors', 'mount-gram', 'hard'],
  ['ettenmoors', 'angmar', 'hard'],
  ['mount-gram', 'angmar', 'hard'],
  // Oeste.
  ['grey-havens', 'lindon', 'open'],
  ['grey-havens', 'thorins-halls', 'open'],
  // Sur.
  ['bree', 'greenway-south', 'road'],
  ['greenway-south', 'tharbad', 'road'],
  ['greenway-south', 'south-downs', 'open'],
  ['greenway-south', 'sarn-ford', 'open'],
  ['tharbad', 'moria', 'open'],
  ['rivendell', 'moria', 'hard'],
];

/** Lugares lejanos que el mapa no alcanza: una flecha en el borde señala hacia ellos. */
export const ERIADOR_BEYOND: readonly { id: string; x: number; y: number }[] = [
  { id: 'erebor', x: 80, y: 20 },
  { id: 'mirkwood', x: 70, y: 2 },
  { id: 'dol-guldur', x: 66, y: -22 },
  { id: 'rohan', x: 30, y: -60 },
  { id: 'gondor', x: 45, y: -85 },
  { id: 'mordor', x: 75, y: -80 },
  { id: 'undying-lands', x: -90, y: 0 },
];

/** Entradas del glosario que son una región o un lugar dentro de otro: se viaja a este. */
const ALIASES: Readonly<Record<string, string>> = {
  'the-shire': 'hobbiton',
  'bag-end': 'hobbiton',
  brandywine: 'brandywine-bridge',
  'bree-land': 'bree',
  'prancing-pony': 'bree',
  'weather-hills': 'weathertop',
  'north-downs': 'fornost',
  'lake-evendim': 'annuminas',
  'blue-mountains': 'thorins-halls',
};

/** Factor de rodeo: el camino va casi recto; el campo y el terreno difícil serpentean más. */
const WINDING: Readonly<Record<TorHexTerrain, number>> = { road: 1.05, open: 1.15, hard: 1.25 };

const PLACE_BY_ID = new Map(ERIADOR_PLACES.map((p) => [p.id, p]));
const GLOSSARY = new Map(PLACES.map((p) => [p.id, p]));

export function mapPlace(id: string): MapPlace | undefined {
  return PLACE_BY_ID.get(id);
}

/** Nombre de un lugar del mapa (o de una flecha lejana); `null` para un cruce sin nombre. */
export function mapPlaceName(id: string, locale: Locale): string | null {
  const own = PLACE_BY_ID.get(id)?.name;
  if (own) return own[locale];
  const entry = GLOSSARY.get(id);
  if (entry) return entry[locale].name.split(',')[0] ?? entry[locale].name;
  return null;
}

/** Hexágonos de un tramo (al menos uno). */
export function linkHexes(link: MapLink): number {
  const a = PLACE_BY_ID.get(link[0]);
  const b = PLACE_BY_ID.get(link[1]);
  if (!a || !b) return 1;
  return Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) * WINDING[link[2]]));
}

interface Edge {
  to: string;
  hexes: number;
  terrain: TorHexTerrain;
}

const GRAPH = (() => {
  const graph = new Map<string, Edge[]>();
  for (const link of ERIADOR_LINKS) {
    const hexes = linkHexes(link);
    for (const [from, to] of [
      [link[0], link[1]],
      [link[1], link[0]],
    ] as const) {
      const edges = graph.get(from) ?? [];
      edges.push({ to, hexes, terrain: link[2] });
      graph.set(from, edges);
    }
  }
  return graph;
})();

/** Coste de un tramo: los días que cuesta, con un poco de preferencia por el camino. */
const cost = (edge: Edge) =>
  edge.hexes * (edge.terrain === 'hard' ? 2 : 1) +
  (edge.terrain === 'road' ? 0 : 0.05 * edge.hexes);

export interface MapRoute {
  /** Lugares por los que pasa, del origen al destino, con el hexágono acumulado de cada uno. */
  waypoints: { place: string; hex: number }[];
  /** Terreno de cada hexágono (el primero es el 1; la salida no cuenta). */
  terrain: TorHexTerrain[];
  hexes: number;
  /** Fin de cada etapa de 20 hexágonos como mucho. */
  legs: number[];
}

/** La ruta más corta en días entre dos lugares del mapa (Dijkstra), o `null` si no la hay. */
export function findRoute(from: string, to: string): MapRoute | null {
  if (!PLACE_BY_ID.has(from) || !PLACE_BY_ID.has(to) || from === to) return null;
  const best = new Map<string, number>([[from, 0]]);
  const previous = new Map<string, { place: string; edge: Edge }>();
  const open = new Set([from]);
  while (open.size > 0) {
    let current = '';
    let lowest = Infinity;
    for (const id of open) {
      const value = best.get(id) ?? Infinity;
      if (value < lowest) {
        lowest = value;
        current = id;
      }
    }
    open.delete(current);
    if (current === to) break;
    for (const edge of GRAPH.get(current) ?? []) {
      const next = lowest + cost(edge);
      if (next < (best.get(edge.to) ?? Infinity)) {
        best.set(edge.to, next);
        previous.set(edge.to, { place: current, edge });
        open.add(edge.to);
      }
    }
  }
  if (!previous.has(to)) return null;
  const steps: { place: string; edge: Edge }[] = [];
  for (let at = to; at !== from;) {
    const step = previous.get(at);
    if (!step) return null;
    steps.unshift({ place: at, edge: step.edge });
    at = step.place;
  }
  const waypoints = [{ place: from, hex: 0 }];
  const terrain: TorHexTerrain[] = [];
  for (const step of steps) {
    for (let i = 0; i < step.edge.hexes; i++) terrain.push(step.edge.terrain);
    waypoints.push({ place: step.place, hex: terrain.length });
  }
  if (terrain.length > JOURNEY_MAX_HEXES) return null;
  const named = waypoints
    .filter((w) => PLACE_BY_ID.get(w.place)?.kind !== 'junction')
    .map((w) => w.hex);
  return { waypoints, terrain, hexes: terrain.length, legs: journeyLegs(terrain.length, named) };
}

/** Minúsculas, sin tildes ni artículo inicial: «La Comarca» y «comarca» son lo mismo. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/^\s*(the|el|la|los|las)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const NAME_INDEX = (() => {
  const index = new Map<string, string>();
  const add = (name: string, id: string) => {
    const key = normalize(name);
    if (key && !index.has(key)) index.set(key, id);
  };
  for (const place of ERIADOR_PLACES) {
    if (place.kind === 'junction') continue;
    add(place.id.replace(/-/g, ' '), place.id);
    if (place.name) for (const name of Object.values(place.name)) add(name, place.id);
  }
  for (const entry of PLACES) {
    const id = PLACE_BY_ID.has(entry.id) ? entry.id : ALIASES[entry.id];
    if (!id) continue;
    for (const name of [entry.es.name, entry.en.name, ...(entry.aka ?? [])]) {
      add(name, id);
      add(name.split(',')[0] ?? name, id);
    }
  }
  return index;
})();

/** El lugar del mapa que nombra un texto libre («Rivendel», «the Shire», «Bree»), o `null`. */
export function resolveMapPlace(text: string): string | null {
  const key = normalize(text);
  if (!key) return null;
  if (PLACE_BY_ID.has(text)) return text;
  return NAME_INDEX.get(key) ?? null;
}

/** Lugares a los que se puede viajar, para elegir en una lista. */
export const MAP_DESTINATIONS: readonly string[] = ERIADOR_PLACES.filter(
  (p) => p.kind !== 'junction',
).map((p) => p.id);
