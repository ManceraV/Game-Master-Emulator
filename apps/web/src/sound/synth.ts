/**
 * Los sonidos de la Mesa (docs/09 §8), hechos en el momento con osciladores y ruido: sin archivos,
 * sin descargas y sin licencias. Este módulo se descarga aparte, con el primer gesto.
 *
 * Trabaja sobre cualquier `BaseAudioContext`, así que también se puede pintar en un
 * `OfflineAudioContext` para medir volumen y duración.
 */
import type { Evocation } from '@gme/content';
import type { Sign } from '../fx/cues.ts';
import type { DiceSurface, SoundCue } from './cues.ts';

export interface Bus {
  ctx: BaseAudioContext;
  /** Salida directa. */
  dry: AudioNode;
  /** Entrada de la sala: el eco que junta todos los sonidos. */
  room: AudioNode;
}

export interface Playing {
  /** Se apaga en un instante; si ya acabó, no hace nada. */
  stop: () => void;
}

type Random = () => number;

const ROOM_SECONDS = 1.7;
const NOISE_SECONDS = 2;
/** El cero exacto no vale en una rampa exponencial. */
const HUSH = 0.0001;

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noises.get(ctx);
  if (cached) return cached;
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  noises.set(ctx, buffer);
  return buffer;
}

/** Una sala pequeña de madera: ruido que se apaga, distinto en cada oído. */
function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.round(ctx.sampleRate * ROOM_SECONDS);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let soft = 0;
    for (let i = 0; i < length; i += 1) {
      const left = 1 - i / length;
      // Cuanto más tarde, más apagado: la madera se come los agudos.
      const dull = 0.25 + 0.65 * (1 - left);
      soft = soft * dull + (Math.random() * 2 - 1) * (1 - dull);
      data[i] = soft * left ** 3.2;
    }
  }
  return buffer;
}

export function createBus(ctx: BaseAudioContext, out: AudioNode): Bus {
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  room.connect(out);
  return { ctx, dry: out, room };
}

// ── Piezas ─────────────────────────────────────────────────────────────────

/** Dónde suena: la salida de este sonido y cuándo empieza. */
interface Stage {
  ctx: BaseAudioContext;
  out: AudioNode;
  at: number;
  random: Random;
}

interface Shape {
  /** Retraso desde el principio del sonido, en segundos. */
  after?: number;
  gain: number;
  attack?: number;
  hold?: number;
  release: number;
}

interface ToneOptions extends Shape {
  freq: number;
  /** A dónde se desliza la nota mientras dura. */
  to?: number;
  type?: OscillatorType;
  /** Filtro grave: de qué frecuencia a qué frecuencia se abre. */
  dull?: readonly [from: number, to: number];
}

interface HissOptions extends Shape {
  band: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
}

function envelope(stage: Stage, { after = 0, gain, attack = 0.005, hold = 0, release }: Shape) {
  const node = stage.ctx.createGain();
  const start = stage.at + after;
  const level = node.gain;
  level.setValueAtTime(HUSH, start);
  level.exponentialRampToValueAtTime(Math.max(HUSH, gain), start + attack);
  level.setValueAtTime(Math.max(HUSH, gain), start + attack + hold);
  level.exponentialRampToValueAtTime(HUSH, start + attack + hold + release);
  node.connect(stage.out);
  return { node, start, end: start + attack + hold + release };
}

function glide(
  param: AudioParam,
  from: number,
  to: number | undefined,
  start: number,
  end: number,
) {
  param.setValueAtTime(from, start);
  if (to !== undefined && to !== from) param.exponentialRampToValueAtTime(to, end);
}

function tone(stage: Stage, options: ToneOptions): void {
  const { node, start, end } = envelope(stage, options);
  const osc = stage.ctx.createOscillator();
  osc.type = options.type ?? 'sine';
  glide(osc.frequency, options.freq, options.to, start, end);
  if (options.dull) {
    const filter = stage.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    glide(filter.frequency, options.dull[0], options.dull[1], start, end);
    osc.connect(filter).connect(node);
  } else {
    osc.connect(node);
  }
  osc.start(start);
  osc.stop(end);
}

