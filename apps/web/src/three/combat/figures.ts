/**
 * Miniaturas talladas del combate (docs/09 §5): figuras de madera de pocas caras, una por familia
 * de adversario, hechas a mano con piezas de Three.js. Nada se copia de ningún juego ni libro: son
 * siluetas genéricas (un caminante con escudo, un orco encorvado, un lobo…).
 *
 * Cada figura es una sola geometría con colores por vértice (madera clara para los héroes, oscura
 * para los enemigos, gris para el metal) que se pinta con sombreado plano: así se ven las caras de
 * la talla y cuesta una sola llamada de dibujo. La peana va aparte, con el color del bando.
 *
 * Todas miran hacia +z y tienen la peana entre y = 0 e y = PEDESTAL.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FigureKind } from './layout.ts';

/** Alto de la peana. */
export const PEDESTAL = 0.08;

type Vec = readonly [number, number, number];

interface PartOptions {
  at?: Vec;
  rot?: Vec;
  scale?: Vec;
}

/** Una pieza: la geometría colocada y pintada de un color (también la usan los pueblos del mapa). */
export function part(geometry: BufferGeometry, color: string, o: PartOptions = {}): BufferGeometry {
  const [px, py, pz] = o.at ?? [0, 0, 0];
  const [rx, ry, rz] = o.rot ?? [0, 0, 0];
  const [sx, sy, sz] = o.scale ?? [1, 1, 1];
  geometry.applyMatrix4(
    new Matrix4().compose(
      new Vector3(px, py, pz),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
      new Vector3(sx, sy, sz),
    ),
  );
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  const c = new Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) colors.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return flat;
}

function merge(parts: BufferGeometry[], lean = 0): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  // Encorvado: gira hacia delante sobre la peana.
  if (lean !== 0) {
    merged.translate(0, -PEDESTAL, 0);
    merged.rotateX(lean);
    merged.translate(0, PEDESTAL, 0);
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

const lathe = (points: readonly (readonly [number, number])[], segments = 9) =>
  new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    segments,
  );
const ball = (r: number) => new SphereGeometry(r, 8, 6);
const rod = (top: number, bottom: number, height: number, segments = 7) =>
  new CylinderGeometry(top, bottom, height, segments);
const cone = (r: number, height: number, segments = 7) => new ConeGeometry(r, height, segments);
const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);

/** Cuerpo de una figura de pie: piernas y túnica en una sola pieza torneada. */
const ROBE: readonly (readonly [number, number])[] = [
  [0.001, PEDESTAL],
  [0.2, PEDESTAL],
  [0.18, 0.22],
  [0.14, 0.42],
  [0.16, 0.56],
  [0.11, 0.64],
  [0.001, 0.66],
];
const TALL_ROBE: readonly (readonly [number, number])[] = [
  [0.001, PEDESTAL],
  [0.24, PEDESTAL],
  [0.2, 0.3],
  [0.15, 0.6],
  [0.17, 0.74],
  [0.11, 0.84],
  [0.001, 0.86],
];

interface Palette {
  robe: string;
  skin: string;
  arm: string;
}

function arms(c: Palette, height = 0.47): BufferGeometry[] {
  return [
    part(rod(0.04, 0.045, 0.27), c.arm, { at: [-0.17, height, 0.02], rot: [0, 0, 0.25] }),
    part(rod(0.04, 0.045, 0.27), c.arm, { at: [0.17, height, 0.05], rot: [-0.45, 0, -0.25] }),
  ];
}

const STEEL = '#c3c7cc';
const LEATHER = '#6e4b2a';

function hero(): BufferGeometry {
  const c = { robe: '#c9a26b', skin: '#e3c592', arm: '#bf965f' };
  return merge([
    part(lathe(ROBE), c.robe),
    part(ball(0.1), c.skin, { at: [0, 0.76, 0] }),
    // Capucha del caminante.
    part(cone(0.125, 0.2), '#a57c47', { at: [0, 0.85, -0.015] }),
    ...arms(c),
    // Escudo redondo en el brazo izquierdo, con su umbo.
    part(rod(0.15, 0.15, 0.035, 10), '#94612f', {
      at: [-0.22, 0.44, 0.05],
      rot: [0, 0, Math.PI / 2],
    }),
    part(ball(0.035), STEEL, { at: [-0.245, 0.44, 0.05] }),
    // Espada en alto.
    part(box(0.035, 0.44, 0.012), STEEL, { at: [0.21, 0.58, 0.2], rot: [-0.35, 0, 0] }),
    part(box(0.13, 0.025, 0.03), LEATHER, { at: [0.21, 0.37, 0.13], rot: [-0.35, 0, 0] }),
  ]);
}

