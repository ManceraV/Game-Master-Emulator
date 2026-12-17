/**
 * Jugar una aventura de la biblioteca (D35, docs/13): por dónde van, qué han descubierto y los
 * combates, viajes y consejos del libro. La Mesa y Claude comparten la misma posición y lo mismo
 * descubierto, así que se puede pasar de jugar con uno a jugar con la otra.
 *
 * Lo que sale hacia la web es la escena en curso y lo ya abierto. Lo que sabe el GM (`bookNotes`) se
 * pide aparte y solo se le da a quien subió la aventura.
 */
import {
  BookContent,
  bookDieSides,
  type BookNotes,
  type BookPlay,
  type BookResult,
  type BookReveal,
  type BookRevealKind,
  API_PREFIX,
  inEntry,
  type ListKind,
  TorCombatStartRequest,
  TorCouncilStartRequest,
  UpdateTorCompanyRequest,
} from '@gme/contracts';
import {
  adventureBookImages,
  adventureBooks,
  adventureReveals,
  adventures,
  type Executor,
  playerCharacters,
  type StoredBookPosition,
} from '@gme/db';
import * as engine from '@gme/engine';
import { and, asc, count, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, forbidden, notFound } from '../../http/errors.ts';
import { PLAY_ROLES } from '../campaigns/access.ts';
import type { Actor } from '../identity/actor.ts';
import type { ImagesService } from '../images/service.ts';
import { adventureFor, currentScene, type LoadedAdventure } from '../play/adventures.ts';
import { type PlayDeps, rollDice, updateList } from '../play/service.ts';
import {
  type BookedCombat,
  torCombatStart,
  torCouncilStart,
  torHeroCount,
  updateTorCompany,
} from '../tor/service.ts';
import {
  byKey,
  type Clue,
  clueKey,
  clueResults,
  type Combat,
  fitCombat,
  openExits,
  playScene,
  type Scene,
  sceneText,
  unlocked,
} from './scene.ts';

export interface BookDeps {
  play: PlayDeps;
  images: ImagesService;
}

type RevealRow = typeof adventureReveals.$inferSelect;
type Play = z.input<typeof BookPlay>;

export interface Run extends LoadedAdventure {
  /** `null`: no sale de la biblioteca, o su dueño la borró. */
  book: BookContent | null;
  ownerId: string | null;
  position: StoredBookPosition | null;
  reveals: RevealRow[];
}
/** Una aventura en curso con su libro y en alguna de sus escenas. */
export interface OpenRun extends Run {
  book: BookContent;
  position: StoredBookPosition;
  scene: Scene;
}

// ── Lectura ────────────────────────────────────────────────────────────────

export async function loadRun(
  db: Executor,
  actor: Actor,
  adventureId: string,
  options: Parameters<typeof adventureFor>[3] = {},
): Promise<Run> {
  const loaded = await adventureFor(db, actor, adventureId, options);
  const { bookId, advanced } = loaded.adventure;
  const [row] = bookId
    ? await db
        .select({ content: adventureBooks.content, ownerId: adventureBooks.ownerId })
        .from(adventureBooks)
        .where(eq(adventureBooks.id, bookId))
        .limit(1)
    : [];
  return {
    ...loaded,
    book: row ? BookContent.parse(row.content) : null,
    ownerId: row?.ownerId ?? null,
    position: advanced.book ?? null,
    reveals: await db
      .select()
      .from(adventureReveals)
      .where(eq(adventureReveals.adventureId, adventureId))
      .orderBy(asc(adventureReveals.createdAt)),
  };
}

/** Exige que haya libro y escena: lo que hace falta para cualquier paso de la aventura. */
export function openRun(run: Run): OpenRun {
  const { book, position } = run;
  if (!position) throw conflict('Esta aventura no sale de la biblioteca.');
  if (!book) throw conflict('La aventura ya no está en la biblioteca de quien la subió.');
  // Si una versión nueva quitó la escena, se vuelve al principio en vez de dejar la mesa atascada.
  const scene = byKey(book.scenes, position.scene) ?? byKey(book.scenes, book.start);
  if (!scene) throw new Error('La aventura no tiene primera escena.');
  return { ...run, book, position, scene };
}

export async function heroCount(db: Executor, { campaign }: LoadedAdventure): Promise<number> {
  if (campaign.ruleset === 'tor-strider') return torHeroCount(db, campaign.id);
  const [row] = await db
    .select({ n: count() })
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaign.id));
  return Math.max(1, row?.n ?? 0);
}