function hiss(stage: Stage, options: HissOptions): void {
  const { node, start, end } = envelope(stage, options);
  const source = stage.ctx.createBufferSource();
  source.buffer = noiseBuffer(stage.ctx);
  source.loop = true;
  const filter = stage.ctx.createBiquadFilter();
  filter.type = options.band;
  filter.Q.value = options.q ?? 0.8;
  glide(filter.frequency, options.freq, options.to, start, end);
  source.connect(filter).connect(node);
  source.start(start, stage.random() * (NOISE_SECONDS - 0.1));
  source.stop(end);
}

/** Campana: cada parcial se apaga antes que el anterior. */
const BELL: readonly (readonly [ratio: number, level: number, life: number])[] = [
  [1, 1, 1],
  [2.01, 0.42, 0.7],
  [2.99, 0.2, 0.45],
  [4.12, 0.1, 0.28],
];

function bell(stage: Stage, freq: number, after: number, gain: number, release = 1.1): void {
  for (const [ratio, level, life] of BELL) {
    tone(stage, { freq: freq * ratio, after, gain: gain * level, release: release * life });
  }
}

/** Cuerda pulsada, como de arpa. */
function pluck(stage: Stage, freq: number, after: number, gain: number, release = 0.9): void {
  tone(stage, { freq, after, gain, release, type: 'triangle', dull: [freq * 6, freq * 1.5] });
  tone(stage, { freq: freq * 2, after, gain: gain * 0.25, release: release * 0.5 });
}

/** Golpe sordo: lo que se siente más que se oye. */
function thud(stage: Stage, freq: number, after: number, gain: number, release: number): void {
  tone(stage, { freq, to: freq * 0.5, after, gain, attack: 0.004, release });
}

/** Chasquidos sueltos repartidos en un tramo: brasas, cascotes, hielo. */
function crackle(
  stage: Stage,
  {
    count,
    from,
    to,
    freq,
    gain,
  }: { count: number; from: number; to: number; freq: number; gain: number },
): void {
  for (let i = 0; i < count; i += 1) {
    hiss(stage, {
      band: 'bandpass',
      freq: freq * (0.6 + stage.random() * 0.9),
      q: 3,
      after: from + stage.random() * (to - from),
      gain: gain * (0.35 + stage.random() * 0.65),
      attack: 0.001,
      release: 0.015 + stage.random() * 0.04,
    });
  }
}

// ── Dados ──────────────────────────────────────────────────────────────────

/** Un golpe de un dado: sordo en el fieltro, hueco en la madera y seco contra otro dado. */
function hit(stage: Stage, surface: DiceSurface, force: number, after = 0): void {
  const strong = Math.min(1, Math.max(0.05, force));
  const pitch = 0.88 + stage.random() * 0.24;
  const gain = 0.06 + strong * 0.5;
  switch (surface) {
    case 'felt':
      thud(stage, 190 * pitch, after, gain * 0.9, 0.07);
      hiss(stage, {
        band: 'bandpass',
        freq: (620 + 700 * strong) * pitch,
        q: 1.1,
        after,
        gain: gain * 0.8,
        attack: 0.001,
        release: 0.045,
      });
      break;
    case 'wood':
      tone(stage, { freq: 430 * pitch, after, gain: gain * 0.6, attack: 0.001, release: 0.08 });
      tone(stage, { freq: 1130 * pitch, after, gain: gain * 0.22, attack: 0.001, release: 0.04 });
      hiss(stage, {
        band: 'bandpass',
        freq: 1600 * pitch,
        q: 1.4,
        after,
        gain: gain * 0.6,
        attack: 0.001,
        release: 0.025,
      });
      break;
    case 'dice':
      tone(stage, { freq: 2350 * pitch, after, gain: gain * 0.3, attack: 0.001, release: 0.035 });
      tone(stage, { freq: 3900 * pitch, after, gain: gain * 0.16, attack: 0.001, release: 0.02 });
      hiss(stage, {
        band: 'highpass',
        freq: 2600,
        after,
        gain: gain * 0.3,
        attack: 0.001,
        release: 0.012,
      });
      break;
  }
}

