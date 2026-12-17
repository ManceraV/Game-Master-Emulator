/**
 * La ruta del viaje sobre la maqueta (docs/09 §6): una línea suavizada por los lugares del camino,
 * con el hexágono que corresponde a cada punto, para poner a la Compañía donde va y marcar las
 * paradas. Puro: sin Three.js.
 */
import { ERIADOR_BOUNDS, mapPlace } from '@gme/content';

export interface RoutePoint {
  x: number;
  y: number;
  hex: number;
}

export interface Waypoint {
  place: string;
  hex: number;
}

/** Catmull-Rom uniforme: pasa por cada lugar sin esquinas. */
const spline = (p0: number, p1: number, p2: number, p3: number, t: number): number =>
  0.5 *
  (2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/** Puntos de la ruta, unos tres por hexágono, con el hexágono de cada uno. */
export function routePath(waypoints: readonly Waypoint[]): RoutePoint[] {
  const nodes = waypoints.flatMap((w) => {
    const p = mapPlace(w.place);
    return p ? [{ x: p.x, y: p.y, hex: w.hex }] : [];
  });
  const first = nodes[0];
  if (!first || nodes.length < 2) return first ? [first] : [];
  const out: RoutePoint[] = [];
  for (let i = 0; i < nodes.length - 1; i += 1) {
    const p1 = nodes[i];
    const p2 = nodes[i + 1];
    if (!p1 || !p2) continue;
    const p0 = nodes[i - 1] ?? p1;
    const p3 = nodes[i + 2] ?? p2;
    const steps = Math.max(4, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 3));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      out.push({
        x: spline(p0.x, p1.x, p2.x, p3.x, t),
        y: spline(p0.y, p1.y, p2.y, p3.y, t),
        hex: p1.hex + (p2.hex - p1.hex) * t,
      });
    }
  }
  const last = nodes.at(-1);
  if (last) out.push(last);
  return out;
}

/** Dónde cae un hexágono en la ruta, y hacia dónde mira el camino ahí (radianes, 0 = este). */
export function pointAtHex(
  path: readonly RoutePoint[],
  hex: number,
): { x: number; y: number; heading: number } {
  const first = path[0];
  if (!first) return { x: 0, y: 0, heading: 0 };
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i];
    const b = path[i + 1];
    if (!a || !b) continue;
    if (hex <= b.hex || i === path.length - 2) {
      const span = b.hex - a.hex;
      const k = span > 0 ? Math.min(1, Math.max(0, (hex - a.hex) / span)) : 0;
      return {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        heading: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
  }
  return { x: first.x, y: first.y, heading: 0 };
}

/** Media anchura de una Zona Peligrosa pintada, en hexágonos. */
const PERIL_RADIUS = 1.7;

/**
 * El trozo de camino que ocupa una Zona Peligrosa, de medio hexágono antes a medio después: puntos
 * lo bastante juntos para medir a qué distancia queda el suelo de alrededor.
 */
export function perilPath(
  path: readonly RoutePoint[],
  from: number,
  to: number,
): { x: number; y: number }[] {
  const first = path[0];
  const last = path.at(-1);
  if (!first || !last || path.length < 2) return [];
  const start = Math.max(first.hex, from - 0.5);
  const end = Math.min(last.hex, to + 0.5);
  if (end < start) return [];
  const steps = Math.max(1, Math.ceil((end - start) / 0.35));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const { x, y } = pointAtHex(path, start + ((end - start) * i) / steps);
    return { x, y };
  });
}

/**
 * Cuánta pintura de la Zona Peligrosa le toca a un punto (0 a 1): plena junto al camino y con el
 * borde irregular, como una mancha. `noise` va de 0 a 1.
 */
export function perilStain(
  zone: readonly { x: number; y: number }[],
  x: number,
  y: number,
  noise: number,
): number {
  let near = Infinity;
  for (const p of zone) near = Math.min(near, Math.hypot(p.x - x, p.y - y));
  const reach = PERIL_RADIUS * (0.8 + noise * 0.4);
  return Math.min(1, Math.max(0, (reach - near) / 0.5));
}

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Lo que encuadra la cámara: la ruta con margen o, sin ruta, el mapa entero. */
export function frameBox(path: readonly RoutePoint[]): Box {
  const all = ERIADOR_BOUNDS;
  if (path.length < 2) return { ...all };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of path) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const grow = (min: number, max: number, least: number, lo: number, hi: number) => {
    const size = Math.max(least, (max - min) * 1.3 + 4);
    const mid = Math.min(hi - size / 2, Math.max(lo + size / 2, (min + max) / 2));
    return [Math.max(lo, mid - size / 2), Math.min(hi, mid + size / 2)] as const;
  };
  const [x0, x1] = grow(minX, maxX, 14, all.minX, all.maxX);
  const [y0, y1] = grow(minY, maxY, 10, all.minY, all.maxY);
  return { minX: x0, maxX: x1, minY: y0, maxY: y1 };
}

/** Dónde va la flecha hacia un lugar lejano: en el borde del mapa, mirando hacia él. */
export function edgeArrow(target: { x: number; y: number }): {
  x: number;
  y: number;
  angle: number;
} {
  const { minX, maxX, minY, maxY } = ERIADOR_BOUNDS;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  const inset = 1.6;
  const tx = dx === 0 ? Infinity : ((dx > 0 ? maxX : minX) - cx - Math.sign(dx) * inset) / dx;
  const ty = dy === 0 ? Infinity : ((dy > 0 ? maxY : minY) - cy - Math.sign(dy) * inset) / dy;
  const t = Math.min(tx, ty);
  return { x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) };
}
