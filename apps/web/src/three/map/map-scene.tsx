/**
 * Maqueta tallada de Eriador (docs/09 §6): relieve de madera pintada, agua de resina, árboles,
 * caminos y pueblos en miniatura; la ruta del viaje como un cordón, las paradas como alfileres y la
 * Compañía como una miniatura en su peana. Se carga aparte, como los dados y el combate.
 *
 * Solo pinta cuando algo cambia (`frameloop="demand"`): la Compañía que avanza tras una Tirada de
 * Marcha, una ruta nueva o un cambio de tamaño. Quieta, no gasta nada.
 *
 * La escena es imperativa (`MapWorld`): React la crea, le pasa el viaje y le pide fotogramas. Los
 * nombres de los lugares son HTML encima del lienzo; cada fotograma se colocan proyectando su
 * lugar y se esconden los que se pisan (gana el más importante: los de la ruta primero).
 */
import {
  ERIADOR_BEYOND,
  ERIADOR_BOUNDS,
  ERIADOR_LINKS,
  ERIADOR_PLACES,
  mapPlace,
  mapPlaceName,
  type MapPlace,
} from '@gme/content';
import type { JourneyEvent } from '@gme/engine';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BoxGeometry,
  BufferGeometry,
  type Camera,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cx } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { GOOD_EVENTS } from '../../table/tor/journey-state.ts';
import { baseGeometry, buildModel, part } from '../combat/figures.ts';
import {
  type Box,
  edgeArrow,
  frameBox,
  perilPath,
  perilStain,
  pointAtHex,
  type RoutePoint,
  routePath,
  type Waypoint,
} from './route.ts';
import {
  hash,
  sample,
  type TerrainMesh,
  terrainMesh,
  type TreeSpot,
  treeSpots,
  WATER,
} from './terrain.ts';

export interface MapJourney {
  waypoints: readonly Waypoint[];
  hexes: number;
  progress: number;
  stops: readonly { hex: number; event: JourneyEvent; eventId: string }[];
  /** Zonas Peligrosas del camino: se pintan en el suelo, y sus árboles se secan. */
  perils?: readonly MapPeril[];
}

export interface MapPeril {
  name: string;
  from: number;
  to: number;
  /** Sucesos que le quedan: sin ninguno, la zona ya se ha pasado y se pinta apagada. */
  left: number;
}

export type MapPhase = 'idle' | 'animating';

export interface MapSceneProps {
  journey: MapJourney;
  /** Menos movimiento: la Compañía salta a su sitio. */
  still: boolean;
  /** WebGL por software: sin sombras ni suavizado. */
  software: boolean;
  /** Tema de la app: al cambiar, se releen los colores. */
  theme: string;
  onPhase: (phase: MapPhase) => void;
}

const FOV = 30;
const ELEVATION = (56 * Math.PI) / 180;
/**
 * Escala de las miniaturas. El mapa mide unos 75 hexágonos y cabe en unos 450 px: a escala real, una
 * casa o el cordón medirían un píxel. Como en una maqueta de mesa, se exageran.
 */
const MINI = 2.6;
/** Tamaño de la Compañía: mucho más grande que un pueblo, como una ficha de juego. */
const FIGURE_SCALE = 3.2;
/** Separación de los alfileres respecto al camino. */
const PIN_OFFSET = 1;
/** Altura del cordón y los puntos sobre el suelo, por encima de los caminos. */
const CORD_LIFT = 0.2;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/** Altura del suelo (o del agua) en un punto del mapa. */
const ground = (x: number, y: number): number => Math.max(sample(x, y).height, WATER);

// ── Escenario fijo ───────────────────────────────────────────────────────────

/** El relieve y los árboles se calculan una vez por sesión: reabrir el panel no los repite. */
let scenery: { mesh: TerrainMesh; trees: TreeSpot[] } | null = null;
function getScenery() {
  scenery ??= { mesh: terrainMesh(), trees: treeSpots() };
  return scenery;
}

