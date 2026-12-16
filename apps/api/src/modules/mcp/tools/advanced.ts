/**
 * Reglas avanzadas de Mythic (docs/02 §2.9–2.11): marcadores de progreso con su prueba de
 * descubrimiento. Pasan por los mismos casos de uso que REST.
 */
import { DiscoveryCheckBody, TrackProgressBody, TrackUpdateBody } from '@gme/contracts';
import { z } from 'zod';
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
};
