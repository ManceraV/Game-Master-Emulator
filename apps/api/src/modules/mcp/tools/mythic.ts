/**
 * Tools genéricas (campañas, estado, diario, dados) y del emulador Mythic. Todas pasan por los
 * casos de uso de REST: misma autorización por campaña y mismo registro firmado.
 */
import {
  AdventureState,
  AskFateQuestionBody,
  ChaosFactor,
  ChaosOverrideBody,
  CreateJournalEntryRequest,
  EndSceneBody,
  EventsPage,
  FirstSceneStrategy,
  GenerateRandomEventBody,
  JournalList,
  KeyedCounterChange,
  ListKind,
  ListUpdate,
  NpcBehaviorBody,
  NpcStatisticBody,
  Odds,
  RollDiceBody,
  RollMeaningBody,
  StartFirstSceneBody,
  TestExpectedSceneBody,
  TrackProgressChange,
} from '@gme/contracts';
import { z } from 'zod';
import { listCampaigns, updateElement } from '../../campaigns/service.ts';
import { createJournalEntry, listJournal } from '../../journal/service.ts';
import { getAdventure, listAdventures } from '../../play/adventures.ts';
import { eventsPage } from '../../play/ledger.ts';
import * as play from '../../play/service.ts';
import { getCampaignVoices } from '../../voice/cast.ts';
import { HOW_TO_GM } from '../guide.ts';
import { illustrationView, portraitView } from './illustrations.ts';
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
const odds = Odds.describe(
  'How likely a "yes" is, judged from the fiction: impossible, nearlyImpossible, veryUnlikely, unlikely, fiftyFifty, likely, veryLikely, nearlyCertain, certain.',
);

