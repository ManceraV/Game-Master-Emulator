/**
 * Relieve de la maqueta de Eriador (docs/09 §6): costa, montañas, colinas, ríos, lagos, bosques y
 * pantanos, todo con datos nuestros en hexágonos de 10 millas (x hacia el este, y hacia el norte,
 * Bree en el origen, como en @gme/content). No se copia ningún mapa: es la geografía conocida del
 * mundo, a mano alzada y con la escala de una maqueta (los ríos, más anchos de lo que son).
 *
 * Aquí solo hay cuentas, sin Three.js: la altura y el «bioma» de cada punto, la malla del terreno
 * como listas de números y dónde van los árboles. map-scene.tsx lo convierte en geometría.
 */
import { ERIADOR_BOUNDS } from '@gme/content';

type Point = readonly [number, number];

/** Mar: Lindon da al oeste, el golfo del Lune entra hasta los Puertos Grises y el sur baja en diagonal. */
const SEA: readonly Point[] = [
  [-60, 30],
  [-35, 30],
  [-35.5, 18],
  [-35, 10],
  [-34.5, 5],
  [-34, 3.2],
  [-26, 2.4],
  [-25.2, 1.6],
  [-26, 0.8],
  [-34, 0.2],
  [-35, -4],
  [-34, -12],
  [-30, -19],
  [-25, -24],
  [-19, -28],
  [-12, -33],
  [-60, -33],
];

interface Ridge {
  points: readonly Point[];
  /** Media anchura de la falda. */
  width: number;
  height: number;
}

const MOUNTAINS: readonly Ridge[] = [
  // Montañas Nubladas.
  {
    points: [
      [32.5, 25],
      [31.5, 18],
      [31, 10],
      [31.5, 4],
      [31.5, -4],
      [30.5, -12],
      [29.5, -20],
      [30, -31],
    ],
    width: 3.6,
    height: 2.7,
  },
  // Montañas Azules, partidas por el golfo.
  {
    points: [
      [-27, 25],
      [-28.5, 16],
      [-28.5, 8],
      [-29, 4],
    ],
    width: 2.6,
    height: 2,
  },
  {
    points: [
      [-29.5, -1],
      [-30, -8],
      [-31, -16],
      [-31.5, -24],
    ],
    width: 2.6,
    height: 1.9,
  },
  // Montes de Angmar.
  {
    points: [
      [21, 25],
      [24, 22],
      [27.5, 20],
    ],
    width: 2.6,
    height: 1.7,
  },
];

const HILLS: readonly Ridge[] = [
  // Colinas de los Vientos, de la Cima hacia el norte.
  {
    points: [
      [9.8, 2.5],
      [9.1, 5.5],
      [8.6, 9],
    ],
    width: 1.5,
    height: 0.75,
  },
  // Quebradas del Norte, alrededor de Fornost.
  {
    points: [
      [-2.5, 9.5],
      [1, 12],
      [5, 12.2],
    ],
    width: 2,
    height: 0.7,
  },
  // Quebradas del Sur.
  {
    points: [
      [2.5, -5],
      [6, -7.5],
    ],
    width: 2,
    height: 0.6,
  },
  // Quebradas de los Túmulos.
  {
    points: [
      [-2.6, -3.2],
      [-1, -5.6],
    ],
    width: 1.6,
    height: 0.6,
  },
  // Colinas de la Torre.
  {
    points: [
      [-19.6, 0],
      [-19.4, 2.6],
    ],
    width: 1.2,
    height: 0.7,
  },
  // Lomas junto a Cavada Grande.
  {
    points: [
      [-16.8, -1.2],
      [-16.6, 1.4],
    ],
    width: 1,
    height: 0.35,
  },
  // Landas de Etten, hasta el Monte Gram.
  {
    points: [
      [23, 7],
      [25.5, 9.5],
      [27, 13.5],
    ],
    width: 2.6,
    height: 1.05,
  },
  // Colinas del Bosque de los Trolls.
  {
    points: [
      [20.5, 2.6],
      [23.2, 3.6],
    ],
    width: 1.5,
    height: 0.7,
  },
  // Colinas de Evendim.
  {
    points: [
      [-12.2, 12.5],
      [-11.4, 16.5],
    ],
    width: 1.5,
    height: 0.6,
  },
];

/** Picos sueltos: la Cima de los Vientos se ve desde lejos. */
const PEAKS: readonly { x: number; y: number; r: number; h: number }[] = [
  { x: 10, y: 1.8, r: 1.2, h: 1.25 },
  { x: 27, y: 14, r: 1.4, h: 1.5 },
];

interface River {
  points: readonly Point[];
  /** Media anchura en la fuente y en la desembocadura. */
  from: number;
  to: number;
}

