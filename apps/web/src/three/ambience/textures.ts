/**
 * Texturas del ambiente de mesa, pintadas en un `canvas` (sin descargas: la CSP solo permite el
 * propio origen). Todo es dibujo propio (D1).
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

function canvasTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Generador repetible: la mesa sale igual en cada visita. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Tablones de nogal con vetas, nudos y juntas oscuras. */
export function planksTexture(): CanvasTexture {
  const size = 1024;
  const planks = 6;
  const rand = seeded(7);
  const texture = canvasTexture(size, size, (ctx) => {
    const h = size / planks;
    for (let p = 0; p < planks; p += 1) {
      const y0 = p * h;
      const tone = 0.85 + rand() * 0.3;
      ctx.fillStyle = `rgb(${String(Math.round(62 * tone))}, ${String(Math.round(38 * tone))}, ${String(Math.round(22 * tone))})`;
      ctx.fillRect(0, y0, size, h);
      // Vetas largas que ondulan a lo largo del tablón.
      for (let i = 0; i < 46; i += 1) {
        const y = y0 + rand() * h;
        const amp = 1 + rand() * 5;
        const freq = 0.002 + rand() * 0.008;
        const phase = rand() * Math.PI * 2;
        const light = rand() < 0.45;
        ctx.strokeStyle = light
          ? `rgba(150, 100, 60, ${String(0.05 + rand() * 0.1)})`
          : `rgba(20, 10, 4, ${String(0.08 + rand() * 0.18)})`;
        ctx.lineWidth = 0.6 + rand() * 2.4;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 8) {
          const yy = y + Math.sin(x * freq + phase) * amp;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // Un nudo de vez en cuando.
      if (rand() < 0.7) {
        const kx = rand() * size;
        const ky = y0 + h * (0.3 + rand() * 0.4);
        for (let r = 3; r > 0; r -= 1) {
          ctx.fillStyle = `rgba(25, 12, 5, ${String(0.12 * r)})`;
          ctx.beginPath();
          ctx.ellipse(kx, ky, 9 * r, 3.5 * r, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Junta entre tablones y desgaste de los bordes.
      ctx.fillStyle = 'rgba(8, 4, 2, 0.85)';
      ctx.fillRect(0, y0, size, 3);
      ctx.fillStyle = 'rgba(160, 110, 70, 0.08)';
      ctx.fillRect(0, y0 + 3, size, 2);
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Hoja de notas: papel envejecido con líneas de letra ilegible (garabatos propios). */
export function notesTexture(): CanvasTexture {
  const w = 512;
  const h = 640;
  const rand = seeded(23);
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = '#d6c7a2';
    ctx.fillRect(0, 0, w, h);
    // Manchas suaves del papel.
    for (let i = 0; i < 40; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 20 + rand() * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(120, 90, 50, ${String(0.04 + rand() * 0.06)})`);
      g.addColorStop(1, 'rgba(120, 90, 50, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Renglones de tinta.
    ctx.strokeStyle = 'rgba(40, 28, 18, 0.55)';
    ctx.lineCap = 'round';
    for (let line = 0; line < 17; line += 1) {
      const y = 70 + line * 32;
      let x = 46 + (line === 0 ? 0 : rand() * 10);
      const end = w - 50 - (line % 5 === 4 ? 180 : rand() * 50);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (x < end) {
        const step = 4 + rand() * 6;
        x += step;
        ctx.lineTo(x, y + Math.sin(x * 0.5) * 3 * rand() - rand() * 2);
        if (rand() < 0.08) {
          x += 8;
          ctx.moveTo(x, y);
        }
      }
      ctx.stroke();
    }
  });
}
