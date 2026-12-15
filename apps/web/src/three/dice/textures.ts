/**
 * Texturas de los dados: un atlas con el color de la resina y las etiquetas grabadas, y otro en
 * grises para el relieve. Glifos propios (Ojo, runa, icono de éxito): no se copia el arte de los
 * dados oficiales (D1).
 */
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Resin } from './palette.ts';
import { type DieKind, dieLabels } from './plan.ts';
import { type AtlasLayout, atlasLayout, type DieShape } from './shapes.ts';

const CELL = 160;
const FONT = '"Fraunces Variable", Georgia, "Times New Roman", serif';

/** Cuánto ocupa la etiqueta respecto a la celda, según la forma de la cara. */
const LABEL_SIZE: Readonly<Record<DieKind, number>> = {
  d4: 0.2,
  d6: 0.5,
  success: 0.5,
  d8: 0.34,
  d10: 0.3,
  tens: 0.28,
  units: 0.34,
  d12: 0.34,
  feat: 0.34,
  d20: 0.3,
};

type Ctx = CanvasRenderingContext2D;

function drawEye(ctx: Ctx, size: number, color: string, ink: string): void {
  const w = size * 0.62;
  const h = size * 0.3;
  ctx.save();
  ctx.lineWidth = size * 0.05;
  ctx.strokeStyle = ink;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.quadraticCurveTo(0, -h * 1.6, w, 0);
  ctx.quadraticCurveTo(0, h * 1.6, -w, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0b0a0c';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.07, h * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Runa de diseño propio: un asta con dos ramas en punta de flecha y una barra. */
function drawRune(ctx: Ctx, size: number, ink: string): void {
  const s = size * 0.5;
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = size * 0.09;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s);
  ctx.moveTo(-s * 0.62, -s * 0.28);
  ctx.lineTo(0, -s * 0.85);
  ctx.lineTo(s * 0.62, -s * 0.28);
  ctx.moveTo(-s * 0.45, s * 0.35);
  ctx.lineTo(s * 0.45, s * 0.35);
  ctx.stroke();
  ctx.restore();
}

/** Icono de éxito: estrella de ocho puntas propia. */
function drawStar(ctx: Ctx, size: number, ink: string): void {
  const outer = size * 0.5;
  const inner = outer * 0.42;
  ctx.save();
  ctx.fillStyle = ink;
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Puntos de un d6 clásico. */
function drawPips(ctx: Ctx, n: number, size: number, ink: string): void {
  const d = size * 0.3;
  const spots: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [
      [-d, -d],
      [d, d],
    ],
    3: [
      [-d, -d],
      [0, 0],
      [d, d],
    ],
    4: [
      [-d, -d],
      [d, -d],
      [-d, d],
      [d, d],
    ],
    5: [
      [-d, -d],
      [d, -d],
      [0, 0],
      [-d, d],
      [d, d],
    ],
    6: [
      [-d, -d],
      [d, -d],
      [-d, 0],
      [d, 0],
      [-d, d],
      [d, d],
    ],
  };
  ctx.save();
  ctx.fillStyle = ink;
  for (const [x, y] of spots[n] ?? []) {
    ctx.beginPath();
    ctx.arc(x, y, size * (n === 1 ? 0.13 : 0.085), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawText(ctx: Ctx, text: string, size: number, ink: string): void {
  ctx.save();
  ctx.fillStyle = ink;
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.04);
  // 6 y 9 subrayados, como en los dados de verdad.
  if (text === '6' || text === '9') {
    const w = ctx.measureText(text).width;
    ctx.fillRect(-w / 2, size * 0.42, w, size * 0.07);
  }
  ctx.restore();
}

function drawLabel(ctx: Ctx, kind: DieKind, label: string, size: number, resin: Resin): void {
  if (label === 'eye') drawEye(ctx, size * 1.25, resin.accent ?? resin.ink, resin.ink);
  else if (label === 'rune') drawRune(ctx, size * 1.15, resin.ink);
  else if (label === 'icon') {
    drawText(ctx, '6', size * 0.78, resin.ink);
    ctx.save();
    ctx.translate(size * 0.48, -size * 0.42);
    drawStar(ctx, size * 0.5, resin.ink);
    ctx.restore();
  } else if (kind === 'd6') drawPips(ctx, Number(label), size * 1.6, resin.ink);
  else drawText(ctx, label, size, resin.ink);
}

/** Dibuja el atlas; `relief` lo pinta en grises (blanco = superficie, negro = grabado). */
function paintAtlas(
  shape: DieShape,
  layout: AtlasLayout,
  resin: Resin,
  relief: boolean,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = layout.cols * CELL;
  canvas.height = layout.rows * CELL;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const paint: Resin = relief ? { body: '#ffffff', ink: '#000000', accent: '#202020' } : resin;
  ctx.fillStyle = paint.body;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const labels = dieLabels(shape.kind);
  const size = CELL * LABEL_SIZE[shape.kind];
  layout.faces.forEach((face, f) => {
    const col = face.cell % layout.cols;
    const row = Math.floor(face.cell / layout.cols);
    const cx = (col + 0.5) * CELL;
    const cy = (row + 0.5) * CELL;
    if (shape.readAt === 'vertex') {
      // d4: cada esquina lleva el valor del vértice, con el pie hacia el centro.
      const ids = shape.faces[f] ?? [];
      face.points.forEach(([x, y], k) => {
        const vertex = ids[k] ?? 0;
        const value = shape.valueAt[vertex] ?? 0;
        const dx = x - 0.5;
        const dy = -(y - 0.5);
        ctx.save();
        ctx.translate(cx + dx * CELL * 0.55, cy + dy * CELL * 0.55);
        ctx.rotate(Math.atan2(dx, -dy));
        drawText(ctx, labels[value] ?? '', size, paint.ink);
        ctx.restore();
      });
      return;
    }
    const value = shape.valueAt[f] ?? 0;
    ctx.save();
    ctx.translate(cx, cy);
    drawLabel(ctx, shape.kind, labels[value] ?? '', size, paint);
    ctx.restore();
  });
  return canvas;
}

export interface DieTextures {
  map: CanvasTexture;
  bump: CanvasTexture;
  layout: AtlasLayout;
}

const textureCache = new Map<string, DieTextures>();

export function dieTextures(shape: DieShape, resin: Resin): DieTextures {
  const key = `${shape.kind}|${resin.body}|${resin.ink}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const layout = atlasLayout(shape);
  const map = new CanvasTexture(paintAtlas(shape, layout, resin, false));
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const bump = new CanvasTexture(paintAtlas(shape, layout, resin, true));
  const textures = { map, bump, layout };
  textureCache.set(key, textures);
  return textures;
}
