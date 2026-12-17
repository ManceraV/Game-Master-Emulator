/**
 * Combate en 3D (docs/09 §5): miniaturas talladas sobre un tablero de franjas, con etiquetas que
 * dicen lo que la figura no puede (nombre, Aguante, estado). Se carga aparte, como los dados.
 *
 * Solo pinta cuando algo se mueve (`frameloop="demand"`): un gesto, el paso a la disposición
 * nueva, un cambio de tamaño. Quieto, no gasta nada.
 *
 * La escena es imperativa (`CombatWorld`): React solo la crea, le pasa la disposición y los gestos
 * y le pide fotogramas. Las etiquetas son HTML encima del lienzo; la escena las coloca en cada
 * fotograma proyectando la peana de su figura.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  BoxGeometry,
  type BufferGeometry,
  type Camera,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cx } from '../../components/ui.tsx';
import type { CombatStageState, StageFoe, StageHero } from '../../table/tor/combat-state.ts';
import { useTorNames } from '../../tor/ui.tsx';
import { baseGeometry, buildModel, type FigureModel } from './figures.ts';
import type { Gesture, GestureBatch } from './gestures.ts';
import {
  type BandId,
  boardAspect,
  ELEVATION,
  type Placement,
  type StageLayout,
  stageLayout,
} from './layout.ts';

export type BoardPhase = 'idle' | 'animating';

export interface CombatSceneProps {
  state: CombatStageState;
  /** Última tanda de gestos: cada `n` nuevo se juega una vez. */
  batch: GestureBatch | null;
  /** Menos movimiento: sin gestos ni transiciones, cada cambio salta a su sitio. */
  still: boolean;
  /** WebGL por software: sin sombras ni suavizado. */
  software: boolean;
  /** Tema de la app: al cambiar, se releen los colores de las peanas. */
  theme: string;
  onPhase: (phase: BoardPhase) => void;
}

const FOV = 24;
/** Inclinación de una figura tumbada (casi en horizontal, sobre el canto de la peana). */
const TOPPLED = 1.48;
const TWEEN = 0.6;
/** Gestos en espera como mucho: si llegan más (una mesa compartida), se pierden los viejos. */
const MAX_GESTURES = 10;
const HIT = new Color('#ff3a20');
const DREAD = new Color('#8a1030');
const CHILL = new Color('#3d5fa8');
const GHOST_GLOW = new Color('#2a3c48');

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function lerpAngle(a: number, b: number, k: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
}

