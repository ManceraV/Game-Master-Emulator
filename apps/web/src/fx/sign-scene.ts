/**
 * Los signos (docs/09 §7): éxito, fracaso, sus versiones grandes, la runa de Gandalf y el Ojo de
 * Sauron. Dibujos propios: la runa es la misma que llevan los dados 3D de la app.
 */
import type { EventTone as Tone } from '@gme/content';
import type { Sign } from './cues.ts';
import { type Box, type Frame, type Home, ParticleField } from './particles.ts';
import type { FxScene } from './scene.ts';
import { alpha, sprite } from './sprites.ts';
import type { Swarm } from './themes.ts';

type Ctx = CanvasRenderingContext2D;

const UP = -Math.PI / 2;
const DOWN = Math.PI / 2;
const ALL = Math.PI * 2;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const easeOut = (p: number): number => 1 - (1 - p) ** 3;

/** Velo: `center` y `edge` son las opacidades en el centro y en los bordes. */
function veil(ctx: Ctx, { w, h }: Frame, rgb: string, center: number, edge: number): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0, `rgba(${rgb}, ${String(center)})`);
  g.addColorStop(1, `rgba(${rgb}, ${String(edge)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function halo(ctx: Ctx, x: number, y: number, r: number, color: string, opacity: number): void {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha(color, opacity));
  g.addColorStop(0.45, alpha(color, opacity * 0.3));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function rays(ctx: Ctx, frame: Frame, t: number, color: string, opacity: number, n = 16): void {
  const reach = Math.max(frame.w, frame.h) * 0.62;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(frame.w / 2, frame.h / 2);
  ctx.rotate(t * 0.18);
  for (let i = 0; i < n; i += 1) {
    ctx.rotate(ALL / n);
    const g = ctx.createLinearGradient(0, 0, reach, 0);
    g.addColorStop(0, alpha(color, opacity * (0.7 + 0.3 * Math.sin(t * 2.2 + i * 2.1))));
    g.addColorStop(1, alpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(reach, -reach * 0.06);
    ctx.lineTo(reach, reach * 0.06);
    ctx.fill();
  }
  ctx.restore();
}

function ring(ctx: Ctx, frame: Frame, r: number, color: string, opacity: number, width = 5): void {
  if (opacity <= 0 || r <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = width * frame.k;
  ctx.strokeStyle = alpha(color, opacity);
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(frame.w / 2, frame.h / 2, r, 0, ALL);
  ctx.stroke();
  ctx.restore();
}

/** El centro de la pantalla, con una caja de `size` a cada lado. */
const around = (frame: Frame, size: number): Home => {
  const x = frame.w / 2;
  const y = frame.h / 2;
  return { center: { x, y }, boxes: [{ x: x - size, y: y - size, w: size * 2, h: size * 2 }] };
};

const spark = (over: Partial<Swarm>): Swarm => ({
  sprite: 'star',
  colors: ['#ffffff'],
  count: 60,
  size: [8, 26],
  life: [0.7, 1.5],
  spawn: 'letters',
  angle: UP,
  spread: ALL,
  speed: [120, 460],
  drag: 1.6,
  gravity: 120,
  light: true,
  ...over,
});

/** Estelas de un estallido, como un cohete que se abre. */
const burst = (colors: readonly string[], count: number, { k }: Frame): Swarm =>
  spark({
    sprite: 'streak',
    colors,
    count,
    size: [24 * k, 70 * k],
    speed: [160, 900],
    drag: 2.6,
    gravity: 150,
    life: [0.6, 1.3],
  });

// ── Éxito y fracaso ────────────────────────────────────────────────────────

const TONE_TIME: Readonly<Record<Tone, number>> = {
  success: 1.2,
  failure: 1.3,
  triumph: 2,
  disaster: 2,
};

interface Point {
  x: number;
  y: number;
}

/** Grietas desde el centro: siempre las mismas dentro de un efecto. */
function cracks(frame: Frame): Point[][] {
  const reach = Math.hypot(frame.w, frame.h) * 0.5;
  return Array.from({ length: 9 }, (_, i) => {
    let angle = (i / 9) * ALL + Math.random() * 0.5;
    let x = frame.w / 2;
    let y = frame.h / 2;
    const points = [{ x, y }];
    for (let far = 0; far < reach;) {
      const step = (26 + Math.random() * 60) * frame.k;
      angle += (Math.random() - 0.5) * 0.9;
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
      far += step;
      points.push({ x, y });
    }
    return points;
  });
}

function drawCracks(
  ctx: Ctx,
  fissures: readonly Point[][],
  grown: number,
  k: number,
  opacity: number,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = '#ff3a2a';
  for (const [color, width, glow] of [
    [alpha('#ff5a4a', 0.75 * opacity), 5, 22],
    [alpha('#120204', opacity), 2.5, 0],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * k;
    ctx.shadowBlur = glow;
    for (const line of fissures) {
      ctx.beginPath();
      for (const point of line.slice(0, Math.ceil(line.length * grown))) {
        ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function seedTone(tone: Tone, frame: Frame, field: ParticleField): void {
  const { w, h, k } = frame;
  const home = around(frame, 60 * k);
  const floor: Home = {
    center: home.center,
    boxes: [{ x: w * 0.15, y: h * 0.72, w: w * 0.7, h: 40 }],
  };
  switch (tone) {
    case 'success':
      field.add(
        spark({
          sprite: 'glow',
          colors: ['#a7efb0', '#ffe9a3', '#7fdc94'],
          count: 90,
          size: [12, 44],
          life: [0.6, 1.1],
          spread: 0.7,
          speed: [140, 420],
          gravity: -60,
          turbulence: 60,
        }),
        floor,
        0,
        0.5,
      );
      break;
    case 'triumph':
      field.add(burst(['#ffd25e', '#fff3cf', '#8fe8a0'], 130, frame), home, 0.1, 0.16);
      field.add(
        spark({ colors: ['#ffd25e', '#ffffff', '#8fe8a0'], count: 70, size: [10, 40] }),
        home,
        0.1,
        0.2,
      );
      field.add(
        spark({
          sprite: 'glow',
          colors: ['#ffe08a', '#b8f5bf'],
          count: 90,
          size: [12, 46],
          spread: 0.8,
          speed: [80, 280],
          gravity: -70,
          turbulence: 70,
        }),
        floor,
        0.1,
        1.2,
      );
      break;
    case 'failure':
      field.add(
        spark({
          sprite: 'shard',
          colors: ['#5d5f6b', '#8a8c98', '#7a4a4a'],
          count: 110,
          size: [7, 22],
          life: [0.8, 1.2],
          angle: DOWN,
          spread: 1.8,
          speed: [10, 90],
          gravity: 260,
          spin: 4,
          light: false,
        }),
        around(frame, 230 * k),
        0,
        0.35,
      );
      break;
    case 'disaster':
      field.add(
        spark({
          sprite: 'shard',
          colors: ['#2a1216', '#5a1c20', '#8f2a26', '#1a1a20'],
          count: 110,
          size: [8, 30],
          life: [1, 1.7],
          speed: [120, 520],
          gravity: 640,
          drag: 0.4,
          spin: 6,
          light: false,
        }),
        home,
        0.1,
        0.16,
      );
      field.add(
        spark({
          sprite: 'smoke',
          colors: ['#3a0a0c'],
          count: 18,
          size: [180, 380],
          life: [1.2, 1.8],
          speed: [10, 60],
          gravity: -20,
          opacity: 0.8,
          light: false,
        }),
        home,
        0,
        0.6,
      );
  }
}

function toneScene(ctx: Ctx, tone: Tone, frame: Frame, field: ParticleField): FxScene {
  const { w, h, k } = frame;
  const duration = TONE_TIME[tone];
  const fissures = tone === 'disaster' ? cracks(frame) : [];
  seedTone(tone, frame, field);
  return {
    duration,
    step: (t, dt) => {
      field.step(t, dt);
    },
    draw: (t, opacity) => {
      const left = (1 - t / duration) * opacity;
      const out = easeOut(clamp(t / (duration * 0.8)));
      const reach = Math.min(w, h) * 0.55;
      switch (tone) {
        case 'success':
          veil(ctx, frame, '6, 22, 12', 0.38 * opacity, 0.55 * opacity);
          halo(ctx, w / 2, h * 0.82, reach * 1.5, '#4fc470', 0.5 * opacity);
          ring(ctx, frame, reach * out, '#a7efb0', 0.8 * left);
          break;
        case 'triumph':
          veil(ctx, frame, '24, 15, 2', 0.84 * opacity, 0.92 * opacity);
          rays(ctx, frame, t, '#ffd060', 0.34 * opacity);
          halo(ctx, w / 2, h / 2, reach * 1.2 * out, '#ffd873', 0.55 * opacity);
          ring(ctx, frame, reach * out, '#ffe9a3', 0.9 * left, 7);
          ring(ctx, frame, reach * 1.5 * out, '#b8f5bf', 0.5 * left, 4);
          break;
        case 'failure':
          veil(ctx, frame, '14, 14, 24', 0.42 * opacity, 0.78 * opacity);
          ring(ctx, frame, reach * (1 - out * 0.85), '#8d90a8', 0.6 * out * left, 4);
          break;
        case 'disaster':
          veil(ctx, frame, '24, 2, 4', 0.58 * opacity, 0.88 * opacity);
          halo(ctx, w / 2, h / 2, reach * 1.1 * out, '#c4161c', 0.5 * opacity);
      }
      field.draw(ctx, t, true, opacity);
      drawCracks(ctx, fissures, easeOut(clamp(t / 0.4)), k, opacity);
      field.draw(ctx, t, false, opacity);
    },
  };
}

// ── The One Ring ───────────────────────────────────────────────────────────

function caption(
  ctx: Ctx,
  frame: Frame,
  text: string | null,
  y: number,
  color: string,
  opacity: number,
): void {
  if (!text || opacity <= 0) return;
  const px = Math.round(Math.max(20, 30 * frame.k));
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = `600 ${String(px)}px "Fraunces Variable", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 12;
  ctx.fillText(text, frame.w / 2, y);
  ctx.restore();
}