function men(): BufferGeometry {
  const c = { robe: '#6b4a33', skin: '#8c6748', arm: '#5e412c' };
  return merge([
    part(lathe(ROBE), c.robe),
    part(ball(0.1), c.skin, { at: [0, 0.76, 0] }),
    // Yelmo de punta.
    part(cone(0.108, 0.2), '#8f8f86', { at: [0, 0.88, 0] }),
    ...arms(c),
    part(box(0.04, 0.34, 0.2), '#7a3324', { at: [-0.21, 0.44, 0.04] }),
    // Lanza.
    part(rod(0.017, 0.017, 1.05, 5), '#4e3420', { at: [0.21, 0.55, 0.08] }),
    part(cone(0.035, 0.13, 5), STEEL, { at: [0.21, 1.13, 0.08] }),
  ]);
}

function ruffians(): BufferGeometry {
  const c = { robe: '#5e4a36', skin: '#3b2d21', arm: '#54412f' };
  return merge(
    [
      part(lathe(ROBE), c.robe),
      part(ball(0.095), c.skin, { at: [0, 0.75, 0.02] }),
      // Capucha que tapa la cara.
      part(cone(0.135, 0.26), '#4a3a2a', { at: [0, 0.83, -0.01] }),
      ...arms(c),
      // Porra.
      part(rod(0.055, 0.025, 0.42), '#6e4f30', { at: [0.2, 0.47, 0.18], rot: [-0.6, 0, 0] }),
    ],
    0.12,
  );
}

function orcs(): BufferGeometry {
  const c = { robe: '#4f4c33', skin: '#5f6843', arm: '#4a4a30' };
  return merge(
    [
      part(lathe(ROBE), c.robe, { scale: [1.1, 0.86, 1.05] }),
      // Cabeza grande, adelantada, con orejas de punta.
      part(ball(0.125), c.skin, { at: [0, 0.66, 0.05] }),
      part(cone(0.035, 0.13, 5), c.skin, { at: [-0.14, 0.69, 0.03], rot: [0, 0, Math.PI / 2] }),
      part(cone(0.035, 0.13, 5), c.skin, { at: [0.14, 0.69, 0.03], rot: [0, 0, -Math.PI / 2] }),
      ...arms(c, 0.42),
      part(rod(0.12, 0.12, 0.03, 9), '#3d3024', {
        at: [-0.21, 0.38, 0.05],
        rot: [0, 0, Math.PI / 2],
      }),
      // Cimitarra curva.
      part(new TorusGeometry(0.22, 0.018, 4, 10, Math.PI / 2.4), STEEL, {
        at: [0.06, 0.32, 0.2],
        rot: [0, Math.PI / 2, 0.2],
      }),
    ],
    0.2,
  );
}

function trolls(): BufferGeometry {
  const skin = '#706b5d';
  return merge([
    // Piernas cortas y gruesas, tronco enorme, cabeza pequeña y adelantada.
    part(rod(0.1, 0.12, 0.4), '#5d584c', { at: [-0.15, 0.28, 0] }),
    part(rod(0.1, 0.12, 0.4), '#5d584c', { at: [0.15, 0.28, 0] }),
    part(ball(0.3), skin, { at: [0, 0.78, 0], scale: [1.3, 1.45, 1.05] }),
    part(ball(0.135), '#7b7567', { at: [0, 1.25, 0.12] }),
    part(rod(0.075, 0.095, 0.62), '#67625a', { at: [-0.42, 0.74, 0.04], rot: [0, 0, -0.3] }),
    part(rod(0.075, 0.095, 0.62), '#67625a', { at: [0.42, 0.74, 0.08], rot: [-0.3, 0, 0.3] }),
    // Garrote.
    part(rod(0.1, 0.045, 0.75), '#4f3a26', { at: [0.55, 0.62, 0.32], rot: [-0.8, 0, 0] }),
  ]);
}