/** Vetas de madera: blanco con rayas suaves, que tiñe el color de cada pieza (y del tablero). */
function grainTexture(repeatX = 1, repeatY = 1): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 256);
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 16; i += 1) {
      const x0 = random() * 64;
      ctx.strokeStyle = `rgba(60,35,15,${(0.06 + random() * 0.1).toFixed(3)})`;
      ctx.lineWidth = 0.8 + random() * 2;
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 16) {
        const x = x0 + Math.sin(y / 40 + i) * 2.5;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Flecha (o virote) para los ataques a distancia, apuntando hacia +z. */
function arrowGeometry(): BufferGeometry {
  const shaft = new CylinderGeometry(0.012, 0.012, 0.34, 5).toNonIndexed();
  shaft.rotateX(Math.PI / 2);
  const head = new ConeGeometry(0.03, 0.08, 5).toNonIndexed();
  head.rotateX(Math.PI / 2);
  head.translate(0, 0, 0.2);
  const merged = mergeGeometries([shaft, head], false);
  shaft.dispose();
  head.dispose();
  return merged;
}

interface Rest {
  x: number;
  z: number;
  yaw: number;
  tilt: number;
  opacity: number;
  scale: number;
}

function restOf(p: Placement): Rest {
  return {
    x: p.x,
    z: p.z,
    yaw: p.yaw,
    tilt: p.pose === 'down' || p.pose === 'fallen' ? TOPPLED : 0,
    opacity: p.pose === 'gone' ? 0.4 : 1,
    scale: 1,
  };
}

function lerpRest(a: Rest, b: Rest, k: number): Rest {
  return {
    x: lerp(a.x, b.x, k),
    z: lerp(a.z, b.z, k),
    yaw: lerpAngle(a.yaw, b.yaw, k),
    tilt: lerp(a.tilt, b.tilt, k),
    opacity: lerp(a.opacity, b.opacity, k),
    scale: lerp(a.scale, b.scale, k),
  };
}

/** Una miniatura: peana y figura, con su sitio de reposo y lo que le hace el gesto en curso. */
class Figure {
  readonly root = new Group();
  /** Gira sobre el canto de la peana para tumbarla. */
  private readonly tip = new Group();
  private readonly inner = new Group();
  private readonly body: Mesh;
  private readonly base: Mesh;
  private readonly material: MeshStandardMaterial;
  private readonly baseMaterial: MeshStandardMaterial;
  private readonly eyesMaterial: MeshBasicMaterial | null = null;
  readonly radius: number;
  readonly stretch: number;
  private readonly ghostly: boolean;
  placement: Placement;
  rest: Rest;
  from: Rest;
  to: Rest;
  leaving = false;
  // Lo que suma el gesto de este fotograma.
  dx = 0;
  dy = 0;
  dz = 0;
  shake = 0;
  grow = 0;
  readonly flash = new Color(0, 0, 0);

  constructor(
    placement: Placement,
    model: FigureModel,
    baseGeo: BufferGeometry,
    grain: CanvasTexture,
    castShadow: boolean,
  ) {
    this.placement = placement;
    this.rest = restOf(placement);
    this.from = this.rest;
    this.to = this.rest;
    this.radius = model.base;
    this.stretch = model.baseStretch;
    this.ghostly = model.ghostly;
    this.material = new MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      map: grain,
      roughness: model.ghostly ? 0.5 : 0.78,
    });
    this.baseMaterial = new MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
    this.body = new Mesh(model.body, this.material);
    this.base = new Mesh(baseGeo, this.baseMaterial);
    for (const mesh of [this.body, this.base]) {
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    }
    this.inner.add(this.base, this.body);
    if (model.eyes) {
      this.eyesMaterial = new MeshBasicMaterial({ color: '#cdeeff', transparent: true });
      this.inner.add(new Mesh(model.eyes, this.eyesMaterial));
    }
    // El pivote, en el canto izquierdo de la peana: la figura cae sobre él.
    this.tip.position.x = -this.radius;
    this.inner.position.x = this.radius;
    this.tip.add(this.inner);
    this.root.add(this.tip);
  }

  resetFx(): void {
    this.dx = 0;
    this.dy = 0;
    this.dz = 0;
    this.shake = 0;
    this.grow = 0;
    this.flash.setRGB(0, 0, 0);
  }

  apply(sideColor: Color): void {
    const r = this.rest;
    this.root.position.set(r.x + this.dx, this.dy, r.z + this.dz);
    this.root.rotation.y = r.yaw;
    this.root.scale.setScalar(r.scale * (1 + this.grow));
    this.tip.rotation.z = r.tilt;
    this.inner.rotation.z = this.shake;
    this.root.visible = r.opacity > 0.01;

    const faded = r.opacity < 0.999;
    this.material.transparent = faded || this.ghostly;
    this.material.opacity = (this.ghostly ? 0.8 : 1) * r.opacity;
    if (this.ghostly) this.material.emissive.copy(GHOST_GLOW);
    else this.material.emissive.setRGB(0, 0, 0);
    this.material.emissive.add(this.flash);
    this.baseMaterial.color.copy(sideColor);
    this.baseMaterial.transparent = faded;
    this.baseMaterial.opacity = r.opacity;
    if (this.eyesMaterial) this.eyesMaterial.opacity = r.opacity;
    this.body.castShadow = r.opacity > 0.6;
  }

  dispose(): void {
    this.material.dispose();
    this.baseMaterial.dispose();
    this.eyesMaterial?.dispose();
  }
}

/** Lo que el mundo necesita de una etiqueta HTML. */
type LabelId = string;
const bandLabel = (id: BandId): LabelId => `band:${id}`;

interface Running {
  gesture: Gesture;
  t: number;
  duration: number;
}

const durationOf = (g: Gesture): number =>
  g.kind === 'strike' ? (g.ranged ? 0.9 : 0.8) : g.kind === 'fell' ? 0.95 : 0.65;