/** Sin dados en 3D: un puñado que cae y se para en menos de medio segundo. */
function rattle(stage: Stage, dice: number): void {
  const hits = 3 + Math.min(6, Math.max(1, dice)) * 2;
  for (let i = 0; i < hits; i += 1) {
    const late = i / hits;
    const surface: DiceSurface = i % 4 === 3 ? 'wood' : i % 3 === 1 ? 'dice' : 'felt';
    hit(
      stage,
      surface,
      (1 - late * 0.75) * (0.45 + stage.random() * 0.3),
      late ** 0.8 * 0.42 + stage.random() * 0.02,
    );
  }
}

// ── Resultados ─────────────────────────────────────────────────────────────

const NOTE = {
  D2: 73.42,
  A2: 110,
  D3: 146.83,
  F3: 174.61,
  A3: 220,
  D4: 293.66,
  FS4: 369.99,
  A4: 440,
  D5: 587.33,
  E5: 659.26,
  FS5: 739.99,
  A5: 880,
  B5: 987.77,
  D6: 1174.66,
  E6: 1318.51,
  FS6: 1479.98,
  A6: 1760,
} as const;

const SIGNS: Readonly<Record<Sign, (stage: Stage) => void>> = {
  success: (s) => {
    bell(s, NOTE.D5, 0, 0.16, 1);
    bell(s, NOTE.A5, 0.12, 0.15, 1.2);
    tone(s, { freq: NOTE.D4, gain: 0.05, attack: 0.08, hold: 0.15, release: 0.6 });
  },
  failure: (s) => {
    pluck(s, NOTE.F3, 0, 0.3, 0.5);
    pluck(s, NOTE.D3, 0.17, 0.34, 0.9);
    thud(s, 92, 0.17, 0.3, 0.28);
    // La llama que se apaga.
    hiss(s, {
      band: 'lowpass',
      freq: 1200,
      to: 180,
      after: 0.1,
      gain: 0.3,
      attack: 0.05,
      release: 0.8,
    });
  },
  triumph: (s) => {
    const climb = [NOTE.D4, NOTE.FS4, NOTE.A4, NOTE.D5, NOTE.FS5, NOTE.A5, NOTE.D6];
    climb.forEach((freq, i) => {
      pluck(s, freq, i * 0.055, 0.15, 1);
    });
    bell(s, NOTE.D6, 0.42, 0.1, 1.5);
    bell(s, NOTE.A6, 0.56, 0.06, 1.2);
    // Metales lejanos que abren el acorde.
    for (const freq of [NOTE.D3, NOTE.A3, NOTE.D4, NOTE.FS4]) {
      for (const bend of [0.997, 1.003]) {
        tone(s, {
          freq: freq * bend,
          type: 'sawtooth',
          dull: [500, 1500],
          after: 0.1,
          gain: 0.028,
          attack: 0.22,
          hold: 0.35,
          release: 0.9,
        });
      }
    }
    hiss(s, { band: 'highpass', freq: 6500, after: 0.36, gain: 0.02, attack: 0.1, release: 1 });
  },
  disaster: (s) => {
    for (const [freq, level] of [
      [58, 1],
      [87.3, 0.5],
      [139, 0.34],
      [186, 0.24],
      [241, 0.14],
    ] as const) {
      tone(s, { freq, to: freq * 0.97, gain: 0.3 * level, release: 1.9 * (0.5 + level / 2) });
    }
    hiss(s, {
      band: 'bandpass',
      freq: 2100,
      to: 380,
      gain: 0.36,
      attack: 0.002,
      release: 0.2,
    });
    hiss(s, { band: 'lowpass', freq: 170, gain: 0.4, attack: 0.02, release: 1.5 });
    tone(s, {
      freq: NOTE.A2,
      to: 52,
      type: 'sawtooth',
      dull: [620, 160],
      gain: 0.11,
      attack: 0.02,
      release: 1,
    });
    crackle(s, { count: 9, from: 0.12, to: 0.95, freq: 1300, gain: 0.5 });
  },
  rune: (s) => {
    // Tres trazos de luz, uno cada 0,18 s, y el estallido a los 0,6: como se ve en pantalla.
    [NOTE.A4, NOTE.D5, NOTE.E5].forEach((freq, i) => {
      bell(s, freq, i * 0.18, 0.08, 0.7);
    });
    hiss(s, {
      band: 'bandpass',
      freq: 700,
      to: 5200,
      q: 1.6,
      gain: 0.28,
      attack: 0.45,
      release: 0.2,
    });
    const burst = (after: number, notes: readonly number[], gain: number) => {
      notes.forEach((freq, i) => {
        bell(s, freq, after + i * 0.025, gain, 1.6);
      });
      hiss(s, { band: 'highpass', freq: 3800, after, gain: gain * 0.6, release: 0.7 });
    };
    thud(s, NOTE.A2, 0.6, 0.34, 0.6);
    burst(0.6, [NOTE.A4, NOTE.D5, NOTE.FS5, NOTE.A5, NOTE.D6], 0.075);
    burst(0.95, [NOTE.E6], 0.06);
    burst(1.25, [NOTE.FS6, NOTE.A6], 0.045);
  },
  eye: (s) => {
    // Se abre en medio segundo, arde y se cierra a los 2,5.
    for (const freq of [55, 55.8, 58.4, 82.6]) {
      tone(s, {
        freq,
        type: 'sawtooth',
        dull: [110, 520],
        gain: 0.085,
        attack: 0.6,
        hold: 1,
        release: 0.9,
      });
    }
    tone(s, { freq: 41, gain: 0.26, attack: 0.5, hold: 1.1, release: 0.9 });
    hiss(s, {
      band: 'bandpass',
      freq: 160,
      to: 420,
      q: 0.7,
      gain: 0.32,
      attack: 0.5,
      hold: 1,
      release: 0.9,
    });
    // Un susurro que no llega a ser palabra.
    for (const [after, freq, to] of [
      [0.5, 1500, 2300],
      [0.95, 2200, 1300],
      [1.45, 1400, 1900],
    ] as const) {
      hiss(s, {
        band: 'bandpass',
        freq,
        to,
        q: 7,
        after,
        gain: 0.6,
        attack: 0.12,
        release: 0.36,
      });
    }
    crackle(s, { count: 18, from: 0.3, to: 2.2, freq: 1700, gain: 0.4 });
  },
};

