/**
 * Ambiente de mesa en 3D (docs/09 §4): una vela sobre una mesa de tablones, entre niebla y motas
 * de polvo. Se carga aparte (import dinámico), como los dados.
 *
 * Gasta poco: se pinta a 24 fotogramas por segundo (12 sin tarjeta gráfica), a baja resolución,
 * y se para con la pestaña oculta. La imagen pasa al final por la gama de dos colores del tema
 * (`gradeShader` y `palette.ts`), que protege el contraste del texto de encima.
 *
 * La escena es imperativa (`TableWorld`): React solo la crea, la coloca y le pide fotogramas.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  type Camera,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PulseKind } from './cues.ts';
import { type Accent, type AmbienceTheme, bandFor, candleLight, type Mood } from './palette.ts';
import { flameShader, fogShader, gradeShader, haloShader, motesShader } from './shaders.ts';
import { notesTexture, planksTexture } from './textures.ts';

export interface AmbienceSceneProps {
  accent: Accent;
  theme: AmbienceTheme;
  /** Tensión de 0 (calma) a 1: Caos de Mythic o Conciencia del Ojo. */
  level: number;
  /** Último pulso: cada `n` nuevo lo dispara una vez. */
  pulse: { kind: PulseKind; n: number } | null;
  /** Pestaña oculta: no se pinta nada. */
  paused: boolean;
  /** Menos movimiento: una imagen quieta que solo cambia con el nivel o el tema. */
  still: boolean;
  /** WebGL por software: menos resolución, sin sombras y la mitad de fotogramas. */
  software: boolean;
  /** Primer fotograma pintado: la capa puede aparecer. */
  onReady: () => void;
}

const FPS = 24;
const SOFTWARE_FPS = 12;
const FOV = 40;
/** Cuánto tardan en apagarse los pulsos (segundos hasta ~37 %). */
const DECAY: Readonly<Record<PulseKind, number>> = { gust: 0.7, ember: 1.1, glow: 0.9 };
/** Instante fijo de la imagen quieta: la llama erguida y la niebla repartida. */
const STILL_TIME = 7;
/** Altura de la llama sobre la mesa (la vela mide 1,3 sobre su platillo). */
const FLAME_Y = 1.72;
const LIGHT_POWER = 7;
/** Caída de la luz: menos que la física (2) para que alumbre más mesa. */
const LIGHT_DECAY = 1.3;

// ── Encuadre ─────────────────────────────────────────────────────────────────

function cameraPosition(portrait: boolean): [number, number, number] {
  return portrait ? [0, 16, 7.5] : [0, 12.5, 8.5];
}

/**
 * Dónde va la vela: arriba a la derecha en horizontal; en vertical, algo más al centro, entre la
 * cabecera y la barra de preguntas. Se calcula con una cámara de prueba igual a la de la escena.
 */
function candleSpot(width: number, height: number): Vector3 {
  const portrait = width < height;
  const probe = new PerspectiveCamera(FOV, width / Math.max(1, height), 0.5, 200);
  probe.position.set(...cameraPosition(portrait));
  probe.lookAt(0, 0, 0);
  probe.updateMatrixWorld();
  const ray = new Raycaster();
  ray.setFromCamera(portrait ? new Vector2(0.38, 0.35) : new Vector2(0.64, 0.26), probe);
  const hit = new Vector3(4, 0, -2);
  ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), hit);
  return hit;
}

// ── Escena ──────────────────────────────────────────────────────────────────

const setU = (material: ShaderMaterial, name: string, value: number): void => {
  const uniform = material.uniforms[name];
  if (uniform) uniform.value = value;
};
const setV = (material: ShaderMaterial, name: string, x: number, y: number, z: number): void => {
  (material.uniforms[name]?.value as Vector3 | undefined)?.set(x, y, z);
};

interface FrameInput {
  dt: number;
  level: number;
  theme: AmbienceTheme;
  accent: Accent;
  still: boolean;
  aspect: number;
  pixelRatio: number;
}

