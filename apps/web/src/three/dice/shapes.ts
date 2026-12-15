/**
 * Geometría de los dados (docs/09 §Dados): poliedros, caras, lecturas y simetrías.
 * Solo matemáticas de Three.js (sin WebGL ni canvas): se prueba en Node.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { DIE_FACES, type DieKind } from './plan.ts';

export interface DieShape {
  kind: DieKind;
  /** Vértices ya escalados al tamaño del dado. */
  vertices: Vector3[];
  /** Índices de cada cara, en sentido antihorario visto desde fuera. */
  faces: number[][];
  normals: Vector3[];
  /** Direcciones (unitarias) que se leen: la normal de cada cara o, en el d4, cada vértice. */
  readouts: Vector3[];
  readAt: 'face' | 'vertex';
  /** `valueAt[lectura]` = índice del valor que lleva; `readoutOf` es la inversa. */
  valueAt: number[];
  readoutOf: number[];
  radius: number;
}

const PHI = (1 + Math.sqrt(5)) / 2;
const EPS = 1e-6;

const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);

function signs(coords: readonly (readonly number[])[]): Vector3[] {
  const out: Vector3[] = [];
  const seen = new Set<string>();
  for (const [x = 0, y = 0, z = 0] of coords) {
    for (const sx of [1, -1])
      for (const sy of [1, -1])
        for (const sz of [1, -1]) {
          const p = v(x * sx, y * sy, z * sz);
          const key = p
            .toArray()
            .map((n) => n.toFixed(6))
            .join();
          if (!seen.has(key)) {
            seen.add(key);
            out.push(p);
          }
        }
  }
  return out;
}

function baseVertices(kind: DieKind): Vector3[] {
  switch (kind) {
    case 'd4':
      return [v(1, 1, 1), v(1, -1, -1), v(-1, 1, -1), v(-1, -1, 1)];
    case 'd6':
    case 'success':
      return signs([[1, 1, 1]]);
    case 'd8':
      return [v(1, 0, 0), v(-1, 0, 0), v(0, 1, 0), v(0, -1, 0), v(0, 0, 1), v(0, 0, -1)];
    case 'd12':
    case 'feat':
      return signs([
        [1, 1, 1],
        [0, 1 / PHI, PHI],
        [1 / PHI, PHI, 0],
        [PHI, 0, 1 / PHI],
      ]);
    case 'd20':
      return signs([
        [0, 1, PHI],
        [1, PHI, 0],
        [PHI, 0, 1],
      ]);
    case 'd10':
    case 'tens':
    case 'units': {
      // Trapezoedro pentagonal: para que cada cometa sea plana, h = z0·(1 + cos 36°)/(1 − cos 36°).
      const c = Math.cos(Math.PI / 5);
      const z0 = 0.105;
      const h = (z0 * (1 + c)) / (1 - c);
      const out = [v(0, h, 0), v(0, -h, 0)];
      for (let k = 0; k < 5; k += 1) {
        const a = (k * 2 * Math.PI) / 5;
        out.push(v(Math.cos(a), z0, Math.sin(a)));
        out.push(v(Math.cos(a + Math.PI / 5), -z0, Math.sin(a + Math.PI / 5)));
      }
      return out;
    }
  }
}

/** Radio circunscrito de cada dado (unidades de la bandeja). */
const RADIUS: Readonly<Record<DieKind, number>> = {
  d4: 0.95,
  d6: 0.8,
  success: 0.8,
  d8: 0.82,
  d10: 0.82,
  tens: 0.82,
  units: 0.82,
  d12: 0.82,
  feat: 0.82,
  d20: 0.85,
};