const revealDto = (row: RevealRow): z.input<typeof BookReveal> => ({
  id: row.id,
  adventureId: row.adventureId,
  kind: row.kind as z.input<typeof BookRevealKind>,
  key: row.key,
  title: row.title,
  text: row.text,
  result: row.result as z.input<typeof BookResult> | null,
  illustrationId: row.illustrationId,
  sceneId: row.sceneId,
  source: row.source,
  createdAt: row.createdAt.toISOString(),
});

export async function bookPlay(db: Executor, actor: Actor, adventureId: string): Promise<Play> {
  const run = await loadRun(db, actor, adventureId);
  const reveals = run.reveals.map(revealDto);
  if (!run.book || !run.position) return { book: null, scene: null, visited: [], reveals };
  const { book, position, scene } = openRun(run);
  return {
    book: {
      title: book.title,
      credit: book.credit,
      synopsis: book.synopsis,
      mine: run.ownerId === actor.userId,
    },
    scene: playScene(book, scene, position, clueResults(run.reveals), await heroCount(db, run)),
    visited: position.visited.flatMap((key) => {
      const visited = byKey(book.scenes, key);
      return visited ? [{ key, label: visited.label }] : [];
    }),
    reveals,
  };
}

/** Lo del GM es de quien compró la aventura: ni otra persona de la mesa ni su Claude lo ven. */
export function requireBookOwner(run: Run, actor: Actor): void {
  if (run.ownerId !== null && run.ownerId !== actor.userId) {
    throw forbidden('Solo quien subió la aventura puede ver lo que sabe el GM.');
  }
}

export async function bookNotes(
  db: Executor,
  actor: Actor,
  adventureId: string,
): Promise<z.input<typeof BookNotes>> {
  const run = openRun(await loadRun(db, actor, adventureId));
  requireBookOwner(run, actor);
  const { book, scene } = run;
  type Entry = z.input<typeof BookNotes>['entries'][number];
  const entries: Entry[] = [];
  const add = (kind: Entry['kind'], title: string, text: string, image: string | null = null) => {
    if (text.trim() || image) entries.push({ kind, title, text: text.trim(), image });
  };
  const join = (...parts: string[]) => parts.filter(Boolean).join('\n\n');

  for (const clue of scene.clues) add('clue', clue.label, clue.gm);
  for (const exit of scene.exits) add('exit', exit.label, exit.gm);
  for (const key of scene.places) {
    const place = byKey(book.places, key);
    if (place) add('place', place.name, place.gm);
  }
  for (const key of scene.characters) {
    const c = byKey(book.characters, key);
    if (c) add('character', c.name, join(c.role, c.portrayal, c.gm));
  }
  for (const key of scene.combats) {
    const combat = byKey(book.combats, key);
    if (!combat) continue;
    const foes = combat.foes.flatMap((f) => byKey(book.adversaries, f.adversary) ?? []);
    add('combat', combat.label, join(combat.gm, ...foes.map((f) => join(`${f.name}.`, f.gm))));
  }
  for (const key of scene.journeys) {
    const journey = byKey(book.journeys, key);
    if (journey) add('journey', journey.label, journey.gm);
  }
  for (const key of scene.councils) {
    const council = byKey(book.councils, key);
    if (council) add('council', council.label, council.gm);
  }
  for (const key of scene.tables) {
    const table = byKey(book.tables, key);
    if (table) add('table', table.label, table.gm);
  }
  for (const key of scene.treasures) {
    const treasure = byKey(book.treasures, key);
    if (treasure) add('treasure', treasure.name, treasure.gm);
  }
  for (const key of scene.handouts) {
    const handout = byKey(book.handouts, key);
    if (!handout?.secret) continue;
    const image = handout.image
      ? `${API_PREFIX}/adventures/${adventureId}/book/images/${handout.image}`
      : null;
    add('handout', handout.title, join(handout.text, handout.gm), image);
  }
  return { scene: scene.title, gm: scene.gm, entries };
}

async function bookImage(db: Executor, bookId: string, key: string) {
  const [row] = await db
    .select()
    .from(adventureBookImages)
    .where(and(eq(adventureBookImages.bookId, bookId), eq(adventureBookImages.key, key)))
    .limit(1);
  if (!row) throw notFound('La imagen');
  return row;
}

/** Un mapa del GM, solo para quien subió la aventura. */
export async function gmImage(db: Executor, actor: Actor, adventureId: string, key: string) {
  const run = await loadRun(db, actor, adventureId);
  requireBookOwner(run, actor);
  if (!run.adventure.bookId) throw notFound('La imagen');
  return bookImage(db, run.adventure.bookId, key);
}

