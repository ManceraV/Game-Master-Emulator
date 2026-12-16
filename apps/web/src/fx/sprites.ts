/**
 * Dibujos pequeños de los efectos (chispas, hojas, gotas…), hechos con canvas y guardados: cada
 * partícula solo copia el suyo. Todo es de dibujo propio.
 */
export type SpriteKind =
  | 'glow'
  | 'ember'
  | 'smoke'
  | 'flame'
  | 'streak'
  | 'star'
  | 'leaf'
  | 'petal'
  | 'flake'
  | 'shard'
  | 'drop'
  | 'coin'
  | 'bit'
  | 'link'
  | 'glyph';

export const SPRITE_PX = 64;
const R = SPRITE_PX / 2;
const GLYPHS = 'abcdefghijlmnopqrstuvxyz&§ßæþðſ';

const cache = new Map<string, HTMLCanvasElement>();

/** Color `#rrggbb` con transparencia. */
export function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${String(n >> 16)}, ${String((n >> 8) & 255)}, ${String(n & 255)}, ${String(a)})`;
}

type Ctx = CanvasRenderingContext2D;

function radial(ctx: Ctx, stops: readonly (readonly [number, string])[]): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(-R, -R, SPRITE_PX, SPRITE_PX);
}

const DRAW: Readonly<Record<SpriteKind, (ctx: Ctx, color: string) => void>> = {
  glow: (ctx, c) => {
    radial(ctx, [
      [0, alpha('#ffffff', 0.9)],
      [0.12, alpha(c, 0.85)],
      [0.4, alpha(c, 0.25)],
      [1, alpha(c, 0)],
    ]);
  },
  ember: (ctx, c) => {
    radial(ctx, [
      [0, '#ffffff'],
      [0.22, alpha(c, 1)],
      [0.34, alpha(c, 0.35)],
      [1, alpha(c, 0)],
    ]);
  },
  smoke: (ctx, c) => {
    radial(ctx, [
      [0, alpha(c, 0.5)],
      [0.5, alpha(c, 0.22)],
      [1, alpha(c, 0)],
    ]);
  },
  flame: (ctx, c) => {
    // Lengua de fuego: ancha abajo y en punta arriba, sin borde.
    ctx.scale(0.62, 1);
    ctx.translate(0, R * 0.25);
    radial(ctx, [
      [0, alpha(c, 0.75)],
      [0.35, alpha(c, 0.4)],
      [0.7, alpha(c, 0.1)],
      [1, alpha(c, 0)],
    ]);
  },
  streak: (ctx, c) => {
    const g = ctx.createLinearGradient(-R, 0, R, 0);
    g.addColorStop(0, alpha(c, 0));
    g.addColorStop(0.75, alpha(c, 0.8));
    g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-R, 0);
    ctx.quadraticCurveTo(R * 0.6, -R * 0.12, R, 0);
    ctx.quadraticCurveTo(R * 0.6, R * 0.12, -R, 0);
    ctx.fill();
  },
  star: (ctx, c) => {
    radial(ctx, [
      [0, alpha(c, 0.55)],
      [0.5, alpha(c, 0.08)],
      [1, alpha(c, 0)],
    ]);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.9);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, '#ffffff');
    g.addColorStop(1, alpha(c, 0.6));
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 === 0 ? R * 0.9 : R * 0.13;
      const a = (i * Math.PI) / 4;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fill();
  },
  leaf: (ctx, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-R * 0.85, 0);
    ctx.quadraticCurveTo(0, -R * 0.75, R * 0.85, 0);
    ctx.quadraticCurveTo(0, R * 0.75, -R * 0.85, 0);
    ctx.fill();
    ctx.strokeStyle = alpha('#ffffff', 0.45);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-R * 0.95, 0);
    ctx.lineTo(R * 0.6, 0);
    ctx.stroke();
  },
  petal: (ctx, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(-R * 0.7, -R * 0.4, R * 1.4, R * 0.8, R * 0.35);
    ctx.fill();
  },
  flake: (ctx, c) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -R * 0.9);
      ctx.moveTo(-R * 0.22, -R * 0.72);
      ctx.lineTo(0, -R * 0.5);
      ctx.lineTo(R * 0.22, -R * 0.72);
      ctx.stroke();
      ctx.restore();
    }
  },
  shard: (ctx, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-R * 0.7, R * 0.4);
    ctx.lineTo(-R * 0.1, -R * 0.8);
    ctx.lineTo(R * 0.75, R * 0.15);
    ctx.lineTo(R * 0.05, R * 0.6);
    ctx.fill();
  },
  drop: (ctx, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.9);
    ctx.bezierCurveTo(R * 0.2, -R * 0.2, R * 0.55, 0, R * 0.55, R * 0.35);
    ctx.arc(0, R * 0.35, R * 0.55, 0, Math.PI);
    ctx.bezierCurveTo(-R * 0.55, 0, -R * 0.2, -R * 0.2, 0, -R * 0.9);
    ctx.fill();
    ctx.fillStyle = alpha('#ffffff', 0.5);
    ctx.beginPath();
    ctx.ellipse(-R * 0.2, R * 0.35, R * 0.1, R * 0.22, 0.3, 0, Math.PI * 2);
    ctx.fill();
  },
  coin: (ctx, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = alpha('#fff6cf', 0.9);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.52, 0, Math.PI * 2);
    ctx.stroke();
  },
  bit: (ctx, c) => {
    ctx.fillStyle = alpha(c, 0.3);
    ctx.fillRect(-R * 0.8, -R * 0.8, R * 1.6, R * 1.6);
    ctx.fillStyle = c;
    ctx.fillRect(-R * 0.45, -R * 0.45, R * 0.9, R * 0.9);
  },
  link: (ctx, c) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.78, R * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = alpha('#ffffff', 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -2, R * 0.78, R * 0.42, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  },
  glyph: (ctx, c) => {
    ctx.fillStyle = c;
    ctx.font = `600 ${String(SPRITE_PX * 0.8)}px "Fraunces Variable", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? 'a', 0, 0);
  },
};

/** El dibujo de un tipo y color; `variant` separa los que cambian (letras). */
export function sprite(kind: SpriteKind, color: string, variant = 0): HTMLCanvasElement {
  const key = `${kind}|${color}|${String(kind === 'glyph' ? variant % 12 : 0)}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_PX;
  canvas.height = SPRITE_PX;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.translate(R, R);
    DRAW[kind](ctx, color);
  }
  cache.set(key, canvas);
  return canvas;
}
