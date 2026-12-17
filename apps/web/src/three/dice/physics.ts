/**
 * Física de la tirada (docs/09 §Dados): se simula entera antes de pintarla, se ve en qué cara
 * cae cada dado y se gira su dibujo con una simetría para que quede arriba la cara del servidor.
 * El azar de aquí es solo visual: el resultado ya está en el registro firmado.
 */
import {
  Body,
  ContactMaterial,
  ConvexPolyhedron,
  Material,
  Plane,
  Quaternion as CQuaternion,
  SAPBroadphase,
  Vec3,
  World,
} from 'cannon-es';
import { Quaternion } from 'three';
import type { DiceSurface } from '../../sound/cues.ts';
import { type DieShape, symmetryBetween, upReadout } from './shapes.ts';

export interface Tray {
  /** Medio ancho (x) y medio fondo (z) del interior de la bandeja. */
  halfX: number;
  halfZ: number;
}

/** Bandeja base; con muchos dados crece (y la cámara se aleja) para que no se amontonen. */
export const TRAY: Tray = { halfX: 4.4, halfZ: 2.7 };

export function trayFor(count: number): Tray {
  const f = Math.max(1, Math.sqrt(count / 5));
  return { halfX: TRAY.halfX * f, halfZ: TRAY.halfZ * f };
}

/** Fotogramas por segundo de la reproducción (se simula a 120 Hz y se graba uno de cada dos). */
export const FPS = 60;
const STEP = 1 / 120;
const MAX_SECONDS = 5;
/** Una cara se considera plana si su normal se aparta de la vertical menos de ~10°. */
const FLAT = 0.985;
/** Desde aquí el fieltro frena cada vez más: los dados casi redondos (d12) no ruedan sin fin. */
const BRAKE_AFTER = 1.8;

/** Un golpe que se oye: cuándo (segundos), contra qué y cómo de fuerte (0 a 1). */
export interface DiceHit {
  at: number;
  surface: DiceSurface;
  force: number;
}

/** Cambio de velocidad en un paso que ya es un golpe, y el que suena a todo volumen. */
const SOFTEST_HIT = 0.7;
const HARDEST_HIT = 14;
/** Dos golpes iguales más juntos que esto se oyen como uno. */
const SAME_HIT = 0.03;
const MAX_HITS = 60;
/** Más lejos que esto, dos dados no se tocan. */
const NEAR = 2.3;

export interface ThrowResult {
  /** Por fotograma: x, y, z, qx, qy, qz, qw de cada dado. */
  frames: Float32Array[];
  /** Los golpes de los dados, en orden. */
  hits: DiceHit[];
  /** Lectura que quedó arriba en la simulación. */
  landed: number[];
  /** Rotación que se aplica al dibujo para que quede arriba la lectura pedida. */
  corrections: Quaternion[];
  /** Si algún dado quedó apoyado de canto tras todos los intentos. */
  cocked: boolean;
  attempts: number;
  tray: Tray;
}

const cache = new WeakMap<DieShape, ConvexPolyhedron>();

function hullOf(shape: DieShape): ConvexPolyhedron {
  const cached = cache.get(shape);
  if (cached) return cached;
  const hull = new ConvexPolyhedron({
    vertices: shape.vertices.map((p) => new Vec3(p.x, p.y, p.z)),
    faces: shape.faces.map((f) => [...f]),
  });
  cache.set(shape, hull);
  return hull;
}

/** Orientación uniforme al azar (Shoemake). */
function randomQuaternion(random: () => number): CQuaternion {
  const u1 = random();
  const u2 = random() * 2 * Math.PI;
  const u3 = random() * 2 * Math.PI;
  const a = Math.sqrt(1 - u1);
  const b = Math.sqrt(u1);
  return new CQuaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3));
}

function buildWorld(tray: Tray): { world: World; dice: Material } {
  const world = new World({ gravity: new Vec3(0, -42, 0), allowSleep: true });
  world.broadphase = new SAPBroadphase(world);
  const solver = world.solver as unknown as { iterations: number };
  solver.iterations = 14;
  const dice = new Material('dice');
  const felt = new Material('felt');
  const wood = new Material('wood');
  world.addContactMaterial(new ContactMaterial(dice, felt, { friction: 0.32, restitution: 0.28 }));
  world.addContactMaterial(new ContactMaterial(dice, wood, { friction: 0.12, restitution: 0.55 }));
  world.addContactMaterial(new ContactMaterial(dice, dice, { friction: 0.18, restitution: 0.35 }));
  const plane = (material: Material, position: Vec3, axis: Vec3, angle: number): void => {
    const body = new Body({ mass: 0, material, shape: new Plane() });
    body.position.copy(position);
    body.quaternion.setFromAxisAngle(axis, angle);
    world.addBody(body);
  };
  // Suelo de fieltro (la normal del plano es +z: se gira hacia +y).
  plane(felt, new Vec3(0, 0, 0), new Vec3(1, 0, 0), -Math.PI / 2);
  // Paredes de madera mirando hacia dentro y un techo invisible.
  plane(wood, new Vec3(-tray.halfX, 0, 0), new Vec3(0, 1, 0), Math.PI / 2);
  plane(wood, new Vec3(tray.halfX, 0, 0), new Vec3(0, 1, 0), -Math.PI / 2);
  plane(wood, new Vec3(0, 0, -tray.halfZ), new Vec3(0, 1, 0), 0);
  plane(wood, new Vec3(0, 0, tray.halfZ), new Vec3(0, 1, 0), Math.PI);
  plane(wood, new Vec3(0, 9, 0), new Vec3(1, 0, 0), Math.PI / 2);
  return { world, dice };
}