/** Caras de la envolvente convexa: planos que dejan todos los vértices a un lado. */
export function hullFaces(vertices: readonly Vector3[]): { faces: number[][]; normals: Vector3[] } {
  const planes: { n: Vector3; d: number; members: Set<number> }[] = [];
  const n = vertices.length;
  const scale = Math.max(...vertices.map((p) => p.length()));
  const tol = EPS * scale;
  for (let i = 0; i < n; i += 1)
    for (let j = i + 1; j < n; j += 1)
      for (let k = j + 1; k < n; k += 1) {
        const a = vertices[i];
        const b = vertices[j];
        const c = vertices[k];
        if (!a || !b || !c) continue;
        const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
        if (normal.length() < tol) continue;
        normal.normalize();
        let d = normal.dot(a);
        if (d < 0) {
          normal.negate();
          d = -d;
        }
        if (d < tol) continue;
        if (!vertices.every((p) => normal.dot(p) <= d + tol)) continue;
        if (planes.some((plane) => plane.n.dot(normal) > 1 - 1e-9)) continue;
        const members = new Set<number>();
        vertices.forEach((p, index) => {
          if (Math.abs(normal.dot(p) - d) < tol) members.add(index);
        });
        planes.push({ n: normal, d, members });
      }
  const faces = planes.map(({ n: normal, members }) => {
    const ids = [...members];
    const center = ids
      .reduce((acc, id) => acc.add(vertices[id] ?? v(0, 0, 0)), v(0, 0, 0))
      .divideScalar(ids.length);
    const u = new Vector3().subVectors(vertices[ids[0] ?? 0] ?? v(1, 0, 0), center).normalize();
    const w = new Vector3().crossVectors(normal, u);
    const angle = (id: number): number => {
      const d = new Vector3().subVectors(vertices[id] ?? center, center);
      return Math.atan2(d.dot(w), d.dot(u));
    };
    return ids.sort((x, y) => angle(x) - angle(y));
  });
  return { faces, normals: planes.map((plane) => plane.n) };
}

/** Valores en las lecturas: las caras opuestas suman n + 1, como en un dado de verdad. */
function assignValues(readouts: readonly Vector3[], readAt: 'face' | 'vertex'): number[] {
  const count = readouts.length;
  if (readAt === 'vertex') return readouts.map((_, i) => i);
  const valueAt = new Array<number>(count).fill(-1);
  let pair = 0;
  for (let i = 0; i < count; i += 1) {
    if (valueAt[i] !== -1) continue;
    const r = readouts[i];
    const j = readouts.findIndex(
      (other, index) =>
        index !== i && valueAt[index] === -1 && r !== undefined && other.dot(r) < -0.999,
    );
    valueAt[i] = pair;
    if (j >= 0) valueAt[j] = count - 1 - pair;
    pair += 1;
  }
  return valueAt;
}

const cache = new Map<DieKind, DieShape>();

export function dieShape(kind: DieKind): DieShape {
  const cached = cache.get(kind);
  if (cached) return cached;
  const raw = baseVertices(kind);
  const max = Math.max(...raw.map((p) => p.length()));
  const vertices = raw.map((p) => p.clone().multiplyScalar(RADIUS[kind] / max));
  const { faces, normals } = hullFaces(vertices);
  const readAt = kind === 'd4' ? 'vertex' : 'face';
  const readouts = readAt === 'vertex' ? vertices.map((p) => p.clone().normalize()) : normals;
  if (readouts.length !== DIE_FACES[kind]) {
    throw new Error(
      `El ${kind} tiene ${readouts.length} lecturas; se esperaban ${DIE_FACES[kind]}.`,
    );
  }
  const valueAt = assignValues(readouts, readAt);
  const readoutOf = new Array<number>(readouts.length).fill(0);
  valueAt.forEach((value, readout) => {
    readoutOf[value] = readout;
  });
  const shape: DieShape = {
    kind,
    vertices,
    faces,
    normals,
    readouts,
    readAt,
    valueAt,
    readoutOf,
    radius: RADIUS[kind],
  };
  cache.set(kind, shape);
  return shape;
}

/** Índice de la lectura que apunta más hacia arriba con la orientación `q` (y cuánto: 1 = plana). */
export function upReadout(shape: DieShape, q: Quaternion): { index: number; alignment: number } {
  const localUp = v(0, 1, 0).applyQuaternion(q.clone().invert());
  let index = 0;
  let alignment = -Infinity;
  shape.readouts.forEach((r, i) => {
    const dot = r.dot(localUp);
    if (dot > alignment) {
      alignment = dot;
      index = i;
    }
  });
  return { index, alignment };
}

const symmetryCache = new Map<string, Quaternion>();

function frame(axis: Vector3, ref: Vector3): Matrix4 {
  const e1 = axis.clone().normalize();
  const e2 = ref
    .clone()
    .sub(e1.clone().multiplyScalar(ref.dot(e1)))
    .normalize();
  const e3 = new Vector3().crossVectors(e1, e2);
  return new Matrix4().makeBasis(e1, e2, e3);
}

/**
 * Rotación del grupo de simetría del dado que lleva la lectura `from` a la lectura `to`.
 * Como deja el poliedro igual, se puede aplicar al dibujo sin que la física lo note: así el dado
 * cae en la cara que decidió el servidor.
 */