class CombatWorld {
  readonly root = new Group();
  private readonly figures = new Map<string, Figure>();
  private readonly models = new Map<string, FigureModel>();
  private readonly bases = new Map<string, BufferGeometry>();
  private readonly labels = new Map<LabelId, HTMLElement>();
  private readonly grain = grainTexture();
  private readonly boardGrain = grainTexture(5, 1.5);
  private readonly sun: DirectionalLight;
  private readonly sunTarget = new Object3D();
  private readonly arrow: Mesh;
  private readonly arrowMaterial = new MeshStandardMaterial({ color: '#3b2a1a', roughness: 0.7 });
  private board = new Group();
  private readonly boardOwned: { dispose: () => void }[] = [];
  private boardKey = '';
  private readonly heroColor = new Color('#d9a441');
  private readonly foeColor = new Color('#e08a6b');
  private readonly scratch = new Color();
  private readonly v = new Vector3();

  private layout: StageLayout | null = null;
  /** Disposición que espera a que acaben los gestos. */
  private next: StageLayout | null = null;
  private queue: Gesture[] = [];
  private running: Running | null = null;
  private tween: { t: number } | null = null;
  private played: number;
  private lastPhase: BoardPhase | null = null;

  private camera: PerspectiveCamera | null = null;
  private aspect = 4 / 3;
  private readonly camFrom = { pos: new Vector3(), at: new Vector3() };
  private readonly camTo = { pos: new Vector3(), at: new Vector3() };
  private readonly camAt = new Vector3();

  private readonly software: boolean;

  /** `played`: la tanda que ya había al montar, que no se juega. */
  constructor(software: boolean, played: number) {
    this.software = software;
    this.played = played;
    this.root.add(new HemisphereLight('#fff3e0', '#4a3a2c', 1.5));
    this.sun = new DirectionalLight('#ffe9cc', 2.3);
    this.sun.castShadow = !software;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.target = this.sunTarget;
    this.root.add(this.sun, this.sunTarget, this.board);
    this.arrow = new Mesh(arrowGeometry(), this.arrowMaterial);
    this.arrow.visible = false;
    this.root.add(this.arrow);
  }

  // ── Colores, etiquetas y cámara ────────────────────────────────────────────

  setColors(hero: string, foe: string): void {
    const valid = (c: string) => /^#[0-9a-f]{3,8}$/i.test(c);
    if (valid(hero)) this.heroColor.set(hero);
    if (valid(foe)) this.foeColor.set(foe);
  }

  attachLabel(id: LabelId, el: HTMLElement): void {
    this.labels.set(id, el);
  }

  detachLabel(id: LabelId, el: HTMLElement): void {
    if (this.labels.get(id) === el) this.labels.delete(id);
  }