/** Trazos de la runa, en unidades de su media altura: asta, ramas y barra. */
const RUNE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0, 1],
    [0, -1],
  ],
  [
    [-0.62, -0.28],
    [0, -0.85],
    [0.62, -0.28],
  ],
  [
    [-0.45, 0.35],
    [0.45, 0.35],
  ],
];

/** Un trazo tras otro, como si alguien la escribiera con la punta de una vara. */
function drawRune(ctx: Ctx, frame: Frame, size: number, t: number, opacity: number): void {
  ctx.save();
  ctx.translate(frame.w / 2, frame.h / 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha('#fffdf2', opacity);
  ctx.shadowColor = '#ffd873';
  ctx.shadowBlur = 34;
  ctx.lineWidth = size * 0.17;
  RUNE.forEach((stroke, i) => {
    const p = easeOut(clamp((t - i * 0.18) / 0.26));
    if (p <= 0) return;
    const length = stroke.reduce((sum, [x, y], n) => {
      const before = stroke[n - 1];
      return before ? sum + Math.hypot(x - before[0], y - before[1]) * size : sum;
    }, 0);
    ctx.setLineDash([length * p, length * 2]);
    ctx.beginPath();
    for (const [x, y] of stroke) ctx.lineTo(x * size, y * size);
    ctx.stroke();
  });
  ctx.restore();
}

/** La runa de Gandalf se dibuja con luz y estalla en fuegos artificiales. */
function runeScene(ctx: Ctx, frame: Frame, field: ParticleField, text: string | null): FxScene {
  const { w, h, k } = frame;
  const size = 105 * k;
  const drawn = 0.6;
  const firework = (colors: string[], at: number, dx: number, dy: number, count: number): void => {
    const x = w / 2 + dx * w;
    const y = h / 2 + dy * h;
    const from: Home = { center: { x, y }, boxes: [{ x: x - 4, y: y - 4, w: 8, h: 8 }] };
    field.add(burst(colors, count, frame), from, at, at + 0.05);
    field.add(
      spark({
        colors,
        count: count * 0.4,
        size: [10, 36],
        speed: [60, 480],
        drag: 2,
        gravity: 130,
      }),
      from,
      at,
      at + 0.05,
    );
  };
  field.add(
    spark({
      sprite: 'ember',
      colors: ['#fff3cf', '#ffd873'],
      count: 50,
      speed: [10, 90],
      size: [5, 14],
    }),
    around(frame, size * 0.5),
    0,
    drawn,
  );
  firework(['#fff3cf', '#ffd873', '#ffffff'], drawn, 0, 0, 120);
  firework(['#6fb4ff', '#cfe6ff'], drawn + 0.35, -0.27, -0.2, 90);
  firework(['#7fe89a', '#ffd25e'], drawn + 0.65, 0.28, -0.16, 90);
  return {
    duration: 2.6,
    step: (t, dt) => {
      field.step(t, dt);
    },
    draw: (t, opacity) => {
      veil(ctx, frame, '7, 11, 30', 0.88 * opacity, 0.95 * opacity);
      const lit = clamp((t - drawn * 0.7) / 0.35);
      const blast = clamp((t - drawn) / 0.9);
      rays(ctx, frame, t, '#ffdf95', 0.34 * lit * opacity, 18);
      halo(ctx, w / 2, h / 2, size * (1.6 + 1.6 * easeOut(lit)), '#ffe3a0', 0.75 * opacity);
      ring(ctx, frame, size * 4 * easeOut(blast), '#fff3cf', 0.7 * (1 - blast) * lit * opacity);
      drawRune(ctx, frame, size, t, opacity);
      field.draw(ctx, t, false, opacity);
      caption(ctx, frame, text, h / 2 + size * 1.75, '#fff3cf', lit * opacity);
    },
  };
}

/** Hacia dónde mira el Ojo (−1 izquierda, 1 derecha): busca, y al final te encuentra. */
function gaze(t: number): number {
  const ease = (p: number): number => {
    const x = clamp(p);
    return x * x * (3 - 2 * x);
  };
  return -0.5 * ease((t - 0.65) / 0.2) + ease((t - 1.05) / 0.28) - 0.5 * ease((t - 1.55) / 0.2);
}

interface EyeShape {
  rx: number;
  ry: number;
  /** Cuánto está abierto (0-1). */
  open: number;
}

/** El iris y la pupila, recortados por los párpados. */
function drawEyeball(ctx: Ctx, { rx, ry, open }: EyeShape, t: number, k: number): void {
  const lid = ry * 2 * open;
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.quadraticCurveTo(0, -lid, rx, 0);
  ctx.quadraticCurveTo(0, lid, -rx, 0);
  ctx.closePath();
  ctx.shadowColor = '#ff5a12';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#3a0800';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.clip();

  const look = gaze(t) * rx * 0.34;
  const iris = ctx.createRadialGradient(look, 0, rx * 0.03, look, 0, rx * 0.95);
  iris.addColorStop(0, '#fff3b8');
  iris.addColorStop(0.18, '#ffc23d');
  iris.addColorStop(0.42, '#ff7a12');
  iris.addColorStop(0.72, '#b92404');
  iris.addColorStop(1, '#2e0500');
  ctx.fillStyle = iris;
  ctx.fillRect(-rx, -ry * 1.2, rx * 2, ry * 2.4);
  // Vetas de fuego del iris, que ondulan.
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 1.6 * k;
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * ALL + Math.sin(t * 2 + i * 1.7) * 0.05;
    const r = rx * (0.4 + 0.3 * Math.abs(Math.sin(i * 12.9 + t * 1.4)));
    ctx.strokeStyle = alpha(i % 3 ? '#ff8a1c' : '#ffe08a', 0.3);
    ctx.beginPath();
    ctx.moveTo(look + Math.cos(a) * rx * 0.1, Math.sin(a) * ry * 0.5);
    ctx.lineTo(look + Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  // Pupila: una rendija negra que late.
  ctx.fillStyle = '#050101';
  ctx.shadowColor = '#ffb03a';
  ctx.shadowBlur = 22;
  const slit = rx * (0.055 + 0.015 * Math.sin(t * 4));
  ctx.beginPath();
  ctx.moveTo(look, -ry * 0.94);
  ctx.quadraticCurveTo(look + slit * 2, 0, look, ry * 0.94);
  ctx.quadraticCurveTo(look - slit * 2, 0, look, -ry * 0.94);
  ctx.fill();
}

/** Brasas pegadas a los párpados: el borde no se ve recortado. */
function drawLids(ctx: Ctx, { rx, ry, open }: EyeShape, t: number, k: number, opacity: number) {
  const coal = sprite('flame', '#ff7a1c');
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.28 * opacity;
  for (let i = 0; i <= 110; i += 1) {
    const s = (i / 110) * 2 - 1;
    const y = ry * open * (1 - s * s);
    const size = (44 + 18 * Math.sin(t * 9 + i * 2.3)) * k;
    for (const side of [-1, 1]) {
      ctx.drawImage(coal, s * rx - size / 2, side * y - size / 2, size, size);
    }
  }
}

/** El Ojo de Sauron se abre entre llamas, busca y se cierra. */
function eyeScene(ctx: Ctx, frame: Frame, field: ParticleField, text: string | null): FxScene {
  const { w, h, k } = frame;
  const duration = 2.7;
  const rx = Math.min(w * 0.4, 270 * k);
  const ry = rx * 0.5;
  const center = { x: w / 2, y: h / 2 };
  // Las llamas salen de los párpados.
  const rim: Box[] = Array.from({ length: 26 }, (_, i) => {
    const s = (i / 25) * 2 - 1;
    const y = center.y - ry * (1 - s * s) * 0.92;
    return { x: center.x + s * rx - 8, y: y - 6, w: 16, h: 12 };
  });
  const flame = (over: Partial<Swarm>): Swarm =>
    spark({
      sprite: 'ember',
      colors: ['#ffd27a', '#ff7a1c', '#ff3a0a'],
      count: 260,
      size: [10, 46],
      life: [0.35, 0.9],
      spread: 0.7,
      speed: [40, 170],
      gravity: -190,
      turbulence: 160,
      drag: 0.3,
      ...over,
    });
  field.add(flame({ count: 120, size: [8, 30] }), { center, boxes: rim }, 0.12, duration - 0.6);
  // Las lenguas de fuego: grandes, suaves y encimadas.
  field.add(
    flame({
      sprite: 'flame',
      colors: ['#ff8a1c', '#ff5a0a', '#e02a02', '#ffb03a'],
      count: 420,
      size: [60, 170],
      life: [0.35, 0.8],
      spread: 0.35,
      speed: [60, 210],
      opacity: 0.6,
    }),
    { center, boxes: rim },
    0.1,
    duration - 0.55,
  );
  field.add(
    flame({ count: 90, angle: DOWN, gravity: -40, size: [8, 26], speed: [10, 60] }),
    { center, boxes: rim.map((b) => ({ ...b, y: 2 * center.y - b.y - b.h })) },
    0.12,
    duration - 0.6,
  );
  field.add(
    spark({
      sprite: 'smoke',
      colors: ['#1c0502'],
      count: 20,
      size: [260, 480],
      life: [1.4, 2.2],
      speed: [10, 40],
      gravity: -30,
      opacity: 0.9,
      light: false,
    }),
    around(frame, rx),
    0,
    1.2,
  );
  return {
    duration,
    step: (t, dt) => {
      field.step(t, dt);
    },
    draw: (t, opacity) => {
      const open = easeOut(clamp((t - 0.1) / 0.5)) * easeOut(clamp((duration - 0.15 - t) / 0.35));
      const eye: EyeShape = { rx, ry, open };
      veil(ctx, frame, '14, 2, 0', 0.8 * opacity, 0.94 * opacity);
      field.draw(ctx, t, true, opacity);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beat = 1 + 0.05 * Math.sin(t * 7);
      halo(ctx, center.x, center.y, rx * 2.1 * beat, '#ff4a10', 0.55 * opacity);
      ctx.restore();
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.globalAlpha = opacity;
      drawEyeball(ctx, eye, t, k);
      ctx.restore();
      ctx.save();
      ctx.translate(center.x, center.y);
      drawLids(ctx, eye, t, k, opacity);
      ctx.restore();
      field.draw(ctx, t, false, opacity);
      caption(ctx, frame, text, center.y + ry * 1.2 + 46 * k, '#ffc98a', open * opacity);
    },
  };
}

export function signScene(
  ctx: Ctx,
  sign: Sign,
  frame: Frame,
  ratio: number,
  text: string | null,
): FxScene {
  const field = new ParticleField(frame, ratio);
  if (sign === 'rune') return runeScene(ctx, frame, field, text);
  if (sign === 'eye') return eyeScene(ctx, frame, field, text);
  return toneScene(ctx, sign, frame, field);
}
