/**
 * Una escena del libro tal como puede verla la mesa (D35): nombres, lo que se lee en voz alta y qué
 * se puede intentar. De una pista sin abrir solo sale su nombre y qué se tira, nunca lo que cuenta.
 */
import type { BookContent, BookPlayScene, BookReveal } from '@gme/contracts';
import type { StoredBookPosition } from '@gme/db';
import * as engine from '@gme/engine';
import type { z } from 'zod';

export type Scene = BookContent['scenes'][number];
export type Clue = Scene['clues'][number];
export type Combat = BookContent['combats'][number];
type Result = BookReveal['result'];

export const sceneText = (scene: Scene): string => scene.read.join('\n\n');
/** Las pistas se guardan con su escena: dos escenas pueden llamar igual a las suyas. */
export const clueKey = (scene: string, clue: string): string => `${scene}/${clue}`;

/** Las claves se revisan al subir el archivo; si una falta, es que se reemplazó por otra versión. */
export const byKey = <T extends { key: string }>(list: readonly T[], key: string): T | undefined =>
  list.find((item) => item.key === key);

/** Lo conseguido con cada pista abierta. */
export function clueResults(
  reveals: readonly { kind: string; key: string; result: string | null }[],
) {
  return new Map(
    reveals.filter((r) => r.kind === 'clue').map((r) => [r.key, r.result as NonNullable<Result>]),
  );
}
type Results = ReturnType<typeof clueResults>;

/** Lo que espera a una pista aparece al conseguirla; fallarla no la abre. */
export const unlocked = (scene: Scene, after: readonly string[], results: Results): boolean =>
  after.length === 0 ||
  after.some((key) => {
    const result = results.get(clueKey(scene.key, key));
    return result !== undefined && result !== 'failure';
  });

/** Por dónde se puede seguir: los caminos de la escena y los que abrió una tabla de encuentros. */
export function openExits(
  book: BookContent,
  scene: Scene,
  position: StoredBookPosition,
  results: Results,
): { to: string; label: string }[] {
  const exits = scene.exits
    .filter((exit) => unlocked(scene, exit.after, results))
    .map(({ to, label }) => ({ to, label }));
  for (const to of position.opened?.[scene.key] ?? []) {
    const label = byKey(book.scenes, to)?.label;
    if (label !== undefined && !exits.some((e) => e.to === to)) exits.push({ to, label });
  }
  return exits;
}

const asCount = (count: Combat['foes'][number]['count']): engine.FoeCount =>
  typeof count === 'number'
    ? { base: count, perHero: 0, min: count, max: count }
    : { ...count, max: count.max ?? null };

export function fitCombat(book: BookContent, combat: Combat, heroes: number) {
  return engine.fitFoes(
    combat.foes.map((f) => ({ count: asCount(f.count), leader: f.leader })),
    heroes,
    book.heroes.min,
  );
}
const sum = (counts: readonly number[]) => counts.reduce((a, b) => a + b, 0);

export function playScene(
  book: BookContent,
  scene: Scene,
  position: StoredBookPosition,
  results: Results,
  heroes: number,
): z.input<typeof BookPlayScene> {
  const named = <T extends { key: string }>(list: readonly T[], keys: readonly string[]): T[] =>
    keys.flatMap((key) => byKey(list, key) ?? []);
  return {
    key: scene.key,
    part: byKey(book.parts, scene.part)?.title ?? '',
    label: scene.label,
    read: scene.read,
    clues: scene.clues
      .filter((clue) => unlocked(scene, clue.after, results))
      .map((clue) => ({
        key: clue.key,
        label: clue.label,
        check: clue.check ?? null,
        result: results.get(clueKey(scene.key, clue.key)) ?? null,
      })),
    exits: openExits(book, scene, position, results).map((exit) => ({
      ...exit,
      visited: position.visited.includes(exit.to),
    })),
    combats: named(book.combats, scene.combats).map((combat) => {
      const fit = fitCombat(book, combat, heroes);
      return {
        key: combat.key,
        label: combat.label,
        joins: combat.joins,
        fit: fit.adjusted
          ? { heroes, table: book.heroes.min, booked: sum(fit.booked), foes: sum(fit.counts) }
          : null,
      };
    }),
    journeys: named(book.journeys, scene.journeys).map(({ key, label }) => ({ key, label })),
    councils: named(book.councils, scene.councils).map(({ key, label }) => ({ key, label })),
    tables: named(book.tables, scene.tables).map(({ key, label, die }) => ({ key, label, die })),
  };
}