export const RIVERS: readonly River[] = [
  // Brandivino: del lago Evendim al mar, por el Puente y el Vado Sarn.
  {
    points: [
      [-9.3, 11.2],
      [-8, 6.5],
      [-6.2, 2.8],
      [-5, 0.3],
      [-5.6, -2.8],
      [-6.5, -6],
      [-7, -9],
      [-10, -14],
      [-15, -19],
      [-21, -23.5],
      [-25.5, -25],
    ],
    from: 0.3,
    to: 0.6,
  },
  // Lune: de las Montañas Azules al golfo.
  {
    points: [
      [-21, 19],
      [-23, 12],
      [-24.2, 6],
      [-25.6, 2.3],
    ],
    from: 0.25,
    to: 0.45,
  },
  // Hoarwell (Mitheithel), por el Último Puente, y Greyflood hasta Tharbad.
  {
    points: [
      [24, 17],
      [22, 10.5],
      [20.5, 5],
      [19, 0],
      [18, -5],
      [16.5, -10],
      [13.5, -14],
      [9, -18],
      [5, -22],
      [3.2, -25],
      [-3, -27.5],
      [-9, -31],
    ],
    from: 0.25,
    to: 0.6,
  },
  // Bruinen (Loudwater), por el Vado.
  {
    points: [
      [31, 4.5],
      [28.6, 1],
      [25, 1],
      [23.6, -3],
      [21, -8],
      [17, -12],
      [13.8, -13.8],
    ],
    from: 0.22,
    to: 0.4,
  },
  // Glanduin, de las montañas junto a Moria.
  {
    points: [
      [28, -17.5],
      [22, -19.5],
      [15, -20.5],
      [8, -19.3],
    ],
    from: 0.2,
    to: 0.35,
  },
];

const LAKES: readonly { x: number; y: number; rx: number; ry: number }[] = [
  { x: -9.3, y: 13.4, rx: 1.6, ry: 2.2 },
];

export interface Patch {
  x: number;
  y: number;
  r: number;
  /** Árboles por hexágono cuadrado (bosques) o nada (pantanos). */
  density: number;
}

export const FORESTS: readonly Patch[] = [
  { x: -3.3, y: -2.5, r: 1.7, density: 5 }, // Bosque Viejo
  { x: 2.8, y: 2.4, r: 1.3, density: 4 }, // Bosque de Chet
  { x: 21.8, y: 2.5, r: 1.9, density: 4 }, // Bosque de los Trolls
  { x: -7.6, y: -1.2, r: 0.9, density: 3 }, // un bosque de la Comarca
  { x: 27, y: 2.3, r: 1.4, density: 3 }, // el valle de Rivendel
  { x: -31, y: 8, r: 3, density: 1.2 }, // Lindon
  { x: 24, y: -15, r: 3, density: 1.2 }, // Hollin
  { x: -6, y: -20, r: 4, density: 0.9 }, // bosques del sur
];

export const MARSHES: readonly Patch[] = [
  { x: 5.5, y: 2, r: 1.9, density: 0 }, // Pantanos de Moscagua
  { x: 11.5, y: -19.8, r: 2.3, density: 0 }, // Swanfleet
];

// ── Utilidades ───────────────────────────────────────────────────────────────

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Ruido determinista en [0, 1): siempre el mismo relieve. */
export function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Ruido suave (interpolado) en [0, 1). */
function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Distancia de un punto a un segmento, y en qué parte del segmento cae (0-1). */
function segment(px: number, py: number, a: Point, b: Point): { d: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp01(((px - a[0]) * dx + (py - a[1]) * dy) / len2);
  return { d: Math.hypot(px - (a[0] + dx * t), py - (a[1] + dy * t)), t };
}

/** Distancia a una línea quebrada y dónde cae a lo largo de ella (0 = inicio, 1 = final). */
function polyline(px: number, py: number, points: readonly Point[]): { d: number; along: number } {
  let best = Infinity;
  let along = 0;
  const n = points.length - 1;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const s = segment(px, py, a, b);
    if (s.d < best) {
      best = s.d;
      along = (i + s.t) / n;
    }
  }
  return { d: best, along };
}

function insidePolygon(px: number, py: number, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/** Distancia a la costa: positiva en tierra, negativa en el mar. */
export function coastDistance(x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, j = SEA.length - 1; i < SEA.length; j = i, i += 1) {
    const a = SEA[i];
    const b = SEA[j];
    if (!a || !b) continue;
    best = Math.min(best, segment(x, y, a, b).d);
  }
  return insidePolygon(x, y, SEA) ? -best : best;
}

