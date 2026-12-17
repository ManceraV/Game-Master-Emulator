/**
 * Revisa una carpeta con una aventura y la empaqueta en un solo archivo, listo para subir a la
 * biblioteca (D35, docs/13).
 *
 *   node tools/pack-adventure.ts <carpeta> [salida.json]
 *
 * Junta todos los `*.json` de la carpeta (las listas se suman) y las imágenes de `images/`, cuya
 * clave es su nombre sin extensión. Si algo no encaja, dice qué y no escribe nada.
 *
 * Las aventuras publicadas son contenido comprado: la carpeta y el archivo van en content-private/,
 * fuera de git.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, parse, resolve } from 'node:path';
import {
  BOOK_IMAGE_MAX_BYTES,
  BOOK_MAX_BYTES,
  type BookReading,
  readBookFile,
} from '../packages/contracts/src/index.ts';

const IMAGES = /\.(png|jpe?g|webp)$/i;

function files(folder: string): string[] {
  try {
    return readdirSync(folder).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

/** El contenido de la carpeta como un solo objeto, con sus imágenes en base64. */
export function readAdventureFolder(folder: string): Record<string, unknown> {
  const book: Record<string, unknown> = {};
  for (const name of files(folder).filter((f) => f.endsWith('.json'))) {
    const part = JSON.parse(readFileSync(join(folder, name), 'utf8')) as Record<string, unknown>;
    for (const [key, value] of Object.entries(part)) {
      const before = book[key];
      if (before === undefined) book[key] = value;
      else if (Array.isArray(before) && Array.isArray(value)) {
        book[key] = (before as unknown[]).concat(value as unknown[]);
      } else
        throw new Error(`«${key}» está en varios archivos, y solo las listas se pueden sumar.`);
    }
  }
  const images = Object.fromEntries(
    files(join(folder, 'images'))
      .filter((f) => IMAGES.test(f))
      .map((name) => {
        const image = readFileSync(join(folder, 'images', name));
        if (image.byteLength > BOOK_IMAGE_MAX_BYTES) {
          throw new Error(`images/${name} pesa más de ${mb(BOOK_IMAGE_MAX_BYTES)}: redúcela.`);
        }
        return [parse(name).name.toLowerCase(), { data: image.toString('base64') }];
      }),
  );
  return { ...book, images };
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Por qué no sirve, en líneas. */
export function explainProblems(reading: Extract<BookReading, { ok: false }>): string[] {
  if (reading.reason === 'format') return ['Falta `"format": "gme-adventure"`.'];
  if (reading.reason === 'version') return ['Es de una versión más nueva de la app.'];
  return reading.problems.map(({ path, message }) => `${path || '(raíz)'}: ${message}`);
}

function main(): void {
  const [folder, output] = process.argv.slice(2);
  if (!folder) {
    console.error('Uso: node tools/pack-adventure.ts <carpeta> [salida.json]');
    process.exit(1);
  }
  const raw = readAdventureFolder(resolve(folder));
  const reading = readBookFile(raw);
  if (!reading.ok) {
    console.error(`La aventura tiene errores:\n- ${explainProblems(reading).join('\n- ')}`);
    process.exit(1);
  }
  const { book, images } = reading;
  const text = JSON.stringify({ ...book, images });
  const bytes = Buffer.byteLength(text);
  if (bytes > BOOK_MAX_BYTES) {
    console.error(
      `El archivo pesa ${mb(bytes)} y el tope es ${mb(BOOK_MAX_BYTES)}: reduce imágenes.`,
    );
    process.exit(1);
  }
  const path = resolve(output ?? join(folder, '..', `${book.key}.aventura.json`));
  writeFileSync(path, text);
  const used = new Set(book.handouts.flatMap((h) => h.image ?? []));
  const unused = Object.keys(images).filter((key) => !used.has(key));
  console.log(
    `«${book.title}»: ${String(book.scenes.length)} escenas, ${String(book.combats.length)} combates, ${String(book.pregens.length)} héroes y ${String(used.size)} imágenes (${mb(bytes)}).`,
  );
  if (unused.length > 0) console.log(`Imágenes que nadie usa: ${unused.join(', ')}.`);
  console.log(path);
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) main();
