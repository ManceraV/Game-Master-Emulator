/**
 * Reglas avanzadas de Mythic (docs/02 §2.9–2.11): marcadores de progreso con su prueba de
 * descubrimiento, escenas programadas, Puntos de Peligro, sesiones de juego y listas múltiples.
 * Pasan por los mismos casos de uso que REST.
 */
import {
  DiscoveryCheckBody,
  KeyedUpdateBody,
  ListKind,
  ListSetBody,
  PlaySessionBody,
  SpendPerilBody,
  TrackProgressBody,
  TrackUpdateBody,
} from '@gme/contracts';
import { z } from 'zod';
import * as keyed from '../../play/keyed.ts';
import * as listSets from '../../play/list-sets.ts';
import * as peril from '../../play/peril.ts';
import * as tracks from '../../play/tracks.ts';
import { type McpToolModule, PLAY, playResult, run } from './kit.ts';

const adventureId = z.uuid().describe('Adventure id (from list_campaigns or get_adventure_state).');
const trackId = z.uuid().describe('Progress track id (get_adventure_state → progressTracks).');

export const advancedTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;

  server.registerTool(
    'mythic_track',
    {
      title: 'Open or remove a progress track',
      description:
        'Open a progress track on an important thread (op "create": threadId from the threads list, length 10 for a short goal, 15 for a typical adventure, 20 for an epic one), or remove one (op "remove": trackId) when the players abandon that thread. While the track is open the thread is protected: it cannot be crossed out before its Conclusion. Every 5 points is a phase that needs a Flashpoint (a dramatic moment); if a phase ends without one, the track causes it as a random event. When the track fills, the Conclusion arrives as a random event that gives the thread its chance to be resolved.',
      inputSchema: {
        adventureId,
        op: z.enum(['create', 'remove']),
        threadId: z.uuid().optional().describe('Thread to track (op "create").'),
        length: z
          .union([z.literal(10), z.literal(15), z.literal(20)])
          .default(15)
          .describe('Points to the Conclusion (op "create").'),
        trackId: trackId.optional().describe('Track to remove (op "remove").'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const body = TrackUpdateBody.parse(
          args.op === 'create'
            ? { op: 'create', threadId: args.threadId, length: args.length }
            : { op: 'remove', trackId: args.trackId },
        );
        return playResult(ctx, await tracks.updateTrack(deps, actor, args.adventureId, body));
      }),
  );

  server.registerTool(
    'mythic_track_progress',
    {
      title: 'Record progress on a track',
      description:
        'Record progress on a progress track during a scene: kind "progress" (+2) when the PCs take a meaningful step toward the thread, kind "flashpoint" (+2, or +3 if big) when a dramatic, important moment for the thread happens in play (it satisfies the current phase). Crossing a phase without a Flashpoint makes the track cause one at once (a random event, Current Context focus); filling the track brings the Conclusion. Progress noticed while closing a scene goes in mythic_end_scene (trackProgress) instead: its Flashpoints then happen at the start of the next scene.',
      inputSchema: {
        adventureId,
        trackId,
        kind: z.enum(['progress', 'flashpoint']).default('progress'),
        points: z.int().min(1).max(3).default(2),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await tracks.addTrackProgress(
            deps,
            actor,
            args.adventureId,
            TrackProgressBody.parse({
              trackId: args.trackId,
              kind: args.kind,
              points: args.points,
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_discovery_check',
    {
      title: 'Discovery Check on a track',
      description:
        'When the story around a tracked thread stalls and a PC actively looks for clues (searching, asking around, following a lead), ask "Is something discovered?". Odds come from the fiction but are never below fiftyFifty. Yes → one roll on the discovery table; Exceptional Yes → two; Exceptional No → no more checks this scene. A discovery adds progress (maybe a Flashpoint) and comes with two meaning words: interpret the find with them. Needs an open scene.',
      inputSchema: {
        adventureId,
        trackId,
        odds: z
          .enum(['fiftyFifty', 'likely', 'veryLikely', 'nearlyCertain', 'certain'])
          .default('fiftyFifty'),
        meaningTableId: z
          .string()
          .max(200)
          .optional()
          .describe('Meaning table for the find (default: Actions).'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await tracks.discoveryCheck(
            deps,
            actor,
            args.adventureId,
            DiscoveryCheckBody.parse({
              trackId: args.trackId,
              odds: args.odds,
              ...(args.meaningTableId !== undefined && { meaningTableId: args.meaningTableId }),
            }),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_keyed_scene',
    {
      title: 'Set up, trigger or retire a Keyed Scene',
      description:
        'Keyed Scenes are "if X happens, then Y" rules for this adventure, set up with the players to make sure something they want happens (more zombie attacks, a boss fight before it drags on, a strange relic). op "create": event (what happens), trigger (the condition in words) and how it is checked: threshold (a counter you raise in mythic_end_scene keyedCounters when the condition happens in a scene; everyScene true adds 1 by itself at every scene close, for "after N scenes"), and/or diceCheck {sides, atMost} rolled at every scene close once the counter (if any) is reached ("1-3 on 1d10" = {sides:10, atMost:3}). With neither, it only fires with op "trigger". repeatable: it re-arms after happening. randomEvent (default true): when it happens, a random event with Current Context focus shapes it. Triggered scenes happen at the start of the next scene, whatever its type. op "trigger" fires it by hand, "done" retires it when it already happened on its own, "remove" deletes it. Ids come from get_adventure_state → keyedScenes.',
      inputSchema: {
        adventureId,
        op: z.enum(['create', 'trigger', 'done', 'remove']),
        event: z.string().max(300).optional().describe('What happens (op "create").'),
        trigger: z.string().max(300).optional().describe('The condition, in words (op "create").'),
        threshold: z.int().min(1).max(99).optional(),
        everyScene: z.boolean().optional(),
        diceCheck: z.object({ sides: z.int(), atMost: z.int() }).optional(),
        repeatable: z.boolean().optional(),
        randomEvent: z.boolean().optional(),
        keyedId: z.uuid().optional().describe('Keyed Scene id (ops other than "create").'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const { adventureId: id, ...rest } = args;
        const body = KeyedUpdateBody.parse(
          rest.op === 'create'
            ? {
                op: 'create',
                event: rest.event,
                trigger: rest.trigger,
                ...(rest.threshold !== undefined && { threshold: rest.threshold }),
                ...(rest.everyScene !== undefined && { everyScene: rest.everyScene }),
                ...(rest.diceCheck !== undefined && { diceCheck: rest.diceCheck }),
                ...(rest.repeatable !== undefined && { repeatable: rest.repeatable }),
                ...(rest.randomEvent !== undefined && { randomEvent: rest.randomEvent }),
              }
            : { op: rest.op, keyedId: rest.keyedId },
        );
        return playResult(ctx, await keyed.updateKeyedScene(deps, actor, id, body));
      }),
  );

  server.registerTool(
    'mythic_spend_peril_point',
    {
      title: 'Spend a Peril Point',
      description:
        "Peril Points (if enabled in the campaign settings; get_adventure_state → perilPoints) save the player character when the adventure is about to end and the players do not want it to: a killing blow, certain doom. Spending one changes the narrative so that something less serious happens instead (the bridge breaks and the PC falls into the river, out of harm's way). Ask the players before spending one: they are few on purpose. note: what changes, in one line.",
      inputSchema: {
        adventureId,
        note: z.string().max(300).optional().describe('What changes to save the PC.'),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await peril.spendPerilPoint(
            deps,
            actor,
            args.adventureId,
            SpendPerilBody.parse(args.note !== undefined ? { note: args.note } : {}),
          ),
        ),
      ),
  );

  server.registerTool(
    'mythic_lists',
    {
      title: 'Keep several threads or characters lists',
      description:
        'For a complicated adventure: keep several lists of the same kind, by place ("City", "Dungeon"), by player character or by theme. Only one list per kind is in use: random events and list rolls pick from it and mythic_end_scene edits it. op "create": kinds + label (one empty list per kind). "move" or "copy": elementId + fromListId + toListId (the same element can be on two lists). "use": listIds, at most one per kind; at the start of a scene pass useLists to mythic_test_scene instead. "rename": listId + label (the main list too). "remove": listId, never the main one. Ids come from get_adventure_state → lists; while there is one list per kind that field is missing, and the first "create" makes it appear.',
      inputSchema: {
        adventureId,
        op: z.enum(['create', 'use', 'move', 'copy', 'rename', 'remove']),
        kinds: z.array(ListKind).min(1).max(3).optional().describe('op "create".'),
        label: z.string().max(40).optional().describe('op "create" or "rename": the list name.'),
        listIds: z.array(z.uuid()).min(1).max(3).optional().describe('op "use".'),
        listId: z.uuid().optional().describe('op "rename" or "remove".'),
        elementId: z.uuid().optional().describe('op "move" or "copy".'),
        fromListId: z.uuid().optional().describe('op "move" or "copy".'),
        toListId: z.uuid().optional().describe('op "move" or "copy".'),
      },
      annotations: PLAY,
    },
    ({ adventureId: id, ...args }) =>
      run(async () =>
        playResult(ctx, await listSets.updateListSet(deps, actor, id, ListSetBody.parse(args))),
      ),
  );

  server.registerTool(
    'mythic_session',
    {
      title: 'Start or end a play session',
      description:
        'Mark when the players sit down to play (op "start") and when they stop (op "end"). Starting a session restores Peril Points if the campaign settings say so. Sessions carry over from one adventure to the next; get_adventure_state → session shows the current one. At the start of a session, recap where the story stands before playing.',
      inputSchema: { adventureId, op: z.enum(['start', 'end']) },
      annotations: PLAY,
    },
    (args) =>
      run(async () =>
        playResult(
          ctx,
          await peril.playSession(
            deps,
            actor,
            args.adventureId,
            PlaySessionBody.parse({ op: args.op }),
          ),
        ),
      ),
  );
};