class TableWorld {
  readonly scene = new Scene();
  private readonly owned: { dispose: () => void }[] = [];
  private readonly light: PointLight;
  private readonly ambient: AmbientLight;
  private readonly spot = new Group();
  private readonly flame: Mesh;
  private readonly flameMaterial: ShaderMaterial;
  private readonly halo: Mesh;
  private readonly haloMaterial: ShaderMaterial;
  private readonly fogs: ShaderMaterial[] = [];
  private readonly motes: ShaderMaterial;
  private readonly target: WebGLRenderTarget;
  private readonly grade: ShaderMaterial;
  private readonly gradeScene = new Scene();
  private readonly gradeCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mood: Mood = { level: 0, gust: 0, ember: 0, glow: 0 };
  private readonly lightPos = new Vector3();
  private time = 0;
  private fogTime = 0;
  private motesTime = 0;
  private jitter = 0;
  private lastPulse = 0;
  private started = false;
  private drawn = false;

  constructor(software: boolean) {
    const cast = !software;
    const own = <T extends { dispose: () => void }>(thing: T): T => {
      this.owned.push(thing);
      return thing;
    };
    const standard = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
      own(new MeshStandardMaterial(params));
    const textured = (map: Texture, roughness: number): Material => {
      own(map);
      return standard({ map, roughness });
    };
    const mesh = (
      geometry: BufferGeometry,
      material: Material | Material[],
      at: [number, number, number],
      options: { castShadow?: boolean; rotation?: [number, number, number] } = {},
    ): Mesh => {
      const m = new Mesh(own(geometry), material);
      m.position.set(...at);
      if (options.rotation) m.rotation.set(...options.rotation);
      m.castShadow = options.castShadow ?? false;
      m.receiveShadow = true;
      return m;
    };

    // Mesa de tablones, enorme: nunca se le ven los bordes.
    const planks = planksTexture();
    planks.repeat.set(5, 5);
    this.scene.add(
      mesh(new PlaneGeometry(90, 90), textured(planks, 0.72), [0, 0, 0], {
        rotation: [-Math.PI / 2, 0, 0],
      }),
    );

    // Luz de la habitación (fría) y la vela, que hace las sombras.
    this.ambient = new AmbientLight('#3a4a66', 0.25);
    this.light = new PointLight('#ffae5c', LIGHT_POWER, 0, LIGHT_DECAY);
    this.light.castShadow = cast;
    this.light.shadow.mapSize.set(512, 512);
    this.light.shadow.bias = -0.003;
    this.light.shadow.radius = 3;
    this.light.shadow.camera.near = 0.1;
    this.light.shadow.camera.far = 30;
    this.scene.add(this.ambient, this.light, this.spot);

    // Vela en su platillo de latón.
    const brass = standard({ color: '#9a7440', roughness: 0.32, metalness: 0.6 });
    const wax = standard({
      color: '#9c917a',
      roughness: 0.55,
      emissive: '#ff9a40',
      emissiveIntensity: 0.04,
    });
    const wick = standard({ color: '#1a120c', roughness: 1 });
    this.spot.add(
      mesh(new CylinderGeometry(0.66, 0.7, 0.06, 32), brass, [0, 0.03, 0]),
      mesh(new CylinderGeometry(0.32, 0.36, 0.18, 24), brass, [0, 0.14, 0]),
      mesh(new CylinderGeometry(0.24, 0.25, 1.3, 24), wax, [0, 0.85, 0]),
      mesh(new CylinderGeometry(0.016, 0.016, 0.14, 6), wick, [0, 1.55, 0]),
    );
    this.flameMaterial = own(
      new ShaderMaterial({
        ...flameShader,
        uniforms: { uSway: { value: 0 }, uPower: { value: 1.5 }, uHeight: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.flame = new Mesh(own(new PlaneGeometry(0.5, 1.1)), this.flameMaterial);
    this.flame.position.set(0, FLAME_Y, 0);
    this.flame.renderOrder = 3;
    this.haloMaterial = own(
      new ShaderMaterial({
        ...haloShader,
        uniforms: { uColor: { value: new Vector3() } },
        transparent: true,
        depthWrite: false,
        // Brillo de la llama: se ve también por delante de lo que tenga cerca.
        depthTest: false,
        blending: AdditiveBlending,
      }),
    );
    this.halo = new Mesh(own(new PlaneGeometry(5, 5)), this.haloMaterial);
    this.halo.position.set(0, FLAME_Y, 0);
    this.halo.renderOrder = 4;
    this.spot.add(this.flame, this.halo);

    // Objetos de la mesa: dos libros, una hoja de notas, dos dados de hueso y un tintero.
    const leather = standard({ color: '#4a2818', roughness: 0.7 });
    const cloth = standard({ color: '#283624', roughness: 0.75 });
    const pages = standard({ color: '#cfc3a6', roughness: 0.9 });
    const bone = standard({ color: '#e6dcc4', roughness: 0.35 });
    const glass = standard({ color: '#0e1216', roughness: 0.18, metalness: 0.2 });
    // Caras de la caja: +x, −x (lomo), +y, −y, +z, −z.
    const books = new Group();
    books.position.set(-2.9, 0, 1.3);
    books.rotation.y = 0.38;
    books.add(
      mesh(
        new BoxGeometry(3.2, 0.44, 2.3),
        [pages, leather, leather, leather, pages, pages],
        [0, 0.22, 0],
        {
          castShadow: cast,
        },
      ),
      mesh(
        new BoxGeometry(2.8, 0.36, 2.05),
        [pages, cloth, cloth, cloth, pages, pages],
        [0.1, 0.62, -0.05],
        {
          castShadow: cast,
          rotation: [0, -0.14, 0],
        },
      ),
    );
    const die = new RoundedBoxGeometry(0.44, 0.44, 0.44, 3, 0.07);
    this.spot.add(
      books,
      mesh(new PlaneGeometry(2.7, 3.4), textured(notesTexture(), 0.95), [-5.6, 0.012, 3.6], {
        rotation: [-Math.PI / 2, 0, 0.5],
      }),
      mesh(die, bone, [1.7, 0.22, 2.1], { castShadow: cast, rotation: [0, 0.6, 0] }),
      mesh(die, bone, [2.45, 0.22, 1.45], { castShadow: cast, rotation: [0, 1.2, 0] }),
      mesh(new CylinderGeometry(0.36, 0.42, 0.54, 20), glass, [2.1, 0.27, -1.7], {
        castShadow: cast,
      }),
      mesh(new CylinderGeometry(0.17, 0.17, 0.12, 16), brass, [2.1, 0.6, -1.7], {
        castShadow: cast,
      }),
    );

    // Niebla en tres capas que derivan a distinto ritmo.
    for (const [y, ox, oz] of [
      [0.3, 0, 0],
      [0.9, 5.3, 2.1],
      [1.6, -3.7, 7.9],
    ] as const) {
      const fog = own(
        new ShaderMaterial({
          ...fogShader,
          uniforms: {
            uTime: { value: 0 },
            uDensity: { value: 0.3 },
            uPower: { value: 0.5 },
            uOffset: { value: new Vector2(ox, oz) },
            uLightPos: { value: new Vector3() },
            uLightColor: { value: new Vector3(1, 0.6, 0.3) },
            uAmbient: { value: new Vector3() },
          },
          transparent: true,
          depthWrite: false,
        }),
      );
      this.fogs.push(fog);
      const layer = new Mesh(own(new PlaneGeometry(60, 60)), fog);
      layer.position.set(-2, y, 2);
      layer.rotation.x = -Math.PI / 2;
      layer.renderOrder = 1;
      this.spot.add(layer);
    }

    // Motas de polvo alrededor de la vela.
    const count = software ? 60 : 160;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 16;
      positions[i * 3 + 1] = Math.random() * 4.6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
      seeds[i] = Math.random();
    }
    const motes = own(new BufferGeometry());
    motes.setAttribute('position', new BufferAttribute(positions, 3));
    motes.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    this.motes = own(
      new ShaderMaterial({
        ...motesShader,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 40 },
          uLightPos: { value: new Vector3() },
          uLightColor: { value: new Vector3(1, 0.6, 0.3) },
          uPower: { value: 0.12 },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    const dust = new Points(motes, this.motes);
    dust.frustumCulled = false;
    dust.renderOrder = 2;
    this.spot.add(dust);

    // Paso final: la escena se pinta en `target` y de ahí, con la gama del tema, al lienzo.
    this.target = own(
      new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace, depthBuffer: true }),
    );
    this.grade = own(
      new ShaderMaterial({
        ...gradeShader,
        uniforms: {
          tScene: { value: this.target.texture },
          uLow: { value: new Vector3() },
          uHigh: { value: new Vector3() },
          uExposure: { value: 70 },
          uLift: { value: 0 },
          uVignette: { value: 0.4 },
          uAspect: { value: 1 },
          uSeed: { value: 0 },
          uTexel: { value: new Vector2(1, 1) },
        },
        depthTest: false,
        depthWrite: false,
      }),
    );
    const quad = new Mesh(own(new PlaneGeometry(2, 2)), this.grade);
    quad.frustumCulled = false;
    this.gradeScene.add(quad);
  }

  place(candle: Vector3): void {
    this.spot.position.copy(candle);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.target.setSize(w, h);
    (this.grade.uniforms['uTexel']?.value as Vector2 | undefined)?.set(1 / w, 1 / h);
  }

  /** Un pulso nuevo (otro `n`) enciende su efecto; con la imagen quieta no hay pulsos. */
  pulse(pulse: { kind: PulseKind; n: number } | null, still: boolean): void {
    if (!pulse || pulse.n === this.lastPulse) return;
    this.lastPulse = pulse.n;
    if (!still) this.mood[pulse.kind] = 1;
  }

  /** Pinta un fotograma. Devuelve `true` la primera vez. */
  render(gl: WebGLRenderer, camera: Camera, input: FrameInput): boolean {
    const { still, theme, accent } = input;
    const dt = still ? 0 : Math.min(input.dt, 0.1);
    const m = this.mood;
    this.time += dt;
    const t = still ? STILL_TIME : this.time;

    // El nivel se acerca despacio al de la partida; al abrir la Mesa ya está en su sitio.
    if (still || !this.started) m.level = input.level;
    else m.level += (input.level - m.level) * (1 - Math.exp(-dt / 2.5));
    this.started = true;
    for (const kind of ['gust', 'ember', 'glow'] as const) {
      m[kind] = still ? 0 : m[kind] * Math.exp(-dt / DECAY[kind]);
    }

    // Llama: parpadeo suave en calma y nervioso con tensión; la ráfaga la dobla y la apaga a medias.
    this.jitter = this.jitter * 0.85 + (still ? 0 : (Math.random() - 0.5) * 0.45 * (0.3 + m.level));
    const wave =
      0.5 * Math.sin(t * 7.3) + 0.3 * Math.sin(t * 12.9 + 1.3) + 0.2 * Math.sin(t * 21.7 + 0.4);
    let power = 1 + (0.04 + 0.22 * m.level) * (wave * 0.6 + this.jitter);
    power *= 1 - 0.5 * m.gust * (0.6 + 0.4 * Math.sin(t * 37));
    power *= (1 + 0.5 * m.ember + 0.6 * m.glow) * (1 - 0.25 * m.level);
    const sway = 0.035 * Math.sin(t * 2.3) * (0.3 + m.level) + m.gust * 0.4 * Math.sin(t * 11);
    const height =
      (1 + 0.08 * Math.sin(t * 9.1) * (0.5 + m.level)) * (1 + 0.3 * m.glow) * (1 - 0.3 * m.gust);
    const [r, g, b] = candleLight(accent, m);

    const spot = this.spot.position;
    this.lightPos.set(spot.x + sway * 0.25, FLAME_Y + 0.12, spot.z);
    this.light.position.copy(this.lightPos);
    this.light.color.setRGB(r, g, b);
    this.light.intensity = LIGHT_POWER * power;
    this.ambient.intensity = 2.6 + 1.6 * m.level;

    this.flame.quaternion.copy(camera.quaternion);
    this.flame.scale.set(1, height, 1);
    this.halo.quaternion.copy(camera.quaternion);
    setU(this.flameMaterial, 'uSway', sway);
    setU(this.flameMaterial, 'uHeight', height);
    setU(this.flameMaterial, 'uPower', 1.5 * Math.min(1.4, power));
    const k = 0.022 * power;
    setV(this.haloMaterial, 'uColor', r * k, g * k, b * k);

    // Niebla y motas: más densas y rápidas con tensión; la ráfaga las revuelve.
    this.fogTime += dt * (1 + 2 * m.level) * (1 + 6 * m.gust);
    this.motesTime += dt * (1 + 1.5 * m.level + 5 * m.gust);
    const ambient = 0.004 + 0.006 * m.level;
    for (const fog of this.fogs) {
      setU(fog, 'uTime', still ? STILL_TIME * 0.6 : this.fogTime * 0.6);
      setU(fog, 'uDensity', 0.2 + 0.5 * m.level + 0.15 * m.gust);
      setU(fog, 'uPower', 0.55 * power);
      setV(fog, 'uLightPos', this.lightPos.x, this.lightPos.y, this.lightPos.z);
      setV(fog, 'uLightColor', r, g, b);
      setV(fog, 'uAmbient', ambient * 0.8, ambient, ambient * 1.4);
    }
    setU(this.motes, 'uTime', still ? STILL_TIME : this.motesTime);
    setU(this.motes, 'uSize', 46 * input.pixelRatio);
    setU(this.motes, 'uPower', 0.12 * power);
    setV(this.motes, 'uLightPos', sway * 0.25, FLAME_Y + 0.12, 0);
    setV(this.motes, 'uLightColor', r, g, b);

    // Gama del tema (palette.ts): el contraste del texto queda protegido en cualquier caso.
    const band = bandFor(theme, accent, m);
    setV(this.grade, 'uLow', ...band.low);
    setV(this.grade, 'uHigh', ...band.high);
    setU(this.grade, 'uLift', theme === 'light' ? 0.55 : 0);
    setU(this.grade, 'uVignette', 0.35 + 0.45 * m.level + 0.2 * m.ember);
    setU(this.grade, 'uAspect', input.aspect);
    setU(this.grade, 'uSeed', (t * 61) % 97);

    gl.setRenderTarget(this.target);
    gl.render(this.scene, camera);
    gl.setRenderTarget(null);
    gl.render(this.gradeScene, this.gradeCamera);
    const first = !this.drawn;
    this.drawn = true;
    return first;
  }

  dispose(): void {
    for (const thing of this.owned) thing.dispose();
  }
}

// ── React ───────────────────────────────────────────────────────────────────

/** Pide fotogramas a ritmo fijo con `frameloop="demand"`; nada mientras está en pausa. */
function Driver({ fps, paused }: { fps: number; paused: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (paused || fps <= 0) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (now - last >= 1000 / fps - 2) {
        last = now;
        invalidate();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [fps, paused, invalidate]);
  return null;
}

function World({
  accent,
  theme,
  level,
  pulse,
  paused,
  still,
  software,
  onReady,
}: AmbienceSceneProps) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const [world] = useState(() => new TableWorld(software));
  useEffect(
    () => () => {
      world.dispose();
    },
    [world],
  );

  const candle = useMemo(() => candleSpot(size.width, size.height), [size.width, size.height]);
  useLayoutEffect(() => {
    camera.position.set(...cameraPosition(size.width < size.height));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    world.place(candle);
    const ratio = gl.getPixelRatio();
    world.resize(size.width * ratio, size.height * ratio);
  }, [camera, gl, size, candle, world]);
  useEffect(() => {
    world.pulse(pulse, still);
  }, [world, pulse, still]);
  // Con la imagen quieta solo se pinta cuando algo cambia.
  useEffect(() => {
    if (still) invalidate();
  }, [still, level, theme, accent, size, invalidate]);

  useFrame((state, delta) => {
    const first = world.render(state.gl, state.camera, {
      dt: delta,
      level,
      theme,
      accent,
      still,
      aspect: state.size.width / Math.max(1, state.size.height),
      pixelRatio: state.gl.getPixelRatio(),
    });
    if (first) onReady();
  }, 1);

  return <Driver fps={still ? 0 : software ? SOFTWARE_FPS : FPS} paused={paused} />;
}

export default function AmbienceScene(props: AmbienceSceneProps) {
  // Poca resolución a propósito: el fondo es difuso y así cuesta muy poco.
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const dpr = props.software ? 0.35 : Math.max(0.5, ratio * 0.4);
  return (
    <Canvas
      frameloop="demand"
      dpr={dpr}
      shadows={!props.software}
      gl={{ antialias: false, alpha: false, powerPreference: 'low-power', stencil: false }}
      camera={{ fov: FOV, near: 0.5, far: 200, position: cameraPosition(false) }}
      aria-hidden="true"
    >
      <World {...props} />
    </Canvas>
  );
}
