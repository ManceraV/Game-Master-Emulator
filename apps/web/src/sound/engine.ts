/**
 * Enciende y apaga el sonido de la Mesa (docs/09 §8). Los sonidos están en `synth.ts`, que se
 * descarga aparte.
 *
 * Los navegadores no dejan sonar a una página hasta que alguien la toca: el contexto de audio se
 * crea con el primer clic o tecla. Lo que llegue antes no suena, ni entonces ni después.
 */
import { useSyncExternalStore } from 'react';
import type { SoundCue } from './cues.ts';
import type { Bus, Playing } from './synth.ts';

export interface SoundSettings {
  on: boolean;
  /** De 0 a 1. */
  volume: number;
}

export const SOUND_KEY = 'gme-sound';
export const DEFAULT_SOUND: SoundSettings = { on: true, volume: 0.6 };

/** Si el audio tarda más que esto en arrancar, el momento ya pasó: mejor callar. */
const LATE_MS = 250;
/** Sin nada que sonar, el contexto se duerme para no gastar batería. */
const IDLE_MS = 12_000;
/** Mientras habla el GM, los sonidos bajan a este nivel. */
const DUCKED = 0.3;
/**
 * Ganancia a todo volumen, antes y después del compresor. Medido con todos los sonidos: al 60 % los
 * picos quedan entre 0,1 y 0,45, por debajo de la voz; al 100 %, por debajo de 0,85.
 */
const DRIVE = 2;
const TRIM = 0.7;

const SILENCE: Playing = { stop: () => undefined };

// ── Preferencias ───────────────────────────────────────────────────────────

const listeners = new Set<() => void>();
let settings: SoundSettings | null = null;

function load(): SoundSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SOUND_KEY) ?? '{}') as Partial<SoundSettings>;
    return {
      on: typeof saved.on === 'boolean' ? saved.on : DEFAULT_SOUND.on,
      volume:
        typeof saved.volume === 'number'
          ? Math.min(1, Math.max(0, saved.volume))
          : DEFAULT_SOUND.volume,
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

export function getSound(): SoundSettings {
  settings ??= load();
  return settings;
}

export function updateSound(patch: Partial<SoundSettings>): void {
  settings = { ...getSound(), ...patch };
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento (modo privado): vale para esta visita.
  }
  setLevel();
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useSound = (): SoundSettings => useSyncExternalStore(subscribe, getSound, getSound);

// ── Contexto de audio ──────────────────────────────────────────────────────

interface Engine {
  ctx: AudioContext;
  level: GainNode;
  bus: Bus;
  playCue: (bus: Bus, cue: SoundCue) => Playing;
}

let ctx: AudioContext | null = null;
let engine: Engine | null = null;
let idle = 0;
let ducked = false;

export const soundSupported = (): boolean => typeof AudioContext !== 'undefined';

function setLevel(): void {
  if (!engine) return;
  const { on, volume } = getSound();
  // Al cuadrado: el oído no nota el volumen en línea recta.
  const target = on ? volume ** 2 * DRIVE * (ducked ? DUCKED : 1) : 0;
  engine.level.gain.setTargetAtTime(target, engine.ctx.currentTime, 0.06);
}

/** Mientras alguien habla, los sonidos quedan por debajo. */
export function duckSound(active: boolean): void {
  if (ducked === active) return;
  ducked = active;
  setLevel();
}

function restLater(): void {
  window.clearTimeout(idle);
  idle = window.setTimeout(() => {
    if (ctx?.state === 'running') void ctx.suspend();
  }, IDLE_MS);
}

/** Con un gesto del usuario: crea el contexto o lo despierta. */
async function wake(): Promise<void> {
  if (!getSound().on || !soundSupported()) return;
  if (ctx) {
    if (ctx.state !== 'running') await ctx.resume();
    restLater();
    return;
  }
  const created = new AudioContext({ latencyHint: 'interactive' });
  ctx = created;
  const [synth] = await Promise.all([import('./synth.ts'), created.resume()]);
  const level = created.createGain();
  level.gain.value = 0;
  // Varios dados a la vez se suman: el compresor evita que saturen.
  const limiter = created.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  const trim = created.createGain();
  trim.gain.value = TRIM;
  level.connect(limiter).connect(trim).connect(created.destination);
  engine = {
    ctx: created,
    level,
    bus: synth.createBus(created, level),
    playCue: (bus, cue) => synth.playCue(bus, cue),
  };
  setLevel();
  restLater();
}

const GESTURES = ['pointerup', 'keydown', 'click'] as const;

/** Escucha los gestos mientras la Mesa está abierta. Devuelve cómo dejar de hacerlo. */
export function armSound(): () => void {
  const onGesture = (): void => {
    if (ctx?.state === 'running') return;
    wake().catch((error: unknown) => {
      console.warn('Sonido no disponible:', error);
    });
  };
  for (const gesture of GESTURES) {
    window.addEventListener(gesture, onGesture, { capture: true, passive: true });
  }
  return () => {
    for (const gesture of GESTURES) {
      window.removeEventListener(gesture, onGesture, { capture: true });
    }
  };
}

/** Suena ahora o no suena: nada se guarda para más tarde. */
export function playSound(cue: SoundCue): Playing {
  const current = engine;
  if (!current || !getSound().on || document.visibilityState === 'hidden') return SILENCE;
  restLater();
  if (current.ctx.state === 'running') return current.playCue(current.bus, cue);
  // El contexto dormía: se despierta, y si tarda, ya no viene a cuento.
  const asked = performance.now();
  let playing: Playing | null = null;
  let stopped = false;
  current.ctx.resume().then(
    () => {
      if (stopped || performance.now() - asked > LATE_MS) return;
      playing = current.playCue(current.bus, cue);
    },
    () => undefined,
  );
  return {
    stop: () => {
      stopped = true;
      playing?.stop();
    },
  };
}

/** El botón «Probar»: con un gesto delante, así que arranca el audio si hace falta. */
export async function sampleSound(cues: readonly (readonly [after: number, cue: SoundCue])[]) {
  await wake();
  for (const [after, cue] of cues) window.setTimeout(() => playSound(cue), after);
}

/** Solo para tests. */
export function resetSoundForTests(): void {
  window.clearTimeout(idle);
  settings = null;
  ctx = null;
  engine = null;
  ducked = false;
}
