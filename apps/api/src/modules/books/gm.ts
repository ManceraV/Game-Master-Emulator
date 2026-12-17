/**
 * Lo que lee Claude de una aventura de la biblioteca (D35, docs/13 §6): el plan entero en pocas
 * líneas y una escena cada vez, con todo lo del GM. Solo para quien la subió: lo comprobó con su
 * cuenta al conectar a Claude.
 *
 * Los nombres de los campos van en inglés, como el resto de las tools; el texto, en el idioma del
 * libro.
 */
import type { BookContent } from '@gme/contracts';
import type { Executor } from '@gme/db';
import * as engine from '@gme/engine';
import { PLAY_ROLES } from '../campaigns/access.ts';
import type { Actor } from '../identity/actor.ts';
import { heroCount, loadRun, type OpenRun, openRun, requireBookOwner } from './play.ts';
import {
  byKey,
  clueKey,
  clueResults,
  fitCombat,
  openExits,
  type Scene,
  unlocked,
} from './scene.ts';

export interface GmRun extends OpenRun {
  heroes: number;
}

/** La aventura en curso, si es de quien pregunta. */
export async function gmRun(db: Executor, actor: Actor, adventureId: string): Promise<GmRun> {
  const run = openRun(await loadRun(db, actor, adventureId, { roles: PLAY_ROLES }));
  requireBookOwner(run, actor);
  return { ...run, heroes: await heroCount(db, run) };
}

/**
 * La regla de mesa pequeña en palabras, con los números de esta mesa. La app ya ajusta los combates;
 * lo demás lo decide quien narra.
 */
export function smallTableRule(book: BookContent, heroes: number): string | null {
  const { min, max } = book.heroes;
  if (heroes >= min) return null;
  const share = heroes / min;
  return [
    `The adventure is written for ${String(min)}-${String(max)} heroes and the Company has ${String(heroes)}.`,
    `When you start one of its combats (tor_combat_start with book), the app keeps about ${String(Math.round(share * 100))}% of the foes it lists for ${String(min)} heroes, never more than it lists for ${String(heroes)}; leaders and monsters stay, with less Endurance and Hate${share <= 0.5 ? ' and 1 less Might' : ''}. The Table sees that it was adjusted. adjust: false plays a fight as written; tor_combat_unadjust brings the rest in mid-fight.`,
    'Keep the story as written. Beyond combat: one roll for the Company when the book asks every hero to roll, a friendly NPC or an escape route where the book assumes a bigger group, and fewer rounds before help arrives.',
  ].join(' ');
}

const named = <T extends { key: string }>(list: readonly T[], keys: readonly string[]): T[] =>
  keys.flatMap((key) => byKey(list, key) ?? []);

/** Los adversarios de un combate y cuántos hay con estos héroes. */
function combatView(book: BookContent, combat: BookContent['combats'][number], heroes: number) {
  const fit = fitCombat(book, combat, heroes);
  return {
    key: combat.key,
    label: combat.label,
    ...(combat.description && { description: combat.description }),
    foes: combat.foes.map((f, i) => ({
      adversary: f.adversary,
      name: byKey(book.adversaries, f.adversary)?.name ?? f.adversary,
      booked: fit.booked[i] ?? 0,
      ...(fit.adjusted && { adjusted: fit.counts[i] ?? 0 }),
      ...(f.leader && { leader: true }),
    })),
    ...(combat.joins && { joins: true }),
    ...(combat.gm && { gm: combat.gm }),
  };
}

/** Plan de la aventura: partes y escenas en una línea, dónde están y qué se sabe. */
export function gmOutline({ book, position, scene, reveals, heroes }: GmRun) {
  const index = <T extends { key: string }>(list: readonly T[], name: (item: T) => string) =>
    list.map((item) => `${item.key}: ${name(item)}`);
  return {
    title: book.title,
    language: book.language,
    heroes: { book: book.heroes, company: heroes },
    background: book.gm.background,
    guidance: book.gm.guidance,
    ...(heroes < book.heroes.min && {
      smallTable: { rule: smallTableRule(book, heroes), book: book.gm.smallTable },
    }),
    position: { scene: scene.key, visited: position.visited },
    parts: book.parts.map((part) => ({
      key: part.key,
      title: part.title,
      summary: part.summary,
      scenes: book.scenes
        .filter((s) => s.part === part.key)
        .map((s) => `${s.key}: ${s.title}${s.summary ? ` — ${s.summary}` : ''}`),
    })),
    revealed: reveals.filter((r) => r.kind !== 'scene').map((r) => `${r.kind} ${r.key}`),
    index: {
      characters: index(book.characters, (c) => c.name),
      places: index(book.places, (p) => p.name),
      adversaries: index(book.adversaries, (a) => a.name),
      combats: index(book.combats, (c) => c.label),
      journeys: index(book.journeys, (j) => j.label),
      councils: index(book.councils, (c) => c.label),
      tables: index(book.tables, (t) => t.label),
      handouts: index(book.handouts, (h) => `${h.title}${h.secret ? ' (GM only)' : ''}`),
      treasures: index(book.treasures, (t) => t.name),
    },
  };
}

