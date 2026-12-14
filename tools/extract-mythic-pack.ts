/**
 * Genera el pack privado `mythic-2e` (Meaning Tables) desde el PDF del libro.
 * Uso personal con permiso de la autora: la salida va a content-private/, fuera de git
 * (docs/04-decisiones-abiertas.md#d1).
 *
 *   node tools/extract-mythic-pack.ts "Mythic Game Master Emulator.pdf"
 *
 * Requiere `pdftotext` (poppler) en el PATH. Las páginas se refieren a la numeración del PDF.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  type MeaningFamily,
  type MeaningTable,
  validateMeaningTable,
} from '../packages/engine/src/index.ts';

const PAGES = { actions: 200, descriptions: 201, elementsFrom: 202, elementsTo: 216 } as const;
const OUTPUT = resolve(import.meta.dirname, '../content-private/mythic-2e/meaning-tables.json');

interface PackTable extends MeaningTable {
  name: string;
}

function pageText(pdf: string, page: number): string {
  return execFileSync('pdftotext', ['-f', String(page), '-l', String(page), '-layout', pdf, '-'], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
}

/** Entradas "N: palabra" de una línea, de izquierda a derecha. */
function entriesOf(line: string): Array<{ n: number; word: string }> {
  const out: Array<{ n: number; word: string }> = [];
  for (const m of line.matchAll(/(\d{1,3}):\s+(.+?)(?=\s+\d{1,3}:\s|\s{2,}|$)/g)) {
    out.push({ n: Number(m[1]), word: (m[2] ?? '').trim() });
  }
  return out;
}

/**
 * Reparte las entradas de una página entre `tableCount` tablas: cada entrada va a la primera tabla
 * que aún no tiene ese número. Funciona porque las tablas se leen de izquierda a derecha y de arriba
 * abajo, y cada una numera del 1 al 100.
 */
function splitPage(text: string, tableCount: number): string[][] {
  const tables = Array.from({ length: tableCount }, () => Array<string>(100).fill(''));
  for (const line of text.split(/\r?\n/)) {
    for (const { n, word } of entriesOf(line)) {
      if (n < 1 || n > 100) continue;
      const target = tables.find((t) => t[n - 1] === '');
      if (!target) throw new Error(`Entrada sobrante ${n}: ${word}`);
      target[n - 1] = word;
    }
  }
  return tables;
}

/** Títulos de las tres tablas de una página de Elements (línea con 3 grupos en mayúsculas). */
function elementTitles(text: string): string[] {
  for (const line of text.split(/\r?\n/)) {
    if (/MEANING TABLES/.test(line) || /\d:/.test(line)) continue;
    const parts = line
      .trim()
      .split(/\s{2,}/)
      .filter((p) => /^[A-Z][A-Z &,'-]+$/.test(p));
    if (parts.length === 3) return parts;
  }
  throw new Error('No encontré los títulos de las tablas.');
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s-])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function table(id: string, name: string, family: MeaningFamily, columns: string[][]): PackTable {
  const t: PackTable = { id, name, family, columns };
  validateMeaningTable(t);
  return t;
}

function main(): void {
  const pdf = process.argv[2];
  if (!pdf) {
    console.error('Uso: node tools/extract-mythic-pack.ts <ruta al PDF>');
    process.exit(1);
  }

  const tables: PackTable[] = [
    table('mythic-2e.actions', 'Actions', 'actions', splitPage(pageText(pdf, PAGES.actions), 2)),
    table(
      'mythic-2e.descriptions',
      'Descriptions',
      'descriptions',
      splitPage(pageText(pdf, PAGES.descriptions), 2),
    ),
  ];

  for (let page: number = PAGES.elementsFrom; page <= PAGES.elementsTo; page++) {
    const text = pageText(pdf, page);
    const titles = elementTitles(text);
    splitPage(text, 3).forEach((column, i) => {
      const name = titleCase(titles[i] ?? `Page ${page} table ${i + 1}`);
      tables.push(table(`mythic-2e.elements.${slug(name)}`, name, 'elements', [column]));
    });
  }

  const pack = {
    id: 'mythic-2e',
    name: 'Mythic GME 2e (privado)',
    version: '2e-2023',
    locale: 'en',
    source:
      'Mythic Game Master Emulator 2nd Edition, Tana Pigeon / Word Mill Games. Uso personal con permiso.',
    tables,
  };
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, JSON.stringify(pack, null, 2) + '\n', 'utf8');
  console.log(`${tables.length} tablas válidas → ${OUTPUT}`);
}

main();