// ── Avanzar y descubrir ────────────────────────────────────────────────────

interface NewReveal {
  kind: z.input<typeof BookRevealKind>;
  key: string;
  title: string;
  text: string;
  result?: BookResult;
  illustrationId?: string;
}

async function reveal(
  tx: Executor,
  deps: BookDeps,
  actor: Actor,
  run: Run,
  item: NewReveal,
): Promise<void> {
  const before = run.reveals.find((r) => r.kind === item.kind && r.key === item.key);
  const values = {
    title: item.title,
    text: item.text,
    result: item.result ?? null,
    illustrationId: item.illustrationId ?? before?.illustrationId ?? null,
    source: actor.type,
    sceneId: (await currentScene(tx, run.adventure.id))?.id ?? null,
    createdAt: deps.play.now(),
  };
  if (!before || item.kind === 'table') {
    await tx
      .insert(adventureReveals)
      .values({ adventureId: run.adventure.id, kind: item.kind, key: item.key, ...values });
  } else if (before.text !== item.text || before.result !== values.result) {
    // Lo mismo, con otro resultado: la tarjeta cambia en vez de repetirse.
    await tx.update(adventureReveals).set(values).where(eq(adventureReveals.id, before.id));
  }
}

/** Guarda por dónde van. Sube la versión para que las mesas abiertas se pongan al día. */
async function savePosition(tx: Executor, { adventure }: Run, book: StoredBookPosition) {
  await tx
    .update(adventures)
    .set({
      advanced: { ...adventure.advanced, book },
      version: adventure.version + 1,
      updatedAt: new Date(),
    })
    .where(eq(adventures.id, adventure.id));
}

/** Da un paso con la aventura bloqueada, como una jugada. */
function step<T>(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  run: (tx: Executor, run: OpenRun) => Promise<T>,
): Promise<T> {
  return deps.play.db.transaction(async (tx) => {
    const found = openRun(await loadRun(tx, actor, adventureId, { lock: true, roles: PLAY_ROLES }));
    if (found.adventure.status === 'completed') {
      throw conflict('La aventura está terminada; reábrela para seguir jugando.');
    }
    return run(tx, found);
  });
}

/**
 * Pasa a otra escena. La mesa solo puede ir a las que tiene a la vista o a las que ya visitó; el GM
 * (`anywhere`), a cualquiera: puede que los héroes hayan tomado un camino que el libro no preveía.
 */
export async function moveBook(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  to: string,
  { anywhere = false } = {},
): Promise<void> {
  await step(deps, actor, adventureId, async (tx, run) => {
    const { book, position, scene } = run;
    const next = byKey(book.scenes, to);
    const open =
      position.visited.includes(to) ||
      openExits(book, scene, position, clueResults(run.reveals)).some((e) => e.to === to);
    if (!next || !(anywhere || open)) throw conflict('Todavía no pueden ir ahí.');
    await savePosition(tx, run, {
      ...position,
      scene: next.key,
      visited: [...new Set([...position.visited, next.key])],
    });
    await reveal(tx, deps, actor, run, {
      kind: 'scene',
      key: next.key,
      title: next.label,
      text: sceneText(next),
    });
  });
}

const clueText = (clue: Clue, result: BookResult): string =>
  result === 'failure'
    ? clue.failure
    : [clue.text, result === 'great' ? clue.great : ''].filter(Boolean).join('\n\n');

/** Enseña a la mesa una carta o una imagen del libro. Lo que es solo del GM no se puede enseñar. */
export async function revealHandout(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  key: string,
): Promise<{ title: string }> {
  const { db } = deps.play;
  const run = openRun(await loadRun(db, actor, adventureId, { roles: PLAY_ROLES }));
  const handout = byKey(run.book.handouts, key);
  if (!handout) throw notFound('Eso');
  if (handout.secret) {
    throw conflict(`«${handout.title}» es solo para el GM: tiene secretos a la vista.`);
  }
  if (run.reveals.some((r) => r.kind === 'handout' && r.key === key)) return handout;
  let illustrationId: string | undefined;
  if (handout.image && run.adventure.bookId) {
    const { image } = await bookImage(db, run.adventure.bookId, handout.image);
    const copy = await deps.images.upload(actor, adventureId, { image, caption: handout.title });
    illustrationId = copy.id;
  }
  await step(deps, actor, adventureId, (tx, now) =>
    reveal(tx, deps, actor, now, {
      kind: 'handout',
      key,
      title: handout.title,
      text: handout.text,
      ...(illustrationId && { illustrationId }),
    }),
  );
  return handout;
}

