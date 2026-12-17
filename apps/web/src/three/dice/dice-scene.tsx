/**
 * Bandeja de dados en 3D (docs/09 §Dados). Se carga aparte (import dinámico) para que Three.js
 * no pese en la carga inicial de la app.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  type BufferGeometry,
  CanvasTexture,
  type Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { playSound } from '../../sound/engine.ts';
import { softwareWebGl } from '../effects.ts';
import { FPS, type ThrowResult, throwDice, TRAY, type Tray as TraySize } from './physics.ts';
import { type DicePlan, dieLabels } from './plan.ts';
import { type DieShape, dieGeometry, dieShape, upReadout } from './shapes.ts';
import { resinFor } from './palette.ts';
import { dieTextures } from './textures.ts';

export interface DiceSceneProps {
  /** Tirada a mostrar; `null` deja la escena quieta (sin pintar) hasta la siguiente. */
  roll: { id: string; plan: DicePlan } | null;
  /** Primer fotograma de la tirada: ya cargó todo y empiezan a rodar. */
  onStart: () => void;
  /** Cuando todos los dados se paran: etiqueta que quedó arriba en cada uno. */
  onSettled: (faces: string[]) => void;
}

/**
 * Paso máximo por fotograma. Solo frena los saltos enormes (p. ej. al volver a la pestaña): con
 * 4 fotogramas por segundo o más, la tirada dura lo mismo que en la simulación.
 */
const MAX_STEP = 0.25;

// ── Texturas procedurales de la bandeja (sin descargas) ─────────────────────

function woodTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5a3518';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Vetas: líneas finas que ondulan, más claras y más oscuras.
    for (let i = 0; i < 90; i += 1) {
      const y0 = Math.random() * canvas.height;
      const amp = 2 + Math.random() * 6;
      const freq = 0.004 + Math.random() * 0.01;
      const phase = Math.random() * Math.PI * 2;
      const light = Math.random() < 0.5;
      ctx.strokeStyle = light
        ? `rgba(196, 136, 80, ${0.05 + Math.random() * 0.12})`
        : `rgba(38, 20, 8, ${0.08 + Math.random() * 0.2})`;
      ctx.lineWidth = 0.6 + Math.random() * 2.2;
      ctx.beginPath();
      for (let x = 0; x <= canvas.width; x += 8) {
        const y = y0 + Math.sin(x * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function feltTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1f3b30';
    ctx.fillRect(0, 0, 256, 256);
    // Fibras: motas sueltas de luz y sombra.
    for (let i = 0; i < 9000; i += 1) {
      const shade = Math.random() < 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${Math.random() * 0.06})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random(), 1);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(4, 2.5);
  return texture;
}

// ── Escena ──────────────────────────────────────────────────────────────────

/** Reflejos suaves sin descargar un HDRI (la CSP solo permite el propio origen). */
function Environment() {
  const gl = useThree((s) => s.gl);
  const env = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return texture;
  }, [gl]);
  useEffect(
    () => () => {
      env.dispose();
    },
    [env],
  );
  // En la raíz del Canvas, `attach` lo cuelga de la escena: `scene.environment = env`.
  return <primitive object={env} attach="environment" />;
}

/** Encuadra la bandeja según el tamaño del lienzo; en vertical la gira 90°. */
function CameraRig({ tray, portrait }: { tray: TraySize; portrait: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const wall = 0.75;
    const halfW = (portrait ? tray.halfZ : tray.halfX) + wall;
    const halfD = (portrait ? tray.halfX : tray.halfZ) + wall;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(halfD / tan, halfW / (tan * aspect)) * 1.04;
    const tilt = 0.38;
    camera.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, size, portrait, tray]);
  return null;
}

function TrayModel({ tray }: { tray: TraySize }) {
  const wood = useMemo(
    () => new MeshStandardMaterial({ map: woodTexture(), roughness: 0.62, metalness: 0 }),
    [],
  );
  const felt = useMemo(
    () => new MeshStandardMaterial({ map: feltTexture(), roughness: 1, metalness: 0 }),
    [],
  );
  useEffect(
    () => () => {
      wood.map?.dispose();
      wood.dispose();
      felt.map?.dispose();
      felt.dispose();
    },
    [wood, felt],
  );
  const t = 0.5;
  const h = 0.7;
  const { halfX, halfZ } = tray;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={felt}>
        <planeGeometry args={[halfX * 2, halfZ * 2]} />
      </mesh>
      {/* Base de madera bajo el fieltro, visible por fuera. */}
      <mesh position={[0, -0.12, 0]} receiveShadow material={wood}>
        <boxGeometry args={[(halfX + t) * 2, 0.22, (halfZ + t) * 2]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={`x${side}`}
          position={[side * (halfX + t / 2), h / 2, 0]}
          castShadow
          receiveShadow
          material={wood}
        >
          <boxGeometry args={[t, h, (halfZ + t) * 2]} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh
          key={`z${side}`}
          position={[0, h / 2, side * (halfZ + t / 2)]}
          castShadow
          receiveShadow
          material={wood}
        >
          <boxGeometry args={[halfX * 2, h, t]} />
        </mesh>
      ))}
    </group>
  );
}

interface DieModel {
  geometry: BufferGeometry;
  material: MeshPhysicalMaterial;
}

