/** Las palabras de inspiración aparecen hechas de lo que evocan (docs/09 §7). */
import type { FxWord } from './cues.ts';
import { type Box, type Frame, type Home, ParticleField } from './particles.ts';
import type { FxScene } from './scene.ts';
import { alpha } from './sprites.ts';
import { NEUTRAL, type Swarm, type ThemeLook, THEMES } from './themes.ts';

const FONT = '"Fraunces Variable", Georgia, serif';
const MAX_PX = 104;
const MIN_PX = 26;
/** Cuánto tarda en entrar cada línea tras la anterior. */
const LINE_DELAY = 0.4;
const ENTER = 0.5;
const SCRAMBLE = '01<>/#=+*ABCDEF789';

type Ctx = CanvasRenderingContext2D;

/** Alrededor de una palabra enorme, las partículas tienen que ser grandes y muchas. */
const abundant = (swarm: Swarm): Swarm =>
  swarm.sprite === 'smoke' || swarm.sprite === 'flame'
    ? swarm
    : {
        ...swarm,
        count: swarm.count * 1.6,
        size: [swarm.size[0] * 1.3, swarm.size[1] * 1.6],
      };

interface Letter {
  char: string;
  image: HTMLCanvasElement;
  x: number;
  y: number;
  seed: number;
}
interface Line {
  look: ThemeLook;
  letters: Letter[];
  px: number;
  delay: number;
  home: Home;
  width: number;
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (p: number): number => 1 - (1 - p) ** 3;
const bounce = (p: number): number =>
  p < 0.6 ? (p / 0.6) ** 2 : 1 - 0.14 * Math.sin(((p - 0.6) / 0.4) * Math.PI);

/** Una letra con su degradado y su resplandor, ya pintada: cada fotograma solo la copia. */
function letterImage(char: string, px: number, look: ThemeLook, ratio: number): HTMLCanvasElement {
  const side = Math.ceil(px * 2.2 * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(ratio, ratio);
  ctx.font = `600 ${String(px)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mid = side / ratio / 2;
  const fill = ctx.createLinearGradient(0, mid - px * 0.45, 0, mid + px * 0.4);
  fill.addColorStop(0, look.text[0]);
  fill.addColorStop(1, look.text[1]);
  ctx.fillStyle = fill;
  ctx.shadowColor = look.halo;
  ctx.shadowBlur = px * 0.45 * ratio;
  ctx.fillText(char, mid, mid);
  ctx.shadowBlur = px * 0.12 * ratio;
  ctx.fillText(char, mid, mid);
  return canvas;
}

function layout(ctx: Ctx, words: readonly FxWord[], frame: Frame, ratio: number): Line[] {
  const { w, h } = frame;
  const most = Math.min(MAX_PX, (h * 0.5) / (words.length * 1.3));
  const gap = 1.3;
  const sizes = words.map(({ text }) => {
    ctx.font = `600 100px ${FONT}`;
    const natural = ctx.measureText(text).width;
    return Math.max(MIN_PX, Math.min(most, (w * 0.86 * 100) / Math.max(1, natural)));
  });
  const total = sizes.reduce((sum, px) => sum + px * gap, 0);
  let top = h * 0.46 - total / 2;
  return words.map(({ text, theme }, n) => {
    const look = theme ? THEMES[theme] : NEUTRAL;
    const px = sizes[n] ?? MIN_PX;
    ctx.font = `600 ${String(px)}px ${FONT}`;
    const width = ctx.measureText(text).width;
    const left = (w - width) / 2;
    const y = top + (px * gap) / 2;
    top += px * gap;
    const chars = Array.from(text);
    const letters: Letter[] = [];
    const boxes: Box[] = [];
    let before = '';
    for (const char of chars) {
      const x0 = left + ctx.measureText(before).width;
      before += char;
      const x1 = left + ctx.measureText(before).width;
      if (char.trim() === '') continue;
      letters.push({
        char,
        image: letterImage(char, px, look, ratio),
        x: (x0 + x1) / 2,
        y,
        seed: Math.random() * 100,
      });
      boxes.push({ x: x0, y: y - px * 0.35, w: x1 - x0, h: px * 0.65 });
    }
    return {
      look,
      letters,
      px,
      delay: n * LINE_DELAY,
      home: { center: { x: w / 2, y }, boxes },
      width,
    };
  });
}

/** Dibujo de fondo de algunos temas: rayos de luz, anillo mágico, relámpago, ondas… */
function drawExtra(ctx: Ctx, line: Line, t: number, frame: Frame, opacity: number): void {
  const { look, home, width, px } = line;
  const { x, y } = home.center;
  const { w, h, k } = frame;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  switch (look.extra) {
    case 'rays': {
      ctx.translate(x, y);
      ctx.rotate(t * 0.12);
      const reach = Math.max(w, h) * 0.6;
      for (let i = 0; i < 14; i += 1) {
        ctx.rotate((Math.PI * 2) / 14);
        const flicker = 0.1 + 0.06 * Math.sin(t * 2 + i * 1.9);
        const g = ctx.createLinearGradient(0, 0, reach, 0);
        g.addColorStop(0, alpha(look.halo, flicker * opacity));
        g.addColorStop(1, alpha(look.halo, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(reach, -reach * 0.07);
        ctx.lineTo(reach, reach * 0.07);
        ctx.fill();
      }
      break;
    }
    case 'ring': {
      const r = (width / 2 + 40 * k) * easeOut(clamp(t / 0.8));
      ctx.translate(x, y);
      ctx.scale(1, 0.42);
      ctx.strokeStyle = alpha(look.halo, 0.75 * opacity);
      ctx.lineWidth = 2.5 * k;
      for (const [radius, speed, ticks] of [
        [r, 0.5, 24],
        [r * 1.14, -0.35, 16],
      ] as const) {
        ctx.save();
        ctx.rotate(t * speed);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < ticks; i += 1) {
          ctx.rotate((Math.PI * 2) / ticks);
          ctx.beginPath();
          ctx.moveTo(radius, 0);
          ctx.lineTo(radius + (i % 2 ? 8 : 16) * k, (i % 3 ? 5 : -7) * k);
          ctx.stroke();
        }
        ctx.restore();
      }
      break;
    }
    case 'bolt': {
      // Dos relámpagos con un segundo entre uno y otro: nunca un parpadeo rápido.
      for (const [n, at] of [0.3, 1.35].entries()) {
        const p = (t - at) / 0.45;
        if (p < 0 || p > 1) continue;
        const glow = (1 - p) ** 2 * opacity;
        ctx.fillStyle = alpha('#aebfff', 0.14 * glow);
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = alpha('#e6ecff', 0.95 * glow);
        ctx.shadowColor = '#8fa8ff';
        ctx.shadowBlur = 24;
        ctx.lineWidth = 3.5 * k;
        ctx.beginPath();
        let bx = x + (n ? 0.24 : -0.28) * w;
        let by = -10;
        ctx.moveTo(bx, by);
        for (let i = 0; by < y + px * 0.3; i += 1) {
          // Siempre el mismo zigzag: si cambiara en cada fotograma, temblaría.
          bx += Math.sin(i * 12.9898 + n * 78.2) * 34 * k;
          by += (22 + 18 * Math.abs(Math.sin(i * 4.1 + n))) * k;
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
      break;
    }
    case 'ripples': {
      ctx.lineWidth = 2 * k;
      for (let i = 0; i < 5; i += 1) {
        const p = (t - i * 0.45) / 1.3;
        if (p < 0 || p > 1) continue;
        ctx.strokeStyle = alpha('#8fd6ff', 0.6 * (1 - p) * opacity);
        ctx.beginPath();
        const at = x + Math.sin(i * 2.4) * width * 0.35;
        ctx.ellipse(at, y + px * 0.5, p * 200 * k, p * 34 * k, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'scan': {
      const at = y - px + ((t * 1.1) % 1) * px * 2;
      const g = ctx.createLinearGradient(0, at - 26 * k, 0, at + 3);
      g.addColorStop(0, alpha(look.text[1], 0));
      g.addColorStop(1, alpha(look.text[1], 0.4 * opacity));
      ctx.fillStyle = g;
      ctx.fillRect(x - width * 0.6, at - 26 * k, width * 1.2, 28 * k);
      break;
    }
    case 'flash': {
      const p = clamp((t - 0.3) / 0.5);
      if (t < 0.3 || p >= 1) break;
      const r = width * (0.5 + p * 0.3);
      ctx.translate(x, y);
      ctx.scale(1, 0.22);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, alpha(look.halo, 0.75 * (1 - p) * opacity));
      g.addColorStop(1, alpha(look.halo, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      break;
    }
    case undefined:
  }
  ctx.restore();
}

function drawLetters(
  ctx: Ctx,
  line: Line,
  t: number,
  frame: Frame,
  opacity: number,
  ratio: number,
) {
  const { k } = frame;
  const { entrance } = line.look;
  const step = entrance === 'write' || entrance === 'slide' ? 0.055 : 0.03;
  line.letters.forEach((letter, i) => {
    const p = clamp((t - i * step) / ENTER);
    if (p <= 0) return;
    const e = easeOut(p);
    let dx = 0;
    let dy = 0;
    let scale = 1;
    let turn = 0;
    let visible = e;
    let { image } = letter;
    switch (entrance) {
      case 'fade':
        scale = 1.12 - 0.12 * e;
        break;
      case 'rise':
        dy = 46 * k * (1 - e) + Math.sin(t * 5 + letter.seed) * 1.5 * k;
        break;
      case 'drop':
        dy = -150 * k * (1 - bounce(p));
        visible = clamp(p * 4);
        break;
      case 'slide':
        dx = -340 * k * (1 - e);
        break;
      case 'write':
        visible = clamp(p * 3);
        turn = -0.25 * (1 - e);
        break;
      case 'scramble':
        if (p < 0.85) {
          const n = Math.floor(t * 18 + letter.seed) % SCRAMBLE.length;
          image = scrambled(SCRAMBLE[n] ?? '0', line, ratio);
        }
        visible = clamp(p * 4);
        break;
      case 'gather':
        dx = Math.cos(letter.seed * 7) * 190 * k * (1 - e);
        dy = Math.sin(letter.seed * 5) * 130 * k * (1 - e);
        turn = (1 - e) * Math.sin(letter.seed) * 2;
        break;
      case 'waver':
        dy = Math.sin(t * 2.6 + i * 0.55) * line.px * 0.06;
        break;
      case 'shake': {
        const rest = 1 - clamp((t - 0.25) / 0.7);
        scale = 1 + 0.7 * (1 - e);
        dx = Math.sin(t * 61 + letter.seed) * 7 * k * rest;
        dy = Math.cos(t * 53 + letter.seed) * 6 * k * rest;
      }
    }
    const side = (image.width / ratio) * scale;
    ctx.save();
    ctx.globalAlpha = visible * opacity;
    ctx.translate(letter.x + dx, letter.y + dy);
    ctx.rotate(turn);
    ctx.drawImage(image, -side / 2, -side / 2, side, side);
    ctx.restore();
  });
}

const scrambledCache = new WeakMap<Line, Map<string, HTMLCanvasElement>>();
function scrambled(char: string, line: Line, ratio: number): HTMLCanvasElement {
  const cache = scrambledCache.get(line) ?? new Map<string, HTMLCanvasElement>();
  scrambledCache.set(line, cache);
  const image = cache.get(char) ?? letterImage(char, line.px, line.look, ratio);
  cache.set(char, image);
  return image;
}

export function wordsScene(
  ctx: Ctx,
  words: readonly FxWord[],
  frame: Frame,
  ratio: number,
): FxScene {
  const lines = layout(ctx, words, frame, ratio);
  const duration = 2.5 + (lines.length - 1) * LINE_DELAY;
  const field = new ParticleField(frame, ratio);
  for (const line of lines) {
    for (const swarm of line.look.swarms) {
      field.add(abundant(swarm), line.home, line.delay, duration - 0.7);
    }
  }
  const { w, h } = frame;
  return {
    duration,
    step: (t, dt) => {
      field.step(t, dt);
    },
    draw: (t, opacity) => {
      const veil = ctx.createRadialGradient(
        w / 2,
        h * 0.46,
        0,
        w / 2,
        h * 0.46,
        Math.max(w, h) * 0.6,
      );
      veil.addColorStop(0, `rgba(9, 7, 14, ${String(0.9 * opacity)})`);
      veil.addColorStop(1, `rgba(9, 7, 14, ${String(0.7 * opacity)})`);
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
      field.draw(ctx, t, true, opacity);
      for (const line of lines) drawExtra(ctx, line, t - line.delay, frame, opacity);
      for (const line of lines) drawLetters(ctx, line, t - line.delay, frame, opacity, ratio);
      field.draw(ctx, t, false, opacity);
    },
  };
}