function undead(): BufferGeometry {
  const robe = '#c4cfd2';
  return merge([
    part(lathe(TALL_ROBE), robe),
    // Capucha y, dentro, la oscuridad de la cara.
    part(ball(0.13), '#b3bec2', { at: [0, 0.95, -0.01], scale: [1, 1.15, 1] }),
    part(ball(0.09), '#1c2329', { at: [0, 0.93, 0.065] }),
    part(rod(0.04, 0.05, 0.36), '#b8c3c7', { at: [-0.18, 0.6, 0.04], rot: [0.2, 0, 0.3] }),
    part(rod(0.04, 0.05, 0.36), '#b8c3c7', { at: [0.18, 0.6, 0.08], rot: [-0.5, 0, -0.3] }),
    // Espada larga y pálida.
    part(box(0.03, 0.56, 0.012), '#dbe6ea', { at: [0.23, 0.68, 0.26], rot: [-0.3, 0, 0] }),
  ]);
}

/** Ojos que brillan (se pintan sin luz, aparte). */
function undeadEyes(): BufferGeometry {
  return merge([
    part(ball(0.022), '#ffffff', { at: [-0.035, 0.945, 0.14] }),
    part(ball(0.022), '#ffffff', { at: [0.035, 0.945, 0.14] }),
  ]);
}

function wolves(): BufferGeometry {
  const fur = '#5f594f';
  const leg = (x: number, z: number) =>
    part(rod(0.03, 0.035, 0.3, 5), '#544e45', { at: [x, 0.22, z] });
  return merge([
    part(ball(0.17), fur, { at: [0, 0.38, -0.03], scale: [0.85, 0.8, 1.9] }),
    part(ball(0.15), '#6a6358', { at: [0, 0.43, 0.17] }),
    part(ball(0.1), '#6a6358', { at: [0, 0.53, 0.32], scale: [1, 0.95, 1.15] }),
    // Hocico y orejas.
    part(cone(0.05, 0.15, 6), '#4c463e', { at: [0, 0.5, 0.45], rot: [Math.PI / 2, 0, 0] }),
    part(cone(0.03, 0.09, 4), fur, { at: [-0.05, 0.63, 0.3] }),
    part(cone(0.03, 0.09, 4), fur, { at: [0.05, 0.63, 0.3] }),
    leg(-0.08, 0.2),
    leg(0.08, 0.2),
    leg(-0.08, -0.24),
    leg(0.08, -0.24),
    // Cola.
    part(cone(0.045, 0.28, 5), fur, { at: [0, 0.4, -0.42], rot: [-2.1, 0, 0] }),
  ]);
}

export interface FigureModel {
  body: BufferGeometry;
  /** Ojos que brillan, si los tiene. */
  eyes: BufferGeometry | null;
  /** Radio de la peana, y cuánto se alarga hacia delante (los lobos). */
  base: number;
  baseStretch: number;
  /** Translúcida y con brillo propio (los muertos que caminan). */
  ghostly: boolean;
}

export function buildModel(kind: FigureKind, large: boolean): FigureModel {
  const body = {
    hero,
    men,
    ruffians,
    orcs,
    trolls,
    undead,
    wolves,
  }[kind]();
  // Un adversario grande que no es troll (un jefe enorme) se agranda tal cual.
  const big = large && kind !== 'trolls';
  if (big) {
    body.scale(1.35, 1.35, 1.35);
    body.translate(0, -PEDESTAL * 0.35, 0);
  }
  return {
    body,
    eyes: kind === 'undead' ? undeadEyes() : null,
    base: kind === 'trolls' || big ? 0.46 : 0.3,
    baseStretch: kind === 'wolves' ? 1.35 : 1,
    ghostly: kind === 'undead',
  };
}

/** Peana: un disco algo biselado. */
export function baseGeometry(radius: number, stretch: number): BufferGeometry {
  const geometry = new CylinderGeometry(radius * 0.94, radius, PEDESTAL, 20);
  geometry.translate(0, PEDESTAL / 2, 0);
  geometry.scale(1, 1, stretch);
  return geometry;
}