function terrainGeometry(mesh: TerrainMesh): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(mesh.positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(mesh.colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Los cantos de la maqueta: de la orilla del relieve hasta la base de madera. */
function skirtGeometry(mesh: TerrainMesh, bottom: number): BufferGeometry {
  const { step, nx, ny, heights } = mesh.grid;
  const { minX, minY } = ERIADOR_BOUNDS;
  const positions: number[] = [];
  const h = (i: number, j: number) => Math.max(heights[j * (nx + 1) + i] ?? 0, WATER);
  const wall = (i0: number, j0: number, i1: number, j1: number) => {
    const x0 = minX + i0 * step;
    const z0 = -(minY + j0 * step);
    const x1 = minX + i1 * step;
    const z1 = -(minY + j1 * step);
    const t0 = h(i0, j0);
    const t1 = h(i1, j1);
    positions.push(x0, t0, z0, x0, bottom, z0, x1, bottom, z1);
    positions.push(x0, t0, z0, x1, bottom, z1, x1, t1, z1);
  };
  for (let i = 0; i < nx; i += 1) {
    wall(i, 0, i + 1, 0);
    wall(i + 1, ny, i, ny);
  }
  for (let j = 0; j < ny; j += 1) {
    wall(0, j + 1, 0, j);
    wall(nx, j, nx, j + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function treeGeometry(): BufferGeometry {
  const crown = part(new ConeGeometry(0.17, 0.46, 6), '#4e7a3a', { at: [0, 0.37, 0] });
  const top = part(new ConeGeometry(0.12, 0.3, 6), '#5d8b44', { at: [0, 0.6, 0] });
  const trunk = part(new CylinderGeometry(0.035, 0.045, 0.16, 5), '#6b4a2e', { at: [0, 0.08, 0] });
  const merged = mergeGeometries([crown, top, trunk], false);
  for (const g of [crown, top, trunk]) g.dispose();
  merged.computeVertexNormals();
  return merged;
}

/** Hacia dónde va el camino que sale de un lugar (para orientar puentes y vados). */
function roadHeading(place: MapPlace): number {
  let fallback: number | null = null;
  for (const [a, b, terrain] of ERIADOR_LINKS) {
    if (a !== place.id && b !== place.id) continue;
    const other = mapPlace(a === place.id ? b : a);
    if (!other) continue;
    const heading = Math.atan2(other.y - place.y, other.x - place.x);
    if (terrain === 'road') return heading;
    fallback ??= heading;
  }
  return fallback ?? 0;
}

/** Coloca en el mapa las piezas de una miniatura hechas alrededor del origen, ya exageradas. */
function placed(local: BufferGeometry[], x: number, lift: number, y: number): BufferGeometry {
  const merged = mergeGeometries(local, false);
  for (const g of local) g.dispose();
  merged.scale(MINI, MINI, MINI);
  merged.translate(x, lift, -y);
  return merged;
}

/** Casas, ruinas, torres y puentes en miniatura, todos en una sola geometría. */
function markerGeometry(): BufferGeometry {
  const all: BufferGeometry[] = [];
  for (const place of ERIADOR_PLACES) {
    const { x, y } = place;
    const parts: BufferGeometry[] = [];
    // Piezas alrededor del origen; `placed` las exagera y las lleva a su sitio.
    const at = (dx: number, dy: number, lift: number): [number, number, number] => [dx, lift, -dy];
    const spin = hash(x, y) * Math.PI;
    // Un poco hundida, para que no flote en las laderas.
    const lift = ground(x, y) - 0.04;
    const house = (dx: number, dy: number, walls: string, roof: string, s = 1) => {
      parts.push(
        part(new BoxGeometry(0.16 * s, 0.12 * s, 0.14 * s), walls, {
          at: at(dx, dy, 0.06 * s),
          rot: [0, spin, 0],
        }),
        part(new ConeGeometry(0.135 * s, 0.11 * s, 4), roof, {
          at: at(dx, dy, 0.175 * s),
          rot: [0, spin + Math.PI / 4, 0],
        }),
      );
    };
    switch (place.id) {
      case 'rivendell':
        house(0, 0, '#efe9dc', '#5e7d8a', 1.3);
        house(0.26, 0.12, '#efe9dc', '#5e7d8a');
        house(-0.22, 0.16, '#efe9dc', '#5e7d8a');
        all.push(placed(parts, x, lift, y));
        continue;
      case 'grey-havens':
        house(0.1, -0.05, '#f3f1ea', '#c9c6bd');
        house(-0.15, 0.14, '#f3f1ea', '#c9c6bd');
        parts.push(
          part(new CylinderGeometry(0.05, 0.07, 0.5, 6), '#f3f1ea', { at: at(0.22, 0.2, 0.25) }),
        );
        all.push(placed(parts, x, lift, y));
        continue;
      case 'thorins-halls':
        parts.push(
          part(new BoxGeometry(0.34, 0.3, 0.08), '#6d6a66', { at: at(0, 0, 0.15) }),
          part(new BoxGeometry(0.16, 0.2, 0.09), '#2f2b28', { at: at(0, -0.01, 0.1) }),
        );
        all.push(placed(parts, x, lift, y));
        continue;
      case 'moria':
        parts.push(
          part(new BoxGeometry(0.38, 0.34, 0.08), '#5d5955', {
            at: at(0, 0, 0.17),
            rot: [0, 0.3, 0],
          }),
          part(new BoxGeometry(0.18, 0.24, 0.09), '#1f1c1a', {
            at: at(0, -0.01, 0.12),
            rot: [0, 0.3, 0],
          }),
        );
        all.push(placed(parts, x, lift, y));
        continue;
      case 'tower-hills':
        parts.push(
          part(new CylinderGeometry(0.06, 0.08, 0.6, 6), '#e7e2d6', { at: at(0, 0, 0.3) }),
          part(new ConeGeometry(0.08, 0.14, 6), '#9a948a', { at: at(0, 0, 0.67) }),
        );
        all.push(placed(parts, x, lift, y));
        continue;
      case 'weathertop':
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          parts.push(
            part(new BoxGeometry(0.07, 0.12 + (i % 2) * 0.06, 0.07), '#9a948a', {
              at: at(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.06),
              rot: [0, a, 0],
            }),
          );
        }
        all.push(placed(parts, x, lift, y));
        continue;
      case 'bree':
        house(0, 0, '#e9dcc0', '#9c4a2f', 1.15);
        house(0.24, 0.1, '#e9dcc0', '#8a5a36');
        house(-0.2, 0.14, '#e9dcc0', '#9c4a2f');
        house(0.05, -0.24, '#e9dcc0', '#8a5a36');
        all.push(placed(parts, x, lift, y));
        continue;
      default:
        break;
    }
    switch (place.kind) {
      case 'town':
        house(0, 0, '#e9dcc0', '#9c4a2f');
        house(0.2, 0.12, '#e3d3b2', '#8a5a36', 0.85);
        break;
      case 'ruin':
        for (const [dx, dy, h] of [
          [0, 0, 0.3],
          [0.18, 0.08, 0.18],
          [-0.12, 0.16, 0.24],
        ] as const) {
          parts.push(
            part(new CylinderGeometry(0.04, 0.05, h, 6), '#b4ada2', { at: at(dx, dy, h / 2) }),
          );
        }
        parts.push(
          part(new BoxGeometry(0.3, 0.04, 0.1), '#a39c90', {
            at: at(0.05, -0.15, 0.02),
            rot: [0, spin, 0],
          }),
        );
        break;
      case 'site':
        parts.push(
          part(new BoxGeometry(0.08, 0.3, 0.06), '#8f897f', {
            at: at(0, 0, 0.15),
            rot: [0.08, spin, 0],
          }),
        );
        break;
      case 'crossing': {
        const heading = roadHeading(place);
        if (place.id.includes('bridge')) {
          parts.push(
            part(new BoxGeometry(0.5, 0.04, 0.13), '#8a7a63', {
              at: [0, 0.03, 0],
              rot: [0, heading, 0],
            }),
          );
        } else {
          for (let i = -1; i <= 1; i += 1) {
            parts.push(
              part(new BoxGeometry(0.08, 0.04, 0.08), '#9a948a', {
                at: [Math.cos(heading) * i * 0.14, 0, -Math.sin(heading) * i * 0.14],
                rot: [0, spin, 0],
              }),
            );
          }
        }
        all.push(placed(parts, x, WATER, y));
        continue;
      }
      case 'region':
      case 'junction':
        break;
    }
    if (parts.length > 0) all.push(placed(parts, x, lift, y));
  }
  // Flechas talladas en el borde, hacia los lugares lejanos.
  for (const far of ERIADOR_BEYOND) {
    const e = edgeArrow(far);
    const shaft = part(new BoxGeometry(0.6, 0.05, 0.14), '#6b4a2e', { at: [-0.16, 0.025, 0] });
    const head = part(new ConeGeometry(0.17, 0.27, 3), '#6b4a2e', {
      at: [0.27, 0.025, 0],
      rot: [0, 0, -Math.PI / 2],
    });
    const arrow = mergeGeometries([shaft, head], false);
    shaft.dispose();
    head.dispose();
    arrow.rotateY(e.angle);
    all.push(placed([arrow], e.x, ground(e.x, e.y), e.y));
  }
  const merged = mergeGeometries(all, false);
  for (const p of all) p.dispose();
  merged.computeVertexNormals();
  return merged;
}

/** Los caminos: cintas de tierra pisada sobre el relieve. */
function roadGeometry(): BufferGeometry {
  const positions: number[] = [];
  const half = 0.22;
  for (const [a, b, terrain] of ERIADOR_LINKS) {
    if (terrain !== 'road') continue;
    const p = mapPlace(a);
    const q = mapPlace(b);
    if (!p || !q) continue;
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const steps = Math.max(2, Math.ceil(len / 0.25));
    const nx = -(q.y - p.y) / len;
    const ny = (q.x - p.x) / len;
    let prev: [number, number, number, number, number, number] | null = null;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const x = p.x + (q.x - p.x) * t;
      const y = p.y + (q.y - p.y) * t;
      const lx = x + nx * half;
      const ly = y + ny * half;
      const rx = x - nx * half;
      const ry = y - ny * half;
      const cur: [number, number, number, number, number, number] = [
        lx,
        ground(lx, ly) + 0.07,
        -ly,
        rx,
        ground(rx, ry) + 0.07,
        -ry,
      ];
      if (prev) {
        positions.push(
          prev[0],
          prev[1],
          prev[2],
          prev[3],
          prev[4],
          prev[5],
          cur[0],
          cur[1],
          cur[2],
        );
        positions.push(prev[3], prev[4], prev[5], cur[3], cur[4], cur[5], cur[0], cur[1], cur[2]);
      }
      prev = cur;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// ── Mundo ────────────────────────────────────────────────────────────────────

interface Tween {
  from: number;
  to: number;
  t: number;
  duration: number;
}

/** Importancia de cada nombre: si dos se pisan, se ve el más importante. */
const PRIORITY: Readonly<Record<string, number>> = {
  rivendell: 10,
  bree: 9,
  hobbiton: 9,
  weathertop: 8,
  'grey-havens': 8,
  fornost: 7,
  tharbad: 7,
  moria: 7,
  'last-bridge': 6,
  'ford-of-bruinen': 6,
  'thorins-halls': 6,
  'brandywine-bridge': 5,
  buckland: 5,
  'michel-delving': 5,
  annuminas: 5,
  trollshaws: 5,
  ettenmoors: 5,
  angmar: 5,
  'old-forest': 5,
  'barrow-downs': 5,
  lindon: 5,
  'lone-lands': 4,
  'mount-gram': 4,
  midgewater: 4,
  'tower-hills': 4,
  tuckborough: 3,
  chetwood: 3,
  'sarn-ford': 3,
  'south-downs': 3,
};

export const beyondId = (id: string) => `beyond:${id}`;
const perilId = (index: number) => `peril:${String(index)}`;

interface LabelSlot {
  el: HTMLElement;
  width: number;
  height: number;
}

class MapWorld {
  readonly root = new Group();
  private readonly owned: { dispose: () => void }[] = [];
  private readonly sun: DirectionalLight;
  private readonly sunTarget = new Object3D();
  private readonly accent = new Color('#c8963e');
  private readonly good = new Color('#4f9a5a');
  private readonly bad = new Color('#b8452f');
  private readonly cordMaterial: MeshStandardMaterial;
  private readonly flagMaterial: MeshStandardMaterial;
  private readonly baseMaterial: MeshStandardMaterial;
  private readonly pinMaterials: { good: MeshStandardMaterial; bad: MeshStandardMaterial };
  private readonly dotMaterial = new MeshStandardMaterial({ color: '#f4ead2', roughness: 0.6 });
  private readonly dotGeometry = new SphereGeometry(0.14, 8, 5);
  private readonly pinHead = new SphereGeometry(0.3, 10, 8);
  private readonly pinStick = new CylinderGeometry(0.065, 0.065, 1.5, 6);
  private readonly company = new Group();
  private readonly figure = new Group();

  private cord: Mesh | null = null;
  private cordSegments = 1;
  private cordLengths: number[] = [];
  private dots: InstancedMesh | null = null;
  private dotHexes: number[] = [];
  private readonly flag = new Group();
  private readonly pins = new Group();
  private path: RoutePoint[] = [];
  private routeKey = '';
  private stopsKey = '';
  private perilsKey = '';
  private perils: { zone: { x: number; y: number }[]; done: boolean }[] = [];
  private readonly soil: BufferGeometry;
  private readonly soilColors: Float32Array;
  private readonly forest: InstancedMesh;
  private readonly trees: readonly TreeSpot[];
  private hexes = 0;
  private shown = 0;
  private tween: Tween | null = null;
  private lastPhase: MapPhase | null = null;
  private box: Box = { ...ERIADOR_BOUNDS };

  private readonly labels = new Map<string, LabelSlot>();
  private order: string[] = [];
  private onRoute = new Set<string>();
  private ends = new Set<string>();

  private camera: PerspectiveCamera | null = null;
  private aspect = 1.5;
  private readonly v = new Vector3();
  private readonly software: boolean;

  constructor(software: boolean) {
    this.software = software;
    const own = <T extends { dispose: () => void }>(thing: T): T => {
      this.owned.push(thing);
      return thing;
    };
    this.root.add(new HemisphereLight('#fff6e6', '#5a4632', 1.1));
    this.sun = new DirectionalLight('#fff0d8', 2);
    this.sun.castShadow = !software;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.sun.target = this.sunTarget;
    this.root.add(this.sun, this.sunTarget);

    const { mesh, trees } = getScenery();
    const add = (geometry: BufferGeometry, material: Material, cast = false) => {
      const m = new Mesh(own(geometry), own(material));
      m.receiveShadow = true;
      m.castShadow = cast && !software;
      this.root.add(m);
      return m;
    };
    this.soil = terrainGeometry(mesh);
    this.soilColors = mesh.colors;
    this.trees = trees;
    add(
      this.soil,
      new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 }),
    );
    const { minX, maxX, minY, maxY } = ERIADOR_BOUNDS;
    const width = maxX - minX;
    const depth = maxY - minY;
    const water = new PlaneGeometry(width, depth);
    water.rotateX(-Math.PI / 2);
    water.translate((minX + maxX) / 2, WATER, -(minY + maxY) / 2);
    const resin = add(
      water,
      new MeshStandardMaterial({
        color: '#3f83a8',
        transparent: true,
        opacity: 0.8,
        roughness: 0.12,
        metalness: 0.15,
      }),
    );
    resin.receiveShadow = false;
    const wood = new MeshStandardMaterial({ color: '#8a6440', roughness: 0.8 });
    add(skirtGeometry(mesh, -0.9), wood);
    const slab = new BoxGeometry(width + 0.6, 0.3, depth + 0.6);
    slab.translate((minX + maxX) / 2, -1.05, -(minY + maxY) / 2);
    add(slab, new MeshStandardMaterial({ color: '#5a3d26', roughness: 0.75 }));
    add(roadGeometry(), new MeshStandardMaterial({ color: '#b39268', roughness: 1 }));
    add(
      markerGeometry(),
      new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }),
      true,
    );

    const tree = own(treeGeometry());
    const treeMaterial = own(
      new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }),
    );
    const forest = new InstancedMesh(tree, treeMaterial, Math.max(1, trees.length));
    this.forest = forest;
    const m = new Matrix4();
    trees.forEach((spot, i) => {
      const s = spot.scale;
      m.makeScale(s, s, s);
      m.setPosition(spot.x, ground(spot.x, spot.y) - 0.02, -spot.y);
      forest.setMatrixAt(i, m);
    });
    forest.count = trees.length;
    this.paintTrees();
    forest.castShadow = !software;
    forest.receiveShadow = true;
    this.root.add(forest);
    this.owned.push({
      dispose: () => {
        forest.dispose();
      },
    });

    // El cordón brilla un poco: así no se confunde con los caminos, que son de tierra.
    this.cordMaterial = own(
      new MeshStandardMaterial({
        color: this.accent,
        emissive: this.accent,
        emissiveIntensity: 0.45,
        roughness: 0.5,
      }),
    );
    this.flagMaterial = own(new MeshStandardMaterial({ color: this.accent, roughness: 0.6 }));
    this.baseMaterial = own(
      new MeshStandardMaterial({ color: this.accent, roughness: 0.55, metalness: 0.1 }),
    );
    this.pinMaterials = {
      good: own(new MeshStandardMaterial({ color: this.good, roughness: 0.4 })),
      bad: own(new MeshStandardMaterial({ color: this.bad, roughness: 0.4 })),
    };

    // La Compañía: una miniatura de héroe en su peana.
    const model = buildModel('hero', false);
    const body = new Mesh(
      own(model.body),
      own(new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78 })),
    );
    const pedestal = new Mesh(own(baseGeometry(model.base, model.baseStretch)), this.baseMaterial);
    for (const part3d of [body, pedestal]) {
      part3d.castShadow = !software;
      part3d.receiveShadow = true;
    }
    this.figure.add(pedestal, body);
    this.figure.scale.setScalar(FIGURE_SCALE);
    this.company.add(this.figure);
    this.company.visible = false;

    // Banderín del destino.
    const pole = new Mesh(
      own(new CylinderGeometry(0.05, 0.05, 2, 6)),
      own(new MeshStandardMaterial({ color: '#4a3424' })),
    );
    pole.position.y = 1;
    const cloth = new BoxGeometry(0.85, 0.48, 0.04);
    cloth.translate(0.45, 1.7, 0);
    this.flag.add(pole, new Mesh(own(cloth), this.flagMaterial));
    this.flag.visible = false;
    for (const child of this.flag.children) child.castShadow = !software;

    this.root.add(this.company, this.flag, this.pins);
    this.owned.push(this.dotMaterial, this.dotGeometry, this.pinHead, this.pinStick);
  }

  setColors(accent: string, good: string, bad: string): void {
    const valid = (x: string) => /^#[0-9a-f]{3,8}$/i.test(x);
    if (valid(accent)) this.accent.set(accent);
    if (valid(good)) this.good.set(good);
    if (valid(bad)) this.bad.set(bad);
    this.cordMaterial.color.copy(this.accent);
    this.cordMaterial.emissive.copy(this.accent);
    this.flagMaterial.color.copy(this.accent);
    this.baseMaterial.color.copy(this.accent);
    this.pinMaterials.good.color.copy(this.good);
    this.pinMaterials.bad.color.copy(this.bad);
    if (this.perils.length > 0) this.paintPerils();
  }

  // ── Etiquetas ──────────────────────────────────────────────────────────────

  attachLabel(id: string, el: HTMLElement): void {
    this.labels.set(id, { el, width: 0, height: 0 });
    this.sortLabels();
  }

  detachLabel(id: string, el: HTMLElement): void {
    if (this.labels.get(id)?.el === el) this.labels.delete(id);
  }

  private priority(id: string): number {
    if (this.ends.has(id)) return 100;
    if (id.startsWith('peril:')) return 60;
    if (this.onRoute.has(id)) return 50;
    if (id.startsWith('beyond:')) return 20;
    return PRIORITY[id] ?? 1;
  }

  private sortLabels(): void {
    this.order = [...this.labels.keys()].sort((a, b) => this.priority(b) - this.priority(a));
  }

  private anchor(id: string): boolean {
    if (id.startsWith('beyond:')) {
      const far = ERIADOR_BEYOND.find((f) => beyondId(f.id) === id);
      if (!far) return false;
      const e = edgeArrow(far);
      this.v.set(e.x, ground(e.x, e.y) + 0.5, -e.y);
      return true;
    }
    if (id.startsWith('peril:')) {
      const zone = this.perils[Number(id.slice('peril:'.length))]?.zone ?? [];
      const middle = zone[Math.floor(zone.length / 2)];
      if (!middle) return false;
      // Bajo la mancha, al sur: al norte van los alfileres de los sucesos.
      const y = middle.y - 1.7;
      this.v.set(middle.x, ground(middle.x, y) + 0.1, -y);
      return true;
    }
    const place = mapPlace(id);
    if (!place) return false;
    const lift = place.kind === 'region' ? 0.05 : 0.45 * MINI;
    this.v.set(place.x, ground(place.x, place.y) + lift, -place.y);
    return true;
  }

  /** Coloca los nombres; si dos se pisan, se queda el más importante. */
  placeLabels(camera: Camera, width: number, height: number): void {
    const placed: [number, number, number, number][] = [];
    for (const id of this.order) {
      const slot = this.labels.get(id);
      if (!slot) continue;
      const el = slot.el;
      if (!this.anchor(id)) {
        el.style.visibility = 'hidden';
        continue;
      }
      this.v.project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.05 || Math.abs(this.v.y) > 1.05) {
        el.style.visibility = 'hidden';
        continue;
      }
      if (slot.width === 0) {
        slot.width = el.offsetWidth;
        slot.height = el.offsetHeight;
      }
      const x = ((this.v.x + 1) / 2) * width;
      const y = ((1 - this.v.y) / 2) * height;
      // Los nombres van encima de su lugar; el de una Zona Peligrosa, debajo de la mancha.
      const top = id.startsWith('peril:') ? y : y - slot.height;
      const rect: [number, number, number, number] = [
        x - slot.width / 2 - 2,
        top - 2,
        x + slot.width / 2 + 2,
        top + slot.height + 2,
      ];
      const inside = rect[0] >= 0 && rect[2] <= width && rect[1] >= 0 && rect[3] <= height;
      const clash = placed.some(
        (r) => rect[0] < r[2] && rect[2] > r[0] && rect[1] < r[3] && rect[3] > r[1],
      );
      if (!inside || clash) {
        el.style.visibility = 'hidden';
        continue;
      }
      placed.push(rect);
      el.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
      el.style.visibility = 'visible';
    }
  }

  // ── Cámara ─────────────────────────────────────────────────────────────────

  frame(camera: Camera, aspect: number): void {
    if (!(camera instanceof PerspectiveCamera)) return;
    this.camera = camera;
    this.aspect = aspect;
    camera.fov = FOV;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    this.fit();
  }

  /** Encuadra la caja de la ruta (o el mapa entero) desde el sur, inclinada. */
  private fit(): void {
    const camera = this.camera;
    if (!camera) return;
    const b = this.box;
    const corners: [number, number, number][] = [
      [b.minX, 0, -b.minY],
      [b.maxX, 0, -b.minY],
      [b.minX, 0.6, -b.maxY],
      [b.maxX, 0.6, -b.maxY],
    ];
    const dir = new Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION));
    const at = new Vector3((b.minX + b.maxX) / 2, 0, -(b.minY + b.maxY) / 2);
    const right = new Vector3();
    const up = new Vector3();
    let distance = 40;
    const halfTan = Math.tan((FOV * Math.PI) / 360);
    for (let i = 0; i < 8; i += 1) {
      camera.position.copy(at).addScaledVector(dir, distance);
      camera.lookAt(at);
      camera.updateMatrixWorld();
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [x, y, z] of corners) {
        this.v.set(x, y, z).project(camera);
        minX = Math.min(minX, this.v.x);
        maxX = Math.max(maxX, this.v.x);
        minY = Math.min(minY, this.v.y);
        maxY = Math.max(maxY, this.v.y);
      }
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const half = distance * halfTan;
      at.addScaledVector(right, ((minX + maxX) / 2) * half * this.aspect);
      at.addScaledVector(up, ((minY + maxY) / 2) * half);
      distance *= Math.max((maxX - minX) / 2 / 0.98, (maxY - minY) / 2 / 0.97);
    }
    camera.position.copy(at).addScaledVector(dir, distance);
    camera.lookAt(at);
    camera.updateMatrixWorld();

    // La sombra cubre lo que se ve.
    const reach = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2 + 3;
    this.sunTarget.position.copy(at);
    this.sun.position.set(at.x - reach * 0.6, 14 + reach * 0.4, at.z + reach * 0.5);
    const cam = this.sun.shadow.camera;
    cam.left = -reach;
    cam.right = reach;
    cam.top = reach;
    cam.bottom = -reach;
    cam.near = 1;
    cam.far = 30 + reach * 3;
    cam.updateProjectionMatrix();
  }

  // ── Viaje ──────────────────────────────────────────────────────────────────

  /** Un viaje nuevo o un avance; devuelve si hay algo que pintar. */
  setJourney(journey: MapJourney, still: boolean): boolean {
    let changed = false;
    const routeKey = journey.waypoints.map((w) => `${w.place}:${String(w.hex)}`).join(',');
    if (routeKey !== this.routeKey) {
      this.routeKey = routeKey;
      this.buildRoute(journey);
      this.shown = journey.progress;
      this.tween = null;
      changed = true;
    } else if (journey.progress !== (this.tween?.to ?? this.shown)) {
      const from = this.shown;
      const to = journey.progress;
      if (still) {
        this.shown = to;
        this.tween = null;
      } else {
        const duration = Math.min(2.6, Math.max(0.7, 0.45 + Math.abs(to - from) * 0.28));
        this.tween = { from, to, t: 0, duration };
      }
      changed = true;
    }
    const stopsKey = journey.stops.map((s) => `${s.eventId}@${String(s.hex)}`).join(',');
    if (stopsKey !== this.stopsKey) {
      this.stopsKey = stopsKey;
      this.buildPins(journey.stops);
      changed = true;
    }
    const perils = journey.perils ?? [];
    const perilsKey = `${routeKey}|${perils
      .map((p) => `${String(p.from)}-${String(p.to)}${p.left === 0 ? '!' : ''}`)
      .join(',')}`;
    if (perilsKey !== this.perilsKey) {
      this.perilsKey = perilsKey;
      const painted = this.perils.length > 0;
      this.perils = perils.map((p) => ({
        zone: perilPath(this.path, p.from, p.to),
        done: p.left === 0,
      }));
      if (painted || this.perils.length > 0) this.paintPerils();
      changed = true;
    }
    if (changed) this.pose(this.shown, 0);
    return changed;
  }

  /** Cuánta mancha hay en un punto y si la zona ya se ha pasado. */
  private stainAt(x: number, y: number): { k: number; done: boolean } {
    let best = { k: 0, done: false };
    for (const { zone, done } of this.perils) {
      const k = perilStain(zone, x, y, hash(x * 3.1, y * 2.7));
      if (k > best.k) best = { k, done };
    }
    return best;
  }

  /** Pinta las Zonas Peligrosas en el propio relieve, cara a cara, y seca sus árboles. */
  private paintPerils(): void {
    const position = this.soil.getAttribute('position');
    const color = this.soil.getAttribute('color');
    const { r, g, b } = this.bad;
    const ash = 0.16;
    for (let i = 0; i < position.count; i += 3) {
      const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
      const y = -(position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
      const { k, done } = this.stainAt(x, y);
      const mix = k * (done ? 0.45 : 0.7);
      const at = i * 3;
      const red = (this.soilColors[at] ?? 0) * (1 - mix) + (done ? ash : r) * mix;
      const green = (this.soilColors[at + 1] ?? 0) * (1 - mix) + (done ? ash : g) * mix;
      const blue = (this.soilColors[at + 2] ?? 0) * (1 - mix) + (done ? ash : b) * mix;
      for (let v = i; v < i + 3; v += 1) color.setXYZ(v, red, green, blue);
    }
    color.needsUpdate = true;
    this.paintTrees();
  }

  private paintTrees(): void {
    const c = new Color();
    const dry = new Color('#4a2a22');
    this.trees.forEach((spot, i) => {
      c.setScalar(0.82 + spot.tint * 0.3);
      const { k, done } = this.stainAt(spot.x, spot.y);
      if (k > 0) c.lerp(dry, k * (done ? 0.35 : 0.8));
      this.forest.setColorAt(i, c);
    });
    if (this.forest.instanceColor) this.forest.instanceColor.needsUpdate = true;
  }

  private buildRoute(journey: MapJourney): void {
    this.hexes = journey.hexes;
    this.path = routePath(journey.waypoints);
    this.box = frameBox(this.path);
    this.onRoute = new Set(journey.waypoints.map((w) => w.place));
    const first = journey.waypoints[0];
    const last = journey.waypoints.at(-1);
    this.ends = new Set([first?.place ?? '', last?.place ?? ''].filter(Boolean));
    this.sortLabels();
    this.fit();

    if (this.cord) {
      this.root.remove(this.cord);
      this.cord.geometry.dispose();
      this.cord = null;
    }
    if (this.dots) {
      this.root.remove(this.dots);
      this.dots.dispose();
      this.dots = null;
    }
    const hasRoute = this.path.length >= 2;
    this.company.visible = hasRoute;
    this.flag.visible = hasRoute;
    if (!hasRoute) return;

    const lifted = this.path.map((p) => new Vector3(p.x, ground(p.x, p.y) + CORD_LIFT, -p.y));
    // Longitud recorrida hasta cada punto, para revelar el cordón hasta donde va la Compañía.
    this.cordLengths = [0];
    for (let i = 1; i < lifted.length; i += 1) {
      const a = lifted[i - 1];
      const b = lifted[i];
      this.cordLengths.push((this.cordLengths[i - 1] ?? 0) + (a && b ? a.distanceTo(b) : 0));
    }
    const segments = Math.max(8, lifted.length * 2);
    const tube = new TubeGeometry(new CatmullRomCurve3(lifted), segments, 0.17, 6, false);
    this.cord = new Mesh(tube, this.cordMaterial);
    this.cord.castShadow = !this.software;
    this.cordSegments = segments;
    this.root.add(this.cord);

    // Puntos del camino que falta, del destino hacia atrás.
    const total = this.cordLengths.at(-1) ?? 0;
    const count = Math.max(1, Math.floor(total / 1.1));
    this.dots = new InstancedMesh(this.dotGeometry, this.dotMaterial, count);
    this.dotHexes = [];
    const m = new Matrix4();
    for (let i = 0; i < count; i += 1) {
      const hex = this.hexes - (i + 0.5) * (this.hexes / count);
      const p = pointAtHex(this.path, hex);
      m.makeTranslation(p.x, ground(p.x, p.y) + CORD_LIFT, -p.y);
      this.dots.setMatrixAt(i, m);
      this.dotHexes.push(hex);
    }
    this.root.add(this.dots);

    const end = this.path.at(-1);
    // Al sureste del destino: delante, para que su nombre no lo tape.
    if (end) this.flag.position.set(end.x + 0.9, ground(end.x, end.y), -end.y + 0.8);
  }

  private buildPins(stops: MapJourney['stops']): void {
    for (const child of [...this.pins.children]) this.pins.remove(child);
    const seen = new Map<number, number>();
    for (const stop of stops) {
      const n = seen.get(stop.hex) ?? 0;
      seen.set(stop.hex, n + 1);
      const p = pointAtHex(this.path, stop.hex);
      // Al lado del camino, hacia el norte del avance; varios en el mismo hexágono, en fila.
      const side = p.heading + Math.PI / 2;
      const dist = PIN_OFFSET + n * 0.65;
      const x = p.x + Math.cos(side) * dist;
      const y = p.y + Math.sin(side) * dist;
      const material = GOOD_EVENTS.has(stop.event) ? this.pinMaterials.good : this.pinMaterials.bad;
      const pin = new Group();
      const stick = new Mesh(this.pinStick, material);
      stick.position.y = 0.75;
      const head = new Mesh(this.pinHead, material);
      head.position.y = 1.55;
      stick.castShadow = !this.software;
      head.castShadow = !this.software;
      pin.add(stick, head);
      pin.position.set(x, ground(x, y), -y);
      this.pins.add(pin);
    }
  }

  /** Pone a la Compañía en un hexágono (con saltitos mientras anda) y el cordón hasta ella. */
  private pose(hex: number, hop: number): void {
    if (this.path.length < 2) return;
    const p = pointAtHex(this.path, hex);
    this.company.position.set(p.x, ground(p.x, p.y) + hop, -p.y);
    // La figura mira a +z: se gira hacia donde va el camino.
    this.company.rotation.y = Math.atan2(Math.cos(p.heading), -Math.sin(p.heading));
    if (this.cord) {
      const length = this.lengthAt(hex);
      const total = this.cordLengths.at(-1) ?? 1;
      const shown = Math.round(clamp01(length / total) * this.cordSegments);
      this.cord.geometry.setDrawRange(0, shown * 6 * 6);
    }
    if (this.dots) {
      let count = 0;
      while (count < this.dotHexes.length && (this.dotHexes[count] ?? 0) > hex + 0.3) count += 1;
      this.dots.count = count;
    }
  }

  /** Longitud del cordón hasta un hexágono. */
  private lengthAt(hex: number): number {
    for (let i = 0; i < this.path.length - 1; i += 1) {
      const a = this.path[i];
      const b = this.path[i + 1];
      if (!a || !b) continue;
      if (hex <= b.hex) {
        const span = b.hex - a.hex;
        const k = span > 0 ? clamp01((hex - a.hex) / span) : 0;
        const la = this.cordLengths[i] ?? 0;
        const lb = this.cordLengths[i + 1] ?? la;
        return la + (lb - la) * k;
      }
    }
    return this.cordLengths.at(-1) ?? 0;
  }

  // ── Fotograma ──────────────────────────────────────────────────────────────

  update(delta: number): boolean {
    const tween = this.tween;
    if (!tween) return false;
    tween.t += Math.min(delta, 1 / 20);
    const k = easeInOut(clamp01(tween.t / tween.duration));
    this.shown = tween.from + (tween.to - tween.from) * k;
    const hops = Math.max(1, Math.abs(tween.to - tween.from));
    const hop = Math.abs(Math.sin(k * Math.PI * hops)) * 0.35 * (1 - k * 0.3);
    this.pose(this.shown, tween.t >= tween.duration ? 0 : hop);
    if (tween.t >= tween.duration) {
      this.shown = tween.to;
      this.tween = null;
      this.pose(this.shown, 0);
      return false;
    }
    return true;
  }

  phase(busy: boolean): MapPhase | null {
    const phase: MapPhase = busy ? 'animating' : 'idle';
    if (phase === this.lastPhase) return null;
    this.lastPhase = phase;
    return phase;
  }

  dispose(): void {
    if (this.cord) this.cord.geometry.dispose();
    this.dots?.dispose();
    for (const thing of this.owned.splice(0)) thing.dispose();
  }
}