const ridgeHeight = (x: number, y: number, ridge: Ridge, jag: number): number => {
  const { d } = polyline(x, y, ridge.points);
  if (d >= ridge.width) return 0;
  const k = 1 - d / ridge.width;
  return ridge.height * k ** 1.6 * (0.7 + 0.6 * jag);
};

/** Agua de un río en un punto: 1 en el cauce, 0 fuera. */
export function riverAt(x: number, y: number): number {
  let wet = 0;
  for (const river of RIVERS) {
    const { d, along } = polyline(x, y, river.points);
    const half = river.from + (river.to - river.from) * along;
    wet = Math.max(wet, 1 - smooth(half * 0.7, half * 1.5, d));
  }
  return wet;
}

function lakeAt(x: number, y: number): number {
  let wet = 0;
  for (const lake of LAKES) {
    const k = Math.hypot((x - lake.x) / lake.rx, (y - lake.y) / lake.ry);
    wet = Math.max(wet, 1 - smooth(0.85, 1.1, k));
  }
  return wet;
}

export function patchAt(x: number, y: number, patches: readonly Patch[]): number {
  let k = 0;
  for (const p of patches)
    k = Math.max(k, 1 - smooth(p.r * 0.7, p.r, Math.hypot(x - p.x, y - p.y)));
  return k;
}

/** Altura del agua: el relieve por debajo se ve a través de la resina. */
export const WATER = 0;
const LAND = 0.2;

export interface Sample {
  height: number;
  /** 0 llano, 1 montaña. */
  rock: number;
  water: boolean;
}

/** La altura de la maqueta en un punto (en hexágonos, como x e y). */
export function sample(x: number, y: number): Sample {
  const coast = coastDistance(x, y);
  const roll = noise(x * 0.35, y * 0.35);
  let height = LAND + (roll - 0.5) * 0.12;
  if (coast < 1.4) {
    const sea = -0.35 - Math.min(1, Math.max(0, -coast) / 4) * 0.25;
    height = sea + (height - sea) * smooth(-0.2, 1.4, coast);
  }
  const jag = noise(x * 1.3 + 40, y * 1.3 - 17);
  let mountain = 0;
  for (const ridge of MOUNTAINS) mountain = Math.max(mountain, ridgeHeight(x, y, ridge, jag));
  let hill = 0;
  for (const ridge of HILLS) hill = Math.max(hill, ridgeHeight(x, y, ridge, jag));
  for (const peak of PEAKS) {
    const d = Math.hypot(x - peak.x, y - peak.y);
    if (d < peak.r) hill = Math.max(hill, peak.h * (1 - d / peak.r) ** 1.3);
  }
  height += Math.max(mountain, hill);
  const wet = Math.max(riverAt(x, y), lakeAt(x, y));
  if (wet > 0 && coast > -0.5) height = height + (-0.08 - height) * wet;
  return { height, rock: clamp01(mountain / 1.2), water: height < WATER };
}

/** Colores pintados de la maqueta. */
const PALETTE = {
  seabed: [0.16, 0.3, 0.36],
  sand: [0.84, 0.76, 0.55],
  grass: [0.55, 0.66, 0.36],
  meadow: [0.64, 0.7, 0.4],
  forest: [0.33, 0.47, 0.25],
  marsh: [0.42, 0.52, 0.38],
  hill: [0.62, 0.6, 0.38],
  rock: [0.55, 0.5, 0.45],
  high: [0.68, 0.64, 0.6],
  snow: [0.94, 0.93, 0.9],
} as const;
type Rgb = readonly [number, number, number];