/** Una escena con todo lo del GM, y qué está abierto ya en la mesa. */
export function gmScene(run: GmRun, scene: Scene = run.scene) {
  const { book, position, reveals, heroes } = run;
  const results = clueResults(reveals);
  const open = new Set(openExits(book, scene, position, results).map((e) => e.to));
  const shown = new Set(reveals.filter((r) => r.kind === 'handout').map((r) => r.key));
  return {
    key: scene.key,
    current: scene.key === run.scene.key,
    part: byKey(book.parts, scene.part)?.title ?? scene.part,
    title: scene.title,
    label: scene.label,
    ...(scene.summary && { summary: scene.summary }),
    read: scene.read,
    ...(scene.gm && { gm: scene.gm }),
    clues: scene.clues.map((clue) => ({
      key: clue.key,
      label: clue.label,
      ...(clue.check && { check: clue.check }),
      text: clue.text,
      ...(clue.great && { great: clue.great }),
      ...(clue.failure && { failure: clue.failure }),
      ...(clue.gm && { gm: clue.gm }),
      ...(clue.after.length > 0 && { after: clue.after }),
      ...(!unlocked(scene, clue.after, results) && { hidden: true }),
      result: results.get(clueKey(scene.key, clue.key)) ?? null,
    })),
    exits: [
      ...scene.exits.map((exit) => ({
        to: exit.to,
        label: exit.label,
        ...(exit.gm && { gm: exit.gm }),
        open: open.has(exit.to),
      })),
      // Los que abrió una tabla de encuentros.
      ...[...open]
        .filter((to) => !scene.exits.some((e) => e.to === to))
        .map((to) => ({ to, label: byKey(book.scenes, to)?.label ?? to, open: true })),
    ],
    places: named(book.places, scene.places),
    characters: named(book.characters, scene.characters),
    combats: named(book.combats, scene.combats).map((c) => combatView(book, c, heroes)),
    journeys: named(book.journeys, scene.journeys).map((j) => ({
      key: j.key,
      label: j.label,
      route: `${j.from} → ${j.to}`,
      hexes: j.stages.reduce((n, s) => n + s.hexes, 0),
      ...(j.gm && { gm: j.gm }),
    })),
    councils: named(book.councils, scene.councils),
    tables: named(book.tables, scene.tables),
    handouts: named(book.handouts, scene.handouts).map((h) => ({
      key: h.key,
      title: h.title,
      ...(h.text && { text: h.text }),
      ...(h.gm && { gm: h.gm }),
      ...(h.secret ? { secret: true } : { shown: shown.has(h.key) }),
    })),
    treasures: named(book.treasures, scene.treasures),
  };
}

export const BOOK_ENTRY_KINDS = [
  'scenes',
  'characters',
  'places',
  'adversaries',
  'combats',
  'journeys',
  'councils',
  'tables',
  'handouts',
  'treasures',
  'pregens',
] as const;
export type BookEntryKind = (typeof BOOK_ENTRY_KINDS)[number];

/** Una entrada del libro por su clave, para lo que no está en la escena en curso. */
export function gmEntry(run: GmRun, kind: BookEntryKind, key: string): unknown {
  const { book, heroes } = run;
  if (kind === 'scenes') {
    const scene = byKey(book.scenes, key);
    return scene && gmScene(run, scene);
  }
  if (kind === 'combats') {
    const combat = byKey(book.combats, key);
    return combat && combatView(book, combat, heroes);
  }
  if (kind === 'adversaries') {
    const foe = byKey(book.adversaries, key);
    if (!foe) return undefined;
    const stats = foe.stats ?? (foe.adversary && engine.adversaryStats(foe.adversary));
    return { ...foe, ...(stats && { stats }) };
  }
  return byKey<{ key: string }>(book[kind], key);
}

/** Estadísticas de un adversario del libro, para usarlo por su clave en un combate propio. */
export function bookFoe(run: GmRun, key: string) {
  const foe = byKey(run.book.adversaries, key);
  const stats = foe?.stats ?? (foe?.adversary && engine.adversaryStats(foe.adversary));
  if (!foe || !stats) return undefined;
  return { name: foe.name.slice(0, 60), stats };
}