function useDieModels(plan: DicePlan): DieModel[] {
  const models = useMemo(
    () =>
      plan.dice.map((die) => {
        const shape = dieShape(die.kind);
        const resin = resinFor(plan, die.group);
        // Las texturas se guardan en caché por dado y resina; aquí solo se crea la malla.
        const { map, bump, layout } = dieTextures(shape, resin);
        const satin = resin.finish === 'satin';
        return {
          geometry: dieGeometry(shape, layout),
          material: new MeshPhysicalMaterial({
            map,
            bumpMap: bump,
            bumpScale: 1.6,
            roughness: satin ? 0.42 : 0.26,
            metalness: 0,
            clearcoat: satin ? 0.35 : 1,
            clearcoatRoughness: 0.16,
          }),
        };
      }),
    [plan],
  );
  useEffect(
    () => () => {
      for (const m of models) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
    [models],
  );
  return models;
}

interface Throw extends ThrowResult {
  shapes: DieShape[];
}

function Dice({
  roll,
  result,
  onStart,
  onSettled,
}: {
  roll: { id: string; plan: DicePlan };
  result: Throw;
  onStart: () => void;
  onSettled: (faces: string[]) => void;
}) {
  const { plan } = roll;
  const models = useDieModels(plan);
  const meshes = useRef<(Mesh | null)[]>([]);
  const time = useRef(0);
  const settled = useRef(false);
  const started = useRef(false);
  /** Cuántos golpes han sonado ya. */
  const heard = useRef(0);
  const scratch = useMemo(() => new Quaternion(), []);

  useEffect(() => {
    time.current = 0;
    settled.current = false;
    started.current = false;
    heard.current = 0;
  }, [result]);

  useFrame((_, delta) => {
    if (!started.current) {
      started.current = true;
      onStart();
    } else {
      time.current += Math.min(delta, MAX_STEP);
    }
    // Los golpes suenan cuando se ven; si un fotograma se retrasa, solo los tres últimos.
    const due = result.hits.filter((h, i) => i >= heard.current && h.at <= time.current);
    heard.current += due.length;
    for (const { surface, force } of due.slice(-3)) playSound({ kind: 'hit', surface, force });
    const last = result.frames.length - 1;
    const index = Math.min(last, Math.floor(time.current * FPS));
    const frame = result.frames[index];
    if (!frame) return;
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const o = i * 7;
      mesh.position.set(frame[o] ?? 0, frame[o + 1] ?? 0, frame[o + 2] ?? 0);
      scratch.set(frame[o + 3] ?? 0, frame[o + 4] ?? 0, frame[o + 5] ?? 0, frame[o + 6] ?? 1);
      mesh.quaternion.copy(scratch).multiply(result.corrections[i] ?? new Quaternion());
    });
    if (index === last && !settled.current) {
      settled.current = true;
      // Se lee lo que de verdad se ve, no lo que se pidió: así el e2e comprueba todo el camino.
      const faces = meshes.current.map((mesh, i) => {
        const shape = result.shapes[i];
        const die = plan.dice[i];
        if (!mesh || !shape || !die) return '';
        const { index: readout } = upReadout(shape, mesh.quaternion);
        return dieLabels(die.kind)[shape.valueAt[readout] ?? 0] ?? '';
      });
      onSettled(faces);
    }
  });

  return (
    <>
      {models.map((m, i) => (
        <mesh
          // El orden de los dados no cambia dentro de una tirada.
          key={`${roll.id}-${String(i)}`}
          ref={(mesh) => {
            meshes.current[i] = mesh;
          }}
          geometry={m.geometry}
          material={m.material}
          position={[0, -5, 0]}
          castShadow
          receiveShadow
        />
      ))}
    </>
  );
}

function Scene({ roll, onStart, onSettled }: DiceSceneProps) {
  const size = useThree((s) => s.size);
  const portrait = size.width < size.height * 0.95;
  const result = useMemo<Throw | null>(() => {
    if (!roll) return null;
    const shapes = roll.plan.dice.map((d) => dieShape(d.kind));
    const targets = roll.plan.dice.map((d, i) => shapes[i]?.readoutOf[d.value] ?? 0);
    return { shapes, ...throwDice(shapes, targets) };
  }, [roll]);
  // Entre tiradas la escena está oculta y sin pintar: basta la bandeja base.
  const tray = result?.tray ?? TRAY;
  return (
    <>
      <Environment />
      <CameraRig tray={tray} portrait={portrait} />
      <ambientLight intensity={0.18} color="#ffe8cc" />
      <directionalLight
        castShadow
        position={[-5, 11, 4]}
        intensity={2.4}
        color="#ffdcb0"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0004}
      />
      {/* Luz de vela, cálida y baja, desde el fondo. */}
      <pointLight
        position={[tray.halfX + 1.1, 3.2, -tray.halfZ - 1.3]}
        intensity={18}
        distance={20}
        decay={2}
        color="#ff9a4a"
      />
      <group rotation={[0, portrait ? Math.PI / 2 : 0, 0]}>
        <TrayModel tray={tray} />
        {roll && result ? (
          <Dice roll={roll} result={result} onStart={onStart} onSettled={onSettled} />
        ) : null}
      </group>
    </>
  );
}

export default function DiceScene({ roll, onStart, onSettled }: DiceSceneProps) {
  // Sin tarjeta gráfica, menos píxeles y sin sombras: si no, la tirada se arrastra.
  const software = softwareWebGl();
  return (
    <Canvas
      shadows={!software}
      dpr={software ? 1 : [1, 2]}
      frameloop={roll ? 'always' : 'never'}
      gl={{ antialias: !software, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 30, near: 0.5, far: 120, position: [0, 14, 6] }}
      scene={{ environmentIntensity: 0.45 }}
      aria-hidden="true"
    >
      <Scene roll={roll} onStart={onStart} onSettled={onSettled} />
    </Canvas>
  );
}