const SEED_LISTS = ['threads', 'characters', 'features'] as const satisfies z.input<
  typeof ListKind
>[];

/**
 * Abre una pista con lo que salió: éxito, gran éxito o fallo. Con éxito llegan además sus cartas y
 * entra en las listas lo que traiga. `sceneKey` la busca en otra escena (solo el GM).
 */
export async function openClue(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  key: string,
  result: BookResult,
  sceneKey?: string,
): Promise<Clue> {
  const { clue, found, prepared } = await step(deps, actor, adventureId, async (tx, run) => {
    const scene = sceneKey === undefined ? run.scene : byKey(run.book.scenes, sceneKey);
    const clue = scene && byKey(scene.clues, key);
    const results = clueResults(run.reveals);
    if (!clue || (sceneKey === undefined && !unlocked(scene, clue.after, results))) {
      throw notFound('Esa pista');
    }
    const { enabled } = run.settings.preparedAdventure;
    const before = results.get(clueKey(scene.key, key));
    const known = before !== undefined && before !== 'failure';
    // Lo que ya se sabe no se olvida: fallar después no tapa lo conseguido.
    if (known && (result === 'failure' || before === 'great')) {
      return { clue, found: false, prepared: enabled };
    }
    await reveal(tx, deps, actor, run, {
      kind: 'clue',
      key: clueKey(scene.key, key),
      title: clue.label,
      text: clueText(clue, result),
      result,
    });
    return { clue, found: !known && result !== 'failure', prepared: enabled };
  });
  if (!found) return clue;
  for (const handout of clue.handouts) await revealHandout(deps, actor, adventureId, handout);
  for (const list of SEED_LISTS) {
    // Los Rasgos solo cuentan con las reglas de aventura preparada.
    if (list === 'features' && !prepared) continue;
    for (const name of clue.adds?.[list] ?? []) {
      await updateList(deps.play, actor, adventureId, { op: 'create', list, name });
    }
  }
  return clue;
}

/** Tira en una tabla del libro. La mesa ve lo que sale, no lo que podía salir. */
export async function rollBookTable(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  key: string,
  { anywhere = false } = {},
): Promise<{ label: string; face: string; text: string; scene: string | undefined }> {
  const run = openRun(await loadRun(deps.play.db, actor, adventureId, { roles: PLAY_ROLES }));
  const table = byKey(run.book.tables, key);
  if (!table || !(anywhere || run.scene.tables.includes(key))) throw notFound('Esa tabla');
  const { events } = await rollDice(deps.play, actor, adventureId, {
    expression: `1d${String(bookDieSides(table.die))}`,
    label: table.label.slice(0, 100),
  });
  const roll = events.find((e) => e.kind === 'dice');
  const total = roll?.rolls[0]?.result ?? 1;
  const entry = table.entries.find((e) => inEntry(e, total));
  if (!entry) throw new Error('La tabla no cubre lo que salió.');
  const face = table.die === 'feat' ? ({ 11: 'Ojo', 12: 'Runa' }[total] ?? total) : total;
  await step(deps, actor, adventureId, async (tx, now) => {
    const { position, scene } = now;
    if (entry.scene !== undefined) {
      const opened = position.opened?.[scene.key] ?? [];
      await savePosition(tx, now, {
        ...position,
        opened: {
          ...position.opened,
          [scene.key]: [...new Set([...opened, entry.scene])],
        },
      });
    }
    await reveal(tx, deps, actor, now, {
      kind: 'table',
      key,
      title: `${table.label}: ${String(face)}`,
      text: entry.text,
    });
  });
  return { label: table.label, face: String(face), text: entry.text, scene: entry.scene };
}

// ── Combates, viajes y consejos del libro ──────────────────────────────────