export const mythicTools: McpToolModule = (server, ctx) => {
  const { deps, actor, locale } = ctx;
  const { db } = deps;

  // ── Guía ──────────────────────────────────────────────────────────────────

  server.registerTool(
    'how_to_gm',
    {
      title: 'How to GM with this emulator',
      description:
        'Read this once at the start of a session: the step-by-step method for running a game with the emulator tools (scenes, oracle questions, random events, lists, chaos).',
      annotations: READ_ONLY,
    },
    () => Promise.resolve({ content: [{ type: 'text', text: HOW_TO_GM }] }),
  );
  server.registerResource(
    'gm-guide',
    'gme://guide',
    {
      title: 'GM guide',
      description: 'How to run a game with the emulator.',
      mimeType: 'text/markdown',
    },
    (uri) =>
      Promise.resolve({
        contents: [{ uri: uri.href, mimeType: 'text/markdown', text: HOW_TO_GM }],
      }),
  );
  server.registerPrompt(
    'run_session',
    {
      title: 'Run a session as GM',
      description: 'Start (or resume) a game session with Claude as the Game Master.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${HOW_TO_GM}\n\nNow act as our Game Master. Call list_campaigns, ask us which adventure to play if there is more than one active, read its state and pick up the story where it was left.`,
          },
        },
      ],
    }),
  );

  // ── Lectura ───────────────────────────────────────────────────────────────

  server.registerTool(
    'list_campaigns',
    {
      title: 'List campaigns and adventures',
      description:
        "List the user's campaigns, their own and those shared with them, with their adventures (id, title, status, chaos factor, scene count), the user's role ('owner' or 'player': both can play; only the owner changes settings) and their ruleset ('generic' = Mythic only; 'tor-strider' = The One Ring 2e in Strider Mode: then read tor_how_to_play and use the tor_* tools). Start here to find the adventureId to play.",
      annotations: READ_ONLY,
    },
    () =>
      run(async () => {
        const { campaigns } = await listCampaigns(db, actor);
        const result = await Promise.all(
          campaigns
            .filter((c) => c.archivedAt === null)
            .map(async (c) => {
              const { adventures } = await listAdventures(db, actor, c.id);
              return {
                id: c.id,
                title: c.title,
                kind: c.kind,
                rpgSystem: c.rpgSystem,
                ruleset: c.ruleset,
                genres: c.genres,
                role: c.role,
                // Mesa compartida (D14): quién la creó y cuántas personas juegan.
                sharedBy: c.role === 'owner' ? null : c.ownerName,
                memberCount: c.memberCount,
                activeAdventureId: c.activeAdventureId,
                adventures: adventures.map((a) => ({
                  id: a.id,
                  number: a.number,
                  title: a.title,
                  status: a.status,
                  chaosFactor: a.chaosFactor,
                  sceneCount: a.sceneCount,
                })),
              };
            }),
        );
        const active = result.flatMap((c) => c.adventures.filter((a) => a.status === 'active'));
        const tor = result.filter((c) => c.ruleset === 'tor-strider').length;
        return ok(
          result.length === 0
            ? 'The user has no campaigns yet: offer to create one with create_campaign (or they can use the web app).'
            : `${result.length} campaign(s), ${active.length} active adventure(s).` +
                (tor > 0
                  ? ` ${tor} use The One Ring (ruleset "tor-strider"): call tor_how_to_play before running them.`
                  : ''),
          { campaigns: result },
        );
      }),
  );

  server.registerTool(
    'get_adventure_state',
    {
      title: 'Get adventure state',
      description:
        'Current state of an adventure: phase, chaos factor, open scene, previous scene summaries, threads and characters lists (with line numbers and ids), player characters, the voice each character speaks with (voiceCast, see gm_narrate), who has a portrait and what they look like (portraits, see gm_illustrate), the last events explained, and the suggested next step. Call it when you start or resume play.',
      inputSchema: {
        adventureId,
        recentEvents: z
          .int()
          .min(0)
          .max(50)
          .default(10)
          .describe('How many recent events to include.'),
      },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const state = AdventureState.parse(await getAdventure(db, actor, args.adventureId));
        const page =
          args.recentEvents > 0
            ? EventsPage.parse(await eventsPage(db, args.adventureId, { limit: args.recentEvents }))
            : { events: [] };
        const summary = summarizeState(state);
        const { cast } = await getCampaignVoices(db, null, actor, state.campaign.id);
        const { portraits } = await deps.portraits.list(actor, state.campaign.id);
        return ok(
          `"${state.adventure.title}" · ${state.phase} · Chaos ${state.adventure.chaosFactor}. ${summary.nextStep}`,
          {
            ...summary,
            ...(cast.length > 0 && {
              voiceCast: Object.fromEntries(cast.map((c) => [c.name, c.voice])),
            }),
            ...(portraits.length > 0 && { portraits: portraits.map(portraitView) }),
            recentEvents: explainEvents(page.events, state, locale),
          },
        );
      }),
  );

  server.registerTool(
    'read_journal',
    {
      title: 'Read the adventure journal',
      description:
        'The notes and scene summaries written so far in this adventure, and its illustrations, oldest first.',
      inputSchema: { adventureId },
      annotations: READ_ONLY,
    },
    (args) =>
      run(async () => {
        const { entries } = JournalList.parse(await listJournal(db, actor, args.adventureId));
        const { illustrations } = await deps.images.list(actor, args.adventureId);
        return ok(`${entries.length} journal entr${entries.length === 1 ? 'y' : 'ies'}.`, {
          entries: entries.map((e) => ({
            id: e.id,
            body: e.body,
            ...(e.authorName && { author: e.authorName }),
            createdAt: e.createdAt,
          })),
          ...(illustrations.length > 0 && { illustrations: illustrations.map(illustrationView) }),
        });
      }),
  );

  server.registerTool(
    'mythic_list_meaning_tables',
    {
      title: 'List meaning tables',
      description:
        'Meaning tables available for mythic_meaning (id, name, family, language) and the defaults for the players’ language. Use specific tables (e.g. character descriptions, locations) when the question is about that subject.',
      annotations: READ_ONLY,
    },
    () =>
      run(() => {
        const defaults = deps.catalog.defaults(locale);
        const tables = deps.catalog
          .list()
          .map((t) => ({ id: t.id, name: t.name, family: t.family, locale: t.locale }));
        return Promise.resolve(ok(`${tables.length} tables.`, { defaults, tables }));
      }),
  );

  // ── Jugadas ───────────────────────────────────────────────────────────────

  server.registerTool(
    'mythic_ask_fate_question',
    {
      title: 'Ask the oracle a yes/no question',
      description:
        'Ask a yes/no question about the world when the outcome is uncertain ("Is the door locked?", "Does the guard believe her?"). Choose odds honestly from the fiction. Interpret: yes/no, exceptional yes = stronger or with a bonus, exceptional no = the opposite or worse. If a random event is triggered it is included: weave it in. Do not use it for things a player character decides or for actions the RPG rules resolve with dice.',
      inputSchema: {
        adventureId,
        question: z
          .string()
          .min(1)
          .max(500)
          .describe('The yes/no question, phrased so "yes" is the expected outcome.'),
        odds,
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.askFateQuestion(
            deps,
            actor,
            args.adventureId,
            AskFateQuestionBody.parse({ question: args.question, odds: args.odds }),
          ),
          `Q: ${args.question}`,
        ),
      ),
  );

  server.registerTool(
    'mythic_random_event',
    {
      title: 'Generate a random event',
      description:
        'Force an unexpected development: the result has a focus (who or what it affects, possibly a thread or NPC picked from the lists) and two inspiration words. Use it when the story stalls or something should go differently than expected.',
      inputSchema: {
        adventureId,
        context: z
          .string()
          .max(1000)
          .optional()
          .describe('What is happening right now; stored with the event to help interpretation.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.generateRandomEvent(
            deps,
            actor,
            args.adventureId,
            GenerateRandomEventBody.parse({ ...(args.context && { context: args.context }) }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_meaning',
    {
      title: 'Roll for inspiration (meaning words)',
      description:
        'Two words to inspire an open answer ("What does the stranger want?", "What does the room look like?"). table: "actions" for what happens or what someone does, "descriptions" for how something looks or feels, or a specific table id from mythic_list_meaning_tables.',
      inputSchema: {
        adventureId,
        table: z
          .string()
          .max(200)
          .default('actions')
          .describe('"actions", "descriptions" or a table id.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const defaults = deps.catalog.defaults(locale);
        const tableId =
          args.table === 'actions'
            ? defaults.actions
            : args.table === 'descriptions'
              ? defaults.descriptions
              : args.table;
        return playResult(
          ctx,
          await play.rollMeaning(deps, actor, args.adventureId, RollMeaningBody.parse({ tableId })),
        );
      }),
  );

  server.registerTool(
    'mythic_start_first_scene',
    {
      title: 'Start the first scene',
      description:
        'Open the adventure’s first scene. strategy "idea": the players’ own idea (pass it in idea). "randomEvent": start with a surprise event. "meaning": two inspiration words. "fourW": who/what/where/why seed. Only when get_adventure_state says the phase is needsFirstScene.',
      inputSchema: {
        adventureId,
        strategy: FirstSceneStrategy,
        idea: z
          .string()
          .max(2000)
          .optional()
          .describe('Required with strategy "idea": how the adventure opens.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.startFirstScene(
            deps,
            actor,
            args.adventureId,
            StartFirstSceneBody.parse({
              strategy: args.strategy,
              ...(args.idea && { idea: args.idea }),
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_test_scene',
    {
      title: 'Start the next scene (test the expected scene)',
      description:
        'Begin a new scene after the previous one ended: describe what the players expect to happen next; the emulator says if it plays as expected, altered, or interrupted (with a random event). Only when the phase is betweenScenes.',
      inputSchema: {
        adventureId,
        expectedScene: z
          .string()
          .min(1)
          .max(2000)
          .describe('The scene the players expect, in one or two sentences.'),
        useLists: z
          .array(z.uuid())
          .min(1)
          .max(3)
          .optional()
          .describe(
            'Only with several lists (get_adventure_state → lists): the listIds this scene uses, at most one per kind, if they change.',
          ),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.startScene(
            deps,
            actor,
            args.adventureId,
            TestExpectedSceneBody.parse({
              expectedScene: args.expectedScene,
              ...(args.useLists && { useLists: args.useLists }),
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_scene_adjustment',
    {
      title: 'Roll a scene adjustment',
      description:
        'For an altered scene: get one or two concrete changes to apply to the expected scene (add/remove a character, object or activity).',
      inputSchema: { adventureId },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(ctx, await play.rollSceneAdjustment(deps, actor, args.adventureId, {})),
      ),
  );

  server.registerTool(
    'mythic_end_scene',
    {
      title: 'End the current scene',
      description:
        'Close the open scene when its dramatic question is answered or the action moves on. summary: one or two lines for the journal. pcInControl: true if the player characters mostly controlled events (chaos goes down), false if things got out of hand (chaos goes up). listUpdates: create new threads/NPCs that appeared, reinforce ones that mattered, remove resolved ones. trackProgress: progress on open progress tracks earned in this scene; the Flashpoints or Conclusion it causes happen at the start of the next scene. keyedCounters: raise (or lower) the counters of keyed scenes whose condition happened in this scene. After closing, keyed scenes are checked (counters and dice) and the ones triggered happen at the start of the next scene.',
      inputSchema: {
        adventureId,
        summary: z.string().max(5000).default('').describe('What happened in the scene, briefly.'),
        pcInControl: z
          .boolean()
          .optional()
          .describe('Were the player characters in control of the scene?'),
        listUpdates: z
          .array(ListUpdate)
          .max(50)
          .default([])
          .describe(
            'List changes: {op:"create", list:"threads"|"characters", name}, {op:"reinforce"|"remove", list, elementId}.',
          ),
        trackProgress: z
          .array(TrackProgressChange)
          .max(100)
          .default([])
          .describe(
            'Progress tracks: {trackId, kind:"progress"|"flashpoint", points:1-3 (default 2)}.',
          ),
        keyedCounters: z
          .array(KeyedCounterChange)
          .max(20)
          .default([])
          .describe(
            'Keyed scene counters: {keyedId, delta} (usually +1; negative if something lowered it). Skip scenes with everyScene: they add 1 by themselves.',
          ),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.endScene(
            deps,
            actor,
            args.adventureId,
            EndSceneBody.parse({
              summary: args.summary,
              ...(args.pcInControl !== undefined && { pcInControl: args.pcInControl }),
              listUpdates: args.listUpdates,
              trackProgress: args.trackProgress,
              keyedCounters: args.keyedCounters,
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_update_list',
    {
      title: 'Add, reinforce or remove a list entry',
      description:
        'Edit the threads or characters list mid-scene: op "create" adds a new entry (name required), "reinforce" adds another line for an existing element (elementId), "remove" crosses it out (elementId). Element ids come from get_adventure_state. With several lists of a kind, it edits the one in use; "remove" with everywhere: true crosses the element out on all of them.',
      inputSchema: {
        adventureId,
        op: z.enum(['create', 'reinforce', 'remove']),
        list: ListKind,
        name: z.string().max(200).optional(),
        notes: z.string().max(2000).optional(),
        elementId: z.uuid().optional(),
        everywhere: z
          .boolean()
          .optional()
          .describe('op "remove" with several lists: take it off every list of that kind.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const update = ListUpdate.parse(
          args.op === 'create'
            ? {
                op: 'create',
                list: args.list,
                name: args.name,
                ...(args.notes && { notes: args.notes }),
              }
            : {
                op: args.op,
                list: args.list,
                elementId: args.elementId,
                ...(args.op === 'remove' && args.everywhere && { everywhere: true }),
              },
        );
        return playResult(ctx, await play.updateList(deps, actor, args.adventureId, update));
      }),
  );

  server.registerTool(
    'mythic_edit_list_entry',
    {
      title: 'Rename a list entry or change its notes',
      description:
        'Fix the name of a thread or NPC, or keep short notes on it (who they are, what they want, what the players promised). The notes show up in get_adventure_state, so they keep the story consistent across sessions. elementId comes from get_adventure_state.',
      inputSchema: {
        elementId: z.uuid(),
        name: z.string().min(1).max(200).optional(),
        notes: z.string().max(2000).optional().describe('Replaces the current notes.'),
      },
      annotations: { ...PLAY, idempotentHint: true },
    },
    (args) =>
      run(async () => {
        const element = await updateElement(db, actor, args.elementId, {
          ...(args.name !== undefined && { name: args.name }),
          ...(args.notes !== undefined && { notes: args.notes }),
        });
        return ok(`"${element.name}" updated.`, {
          elementId: element.id,
          kind: element.kind,
          name: element.name,
          notes: element.notes,
        });
      }),
  );

  server.registerTool(
    'mythic_roll_on_list',
    {
      title: 'Pick a random list entry',
      description:
        'Pick a random thread or character from the adventure lists ("which NPC shows up?").',
      inputSchema: { adventureId, list: ListKind },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(ctx, await play.rollOnList(deps, actor, args.adventureId, { list: args.list })),
      ),
  );

  server.registerTool(
    'mythic_npc_behavior',
    {
      title: 'Check what an NPC does',
      description:
        'When an NPC acts and you are not sure how: state the action you expect and the odds; the result says whether they do it, do it more intensely, or do something else.',
      inputSchema: {
        adventureId,
        expectedAction: z.string().min(1).max(500),
        odds,
        npcElementId: z
          .uuid()
          .optional()
          .describe('The NPC’s element id from the characters list, if any.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.npcBehavior(
            deps,
            actor,
            args.adventureId,
            NpcBehaviorBody.parse({
              expectedAction: args.expectedAction,
              odds: args.odds,
              ...(args.npcElementId && { npcElementId: args.npcElementId }),
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_npc_statistic',
    {
      title: 'Check an NPC’s statistic',
      description:
        'When you need a number for an NPC (strength, hit points, skill, wealth…) and the RPG gives no fixed value: give the value you would expect for such a person and the odds that they have it. The answer suggests a value (more or less than expected) and may flag a special condition.',
      inputSchema: {
        adventureId,
        statistic: z.string().min(1).max(100).describe('What is measured ("Strength", "HP").'),
        expectedValue: z.number().describe('The value you would expect for this NPC.'),
        odds,
        npcElementId: z
          .uuid()
          .optional()
          .describe('The NPC’s element id from the characters list, if any.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.npcStatistic(
            deps,
            actor,
            args.adventureId,
            NpcStatisticBody.parse({
              statistic: args.statistic,
              expectedValue: args.expectedValue,
              odds: args.odds,
              ...(args.npcElementId && { npcElementId: args.npcElementId }),
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_set_chaos',
    {
      title: 'Set the Chaos Factor by hand',
      description:
        'Change the Chaos Factor (1-9) outside the end of a scene, when the story clearly calls for it (the players ask, or a scene was closed with the wrong control). Normally mythic_end_scene adjusts it. The reason is logged.',
      inputSchema: {
        adventureId,
        chaosFactor: ChaosFactor,
        reason: z.string().min(1).max(300),
      },
      annotations: { ...PLAY, idempotentHint: true },
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.overrideChaos(
            deps,
            actor,
            args.adventureId,
            ChaosOverrideBody.parse({ chaosFactor: args.chaosFactor, reason: args.reason }),
          ),
        ),
      ),
  );

  server.registerTool(
    'roll_dice',
    {
      title: 'Roll dice',
      description:
        'Roll the RPG’s own dice with standard notation (e.g. "1d20+5", "2d6", "4d6kh3"). The roll is logged and visible to the players.',
      inputSchema: {
        adventureId,
        expression: z.string().min(1).max(100),
        label: z
          .string()
          .max(100)
          .optional()
          .describe('What the roll is for ("Aragorn’s sword attack").'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await play.rollDice(
            deps,
            actor,
            args.adventureId,
            RollDiceBody.parse({
              expression: args.expression,
              ...(args.label && { label: args.label }),
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'add_journal_note',
    {
      title: 'Add a journal note',
      description:
        'Write a note in the adventure journal (names, clues, promises, what just happened). Notes do not change any rule; they help everyone remember.',
      inputSchema: { adventureId, text: z.string().min(1).max(10_000) },
      annotations: { ...PLAY, idempotentHint: false },
    },
    (args) =>
      run(async () => {
        const state = AdventureState.parse(await getAdventure(db, actor, args.adventureId));
        await createJournalEntry(
          db,
          actor,
          args.adventureId,
          CreateJournalEntryRequest.parse({
            body: args.text,
            ...(state.currentScene && { sceneId: state.currentScene.id }),
          }),
        );
        return ok('Note saved in the journal.', { saved: true });
      }),
  );
};
