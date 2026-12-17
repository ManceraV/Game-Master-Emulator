/**
 * Tools MCP de las aventuras de la biblioteca (D35, docs/13 §6): Claude lee el plan, una escena cada
 * vez, apunta por dónde van y enseña a la mesa lo que descubren. Solo con la cuenta que subió la
 * aventura: las demás de la mesa ven lo descubierto en la web.
 *
 * Los combates, viajes y consejos del libro se empiezan con las tools tor_* de siempre (parámetro
 * `book`), en tools/tor.ts.
 */
import { BookKey, BookResult } from '@gme/contracts';
import { z } from 'zod';
import {
  BOOK_ENTRY_KINDS,
  gmEntry,
  gmOutline,
  gmRun,
  gmScene,
  smallTableRule,
} from '../../books/gm.ts';
import { listBooks } from '../../books/library.ts';
import * as books from '../../books/play.ts';
import { byKey } from '../../books/scene.ts';
import { type McpToolModule, ok, PLAY, READ_ONLY, run } from './kit.ts';

const adventureId = z.uuid().describe('Adventure id (from get_adventure_state).');

/** Lo que pasa a la mesa al revelar, en una línea para el modelo. */
const SHOWN = 'It is now on the Table and in the journal.';

export const bookTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;
  const { db } = deps;
  const bookDeps: books.BookDeps = { play: deps, images: deps.images };

  server.registerTool(
    'library_list',
    {
      title: 'List the pre-made adventures',
      description:
        'The pre-made adventures this account uploaded to its library (title, game, how many heroes it is written for, pregenerated heroes, and where it is being played). To play one, pass book: { bookId, pregens } to create_campaign or start_adventure; the ruleset must match.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    () =>
      run(async () => {
        const { books: list } = await listBooks(db, actor);
        return ok(
          list.length === 0
            ? 'The library is empty: the players upload adventures in the web app (Library).'
            : `${String(list.length)} adventure(s) in the library.`,
          list.map((b) => ({
            bookId: b.id,
            title: b.title,
            ruleset: b.ruleset,
            ...(b.system && { system: b.system }),
            language: b.language,
            heroes: b.heroes,
            synopsis: b.synopsis,
            pregens: b.pregens,
            playing: b.playing,
          })),
        );
      }),
  );

  server.registerTool(
    'book_outline',
    {
      title: 'Outline of the pre-made adventure',
      description:
        'Read this once when an adventure comes from the library (get_adventure_state → book): background and advice for the GM, parts and scenes in one line each, where the Company is, what the Table already knows, an index of everything by key, and the small-table rule when there are fewer heroes than the book expects. Then read one scene at a time with book_scene.',
      inputSchema: { adventureId },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const now = await gmRun(db, actor, args.adventureId);
        const rule = smallTableRule(now.book, now.heroes);
        return ok(
          `"${now.book.title}": ${String(now.book.scenes.length)} scenes. The Company is at "${now.scene.key}".${rule ? ' Fewer heroes than the book expects: see smallTable.' : ''} Keep it to yourself: tell the players only what their heroes find out.`,
          gmOutline(now),
        );
      }),
  );

  server.registerTool(
    'book_scene',
    {
      title: 'Read a scene of the pre-made adventure',
      description:
        'One scene with everything the GM needs: read (narrate it in your own words, in the players’ language), gm notes, clues (what a roll or an action reveals: text, great for a great success, failure), exits (open: the Table can already see them), and the characters, places, combats, journeys, councils, tables, handouts and treasures it names. Default: the current scene. Pass scene to look ahead without moving.',
      inputSchema: {
        adventureId,
        scene: BookKey.optional().describe('Scene key; default the current one.'),
      },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const now = await gmRun(db, actor, args.adventureId);
        const scene = args.scene === undefined ? now.scene : byKey(now.book.scenes, args.scene);
        if (!scene) return ok(`No scene "${args.scene ?? ''}". See book_outline.`, null);
        return ok(
          scene.key === now.scene.key
            ? `Current scene "${scene.key}". Clues with hidden: true appear when one of their after clues is found.`
            : `Scene "${scene.key}" (not the current one: book_move goes there).`,
          gmScene(now, scene),
        );
      }),
  );

  server.registerTool(
    'book_lookup',
    {
      title: 'Look something up in the pre-made adventure',
      description:
        'One entry of the adventure by its key (from book_outline → index): a character, place, adversary (with its stats), combat, journey, council, table, handout, treasure, pregenerated hero, or a scene.',
      inputSchema: { adventureId, kind: z.enum(BOOK_ENTRY_KINDS), key: BookKey },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const entry = gmEntry(await gmRun(db, actor, args.adventureId), args.kind, args.key);
        return entry
          ? ok(`${args.kind} "${args.key}".`, entry)
          : ok(`No ${args.kind} "${args.key}". See book_outline → index.`, null);
      }),
  );

  server.registerTool(
    'book_move',
    {
      title: 'Move to another scene of the pre-made adventure',
      description:
        'Note that the Company is now in another scene of the book: when the players take an exit, or when the story gets there in another way (you may go to any scene). The Table sees the scene name and its read-aloud text, and the web app follows along. Returns the new scene, as book_scene.',
      inputSchema: { adventureId, to: BookKey.describe('Scene key.') },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        await gmRun(db, actor, args.adventureId);
        await books.moveBook(bookDeps, actor, args.adventureId, args.to, { anywhere: true });
        const now = await gmRun(db, actor, args.adventureId);
        return ok(
          `The Company is now at "${now.scene.label}". Narrate it in your own words.`,
          gmScene(now),
        );
      }),
  );

  server.registerTool(
    'book_reveal',
    {
      title: 'Reveal something of the pre-made adventure',
      description:
        'Show the Table what the heroes just found out, so it stays in the journal. kind "clue": after the roll or action a clue asks for, with result success, great or failure (failure shows its failure text, if any; what is known is never lost). A clue also hands out its handouts and adds its list entries. kind "handout": a letter, picture or map that the heroes get (GM-only maps cannot be shown). kind "table": roll on one of the book’s tables (the Table sees only the result; it may open a new exit). kind "combat": outside The One Ring, show who they face as a card (in The One Ring use tor_combat_start with book).',
      inputSchema: {
        adventureId,
        kind: z.enum(['clue', 'handout', 'table', 'combat']),
        key: BookKey,
        result: BookResult.default('success').describe('Clues only.'),
        scene: BookKey.optional().describe(
          'Clues only: the scene the clue belongs to, if it is not the current one.',
        ),
        adjust: z
          .boolean()
          .default(true)
          .describe('Combats only: adjust it to fewer heroes than the book expects.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, key } = args;
        await gmRun(db, actor, id);
        switch (args.kind) {
          case 'clue': {
            const clue = await books.openClue(bookDeps, actor, id, key, args.result, args.scene);
            return ok(
              args.result === 'failure'
                ? `"${clue.label}" failed. ${clue.failure ? 'Narrate the failure text in your own words.' : 'Nothing is found; narrate what goes wrong.'}`
                : `"${clue.label}" found. ${SHOWN} Narrate it in your own words.${clue.handouts.length > 0 ? ' Its handouts were shown too.' : ''}`,
              {
                text: args.result === 'failure' ? clue.failure : clue.text,
                ...(args.result === 'great' && clue.great && { great: clue.great }),
              },
            );
          }
          case 'handout': {
            const handout = await books.revealHandout(bookDeps, actor, id, key);
            return ok(`"${handout.title}" shown. ${SHOWN}`, null);
          }
          case 'table': {
            const rolled = await books.rollBookTable(bookDeps, actor, id, key, { anywhere: true });
            return ok(
              `${rolled.label}: ${rolled.face}. ${SHOWN}${rolled.scene ? ` It opens the exit to scene "${rolled.scene}".` : ''}`,
              { text: rolled.text, ...(rolled.scene && { scene: rolled.scene }) },
            );
          }
          case 'combat': {
            const started = await books.startBookCombat(bookDeps, actor, id, key, {
              adjust: args.adjust,
              anywhere: true,
            });
            return ok(
              started
                ? 'The One Ring combat started: continue with tor_set_stance and the tor_* combat tools.'
                : `Combat "${key}" shown at the Table. Run it with the rules of the game.`,
              null,
            );
          }
        }
      }),
  );
};