/** Los adversarios de un combate del libro, ya contados para los héroes que hay. */
export function prepareCombat(
  book: BookContent,
  combat: Combat,
  heroes: number,
  adjust: boolean,
): { body: z.output<typeof TorCombatStartRequest>; booked?: BookedCombat; fit: engine.FoeFit } {
  const fit = fitCombat(book, combat, heroes);
  const table = book.heroes.min;
  const adjusting = adjust && fit.adjusted;
  const groups = combat.foes.map((f, i) => {
    const foe = byKey(book.adversaries, f.adversary);
    const stats = foe?.stats ?? (foe?.adversary && engine.adversaryStats(foe.adversary));
    if (!foe || !stats) throw new Error('El combate nombra a un adversario sin estadísticas.');
    const booked = fit.booked[i] ?? 0;
    const spec = { name: foe.name.slice(0, 60), stats, ...(f.hatred && { hatred: f.hatred }) };
    return { spec, booked, leader: f.leader, count: adjusting ? (fit.counts[i] ?? 0) : booked };
  });
  const here = groups.filter((g) => g.count > 0);
  return {
    fit,
    body: TorCombatStartRequest.parse({
      foes: here.map(({ spec, count: n, leader }) => ({
        ...spec,
        stats: adjusting && leader ? engine.weakenFoe(spec.stats, heroes, table) : spec.stats,
        count: n,
      })),
      description: combat.description || combat.label,
      darkness: combat.darkness,
      sunlight: combat.sunlight,
      fire: combat.fire,
      cramped: combat.cramped,
      join: combat.joins,
    }),
    ...(adjusting && {
      booked: {
        adjusted: {
          heroes,
          table,
          missing: groups
            .filter((g) => g.booked > g.count)
            .map((g) => ({ ...g.spec, count: g.booked - g.count })),
        },
        booked: here.map((g) => (g.leader ? g.spec.stats : undefined)),
      },
    }),
  };
}

/** Un combate en otro sistema: no hay motor que lo lleve, así que se enseña a quién se enfrentan. */
function combatSheet(book: BookContent, combat: Combat, counts: readonly number[]): string {
  return combat.foes
    .flatMap((f, i) => {
      const foe = byKey(book.adversaries, f.adversary);
      const n = counts[i] ?? 0;
      if (!foe || n === 0) return [];
      return [`${String(n)} × ${foe.name}${foe.sheet ? `\n${foe.sheet}` : ''}`];
    })
    .join('\n\n');
}

/** Empieza un combate del libro, ajustado a la mesa salvo que se pida tal cual. */
export async function startBookCombat(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  key: string,
  { adjust, anywhere = false }: { adjust: boolean; anywhere?: boolean },
) {
  const { db } = deps.play;
  const run = openRun(await loadRun(db, actor, adventureId, { roles: PLAY_ROLES }));
  const combat = byKey(run.book.combats, key);
  if (!combat || !(anywhere || run.scene.combats.includes(key))) throw notFound('Ese combate');
  const heroes = await heroCount(db, run);
  if (run.campaign.ruleset === 'tor-strider') {
    const { body, booked } = prepareCombat(run.book, combat, heroes, adjust);
    return torCombatStart(deps.play, actor, adventureId, body, booked);
  }
  const fit = fitCombat(run.book, combat, heroes);
  await step(deps, actor, adventureId, (tx, now) =>
    reveal(tx, deps, actor, now, {
      kind: 'combat',
      key,
      title: combat.label,
      text: [combat.description, combatSheet(run.book, combat, adjust ? fit.counts : fit.booked)]
        .filter(Boolean)
        .join('\n\n'),
    }),
  );
  return null;
}

export async function startBookJourney(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  key: string,
  { anywhere = false } = {},
) {
  const { db } = deps.play;
  const run = openRun(await loadRun(db, actor, adventureId, { roles: PLAY_ROLES }));
  const journey = byKey(run.book.journeys, key);
  if (!journey || !(anywhere || run.scene.journeys.includes(key))) throw notFound('Ese viaje');
  const { from, to, season, stages, perils } = journey;
  return updateTorCompany(
    db,
    actor,
    run.campaign.id,
    UpdateTorCompanyRequest.parse({
      journey: {
        from,
        to,
        season,
        perils,
        terrain: stages.flatMap((s) => Array<engine.TorHexTerrain>(s.hexes).fill(s.terrain)),
        regions: stages.flatMap((s) => Array<engine.TorRegion>(s.hexes).fill(s.region)),
      },
    }),
  );
}

export async function startBookCouncil(
  deps: BookDeps,
  actor: Actor,
  adventureId: string,
  key: string,
  { anywhere = false } = {},
) {
  const run = openRun(await loadRun(deps.play.db, actor, adventureId, { roles: PLAY_ROLES }));
  const council = byKey(run.book.councils, key);
  if (!council || !(anywhere || run.scene.councils.includes(key))) throw notFound('Ese consejo');
  const { goal, audience, resistance, attitude } = council;
  return torCouncilStart(
    deps.play,
    actor,
    adventureId,
    TorCouncilStartRequest.parse({ goal, audience, resistance, attitude }),
  );
}