// ── Palabras de inspiración ────────────────────────────────────────────────

/** Notas altas al azar de una escala sin disonancias: nunca suena igual ni suena mal. */
const SPARKLE = [NOTE.D5, NOTE.E5, NOTE.FS5, NOTE.A5, NOTE.B5, NOTE.D6, NOTE.E6, NOTE.A6];

function sparkle(stage: Stage, count: number, spread: number, gain: number, up = 1): void {
  for (let i = 0; i < count; i += 1) {
    const freq = SPARKLE[Math.floor(stage.random() * SPARKLE.length)] ?? NOTE.D5;
    bell(stage, freq * up, (i / count) * spread + stage.random() * 0.05, gain, 0.9);
  }
}

function wind(stage: Stage, low: number, high: number, gain: number): void {
  hiss(stage, { band: 'bandpass', freq: low, to: high, q: 1.6, gain, attack: 0.5, release: 0.6 });
  hiss(stage, {
    band: 'bandpass',
    freq: high,
    to: low,
    q: 1.6,
    after: 0.7,
    gain: gain * 0.8,
    attack: 0.4,
    release: 0.7,
  });
}

/** Metal golpeado: parciales que no son múltiplos exactos. */
function clang(stage: Stage, freq: number, after: number, gain: number, release: number): void {
  for (const [ratio, level] of [
    [1, 1],
    [1.48, 0.7],
    [2.36, 0.5],
    [3.71, 0.32],
    [5.2, 0.18],
  ] as const) {
    tone(stage, {
      freq: freq * ratio,
      after,
      gain: gain * level,
      attack: 0.001,
      release: release / ratio ** 0.5,
    });
  }
}