function simulate(
  shapes: readonly DieShape[],
  random: () => number,
  tray: Tray,
): { frames: Float32Array[]; hits: DiceHit[]; finals: CQuaternion[] } {
  const { world, dice } = buildWorld(tray);
  const spacing = Math.min(1.45, (tray.halfZ - 1) * 0.85);
  const bodies = shapes.map((shape, i) => {
    const body = new Body({
      mass: 1,
      material: dice,
      shape: hullOf(shape),
      linearDamping: 0.06,
      angularDamping: 0.1,
      sleepSpeedLimit: 0.18,
      sleepTimeLimit: 0.25,
    });
    // Salen en grupo desde la izquierda, en columnas de tres, y vuelan hacia la derecha.
    const col = Math.floor(i / 3);
    const row = i % 3;
    body.position.set(
      -tray.halfX + 1 + col * 1.1 + random() * 0.3,
      2.2 + random() * 1.2,
      (row - 1) * spacing + (random() - 0.5) * 0.4,
    );
    body.quaternion.copy(randomQuaternion(random));
    body.velocity.set(7 + random() * 4, random() * 2 - 0.5, (random() - 0.5) * 4);
    body.angularVelocity.set((random() - 0.5) * 32, (random() - 0.5) * 32, (random() - 0.5) * 32);
    world.addBody(body);
    return body;
  });

  const frames: Float32Array[] = [];
  const record = (): void => {
    const frame = new Float32Array(bodies.length * 7);
    bodies.forEach((b, i) => {
      frame.set(
        [
          b.position.x,
          b.position.y,
          b.position.z,
          b.quaternion.x,
          b.quaternion.y,
          b.quaternion.z,
          b.quaternion.w,
        ],
        i * 7,
      );
    });
    frames.push(frame);
  };
  record();
  const hits: DiceHit[] = [];
  const before = bodies.map(() => new Vec3());
  /** Un cambio brusco de velocidad es un golpe; su dirección dice contra qué. */
  const listen = (at: number): void => {
    bodies.forEach((b, i) => {
      const was = before[i];
      if (!was) return;
      const dx = b.velocity.x - was.x;
      const dy = b.velocity.y - was.y - world.gravity.y * STEP;
      const dz = b.velocity.z - was.z;
      const change = Math.hypot(dx, dy, dz);
      if (change < SOFTEST_HIT || hits.length >= MAX_HITS) return;
      const atEdge =
        Math.abs(b.position.x) > tray.halfX - 1.15 || Math.abs(b.position.z) > tray.halfZ - 1.15;
      const touching = bodies.some((o) => o !== b && o.position.distanceTo(b.position) < NEAR);
      const surface: DiceSurface =
        dy > change * 0.6 ? 'felt' : atEdge ? 'wood' : touching ? 'dice' : 'felt';
      const force = Math.min(1, change / HARDEST_HIT);
      const same = hits.findLast((h) => h.surface === surface && at - h.at < SAME_HIT);
      if (same) same.force = Math.max(same.force, force);
      else hits.push({ at, surface, force });
    });
  };
  const maxSteps = Math.round(MAX_SECONDS / STEP);
  let restingSteps = 0;
  for (let step = 1; step <= maxSteps; step += 1) {
    bodies.forEach((b, i) => before[i]?.copy(b.velocity));
    world.step(STEP);
    listen(step * STEP);
    if (step * STEP > BRAKE_AFTER) {
      for (const b of bodies) {
        b.angularDamping = Math.min(0.95, b.angularDamping + 0.006);
        b.linearDamping = Math.min(0.6, b.linearDamping + 0.003);
      }
    }
    if (step % 2 === 0) record();
    // Parado: dormido para cannon-es o casi inmóvil (un dado que tiembla contra otro no duerme).
    const resting = bodies.every(
      (b) =>
        b.sleepState === Body.SLEEPING ||
        (b.velocity.length() < 0.08 && b.angularVelocity.length() < 0.15),
    );
    restingSteps = resting ? restingSteps + 1 : 0;
    // Unos fotogramas quietos al final para que la vista se asiente.
    if (restingSteps > 12) break;
  }
  return { frames, hits, finals: bodies.map((b) => b.quaternion.clone()) };
}

const toThree = (q: CQuaternion): Quaternion => new Quaternion(q.x, q.y, q.z, q.w);

/**
 * Simula una tirada que acaba con `targets[i]` (índice de lectura) arriba en cada dado.
 * Si un dado queda de canto se repite con otro lanzamiento; tras `maxAttempts` se acepta.
 */
export function throwDice(
  shapes: readonly DieShape[],
  targets: readonly number[],
  random: () => number = Math.random,
  maxAttempts = 4,
): ThrowResult {
  const tray = trayFor(shapes.length);
  let best: (ReturnType<typeof simulate> & { landed: number[]; cocked: boolean }) | null = null;
  let attempts = 0;
  while (attempts < maxAttempts) {
    attempts += 1;
    const run = simulate(shapes, random, tray);
    const reads = run.finals.map((q, i) => {
      const shape = shapes[i];
      return shape ? upReadout(shape, toThree(q)) : { index: 0, alignment: 1 };
    });
    const cocked = reads.some((r) => r.alignment < FLAT);
    best = { ...run, landed: reads.map((r) => r.index), cocked };
    if (!cocked) break;
  }
  if (!best) throw new Error('Sin simulación.');
  const corrections = shapes.map((shape, i) =>
    symmetryBetween(shape, targets[i] ?? 0, best.landed[i] ?? 0),
  );
  return {
    frames: best.frames,
    hits: best.hits,
    landed: best.landed,
    corrections,
    cocked: best.cocked,
    attempts,
    tray,
  };
}