const mix = (a: Rgb, b: Rgb, k: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Color de una cara del terreno, según dónde cae su centro. */
export function colorAt(x: number, y: number, s: Sample): [number, number, number] {
  let c: [number, number, number];
  if (s.height < WATER - 0.02) c = [...PALETTE.seabed];
  else if (s.height < LAND - 0.1 && coastDistance(x, y) < 1.2) c = [...PALETTE.sand];
  else {
    c = mix(PALETTE.grass, PALETTE.meadow, noise(x * 0.5 + 9, y * 0.5 - 3));
    c = mix(c, PALETTE.forest, patchAt(x, y, FORESTS) * 0.8);
    c = mix(c, PALETTE.marsh, patchAt(x, y, MARSHES));
    c = mix(c, PALETTE.hill, smooth(LAND + 0.25, LAND + 0.7, s.height) * (1 - s.rock));
    c = mix(c, PALETTE.rock, s.rock);
    c = mix(c, PALETTE.high, smooth(1.2, 1.9, s.height));
    c = mix(c, PALETTE.snow, smooth(2.05, 2.35, s.height));
  }
  // Cada cara, un poco distinta: así se nota la talla.
  const v = 0.94 + hash(x * 3.1, y * 2.7) * 0.1;
  return [linear(c[0] * v), linear(c[1] * v), linear(c[2] * v)];
}

/** La paleta está en sRGB, como los colores CSS; three espera los colores de vértice en lineal. */
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export interface TerrainMesh {
  /** Triángulos sueltos (x, altura, z), con z = −y: el norte queda al fondo. */
  positions: Float32Array;
  colors: Float32Array;
  /** Altura de cada nodo de la rejilla, para posar cosas encima. */
  grid: { step: number; nx: number; ny: number; heights: Float32Array };
}

/** La malla del terreno: una rejilla con los nodos algo movidos, partida en triángulos planos. */
export function terrainMesh(step = 0.5): TerrainMesh {
  const { minX, maxX, minY, maxY } = ERIADOR_BOUNDS;
  const nx = Math.round((maxX - minX) / step);
  const ny = Math.round((maxY - minY) / step);
  const px = new Float32Array((nx + 1) * (ny + 1));
  const py = new Float32Array((nx + 1) * (ny + 1));
  const heights = new Float32Array((nx + 1) * (ny + 1));
  const rocks = new Float32Array((nx + 1) * (ny + 1));
  const jitter = step * 0.3;
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const edge = i === 0 || j === 0 || i === nx || j === ny;
      const x = minX + i * step + (edge ? 0 : (hash(i, j) - 0.5) * jitter);
      const y = minY + j * step + (edge ? 0 : (hash(j + 7, i - 3) - 0.5) * jitter);
      const k = j * (nx + 1) + i;
      px[k] = x;
      py[k] = y;
      const s = sample(x, y);
      heights[k] = s.height;
      rocks[k] = s.rock;
    }
  }
  const positions = new Float32Array(nx * ny * 18);
  const colors = new Float32Array(nx * ny * 18);
  let o = 0;
  const tri = (a: number, b: number, c: number) => {
    const ax = px[a] ?? 0;
    const ay = py[a] ?? 0;
    const bx = px[b] ?? 0;
    const by = py[b] ?? 0;
    const cx = px[c] ?? 0;
    const cy = py[c] ?? 0;
    const mx = (ax + bx + cx) / 3;
    const my = (ay + by + cy) / 3;
    // El color de la cara sale de sus tres vértices: no hace falta volver a medir el relieve.
    const height = ((heights[a] ?? 0) + (heights[b] ?? 0) + (heights[c] ?? 0)) / 3;
    const rock = ((rocks[a] ?? 0) + (rocks[b] ?? 0) + (rocks[c] ?? 0)) / 3;
    const color = colorAt(mx, my, { height, rock, water: height < WATER });
    for (const [x, y, k] of [
      [ax, ay, a],
      [bx, by, b],
      [cx, cy, c],
    ] as const) {
      positions[o] = x;
      positions[o + 1] = heights[k] ?? 0;
      positions[o + 2] = -y;
      colors.set(color, o);
      o += 3;
    }
  };
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      // Diagonal alterna: sin rayas en una sola dirección.
      if ((i + j) % 2 === 0) {
        tri(a, b, d);
        tri(a, d, c);
      } else {
        tri(a, b, c);
        tri(b, d, c);
      }
    }
  }
  return { positions, colors, grid: { step, nx, ny, heights } };
}

export interface TreeSpot {
  x: number;
  y: number;
  scale: number;
  /** 0-1, para variar el verde. */
  tint: number;
}

/** Dónde crece cada árbol: tupido en los bosques y alguno suelto en el campo. */
export function treeSpots(): TreeSpot[] {
  const { minX, maxX, minY, maxY } = ERIADOR_BOUNDS;
  const spots: TreeSpot[] = [];
  const step = 0.42;
  for (let y = minY + 0.5; y < maxY - 0.5; y += step) {
    for (let x = minX + 0.5; x < maxX - 0.5; x += step) {
      const jx = x + (hash(x, y) - 0.5) * step * 0.9;
      const jy = y + (hash(y, x) - 0.5) * step * 0.9;
      const forest = patchAt(jx, jy, FORESTS);
      let chance = 0;
      for (const p of FORESTS) {
        if (Math.hypot(jx - p.x, jy - p.y) < p.r)
          chance = Math.max(chance, (p.density * step * step) / 0.6);
      }
      chance = Math.max(chance * forest, 0.012);
      if (hash(jx * 1.7, jy * 2.3) > chance) continue;
      const s = sample(jx, jy);
      if (s.water || s.height < LAND - 0.12 || s.rock > 0.45 || riverAt(jx, jy) > 0.05) continue;
      if (patchAt(jx, jy, MARSHES) > 0.3) continue;
      spots.push({ x: jx, y: jy, scale: 0.75 + hash(jx, jy * 3) * 0.5, tint: hash(jy, jx * 5) });
    }
  }
  return spots;
}