const THEMES: Readonly<Record<Evocation, (stage: Stage) => void>> = {
  fire: (s) => {
    hiss(s, { band: 'lowpass', freq: 260, to: 900, gain: 0.95, attack: 0.35, release: 0.9 });
    crackle(s, { count: 26, from: 0.05, to: 1.3, freq: 2100, gain: 0.9 });
  },
  water: (s) => {
    for (let i = 0; i < 7; i += 1) {
      const freq = 380 + s.random() * 620;
      tone(s, {
        freq,
        to: freq * 1.9,
        after: i * 0.14 + s.random() * 0.06,
        gain: 0.2,
        attack: 0.004,
        release: 0.11,
      });
    }
    hiss(s, { band: 'lowpass', freq: 700, to: 300, gain: 0.45, attack: 0.3, release: 0.9 });
  },
  ice: (s) => {
    sparkle(s, 5, 0.7, 0.09, 2);
    crackle(s, { count: 8, from: 0, to: 0.8, freq: 5200, gain: 0.45 });
  },
  storm: (s) => {
    hiss(s, { band: 'highpass', freq: 1800, gain: 0.2, attack: 0.002, release: 0.12 });
    hiss(s, {
      band: 'lowpass',
      freq: 240,
      to: 90,
      after: 0.06,
      gain: 0.55,
      attack: 0.05,
      release: 1.5,
    });
    thud(s, 70, 0.08, 0.3, 0.9);
  },
  earth: (s) => {
    thud(s, 84, 0, 0.36, 0.35);
    thud(s, 66, 0.22, 0.32, 0.5);
    hiss(s, { band: 'lowpass', freq: 420, to: 140, gain: 0.2, attack: 0.02, release: 0.9 });
    crackle(s, { count: 7, from: 0.1, to: 0.8, freq: 700, gain: 0.5 });
  },
  nature: (s) => {
    wind(s, 1400, 3200, 0.42);
    // Dos llamadas de pájaro.
    for (const [after, freq] of [
      [0.25, 2300],
      [0.42, 2700],
      [0.95, 2500],
    ] as const) {
      tone(s, { freq, to: freq * 1.25, after, gain: 0.09, attack: 0.015, release: 0.1 });
    }
  },
  shadow: (s) => {
    for (const freq of [65.4, 69.3, 98]) {
      tone(s, {
        freq,
        type: 'sawtooth',
        dull: [130, 360],
        gain: 0.09,
        attack: 0.5,
        hold: 0.2,
        release: 0.9,
      });
    }
    wind(s, 500, 240, 0.5);
  },
  light: (s) => {
    for (const [i, freq] of [NOTE.D5, NOTE.A5, NOTE.D6, NOTE.FS6].entries()) {
      bell(s, freq, i * 0.09, 0.07, 1.4);
    }
  },
  blood: (s) => {
    // Dos latidos.
    for (const after of [0, 0.62]) {
      thud(s, 78, after, 0.4, 0.16);
      thud(s, 66, after + 0.2, 0.3, 0.2);
    }
  },
  decay: (s) => {
    tone(s, {
      freq: NOTE.D3,
      to: NOTE.D2,
      type: 'triangle',
      dull: [500, 160],
      gain: 0.2,
      attack: 0.04,
      release: 1.2,
    });
    crackle(s, { count: 12, from: 0.1, to: 1.2, freq: 900, gain: 0.7 });
  },
  magic: (s) => {
    sparkle(s, 8, 0.8, 0.1);
    hiss(s, { band: 'bandpass', freq: 900, to: 4200, q: 2, gain: 0.4, attack: 0.5, release: 0.6 });
  },
  steel: (s) => {
    clang(s, 620, 0, 0.09, 0.9);
    hiss(s, {
      band: 'bandpass',
      freq: 3200,
      to: 5600,
      q: 4,
      gain: 0.35,
      attack: 0.02,
      release: 0.4,
    });
  },
  gold: (s) => {
    for (let i = 0; i < 6; i += 1) {
      clang(s, 2100 + s.random() * 900, i * 0.07 + s.random() * 0.05, 0.1, 0.4);
    }
  },
  joy: (s) => {
    for (const [i, freq] of [NOTE.D5, NOTE.FS5, NOTE.A5, NOTE.FS5, NOTE.D6].entries()) {
      pluck(s, freq, i * 0.12, 0.15, 0.6);
    }
  },
  warmth: (s) => {
    for (const freq of [NOTE.D3, NOTE.A3, NOTE.D4, NOTE.FS4]) {
      tone(s, { freq, gain: 0.07, attack: 0.35, hold: 0.2, release: 0.9 });
    }
    crackle(s, { count: 7, from: 0.2, to: 1.2, freq: 1500, gain: 0.45 });
  },
  mist: (s) => {
    wind(s, 380, 700, 1.1);
  },
  sand: (s) => {
    wind(s, 2200, 4200, 0.5);
  },
  road: (s) => {
    for (let i = 0; i < 4; i += 1) hit(s, 'felt', 0.35 + (i % 2) * 0.12, i * 0.3);
  },
  ink: (s) => {
    // La pluma sobre el papel.
    for (let i = 0; i < 6; i += 1) {
      hiss(s, {
        band: 'bandpass',
        freq: 3600 + s.random() * 1400,
        to: 2800 + s.random() * 2200,
        q: 2.5,
        after: i * 0.16 + s.random() * 0.04,
        gain: 0.5,
        attack: 0.03,
        release: 0.07,
      });
    }
  },
  bind: (s) => {
    for (let i = 0; i < 4; i += 1) clang(s, 340 + s.random() * 160, i * 0.13, 0.07, 0.25);
  },
  machine: (s) => {
    for (let i = 0; i < 5; i += 1) {
      hit(s, 'wood', 0.35, i * 0.2);
      hit(s, 'dice', 0.2, i * 0.2 + 0.1);
    }
    tone(s, {
      freq: 98,
      type: 'sawtooth',
      dull: [240, 300],
      gain: 0.07,
      attack: 0.2,
      hold: 0.5,
      release: 0.4,
    });
  },
  stars: (s) => {
    sparkle(s, 6, 1, 0.1);
    tone(s, { freq: NOTE.A3, gain: 0.09, attack: 0.6, release: 1 });
  },
};