export function symmetryBetween(shape: DieShape, from: number, to: number): Quaternion {
  const key = `${shape.kind}:${from}:${to}`;
  const cached = symmetryCache.get(key);
  if (cached) return cached.clone();
  const a = shape.readouts[from];
  const b = shape.readouts[to];
  if (!a || !b) throw new Error(`Lectura inexistente en el ${shape.kind}: ${from} → ${to}.`);
  const tol = 1e-4 * shape.radius;
  const p = shape.vertices.find((x) => x.clone().normalize().cross(a).length() > 0.1);
  if (!p) throw new Error(`El ${shape.kind} no tiene vértice de referencia.`);
  const angle = p.clone().normalize().dot(a);
  const fromFrame = frame(a, p);
  const inverse = fromFrame.clone().transpose();
  for (const q of shape.vertices) {
    if (Math.abs(q.length() - p.length()) > tol) continue;
    if (Math.abs(q.clone().normalize().dot(b) - angle) > 1e-4) continue;
    const rotation = frame(b, q).multiply(inverse);
    const ok = shape.vertices.every((x) => {
      const y = x.clone().applyMatrix4(rotation);
      return shape.vertices.some((z) => z.distanceTo(y) < tol * 10);
    });
    if (ok) {
      const quaternion = new Quaternion().setFromRotationMatrix(rotation);
      symmetryCache.set(key, quaternion);
      return quaternion.clone();
    }
  }
  throw new Error(`Sin simetría en el ${shape.kind} de ${from} a ${to}.`);
}

/** Dónde va cada cara en el atlas de etiquetas: celda y polígono proyectado (0..1, y hacia arriba). */
export interface FaceLayout {
  cell: number;
  points: [number, number][];
  /** Ejes del plano de la cara en 3D: derecha y arriba del texto. */
  right: Vector3;
  up: Vector3;
  center: Vector3;
  scale: number;
}

export interface AtlasLayout {
  cols: number;
  rows: number;
  faces: FaceLayout[];
  /** Celda vacía para los biseles (solo color del dado). */
  blankCell: number;
}

/** Dirección «arriba» del texto: hacia el vértice 0, el ápice de la cometa o el medio de un lado. */
function textUp(shape: DieShape, face: readonly number[], center: Vector3): Vector3 {
  const pts = face.map((id) => shape.vertices[id] ?? center);
  if (pts.length === 4) {
    const dists = pts.map((p) => p.distanceTo(center));
    const far = Math.max(...dists);
    const near = Math.min(...dists);
    if (far - near > 1e-3) {
      const apex = pts[dists.indexOf(far)] ?? center;
      return apex.clone().sub(center).normalize();
    }
    const [p0 = center, p1 = center] = pts;
    return p0.clone().add(p1).multiplyScalar(0.5).sub(center).normalize();
  }
  return (pts[0] ?? center).clone().sub(center).normalize();
}

export function atlasLayout(shape: DieShape): AtlasLayout {
  const cells = shape.faces.length + 1;
  const cols = Math.ceil(Math.sqrt(cells));
  const rows = Math.ceil(cells / cols);
  const raw = shape.faces.map((face, index) => {
    const normal = shape.normals[index] ?? v(0, 1, 0);
    const center = face
      .reduce((acc, id) => acc.add(shape.vertices[id] ?? v(0, 0, 0)), v(0, 0, 0))
      .divideScalar(face.length);
    const up = textUp(shape, face, center);
    const right = new Vector3().crossVectors(up, normal).normalize();
    const local = face.map((id) => {
      const d = (shape.vertices[id] ?? center).clone().sub(center);
      return [d.dot(right), d.dot(up)] as [number, number];
    });
    return { center, up, right, local };
  });
  const maxR = Math.max(...raw.flatMap((f) => f.local.map(([x, y]) => Math.hypot(x, y))));
  const scale = 0.47 / maxR;
  return {
    cols,
    rows,
    blankCell: cells - 1,
    faces: raw.map((f, cell) => ({
      cell,
      center: f.center,
      up: f.up,
      right: f.right,
      scale,
      points: f.local.map(([x, y]) => [0.5 + x * scale, 0.5 + y * scale]),
    })),
  };
}

/** Coordenada de textura de un punto de la celda (`flipY` de CanvasTexture: v = 1 − fila). */
export function cellUv(layout: AtlasLayout, cell: number, x: number, y: number): [number, number] {
  const col = cell % layout.cols;
  const row = Math.floor(cell / layout.cols);
  return [(col + x) / layout.cols, 1 - (row + 1 - y) / layout.rows];
}

/**
 * Malla del dado con los bordes biselados: cada cara se encoge un poco y los huecos se cubren con
 * tiras y esquinas cuyas normales se interpolan entre caras, para que la luz los vea redondeados.
 */
