/**
 * Tools del ciclo de la partida: crear la campaña, empezar, cerrar y renombrar aventuras, leer el
 * registro, corregir con un retcon, personajes jugadores y notas del diario. Valen para cualquier
 * reglamento y llaman a los mismos casos de uso que REST.
 */
import {
  AdventureState,
  BookKey,
  CreateCampaignRequest,
  EventsPage,
  PlayerCharacterInput,
  PreparedAdventure,
  RetconBody,
  UpdateJournalEntryRequest,
  UpdatePlayerCharacterRequest,
} from '@gme/contracts';
import { z } from 'zod';
import {
  createCampaign,
  createCharacter,
  deleteCharacter,
  updateCharacter,
} from '../../campaigns/service.ts';
import { deleteJournalEntry, updateJournalEntry } from '../../journal/service.ts';
import {
  createAdventure,
  getAdventure,
  listAdventures,
  updateAdventure,
} from '../../play/adventures.ts';
import { eventsPage } from '../../play/ledger.ts';
import * as play from '../../play/service.ts';
import {
  explainEvents,
  type McpToolModule,
  ok,
  PLAY,
  playResult,
  READ_ONLY,
  run,
  summarizeState,
} from './kit.ts';

const adventureId = z.uuid().describe('Adventure id (from list_campaigns or get_adventure_state).');
const campaignId = z.uuid().describe('Campaign id (from list_campaigns).');
const TOR_SYSTEM = 'The One Ring';
const prepared = PreparedAdventure.extend({
  diminisher: z
    .string()
    .max(20)
    .nullable()
    .default(null)
    .describe(
      'How much to scale the book’s challenges down for a party smaller than it expects: "1/2", "1/3", "1/4", "1/5", or null.',
    ),
});

/** Empezar con una aventura de la biblioteca (D35). */
const libraryBook = z
  .object({
    bookId: z.uuid().describe('From library_list.'),
    pregens: z
      .array(BookKey)
      .max(4)
      .default([])
      .describe('Keys of the pregenerated heroes the players chose (library_list → pregens).'),
  })
  .describe(
    'An adventure from the library. The campaign ruleset must match the adventure. The players may take its pregenerated heroes, their own, or both.',
  );
const FROM_LIBRARY =
  'It comes from the library: read book_outline, then book_scene, and open the first scene with what the book says.';

