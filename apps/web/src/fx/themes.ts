/**
 * Cómo se ve cada tema (docs/09 §7): qué vuela alrededor de la palabra, cómo entra y de qué color
 * es. Las medidas van en píxeles CSS y segundos; los ángulos, en radianes (0 = derecha).
 */
import type { Evocation } from '@gme/content';
import type { SpriteKind } from './sprites.ts';

export type Range = readonly [number, number];
/** De dónde salen: de las letras, de un borde de la pantalla, de un anillo o de toda la escena. */
export type Spawn = 'letters' | 'top' | 'left' | 'ring' | 'field';

export interface Swarm {
  sprite: SpriteKind;
  colors: readonly string[];
  /** Cuántas por palabra en todo el efecto. */
  count: number;
  size: Range;
  life: Range;
  spawn: Spawn;
  angle: number;
  /** Apertura del chorro: 2π sale en todas direcciones. */
  spread: number;
  speed: Range;
  gravity?: number;
  /** Roce: 0 no frena; 3 frena en un instante. */
  drag?: number;
  turbulence?: number;
  /** Vueltas alrededor de la palabra. */
  swirl?: number;
  /** Atracción hacia la palabra. */
  pull?: number;
  spin?: number;
  opacity?: number;
  /** Suma luz (brasas) en vez de tapar (hojas). */
  light?: boolean;
  /** Todas de golpe, en este momento (0-1 del efecto). */
  burstAt?: number;
}

export type Entrance =
  'fade' | 'rise' | 'drop' | 'slide' | 'write' | 'scramble' | 'gather' | 'waver' | 'shake';
export type Extra = 'rays' | 'ring' | 'bolt' | 'ripples' | 'scan' | 'flash';

export interface ThemeLook {
  /** Degradado de las letras, de arriba abajo, y su resplandor. */
  text: readonly [string, string];
  halo: string;
  entrance: Entrance;
  extra?: Extra;
  swarms: readonly Swarm[];
}

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;
const ALL = Math.PI * 2;

const smoke = (color: string, over: Partial<Swarm> = {}): Swarm => ({
  sprite: 'smoke',
  colors: [color],
  count: 14,
  size: [120, 260],
  life: [1.4, 2.4],
  spawn: 'letters',
  angle: UP,
  spread: 1.2,
  speed: [8, 30],
  turbulence: 18,
  spin: 0.4,
  opacity: 0.55,
  ...over,
});

