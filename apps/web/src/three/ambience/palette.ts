/**
 * Colores del ambiente de mesa (docs/09 §4). No importa Three.js: lo usan la escena, la capa y
 * los tests.
 *
 * La escena se pinta y luego se pasa a una gama de dos colores (`Band`): de la sombra a la luz
 * de la vela. Esa gama está hecha para que el texto que queda encima del fondo se siga leyendo:
 * en el tema oscuro, lo más claro de la escena no pasa de `DARK_CAP` de luminancia; en el claro,
 * lo más oscuro no baja de `LIGHT_FLOOR`. Los tests lo comprueban contra los colores de la app.
 */

export type AmbienceTheme = 'dark' | 'light';
export type Accent = 'amber' | 'cyan' | 'crimson' | 'emerald' | 'violet' | 'slate';
export const ACCENTS: readonly Accent[] = [
  'amber',
  'cyan',
  'crimson',
  'emerald',
  'violet',
  'slate',
];

/** Color en sRGB, cada canal de 0 a 1. */
export type Rgb = readonly [number, number, number];

export interface Band {
  /** Lo más oscuro de la escena (sombra). */
  low: Rgb;
  /** Lo más claro (la llama). */
  high: Rgb;
}

/** Estado de ánimo de la escena: nivel de tensión y pulsos que se apagan solos, de 0 a 1. */
export interface Mood {
  level: number;
  gust: number;
  ember: number;
  glow: number;
}

export const CALM: Mood = { level: 0, gust: 0, ember: 0, glow: 0 };

/** Luminancia máxima de la escena en el tema oscuro (el fondo de la app tiene ~0,006). */
export const DARK_CAP = 0.034;
/** Luminancia mínima en el tema claro (el fondo de la app tiene ~0,87). */
export const LIGHT_FLOOR = 0.64;
/** Extremos fijos: más oscuro que el fondo oscuro y más claro que el claro (más contraste). */
const DARK_LOW = '#0a0d11';
const LIGHT_HIGH = '#fbf6ec';

/** Luz de la vela según el género: cálida en fantasía, fría en ciencia ficción… */
const GLOW: Readonly<Record<Accent, string>> = {
  amber: '#ffae5c',
  cyan: '#8fd8e8',
  crimson: '#ff8a70',
  emerald: '#b8e0a0',
  violet: '#d0aef5',
  slate: '#e0d6c6',
};
/** Hacia donde va la luz cuando sube la tensión, y en los pulsos. */
const COLD = '#7a90b4';
/** Sombra del tema claro: pardo neutro, apenas teñido por la vela. */
const SHADE = '#a8977a';
const EMBER = '#ff3a1c';
const WARM_WHITE = '#ffe2b0';

// ── Conversión y luminancia (WCAG 2) ────────────────────────────────────────

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export const linear = (rgb: Rgb): Rgb => [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])];
export const srgb = (lin: Rgb): Rgb => [toSrgb(lin[0]), toSrgb(lin[1]), toSrgb(lin[2])];

/** Luminancia relativa de un color sRGB. */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = linear(rgb);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function mixLinear(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * El mismo tono con la luminancia pedida (en lineal, donde la luminancia es una suma): si sobra,
 * se escala hacia el negro; si falta, se mezcla con blanco. Así nunca se recorta un canal.
 */
function atLuminance(lin: Rgb, target: number): Rgb {
  const l = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  if (l >= target) {
    const k = l === 0 ? 0 : target / l;
    return [lin[0] * k, lin[1] * k, lin[2] * k];
  }
  const s = (target - l) / (1 - l);
  return mixLinear(lin, [1, 1, 1], s);
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * Color de la luz de la vela (lineal): el del género, más frío con la tensión, rojizo con un
 * pulso de brasa y más blanco con uno de brillo.
 */
export function candleLight(accent: Accent, mood: Mood): Rgb {
  let c = linear(hexToRgb(GLOW[accent]));
  c = mixLinear(c, linear(hexToRgb(COLD)), clamp01(mood.level) * 0.55);
  c = mixLinear(c, linear(hexToRgb(EMBER)), clamp01(mood.ember) * 0.75);
  c = mixLinear(c, linear(hexToRgb(WARM_WHITE)), clamp01(mood.glow) * 0.5);
  return c;
}

/** Gama de la escena para un tema, un género y un estado de ánimo. */
export function bandFor(theme: AmbienceTheme, accent: Accent, mood: Mood): Band {
  const light = candleLight(accent, mood);
  if (theme === 'dark') {
    return { low: hexToRgb(DARK_LOW), high: srgb(atLuminance(light, DARK_CAP)) };
  }
  const shade = mixLinear(linear(hexToRgb(SHADE)), light, 0.2);
  return { low: srgb(atLuminance(shade, LIGHT_FLOOR)), high: hexToRgb(LIGHT_HIGH) };
}

/**
 * Luminancia extrema de cualquier punto de la gama: la escena mezcla los dos extremos canal a
 * canal, así que el peor caso es la «esquina» con el canal más claro (u oscuro) de cada uno.
 */
export function bandExtreme(band: Band, theme: AmbienceTheme): Rgb {
  const pick = theme === 'dark' ? Math.max : Math.min;
  return [
    pick(band.low[0], band.high[0]),
    pick(band.low[1], band.high[1]),
    pick(band.low[2], band.high[2]),
  ];
}

// ── Nivel de tensión ────────────────────────────────────────────────────────

/** Mythic: Caos 1 → 0 (calma), 9 → 1. */
export function levelFromChaos(chaosFactor: number): number {
  return clamp01((chaosFactor - 1) / 8);
}

/**
 * The One Ring: cuánto falta para la Caza. Desde la Conciencia inicial (0) hasta el umbral (1);
 * tras una Revelación vuelve a la inicial y el ambiente se calma.
 */
export function levelFromEye(eye: {
  current: number;
  starting: number;
  threshold: number;
}): number {
  const span = eye.threshold - eye.starting;
  if (span <= 0) return 1;
  return clamp01((eye.current - eye.starting) / span);
}

export function isAccent(value: string): value is Accent {
  return (ACCENTS as readonly string[]).includes(value);
}