export const campaignTools: McpToolModule = (server, ctx) => {
  const { deps, actor, locale } = ctx;
  const { db, catalog } = deps;

  // ── Campañas y aventuras ──────────────────────────────────────────────────

  server.registerTool(
    'create_campaign',
    {
      title: 'Create a campaign',
      description:
        'Create a new campaign with its first adventure, when the players want to start something new from the chat. ruleset "generic" = any RPG with the Mythic emulator (give rpgSystem, genres and the player characters); "tor-strider" = The One Ring 2e in Strider Mode (heroes are created afterwards with tor_preview_hero and tor_create_hero, or in the web app). Seed the first adventure with a few threads (goals) and NPCs if the players already have ideas. If they will play a published adventure or module, set firstAdventure.preparedAdventure and seed its features too (see how_to_gm → "Prepared adventures"). If the adventure is in their library (library_list), pass firstAdventure.book instead: it brings its title, lists, rules and the pregenerated heroes they pick.',
      inputSchema: {
        title: z.string().min(1).max(120),
        ruleset: z.enum(['generic', 'tor-strider']).default('generic'),
        rpgSystem: z
          .string()
          .min(1)
          .max(80)
          .optional()
          .describe('The RPG played ("D&D 5e", "Call of Cthulhu"…). Not needed for tor-strider.'),
        genres: z
          .array(z.string().min(1).max(40))
          .max(10)
          .optional()
          .describe(
            'Genre ids: fantasy, sciFi, horror, noir, postApocalyptic, superhero, modern, historical, mystery, western, cyberpunk, pirates.',
          ),
        kind: z
          .enum(['oneShot', 'adventure', 'campaign'])
          .default('campaign')
          .describe('One session, one adventure, or a long campaign.'),
        playMode: z.enum(['solo', 'group']).default('solo'),
        characters: z
          .array(PlayerCharacterInput)
          .max(10)
          .default([])
          .describe('Player characters (name, concept). Ignored for tor-strider.'),
        firstAdventure: z
          .object({
            title: z.string().min(1).max(120).optional(),
            threads: z.array(z.string().min(1).max(200)).max(10).default([]),
            characters: z.array(z.string().min(1).max(200)).max(10).default([]),
            features: z
              .array(z.string().min(1).max(200))
              .max(25)
              .default([])
              .describe(
                'Prepared adventures only: special things from the book that could happen as an encounter ("Wandering monster", "The vampire attacks").',
              ),
            preparedAdventure: prepared
              .optional()
              .describe('Set it when the players run a published adventure or module.'),
            book: libraryBook.optional(),
          })
          .default({ threads: [], characters: [], features: [] }),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const tor = args.ruleset === 'tor-strider';
        if (!tor && !args.rpgSystem) {
          return {
            isError: true,
            content: [
              { type: 'text', text: 'INVALID_INPUT: say which RPG they play (rpgSystem).' },
            ],
          };
        }
        const genres = args.genres ?? (tor ? ['fantasy'] : []);
        const created = await createCampaign(
          db,
          catalog,
          actor,
          CreateCampaignRequest.parse({
            kind: args.kind,
            title: args.title,
            rpgSystem: tor ? TOR_SYSTEM : args.rpgSystem,
            genres,
            playMode: args.playMode,
            ruleset: args.ruleset,
            characters: tor ? [] : args.characters,
            firstAdventure: {
              ...(args.firstAdventure.title && { title: args.firstAdventure.title }),
              threads: args.firstAdventure.threads,
              characters: args.firstAdventure.characters,
              features: args.firstAdventure.features,
              ...(args.firstAdventure.preparedAdventure && {
                preparedAdventure: args.firstAdventure.preparedAdventure,
              }),
              ...(args.firstAdventure.book && { book: args.firstAdventure.book }),
            },
          }),
        );
        return ok(
          `Campaign "${created.campaign.title}" created with its first adventure. ` +
            (args.firstAdventure.book ? `${FROM_LIBRARY} ` : '') +
            (tor
              ? 'Next: build the heroes with the players (tor_preview_hero, then tor_create_hero), call tor_how_to_play, then open the first scene.'
              : 'Next: ask the players how the story should open and call mythic_start_first_scene.'),
          {
            campaignId: created.campaign.id,
            adventureId: created.adventureId,
            ruleset: created.campaign.ruleset,
          },
        );
      }),
  );

  server.registerTool(
    'start_adventure',
    {
      title: 'Start the next adventure',
      description:
        'Start a new adventure in a campaign when the current story arc is over (in The One Ring, usually after the Fellowship Phase). By default it finishes the active adventure first (it stays readable) and carries the threads, NPCs and Chaos Factor over, cleaned up. Then open its first scene.',
      inputSchema: {
        campaignId,
        title: z.string().min(1).max(120).optional(),
        carryOver: z
          .boolean()
          .default(true)
          .describe('Carry lists and Chaos Factor over from the previous adventure.'),
        finishPrevious: z
          .boolean()
          .default(true)
          .describe('Mark the adventures still active as completed.'),
        preparedAdventure: prepared
          .optional()
          .describe('Set it when the new adventure is a published one or a module.'),
        book: libraryBook.optional(),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const finished: string[] = [];
        if (args.finishPrevious) {
          const { adventures } = await listAdventures(db, actor, args.campaignId);
          for (const adventure of adventures.filter((a) => a.status === 'active')) {
            await updateAdventure(db, actor, adventure.id, { status: 'completed' });
            finished.push(adventure.title);
          }
        }
        const state = AdventureState.parse(
          await createAdventure(db, actor, args.campaignId, {
            carryOver: args.carryOver,
            ...(args.title && { title: args.title }),
            ...(args.preparedAdventure && { preparedAdventure: args.preparedAdventure }),
            ...(args.book && { book: args.book }),
          }),
        );
        return ok(
          `Adventure ${String(state.adventure.number)} "${state.adventure.title}" started` +
            (finished.length > 0 ? ` (finished: ${finished.join(', ')})` : '') +
            (args.book
              ? `. ${FROM_LIBRARY}`
              : '. Ask the players how it opens, then start the first scene.'),
          summarizeState(state),
        );
      }),
  );

  server.registerTool(
    'update_adventure',
    {
      title: 'Rename, finish or reopen an adventure',
      description:
        'status "completed" finishes the adventure when its story is told (the web shows it read-only; start the next one with start_adventure). status "active" reopens it. title renames it. preparedAdventure turns the rules for published adventures on or off for this adventure, with its Diminisher.',
      inputSchema: {
        adventureId,
        title: z.string().min(1).max(120).optional(),
        status: z.enum(['active', 'completed']).optional(),
        preparedAdventure: prepared.optional(),
      },
      annotations: { ...PLAY, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        const state = AdventureState.parse(
          await updateAdventure(db, actor, args.adventureId, {
            ...(args.title && { title: args.title }),
            ...(args.status && { status: args.status }),
            ...(args.preparedAdventure && { preparedAdventure: args.preparedAdventure }),
          }),
        );
        return ok(
          `"${state.adventure.title}" is ${state.adventure.status}.`,
          summarizeState(state),
        );
      }),
  );

  // ── Registro ──────────────────────────────────────────────────────────────

  server.registerTool(
    'read_events',
    {
      title: 'Read the adventure log',
      description:
        'Older events of the adventure, newest first, explained: to recap the previous session, to check what the oracle said, or to find the id of an event to retcon. Page back with before = the lowest seq you got.',
      inputSchema: {
        adventureId,
        before: z.int().min(0).optional().describe('Only events with a lower seq.'),
        limit: z.int().min(1).max(100).default(20),
      },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const state = AdventureState.parse(await getAdventure(db, actor, args.adventureId));
        const page = EventsPage.parse(
          await eventsPage(db, args.adventureId, {
            ...(args.before !== undefined && { before: args.before }),
            limit: args.limit,
          }),
        );
        const events = explainEvents(page.events, state, locale).reverse();
        const lowest = events.at(-1)?.seq;
        return ok(
          `${String(events.length)} event(s).` +
            (lowest !== undefined && lowest > 1 ? ` More with before: ${String(lowest)}.` : ''),
          { events },
        );
      }),
  );

  server.registerTool(
    'retcon',
    {
      title: 'Cancel a mistaken oracle call',
      description:
        'Cancel a single event that was a mistake (wrong question or odds, asked twice, the players changed their mind), leaving everything after it in place. It is not deleted: it stays in the log marked as cancelled. Only calls that changed nothing can be cancelled this way: fate questions, random events, meaning words, scene adjustments, list rolls, NPC checks, dice, narrations and, in The One Ring, Telling and Lore Table rolls. For anything else, or to undo what came after it too, use gm_backtrack. Ask the players first. eventId comes from read_events or get_adventure_state.',
      inputSchema: {
        eventId: z.uuid(),
        reason: z.string().min(1).max(500).describe('Why it is cancelled, for the log.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.retcon(deps, actor, args.eventId, RetconBody.parse({ reason: args.reason })),
          'Event cancelled.',
        ),
      ),
  );

  // ── Personajes jugadores (reglamento genérico) ───────────────────────────

  server.registerTool(
    'add_player_character',
    {
      title: 'Add a player character',
      description:
        'Add a player character to a campaign (not The One Ring: there, use tor_create_hero).',
      inputSchema: { campaignId, ...PlayerCharacterInput.shape },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { campaignId: id, ...body } = args;
        const pc = await createCharacter(db, actor, id, PlayerCharacterInput.parse(body));
        return ok(`${pc.name} joined the campaign.`, pc);
      }),
  );

  server.registerTool(
    'update_player_character',
    {
      title: 'Update a player character',
      description:
        'Change a player character’s name, concept or notes (gear, wounds, relationships…). Ids come from get_adventure_state (playerCharacters). Not for The One Ring heroes: use tor_update_hero.',
      inputSchema: { characterId: z.uuid(), ...UpdatePlayerCharacterRequest.shape },
      annotations: { ...PLAY, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        const { characterId, ...body } = args;
        const pc = await updateCharacter(
          db,
          actor,
          characterId,
          UpdatePlayerCharacterRequest.parse(body),
        );
        return ok(`${pc.name} updated.`, pc);
      }),
  );

  server.registerTool(
    'remove_player_character',
    {
      title: 'Remove a player character',
      description:
        'Remove a player character from the campaign, only when a player asks (the character leaves the story for good). Not for The One Ring heroes: use tor_retire_hero.',
      inputSchema: { characterId: z.uuid() },
      annotations: { ...PLAY, destructiveHint: true },
    },
    (args) =>
      run(async () => {
        await deleteCharacter(db, actor, args.characterId);
        return ok('Character removed.', { removed: args.characterId });
      }),
  );

  // ── Diario ────────────────────────────────────────────────────────────────

  server.registerTool(
    'edit_journal_note',
    {
      title: 'Edit a journal note',
      description:
        'Rewrite a journal note (to correct or complete it). Ids come from read_journal. In a shared campaign you can only change your own notes, unless you own the campaign.',
      inputSchema: { entryId: z.uuid(), text: z.string().min(1).max(10_000) },
      annotations: { ...PLAY, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        await updateJournalEntry(
          db,
          actor,
          args.entryId,
          UpdateJournalEntryRequest.parse({ body: args.text }),
        );
        return ok('Note updated.', { entryId: args.entryId });
      }),
  );

  server.registerTool(
    'delete_journal_note',
    {
      title: 'Delete a journal note',
      description: 'Delete a journal note, only when the players ask. Ids come from read_journal.',
      inputSchema: { entryId: z.uuid() },
      annotations: { ...PLAY, destructiveHint: true },
    },
    (args) =>
      run(async () => {
        await deleteJournalEntry(db, actor, args.entryId);
        return ok('Note deleted.', { deleted: args.entryId });
      }),
  );
};