export const THEMES: Readonly<Record<Evocation, ThemeLook>> = {
  fire: {
    text: ['#fff3c4', '#ff7a1c'],
    halo: '#ff5a12',
    entrance: 'rise',
    swarms: [
      smoke('#7a1d06', { opacity: 0.7 }),
      {
        sprite: 'flame',
        colors: ['#ff8a1c', '#ff5a0a', '#e02a02', '#ffb03a'],
        count: 260,
        size: [40, 130],
        life: [0.35, 0.8],
        spawn: 'letters',
        angle: UP,
        spread: 0.35,
        speed: [40, 170],
        gravity: -160,
        turbulence: 120,
        opacity: 0.5,
        light: true,
      },
      {
        sprite: 'ember',
        colors: ['#ffd27a', '#ff8a2b', '#ff4d1a'],
        count: 120,
        size: [6, 22],
        life: [0.6, 1.5],
        spawn: 'letters',
        angle: UP,
        spread: 0.9,
        speed: [40, 150],
        gravity: -90,
        turbulence: 120,
        light: true,
      },
    ],
  },
  water: {
    text: ['#eafcff', '#4aa8e8'],
    halo: '#2b7fd0',
    entrance: 'waver',
    extra: 'ripples',
    swarms: [
      {
        sprite: 'drop',
        colors: ['#8fd6ff', '#4aa8e8', '#c9efff'],
        count: 60,
        size: [5, 13],
        life: [0.7, 1.4],
        spawn: 'letters',
        angle: UP,
        spread: 1.6,
        speed: [60, 190],
        gravity: 420,
        opacity: 0.9,
      },
      smoke('#16466e', { count: 8 }),
    ],
  },
  ice: {
    text: ['#ffffff', '#a8dcf5'],
    halo: '#7cc4ee',
    entrance: 'fade',
    swarms: [
      {
        sprite: 'flake',
        colors: ['#ffffff', '#d8f1ff', '#b4e0fa'],
        count: 70,
        size: [7, 22],
        life: [1.8, 3],
        spawn: 'field',
        angle: DOWN,
        spread: 0.8,
        speed: [15, 50],
        turbulence: 25,
        spin: 1.2,
      },
      smoke('#9fd2ee', { count: 8, opacity: 0.35, speed: [4, 14] }),
    ],
  },
  storm: {
    text: ['#f4f7ff', '#8fa4d8'],
    halo: '#7f9cff',
    entrance: 'shake',
    extra: 'bolt',
    swarms: [
      {
        sprite: 'streak',
        colors: ['#9fb4e8', '#cdd9ff'],
        count: 150,
        size: [26, 60],
        life: [0.35, 0.7],
        spawn: 'top',
        angle: DOWN + 0.35,
        spread: 0.08,
        speed: [900, 1300],
        opacity: 0.55,
      },
      smoke('#2a3350', { count: 10, opacity: 0.8 }),
    ],
  },
  earth: {
    text: ['#f1dfc2', '#a67b4c'],
    halo: '#5c3b1e',
    entrance: 'drop',
    swarms: [
      {
        sprite: 'shard',
        colors: ['#8a6a48', '#6b4f35', '#b08d63'],
        count: 46,
        size: [6, 20],
        life: [0.8, 1.6],
        spawn: 'letters',
        angle: UP,
        spread: 2.4,
        speed: [60, 260],
        gravity: 620,
        spin: 5,
        burstAt: 0.13,
      },
      smoke('#6b5138', { count: 16, burstAt: 0.13, speed: [20, 90], drag: 1.5, spread: ALL }),
    ],
  },
  nature: {
    text: ['#f3ffd9', '#7fbf4d'],
    halo: '#3f7d2a',
    entrance: 'rise',
    swarms: [
      {
        sprite: 'leaf',
        colors: ['#6fae3f', '#a3cf5a', '#4b8a35', '#d9b84a'],
        count: 64,
        size: [10, 26],
        life: [1.4, 2.6],
        spawn: 'ring',
        angle: 0,
        spread: ALL,
        speed: [20, 60],
        swirl: 130,
        pull: 60,
        turbulence: 60,
        gravity: 22,
        spin: 2.5,
      },
    ],
  },
  shadow: {
    text: ['#cfc3e6', '#5e4a86'],
    halo: '#2a1746',
    entrance: 'waver',
    swarms: [
      smoke('#120a20', { count: 34, size: [200, 420], opacity: 0.95, spawn: 'ring', pull: 60 }),
      smoke('#3a2463', { count: 12, opacity: 0.5 }),
    ],
  },
  light: {
    text: ['#ffffff', '#ffe08a'],
    halo: '#ffd45e',
    entrance: 'fade',
    extra: 'rays',
    swarms: [
      {
        sprite: 'glow',
        colors: ['#fff1b8', '#ffe08a', '#ffffff'],
        count: 70,
        size: [6, 24],
        life: [1.2, 2.4],
        spawn: 'letters',
        angle: UP,
        spread: 1.4,
        speed: [14, 60],
        turbulence: 20,
        light: true,
      },
    ],
  },
  blood: {
    text: ['#ffb3a8', '#b3121d'],
    halo: '#7d0611',
    entrance: 'fade',
    swarms: [
      {
        sprite: 'drop',
        colors: ['#b3121d', '#8c0a14', '#d02a30'],
        count: 46,
        size: [7, 18],
        life: [0.9, 1.7],
        spawn: 'letters',
        angle: DOWN,
        spread: 0.15,
        speed: [5, 30],
        gravity: 300,
      },
      smoke('#4a030a', { count: 14, opacity: 0.8 }),
    ],
  },
  decay: {
    text: ['#e2e0cf', '#7d7f63'],
    halo: '#3a3d2a',
    entrance: 'fade',
    swarms: [
      {
        sprite: 'shard',
        colors: ['#8d8f7a', '#6a6c58', '#b5b59d'],
        count: 90,
        size: [3, 9],
        life: [1.3, 2.6],
        spawn: 'letters',
        angle: DOWN,
        spread: 1.6,
        speed: [8, 40],
        gravity: 30,
        turbulence: 50,
        spin: 2,
        opacity: 0.85,
      },
      smoke('#39402a', { count: 14, opacity: 0.6, spread: ALL }),
    ],
  },
  magic: {
    text: ['#f6e6ff', '#a56bf0'],
    halo: '#7b3ff2',
    entrance: 'gather',
    extra: 'ring',
    swarms: [
      {
        sprite: 'star',
        colors: ['#c79bff', '#7fd8ff', '#ff9be8'],
        count: 80,
        size: [8, 26],
        life: [1, 2.2],
        spawn: 'ring',
        angle: 0,
        spread: ALL,
        speed: [10, 40],
        swirl: 260,
        pull: 110,
        spin: 1.5,
        light: true,
      },
    ],
  },
  steel: {
    text: ['#ffffff', '#9aa7b8'],
    halo: '#ffb14a',
    entrance: 'shake',
    extra: 'flash',
    swarms: [
      {
        sprite: 'streak',
        colors: ['#ffd9a0', '#ffb14a', '#fff3dc'],
        count: 110,
        size: [12, 38],
        life: [0.35, 0.95],
        spawn: 'letters',
        angle: UP,
        spread: ALL,
        speed: [220, 620],
        gravity: 700,
        drag: 1.2,
        light: true,
        burstAt: 0.12,
      },
      {
        sprite: 'ember',
        colors: ['#ffb14a', '#ff7a2b'],
        count: 30,
        size: [4, 10],
        life: [0.8, 1.6],
        spawn: 'letters',
        angle: UP,
        spread: ALL,
        speed: [60, 260],
        gravity: 480,
        light: true,
        burstAt: 0.12,
      },
    ],
  },
  gold: {
    text: ['#fff6cf', '#d99a1e'],
    halo: '#c8860a',
    entrance: 'rise',
    swarms: [
      {
        sprite: 'coin',
        colors: ['#e0a526', '#f3c64c', '#c4861a'],
        count: 42,
        size: [10, 22],
        life: [1, 2],
        spawn: 'top',
        angle: DOWN,
        spread: 0.2,
        speed: [160, 320],
        gravity: 260,
        spin: 6,
      },
      {
        sprite: 'star',
        colors: ['#ffe9a3'],
        count: 34,
        size: [10, 28],
        life: [0.5, 1.1],
        spawn: 'letters',
        angle: UP,
        spread: ALL,
        speed: [2, 14],
        light: true,
      },
    ],
  },
  joy: {
    text: ['#fffbe6', '#ffb84d'],
    halo: '#ff7eb3',
    entrance: 'drop',
    swarms: [
      {
        sprite: 'petal',
        colors: ['#ff6b8b', '#ffd166', '#5fd3a5', '#6aa9ff', '#c58bff'],
        count: 120,
        size: [6, 15],
        life: [1.3, 2.6],
        spawn: 'letters',
        angle: UP,
        spread: 2.2,
        speed: [160, 460],
        gravity: 330,
        drag: 1.1,
        turbulence: 60,
        spin: 8,
        burstAt: 0.14,
      },
    ],
  },
  warmth: {
    text: ['#fff0e0', '#ff9e7a'],
    halo: '#e0604a',
    entrance: 'fade',
    swarms: [
      {
        sprite: 'glow',
        colors: ['#ffb38a', '#ff8f8f', '#ffd9a8'],
        count: 46,
        size: [24, 80],
        life: [1.6, 2.8],
        spawn: 'field',
        angle: UP,
        spread: 0.8,
        speed: [10, 34],
        turbulence: 12,
        opacity: 0.6,
        light: true,
      },
    ],
  },
  mist: {
    text: ['#f2f5f7', '#a9b8c0'],
    halo: '#6f8089',
    entrance: 'waver',
    swarms: [
      smoke('#c3cfd6', {
        count: 34,
        size: [220, 460],
        life: [1.8, 3],
        spawn: 'field',
        angle: 0,
        spread: 0.3,
        speed: [20, 60],
        opacity: 0.4,
      }),
    ],
  },
  sand: {
    text: ['#fbeecb', '#c9a25a'],
    halo: '#8a6a2c',
    entrance: 'gather',
    swarms: [
      {
        sprite: 'ember',
        colors: ['#e8c684', '#d1a85c', '#f6e2b4'],
        count: 220,
        size: [3, 8],
        life: [0.8, 1.8],
        spawn: 'letters',
        angle: 0,
        spread: 0.5,
        speed: [40, 220],
        turbulence: 70,
        gravity: 25,
        opacity: 0.9,
      },
    ],
  },
  road: {
    text: ['#fdf6e6', '#d0a878'],
    halo: '#8d6b45',
    entrance: 'slide',
    swarms: [
      {
        sprite: 'streak',
        colors: ['#e7d3b0', '#c9a97c', '#ffffff'],
        count: 80,
        size: [50, 170],
        life: [0.5, 1],
        spawn: 'left',
        angle: 0,
        spread: 0.05,
        speed: [900, 1700],
        opacity: 0.5,
      },
      smoke('#7a6449', { count: 12, angle: 0, spread: 0.5, speed: [40, 120], opacity: 0.5 }),
    ],
  },
  ink: {
    text: ['#fbf3df', '#cdb98f'],
    halo: '#3a5a86',
    entrance: 'write',
    swarms: [
      {
        sprite: 'glyph',
        colors: ['#e9dcb8', '#b9c9e2', '#fff8e6'],
        count: 70,
        size: [12, 30],
        life: [1, 2.2],
        spawn: 'ring',
        angle: UP,
        spread: ALL,
        speed: [8, 40],
        pull: 45,
        turbulence: 26,
        spin: 0.6,
        opacity: 0.8,
      },
    ],
  },
  bind: {
    text: ['#e9eef2', '#7f8c98'],
    halo: '#3d4a57',
    entrance: 'gather',
    extra: 'flash',
    swarms: [
      {
        sprite: 'link',
        colors: ['#8b98a5', '#66727e', '#aab6c1'],
        count: 64,
        size: [16, 34],
        life: [1.2, 2],
        spawn: 'ring',
        angle: 0,
        spread: ALL,
        speed: [0, 20],
        pull: 420,
        drag: 1.4,
        spin: 1.4,
      },
    ],
  },
  machine: {
    text: ['#e6fffb', '#3ad1c0'],
    halo: '#0fa39a',
    entrance: 'scramble',
    extra: 'scan',
    swarms: [
      {
        sprite: 'bit',
        colors: ['#3ad1c0', '#8df3e6', '#2b8f9c'],
        count: 90,
        size: [4, 12],
        life: [0.5, 1.4],
        spawn: 'field',
        angle: UP,
        spread: 0,
        speed: [20, 120],
        opacity: 0.8,
        light: true,
      },
    ],
  },
  stars: {
    text: ['#ffffff', '#9cb8ff'],
    halo: '#4b6cf0',
    entrance: 'fade',
    swarms: [
      {
        sprite: 'star',
        colors: ['#ffffff', '#bcd0ff', '#ffe9c4'],
        count: 110,
        size: [5, 24],
        life: [1, 2.6],
        spawn: 'field',
        angle: 0,
        spread: ALL,
        speed: [2, 14],
        light: true,
      },
    ],
  },
};

/** Para lo que el diccionario no conoce: polvo dorado que forma las letras. */
export const NEUTRAL: ThemeLook = {
  text: ['#fff8e4', '#e2b866'],
  halo: '#b07a1e',
  entrance: 'gather',
  swarms: [
    {
      sprite: 'glow',
      colors: ['#ffe2a0', '#f3c46a'],
      count: 80,
      size: [4, 14],
      life: [0.8, 2],
      spawn: 'letters',
      angle: UP,
      spread: ALL,
      speed: [10, 60],
      turbulence: 30,
      light: true,
    },
  ],
};