/** Retraso de cada línea de palabras en pantalla (words-scene.ts). */
const LINE_SECONDS = 0.4;

function words(stage: Stage, themes: readonly (Evocation | null)[]): void {
  // Una nota por palabra y, debajo, lo que evocan las dos primeras que se reconocen.
  const chimes = [NOTE.D5, NOTE.A5, NOTE.E5, NOTE.B5];
  themes.slice(0, chimes.length).forEach((_, i) => {
    pluck(stage, chimes[i] ?? NOTE.D5, i * 0.2, 0.09, 1);
  });
  const known = [...new Set(themes.filter((x) => x !== null))].slice(0, 2);
  known.forEach((theme, i) => {
    THEMES[theme]({ ...stage, at: stage.at + 0.15 + i * LINE_SECONDS });
  });
}

// ── Entrada ────────────────────────────────────────────────────────────────

/** Cuánto de cada sonido va a la sala. */
const ROOM_SEND: Readonly<Record<SoundCue['kind'], number>> = {
  hit: 0.12,
  rattle: 0.12,
  sign: 0.5,
  words: 0.5,
};

/** Programa un sonido a partir de `at` (en el reloj del contexto). */
export function playCue(
  bus: Bus,
  cue: SoundCue,
  at: number = bus.ctx.currentTime,
  random: Random = Math.random,
): Playing {
  const { ctx } = bus;
  const out = ctx.createGain();
  const send = ctx.createGain();
  send.gain.value = ROOM_SEND[cue.kind];
  out.connect(bus.dry);
  out.connect(send).connect(bus.room);
  const stage: Stage = { ctx, out, at, random };
  switch (cue.kind) {
    case 'hit':
      hit(stage, cue.surface, cue.force);
      break;
    case 'rattle':
      rattle(stage, cue.dice);
      break;
    case 'sign':
      SIGNS[cue.sign](stage);
      break;
    case 'words':
      words(stage, cue.themes);
      break;
  }
  return {
    stop: () => {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };
}