export function dieGeometry(shape: DieShape, layout: AtlasLayout, bevel = 0.12): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const blank = cellUv(layout, layout.blankCell, 0.5, 0.5);

  const inset = shape.faces.map((face, f) => {
    const center = layout.faces[f]?.center ?? v(0, 0, 0);
    return face.map((id) =>
      (shape.vertices[id] ?? center)
        .clone()
        .sub(center)
        .multiplyScalar(1 - bevel)
        .add(center),
    );
  });

  const push = (p: Vector3, n: Vector3, uv: readonly [number, number]): void => {
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    uvs.push(uv[0], uv[1]);
  };
  /** Triángulo con el orden corregido para que mire hacia fuera. */
  const tri = (
    a: [Vector3, Vector3, readonly [number, number]],
    b: [Vector3, Vector3, readonly [number, number]],
    c: [Vector3, Vector3, readonly [number, number]],
  ): void => {
    const cross = new Vector3().subVectors(b[0], a[0]).cross(new Vector3().subVectors(c[0], a[0]));
    const outward = a[1].clone().add(b[1]).add(c[1]);
    const ordered = cross.dot(outward) >= 0 ? [a, b, c] : [a, c, b];
    for (const [p, n, uv] of ordered) push(p, n, uv);
  };

  // Caras con su etiqueta.
  shape.faces.forEach((face, f) => {
    const n = shape.normals[f] ?? v(0, 1, 0);
    const fl = layout.faces[f];
    if (!fl) return;
    const pts = inset[f] ?? [];
    const uvOf = (p: Vector3): [number, number] => {
      const d = p.clone().sub(fl.center);
      return cellUv(
        layout,
        fl.cell,
        0.5 + d.dot(fl.right) * fl.scale,
        0.5 + d.dot(fl.up) * fl.scale,
      );
    };
    for (let i = 1; i + 1 < face.length; i += 1) {
      const a = pts[0];
      const b = pts[i];
      const c = pts[i + 1];
      if (!a || !b || !c) continue;
      tri([a, n, uvOf(a)], [b, n, uvOf(b)], [c, n, uvOf(c)]);
    }
  });

  // Tiras de bisel entre caras vecinas.
  const edges = new Map<string, { face: number; i: number }[]>();
  shape.faces.forEach((face, f) => {
    face.forEach((id, i) => {
      const next = face[(i + 1) % face.length] ?? id;
      const key = id < next ? `${id}-${next}` : `${next}-${id}`;
      const list = edges.get(key) ?? [];
      list.push({ face: f, i });
      edges.set(key, list);
    });
  });
  for (const [key, pair] of edges) {
    const [first, second] = pair;
    if (!first || !second) continue;
    const [p, q] = key.split('-').map(Number);
    const pointOf = (side: { face: number }, id: number | undefined): Vector3 => {
      const face = shape.faces[side.face] ?? [];
      return inset[side.face]?.[face.indexOf(id ?? -1)] ?? v(0, 0, 0);
    };
    const nA = shape.normals[first.face] ?? v(0, 1, 0);
    const nB = shape.normals[second.face] ?? v(0, 1, 0);
    const pA = pointOf(first, p);
    const qA = pointOf(first, q);
    const pB = pointOf(second, p);
    const qB = pointOf(second, q);
    tri([pA, nA, blank], [qA, nA, blank], [qB, nB, blank]);
    tri([pA, nA, blank], [qB, nB, blank], [pB, nB, blank]);
  }

  // Esquinas: un abanico alrededor de cada vértice.
  shape.vertices.forEach((vertex, id) => {
    const around: { p: Vector3; n: Vector3 }[] = [];
    shape.faces.forEach((face, f) => {
      const at = face.indexOf(id);
      const p = inset[f]?.[at];
      if (at >= 0 && p) around.push({ p, n: shape.normals[f] ?? v(0, 1, 0) });
    });
    if (around.length < 3) return;
    const axis = vertex.clone().normalize();
    const centroid = around
      .reduce((acc, x) => acc.add(x.p), v(0, 0, 0))
      .divideScalar(around.length);
    const u = (around[0]?.p ?? centroid).clone().sub(centroid).normalize();
    const w = new Vector3().crossVectors(axis, u);
    around.sort((x, y) => {
      const dx = x.p.clone().sub(centroid);
      const dy = y.p.clone().sub(centroid);
      return Math.atan2(dx.dot(w), dx.dot(u)) - Math.atan2(dy.dot(w), dy.dot(u));
    });
    around.forEach((x, i) => {
      const y = around[(i + 1) % around.length];
      if (!y) return;
      tri([centroid, axis, blank], [x.p, x.n, blank], [y.p, y.n, blank]);
    });
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeBoundingSphere();
  return geometry;
}