  /** Coloca cada etiqueta bajo la peana de su figura (o en su franja). */
  placeLabels(camera: Camera, width: number, height: number): void {
    const layout = this.layout;
    for (const [id, el] of this.labels) {
      let centered = false;
      if (id.startsWith('band:')) {
        const band = layout?.bands.find((b) => bandLabel(b.id) === id);
        if (!band || !layout) {
          el.style.visibility = 'hidden';
          continue;
        }
        this.v.set(-layout.width / 2 + layout.margin / 2, 0, band.z);
        centered = true;
      } else {
        const figure = this.figures.get(id);
        if (!figure || figure.leaving) {
          el.style.visibility = 'hidden';
          continue;
        }
        const p = figure.root.position;
        this.v.set(p.x, 0, p.z + figure.radius * figure.stretch * 0.9);
      }
      this.v.project(camera);
      const x = ((this.v.x + 1) / 2) * width;
      const y = ((1 - this.v.y) / 2) * height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${
        centered ? '-50%' : '2px'
      })`;
      el.style.visibility = 'visible';
    }
  }

  /** Cámara y proporción del lienzo: se encuadra el tablero entero. */
  frame(camera: Camera, aspect: number): void {
    if (!(camera instanceof PerspectiveCamera)) return;
    this.camera = camera;
    this.aspect = aspect;
    camera.fov = FOV;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (!this.layout) return;
    this.fit(this.layout, this.camTo);
    this.camFrom.pos.copy(this.camTo.pos);
    this.camFrom.at.copy(this.camTo.at);
    this.placeCamera(1);
  }

  /** Dónde va la cámara para que quepa el tablero (y las figuras del fondo). */
  private fit(layout: StageLayout, out: { pos: Vector3; at: Vector3 }): void {
    const camera = this.camera;
    if (!camera) return;
    const hw = layout.width / 2;
    const d = layout.depth;
    const corners: [number, number, number][] = [
      [-hw, 0, 0],
      [hw, 0, 0],
      [-hw, layout.backHeight, 0.4],
      [hw, layout.backHeight, 0.4],
      [-hw, 0, d],
      [hw, 0, d],
    ];
    const dir = new Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION));
    const at = new Vector3(0, 0, d / 2);
    const right = new Vector3();
    const up = new Vector3();
    let distance = 12;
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
      distance *= Math.max((maxX - minX) / 2 / 0.97, (maxY - minY) / 2 / 0.95);
    }
    out.at.copy(at);
    out.pos.copy(at).addScaledVector(dir, distance);
  }

  private placeCamera(k: number): void {
    const camera = this.camera;
    if (!camera) return;
    camera.position.lerpVectors(this.camFrom.pos, this.camTo.pos, k);
    this.camAt.lerpVectors(this.camFrom.at, this.camTo.at, k);
    camera.lookAt(this.camAt);
    camera.updateMatrixWorld();
  }

  // ── Tablero ────────────────────────────────────────────────────────────────

  private buildBoard(layout: StageLayout): void {
    const key = `${String(layout.width)}|${layout.bands.map((b) => `${b.id}:${String(b.depth)}`).join(',')}`;
    if (key === this.boardKey) return;
    this.boardKey = key;
    for (const thing of this.boardOwned.splice(0)) thing.dispose();
    this.root.remove(this.board);
    this.board = new Group();
    this.root.add(this.board);

    const own = <T extends { dispose: () => void }>(thing: T): T => {
      this.boardOwned.push(thing);
      return thing;
    };
    const add = (geometry: BufferGeometry, material: Material, at: [number, number, number]) => {
      const mesh = new Mesh(own(geometry), material);
      mesh.position.set(...at);
      mesh.receiveShadow = true;
      this.board.add(mesh);
      return mesh;
    };
    const w = layout.width;
    const d = layout.depth;
    const wood = own(
      new MeshStandardMaterial({ map: this.boardGrain, color: '#b98d5f', roughness: 0.82 }),
    );
    const frame = own(new MeshStandardMaterial({ color: '#5a3d26', roughness: 0.7 }));
    add(new BoxGeometry(w + 0.2, 0.16, d + 0.2), wood, [0, -0.08, d / 2]);
    // Marco: un listón alrededor.
    add(new BoxGeometry(w + 0.44, 0.22, 0.12), frame, [0, -0.05, -0.16]);
    add(new BoxGeometry(w + 0.44, 0.22, 0.12), frame, [0, -0.05, d + 0.16]);
    add(new BoxGeometry(0.12, 0.22, d + 0.2), frame, [-w / 2 - 0.16, -0.05, d / 2]);
    add(new BoxGeometry(0.12, 0.22, d + 0.2), frame, [w / 2 + 0.16, -0.05, d / 2]);

    // Franjas grabadas: la de los enemigos, teñida de rojo; la de los que están fuera, oscura.
    const shade = (color: string, opacity: number) =>
      own(new MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false }));
    const flat = (width: number, depth: number) => {
      const plane = new PlaneGeometry(width, depth);
      plane.rotateX(-Math.PI / 2);
      return plane;
    };
    const areaWidth = w - layout.margin - 0.1;
    const areaX = -w / 2 + layout.margin + areaWidth / 2 - 0.05;
    add(flat(layout.margin - 0.12, d - 0.1), shade('#1a0f08', 0.4), [
      -w / 2 + layout.margin / 2,
      0.002,
      d / 2,
    ]);
    layout.bands.forEach((band, i) => {
      const tint =
        band.id === 'enemies'
          ? shade('#7a2418', 0.26)
          : band.id === 'out'
            ? shade('#120a05', 0.24)
            : shade('#2a1a0e', i % 2 === 0 ? 0.08 : 0.15);
      add(flat(areaWidth, band.depth - 0.1), tint, [areaX, 0.002, band.z]);
      // Surco entre franjas.
      if (i > 0) {
        add(flat(w, 0.035), shade('#1a0f08', 0.5), [0, 0.003, band.z - band.depth / 2]);
      }
    });

    // La luz sigue al tablero y su sombra lo cubre entero.
    this.sunTarget.position.set(0, 0, d / 2);
    this.sun.position.set(-w * 0.35, 9, d / 2 + 5);
    const reach = Math.max(w, d) / 2 + 2;
    const cam = this.sun.shadow.camera;
    cam.left = -reach;
    cam.right = reach;
    cam.top = reach;
    cam.bottom = -reach;
    cam.near = 1;
    cam.far = 30;
    cam.updateProjectionMatrix();
  }

  // ── Figuras ────────────────────────────────────────────────────────────────

  private figureFor(p: Placement): Figure {
    const key = `${p.kind}${p.large ? '+' : ''}`;
    let model = this.models.get(key);
    if (!model) {
      model = buildModel(p.kind, p.large);
      this.models.set(key, model);
    }
    const baseKey = `${String(model.base)}|${String(model.baseStretch)}`;
    let base = this.bases.get(baseKey);
    if (!base) {
      base = baseGeometry(model.base, model.baseStretch);
      this.bases.set(baseKey, base);
    }
    const figure = new Figure(p, model, base, this.grain, !this.software);
    this.figures.set(p.id, figure);
    this.root.add(figure.root);
    return figure;
  }

  private removeFigure(id: string, figure: Figure): void {
    this.root.remove(figure.root);
    figure.dispose();
    this.figures.delete(id);
  }

  /** Disposición nueva: si hay gestos pendientes, espera a que acaben. */
  sync(layout: StageLayout, still: boolean): void {
    if (layout === this.layout || layout === this.next) return;
    const busy = this.running !== null || this.queue.length > 0;
    if (busy && !still) {
      this.next = layout;
      return;
    }
    this.apply(layout, still || this.layout === null);
  }

  private apply(layout: StageLayout, instant: boolean): void {
    this.next = null;
    this.layout = layout;
    this.buildBoard(layout);
    const ids = new Set<string>();
    for (const p of layout.figures) {
      ids.add(p.id);
      const to = restOf(p);
      const existing = this.figures.get(p.id);
      const figure = existing ?? this.figureFor(p);
      // Las que llegan aparecen poco a poco en su sitio.
      if (!existing) figure.rest = instant ? to : { ...to, opacity: 0, scale: 0.7 };
      figure.placement = p;
      figure.to = to;
      figure.leaving = false;
    }
    for (const [id, figure] of this.figures) {
      if (ids.has(id)) continue;
      figure.leaving = true;
      figure.to = { ...figure.rest, opacity: 0, scale: 0.7 };
    }
    this.camFrom.pos.copy(this.camera?.position ?? this.camTo.pos);
    this.camFrom.at.copy(this.camAt);
    this.fit(layout, this.camTo);
    if (instant) {
      this.finishTween();
      return;
    }
    for (const figure of this.figures.values()) figure.from = { ...figure.rest };
    this.tween = { t: 0 };
  }

  private finishTween(): void {
    this.tween = null;
    for (const [id, figure] of this.figures) {
      if (figure.leaving) this.removeFigure(id, figure);
      else figure.rest = { ...figure.to };
    }
    this.camFrom.pos.copy(this.camTo.pos);
    this.camFrom.at.copy(this.camTo.at);
    this.placeCamera(1);
  }

  // ── Gestos ─────────────────────────────────────────────────────────────────

  play(batch: GestureBatch | null, still: boolean): void {
    if (!batch || batch.n <= this.played) return;
    this.played = batch.n;
    if (still) return;
    this.queue.push(...batch.gestures);
    if (this.queue.length > MAX_GESTURES) this.queue.splice(0, this.queue.length - MAX_GESTURES);
  }

  private addFlash(figure: Figure, color: Color, amount: number): void {
    if (amount <= 0) return;
    figure.flash.add(this.scratch.copy(color).multiplyScalar(amount));
  }

  /** Lo que el golpe (o el esquive) le hace a quien lo recibe, desde el impacto. */
  private react(target: Figure, hit: boolean, k: number, ux: number, uz: number): void {
    if (k < 0 || k > 1) return;
    if (hit) {
      target.shake += Math.sin(k * Math.PI * 5) * 0.2 * (1 - k);
      this.addFlash(target, HIT, 0.9 * (1 - k));
    } else {
      const side = Math.sin(k * Math.PI) * 0.2;
      target.dx += -uz * side;
      target.dz += ux * side;
    }
  }

  private gesture(run: Running): void {
    const g = run.gesture;
    const t = run.t;
    const actor = this.figures.get(g.actor);
    if (!actor) return;
    switch (g.kind) {
      case 'strike': {
        const target = this.figures.get(g.target);
        if (!target) return;
        const ddx = target.rest.x - actor.rest.x;
        const ddz = target.rest.z - actor.rest.z;
        const dist = Math.hypot(ddx, ddz) || 1;
        const ux = ddx / dist;
        const uz = ddz / dist;
        if (g.ranged) {
          const impact = 0.45;
          const recoil = Math.sin(clamp01(t / 0.25) * Math.PI) * 0.08;
          actor.dx -= ux * recoil;
          actor.dz -= uz * recoil;
          if (t > 0.08 && t < impact) {
            const k = (t - 0.08) / (impact - 0.08);
            const a = actor.root.position;
            const b = target.root.position;
            const arc = Math.sin(k * Math.PI) * (0.2 + dist * 0.06);
            this.arrow.position.set(lerp(a.x, b.x, k), lerp(0.62, 0.5, k) + arc, lerp(a.z, b.z, k));
            const k2 = Math.min(1, k + 0.05);
            const arc2 = Math.sin(k2 * Math.PI) * (0.2 + dist * 0.06);
            this.v.set(lerp(a.x, b.x, k2), lerp(0.62, 0.5, k2) + arc2, lerp(a.z, b.z, k2));
            this.arrow.lookAt(this.v);
            this.arrow.visible = true;
          }
          this.react(target, g.hit, (t - impact) / 0.4, ux, uz);
        } else {
          const impact = 0.22;
          const reach = Math.min(0.5, Math.max(0.15, dist - 0.55));
          const out =
            t < impact
              ? easeOut(t / impact)
              : t < 0.34
                ? 1
                : 1 - easeInOut(clamp01((t - 0.34) / 0.32));
          actor.dx += ux * reach * out;
          actor.dz += uz * reach * out;
          actor.dy += Math.sin(out * Math.PI) * 0.04;
          this.react(target, g.hit, (t - impact) / 0.42, ux, uz);
        }
        return;
      }
      case 'fell': {
        const k = clamp01(t / 0.55);
        actor.grow += Math.sin(k * Math.PI) * 0.16;
        this.addFlash(actor, DREAD, Math.sin(k * Math.PI) * 0.8);
        const k2 = (t - 0.3) / 0.6;
        if (k2 >= 0 && k2 <= 1) {
          for (const id of g.targets) {
            const target = this.figures.get(id);
            if (!target) continue;
            target.shake += Math.sin(k2 * Math.PI * 7) * 0.08 * (1 - k2);
            this.addFlash(target, CHILL, 0.6 * (1 - k2));
          }
        }
        return;
      }
      case 'task': {
        const k = clamp01(t / 0.6);
        actor.dy += Math.sin(k * Math.PI) * 0.24;
        this.addFlash(actor, this.heroColor, Math.sin(k * Math.PI) * 0.35);
        return;
      }
      case 'flee': {
        const k = clamp01(t / 0.62);
        actor.dz += Math.sin(k * Math.PI) * 0.4;
        return;
      }
    }
  }

  // ── Fotograma ──────────────────────────────────────────────────────────────

  /** Avanza la animación; devuelve si queda algo por mover. */
  update(delta: number): boolean {
    const dt = Math.min(delta, 1 / 20);
    for (const figure of this.figures.values()) figure.resetFx();
    this.arrow.visible = false;

    if (!this.running) {
      const g = this.queue.shift();
      if (g) this.running = { gesture: g, t: 0, duration: durationOf(g) };
    }
    if (this.running) {
      // Con muchos gestos en espera (el turno de todos los enemigos), van más deprisa.
      this.running.t += dt * Math.min(2, 1 + this.queue.length * 0.15);
      this.gesture(this.running);
      if (this.running.t >= this.running.duration) this.running = null;
    }
    if (!this.running && this.queue.length === 0 && this.next) this.apply(this.next, false);

    if (this.tween) {
      this.tween.t += dt;
      const k = easeInOut(clamp01(this.tween.t / TWEEN));
      for (const figure of this.figures.values()) figure.rest = lerpRest(figure.from, figure.to, k);
      this.placeCamera(k);
      if (this.tween.t >= TWEEN) this.finishTween();
    }

    for (const figure of this.figures.values()) {
      figure.apply(figure.placement.side === 'hero' ? this.heroColor : this.foeColor);
    }
    return (
      this.running !== null || this.queue.length > 0 || this.tween !== null || this.next !== null
    );
  }

  /** La fase, solo cuando cambia (para no avisar a React en cada fotograma). */
  phase(busy: boolean): BoardPhase | null {
    const phase: BoardPhase = busy ? 'animating' : 'idle';
    if (phase === this.lastPhase) return null;
    this.lastPhase = phase;
    return phase;
  }

  dispose(): void {
    for (const [id, figure] of this.figures) this.removeFigure(id, figure);
    for (const model of this.models.values()) {
      model.body.dispose();
      model.eyes?.dispose();
    }
    this.models.clear();
    for (const base of this.bases.values()) base.dispose();
    this.bases.clear();
    for (const thing of this.boardOwned.splice(0)) thing.dispose();
    this.boardKey = '';
    this.grain.dispose();
    this.boardGrain.dispose();
    this.arrow.geometry.dispose();
    this.arrowMaterial.dispose();
  }
}

// ── React ───────────────────────────────────────────────────────────────────

function World({
  world,
  layout,
  batch,
  still,
  theme,
  onPhase,
}: {
  world: CombatWorld;
  layout: StageLayout;
  batch: GestureBatch | null;
  still: boolean;
  theme: string;
  onPhase: (phase: BoardPhase) => void;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  useLayoutEffect(() => {
    world.frame(camera, size.width / Math.max(1, size.height));
    invalidate();
  }, [world, camera, size, invalidate]);
  useEffect(() => {
    // Primero los gestos (con las figuras donde estaban) y después la disposición nueva.
    world.play(batch, still);
    world.sync(layout, still);
    invalidate();
  }, [world, batch, layout, still, invalidate]);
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

/** El Aguante, como una raya fina en el borde de abajo de la etiqueta. */
function Bar({ value, max, tone }: { value: number; max: number; tone: 'yes' | 'no' }) {
  const percent = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <span className="block h-[3px] bg-line/60">
      <span
        className={cx('block h-full', tone === 'yes' ? 'bg-yes' : 'bg-no')}
        style={{ width: `${String(percent)}%` }}
      />
    </span>
  );
}

/** Etiqueta bajo una miniatura: estrecha, para que quepan tres por fila en el móvil. */
function Label({
  name,
  faded,
  side,
  bar,
  children,
}: {
  name: string;
  faded: boolean;
  side: 'hero' | 'foe';
  bar: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <span
        className={cx(
          'block overflow-hidden rounded-[5px] border bg-surface/90 text-[0.65rem] leading-tight shadow-sm',
          side === 'hero' ? 'border-accent/70' : 'border-no/70',
          faded && 'opacity-70',
        )}
      >
        <span className="block px-1 pt-px pb-0.5">
          <span className="block truncate font-semibold">{name}</span>
          {children}
        </span>
        {bar}
      </span>
    </>
  );
}

function HeroLabel({ hero }: { hero: StageHero }) {
  const { t } = useTranslation();
  const fighting = hero.state === 'fighting';
  const note = fighting
    ? hero.wounded
      ? t('tor.conditions.wounded')
      : null
    : t(`tor.combat.hero.states.${hero.state}`);
  return (
    <Label
      name={hero.name}
      side="hero"
      faded={hero.state === 'left'}
      bar={<Bar value={hero.endurance} max={hero.maxEndurance} tone="yes" />}
    >
      <span className="block font-mono whitespace-nowrap">
        {hero.endurance}/{hero.maxEndurance}
      </span>
      {note ? <span className="block truncate text-no">{note}</span> : null}
    </Label>
  );
}

function FoeLabel({ foe }: { foe: StageFoe }) {
  const { t } = useTranslation();
  const active = foe.status === 'active';
  return (
    <Label
      name={foe.name}
      side="foe"
      faded={!active}
      bar={active ? <Bar value={foe.endurance} max={foe.maxEndurance} tone="no" /> : null}
    >
      {active ? (
        <span className="flex items-center gap-1 font-mono whitespace-nowrap">
          {foe.endurance}/{foe.maxEndurance}
          <span className="text-event">◆{foe.pool}</span>
          {foe.ranged && foe.engagedWith === null ? <span>🏹</span> : null}
        </span>
      ) : (
        <span className="block truncate text-no">{t(`tor.combat.foes.status.${foe.status}`)}</span>
      )}
    </Label>
  );
}

export default function CombatScene({
  state,
  batch,
  still,
  software,
  theme,
  onPhase,
}: CombatSceneProps) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const layout = useMemo(() => stageLayout(state), [state]);
  const [world] = useState(() => new CombatWorld(software, batch?.n ?? 0));
  useEffect(
    () => () => {
      world.dispose();
    },
    [world],
  );

  // Las peanas, del color del bando: el acento de la app para los héroes, el rojo para ellos.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const css = getComputedStyle(el);
    world.setColors(
      css.getPropertyValue('--gme-accent').trim(),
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

  const bandName = (id: BandId): string =>
    id === 'enemies'
      ? t('tor.combat.stage.enemies')
      : id === 'out'
        ? t('tor.combat.stage.out')
        : name('stances', id);
  const heroes = new Map(state.heroes.map((h) => [h.id, h]));
  const foes = new Map(state.foes.map((f) => [f.id, f]));
  const conditions = (['darkness', 'sunlight', 'fire', 'cramped'] as const).filter((c) => state[c]);
  const icons = { darkness: '🌑', sunlight: '☀', fire: '🔥', cramped: '🧱' } as const;

  const labels: ReactNode[] = layout.figures.map((p) => {
    const hero = heroes.get(p.id);
    const foe = foes.get(p.id);
    return (
      <div
        key={p.id}
        ref={attach(p.id)}
        className="invisible absolute top-0 left-0 w-max max-w-[4.6rem] min-w-[3rem]"
      >
        {hero ? <HeroLabel hero={hero} /> : foe ? <FoeLabel foe={foe} /> : null}
      </div>
    );
  });

  return (
    <div className="gme-card m-0 overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2">
        <span className="font-display text-base font-semibold">{t('tor.combat.stage.label')}</span>
        <span className="text-xs text-muted">{t('tor.combat.round', { round: state.round })}</span>
        {conditions.map((c) => (
          <span key={c} className="rounded-full border border-line px-2 py-0.5 text-xs">
            {icons[c]} {t(`tor.combat.stage.${c}`)}
          </span>
        ))}
      </div>
      <div
        ref={box}
        className="relative w-full"
        style={{ aspectRatio: boardAspect(layout).toFixed(3) }}
      >
        <Canvas
          frameloop="demand"
          dpr={software ? 1 : Math.min(window.devicePixelRatio || 1, 2)}
          shadows={!software}
          gl={{ antialias: !software, alpha: true, powerPreference: 'low-power' }}
          camera={{ fov: FOV, near: 0.5, far: 200, position: [0, 9, 9] }}
          aria-hidden="true"
        >
          <World
            world={world}
            layout={layout}
            batch={batch}
            still={still}
            theme={theme}
            onPhase={onPhase}
          />
        </Canvas>
        <div
          data-testid="combat-labels"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {layout.bands.map((band) => (
            <div
              key={band.id}
              ref={attach(bandLabel(band.id))}
              className="invisible absolute top-0 left-0 max-w-[5.2rem] text-center text-[0.6rem] leading-tight font-semibold tracking-wide break-words text-white/85 uppercase drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]"
            >
              {bandName(band.id)}
            </div>
          ))}
          {labels}
        </div>
      </div>
    </div>
  );
}