// ── React ───────────────────────────────────────────────────────────────────

function World({
  world,
  journey,
  still,
  theme,
  onPhase,
}: {
  world: MapWorld;
  journey: MapJourney;
  still: boolean;
  theme: string;
  onPhase: (phase: MapPhase) => void;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  useLayoutEffect(() => {
    world.frame(camera, size.width / Math.max(1, size.height));
    invalidate();
  }, [world, camera, size, invalidate]);
  useEffect(() => {
    if (world.setJourney(journey, still)) invalidate();
  }, [world, journey, still, invalidate]);
  useEffect(() => {
    invalidate();
  }, [theme, invalidate]);

  useFrame((state, delta) => {
    const busy = world.update(delta);
    world.placeLabels(state.camera, state.size.width, state.size.height);
    if (busy) state.invalidate();
    const phase = world.phase(busy);
    if (phase) onPhase(phase);
  });

  return <primitive object={world.root} />;
}

export default function MapScene({ journey, still, software, theme, onPhase }: MapSceneProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [world] = useState(() => {
    const created = new MapWorld(software);
    created.setJourney(journey, true);
    return created;
  });
  useEffect(
    () => () => {
      world.dispose();
    },
    [world],
  );

  // El cordón y la peana, del color de acento de la app; los alfileres, verde o rojo.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const css = getComputedStyle(el);
    world.setColors(
      css.getPropertyValue('--gme-accent').trim(),
      css.getPropertyValue('--gme-yes').trim(),
      css.getPropertyValue('--gme-no').trim(),
    );
  }, [world, theme]);

  const attach = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (!el) return;
      world.attachLabel(id, el);
      return () => {
        world.detachLabel(id, el);
      };
    },
    [world],
  );

  const ends = new Set([journey.waypoints[0]?.place, journey.waypoints.at(-1)?.place]);
  const onRoute = new Set(journey.waypoints.map((w) => w.place));
  const places = ERIADOR_PLACES.filter((p) => p.kind !== 'junction');

  return (
    <div ref={box} className="absolute inset-0">
      <Canvas
        frameloop="demand"
        dpr={software ? 1 : Math.min(window.devicePixelRatio || 1, 2)}
        shadows={!software}
        gl={{ antialias: !software, alpha: true, powerPreference: 'low-power' }}
        camera={{ fov: FOV, near: 0.5, far: 400, position: [0, 30, 30] }}
        aria-hidden="true"
      >
        <World world={world} journey={journey} still={still} theme={theme} onPhase={onPhase} />
      </Canvas>
      <div
        data-testid="map-labels"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {places.map((place) => {
          const label = mapPlaceName(place.id, locale);
          if (!label) return null;
          const end = ends.has(place.id);
          const route = onRoute.has(place.id);
          return (
            <div
              key={place.id}
              ref={attach(place.id)}
              className={cx(
                'invisible absolute top-0 left-0 rounded px-1 text-[0.6rem] leading-tight whitespace-nowrap',
                place.kind === 'region'
                  ? 'font-semibold tracking-wide text-white/90 uppercase italic drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]'
                  : 'max-w-[7rem] truncate bg-surface/85 shadow-sm',
                route && place.kind !== 'region' && 'border border-accent/70',
                end && 'text-[0.68rem] font-bold',
              )}
            >
              {label}
            </div>
          );
        })}
        {(journey.perils ?? []).map((peril, i) => (
          <div
            key={`${String(i)}:${peril.name}`}
            ref={attach(perilId(i))}
            data-testid="map-peril"
            className={cx(
              'invisible absolute top-0 left-0 max-w-[8rem] truncate rounded px-1 text-[0.62rem] leading-tight font-semibold shadow-sm',
              peril.left > 0
                ? 'border border-no bg-surface/90 text-no'
                : 'bg-surface/85 text-muted',
            )}
          >
            ⚠ {peril.name || t('tor.journey.perils.unnamed')}
          </div>
        ))}
        {ERIADOR_BEYOND.map((far) => {
          const label = mapPlaceName(far.id, locale);
          if (!label) return null;
          return (
            <div
              key={far.id}
              ref={attach(beyondId(far.id))}
              className="invisible absolute top-0 left-0 rounded bg-surface/80 px-1 text-[0.58rem] leading-tight italic shadow-sm"
            >
              {t('tor.journey.map.beyond', { place: label })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
