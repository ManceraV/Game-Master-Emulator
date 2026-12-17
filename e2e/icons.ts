/**
 * Dibuja los iconos de la app instalada (D34) con el navegador de las pruebas:
 *   pnpm --filter @gme/e2e icons
 * El dibujo es el hexágono del logo, el mismo de `favicon.svg`. Solo hace falta volver a ejecutarlo
 * si cambia; los PNG van en el repo.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const OUT = fileURLToPath(new URL('../apps/web/public/icons/', import.meta.url));

const GOLD = '#d9a441';
const CORNERS = [
  [32, 8],
  [54, 20],
  [54, 44],
  [32, 56],
  [10, 44],
  [10, 20],
] as const;
/** Cada cara, con la luz desde arriba a la izquierda. */
const LIGHT = [0.34, 0.16, 0.06, 0.1, 0.22, 0.5];

const point = ([x, y]: readonly [number, number]) => `${x} ${y}`;
const hexagon = `<path d="M${CORNERS.map(point).join('L')}Z" fill="none" stroke="${GOLD}" stroke-width="4" stroke-linejoin="round"/>`;
const faces = CORNERS.map((corner, i) => {
  const next = CORNERS[(i + 1) % CORNERS.length] ?? corner;
  return `<path d="M32 32L${point(corner)}L${point(next)}Z" fill="${GOLD}" fill-opacity="${LIGHT[i] ?? 0}"/>`;
}).join('');
const edges = `<path d="M32 8v48M10 20l44 24M54 20 10 44" stroke="${GOLD}" stroke-width="1.5" opacity=".7"/>`;
const gem = faces + edges + hexagon;
const background = `<radialGradient id="b" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#1c2530"/><stop offset="1" stop-color="#0b0f14"/></radialGradient>`;

/** El dibujo centrado y a otro tamaño. */
const scaled = (svg: string, by: number) =>
  `<g transform="translate(32 32) scale(${by}) translate(-32 -32)">${svg}</g>`;

const ICONS = [
  // Donde el sistema no recorta: esquinas redondeadas, como el favicon.
  { name: 'icon-192', size: 192, corner: 14, art: scaled(gem, 0.94) },
  { name: 'icon-512', size: 512, corner: 14, art: scaled(gem, 0.94) },
  // Android recorta con la forma que quiera: lo importante va en el círculo del centro (80 %).
  { name: 'maskable-512', size: 512, corner: 0, art: scaled(gem, 0.82) },
  // iOS redondea él mismo y pinta de negro lo transparente.
  { name: 'apple-touch-icon', size: 180, corner: 0, art: scaled(gem, 0.94) },
] as const;

const svg = (size: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" style="display:block">${body}</svg>`;

const drawings = [
  ...ICONS.map(({ name, size, corner, art }) => ({
    name,
    size,
    svg: svg(
      size,
      `<defs>${background}</defs><rect width="64" height="64" rx="${corner}" fill="url(#b)"/>${art}`,
    ),
  })),
  // El de la barra de estado de Android: solo cuenta la silueta, que el sistema tiñe.
  {
    name: 'badge-96',
    size: 96,
    svg: svg(
      96,
      `<path d="M32 6 56 19v26L32 58 8 45V19Z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M32 22 41 27v10l-9 5-9-5V27Z" fill="#fff"/>`,
    ),
  },
];

const channel = process.platform === 'win32' ? 'msedge' : undefined;
const browser = await chromium.launch(channel ? { channel } : {});
const page = await browser.newPage();
for (const { name, size, svg: drawing } of drawings) {
  // A cuatro veces su tamaño y reducido por mitades: los bordes inclinados salen limpios.
  const png = await page.evaluate(
    async ([source, target]) => {
      let image: CanvasImageSource = await new Promise((resolve, reject) => {
        const loading = new Image();
        loading.onload = () => {
          resolve(loading);
        };
        loading.onerror = reject;
        loading.src = `data:image/svg+xml,${encodeURIComponent(source)}`;
      });
      for (const side of [target * 4, target * 2, target]) {
        const canvas = Object.assign(document.createElement('canvas'), {
          width: side,
          height: side,
        });
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Sin canvas');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, side, side);
        image = canvas;
      }
      return (image as HTMLCanvasElement).toDataURL('image/png');
    },
    [drawing, size] as const,
  );
  writeFileSync(`${OUT}${name}.png`, Buffer.from(png.split(',')[1] ?? '', 'base64'));
}
await browser.close();
