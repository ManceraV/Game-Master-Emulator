/**
 * Tools para corregir la partida (D24): volver a un punto anterior y llevar la cuenta de lo que la
 * mesa le corrige al GM. No llevan prefijo de sistema: valen para cualquier juego.
 */
import { BacktrackBody, BacktrackPreview, BacktrackTarget, GmCorrectionBody } from '@gme/contracts';
import { z } from 'zod';
import * as corrections from '../../play/backtrack.ts';
import { type McpToolModule, ok, PLAY, playResult, run } from './kit.ts';

export const correctionTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;
  const adventureId = z
    .uuid()
    .describe('Adventure id (from list_campaigns or get_adventure_state).');

  server.registerTool(
    'gm_backtrack',
    {
      title: 'Go back to an earlier point of the adventure',
      description:
        'Undo a play AND everything after it, and put the game back as it was: scenes, lists, Chaos Factor, tracks and, in The One Ring, the Company, its heroes, the journey and the combat. Use it when the players reject what happened ("no, my character would never do that", "go back to before the ambush") or when you misread a rule and the story went on from it. to "event": back to just before that event (eventId from read_events or get_adventure_state). "lastPlay": only the last play. "sceneStart": back to right after the current scene opened. Nothing is deleted: undone events stay in the log, marked, and gm_backtrack to the backtrack event itself restores them. Call it first with preview: true, tell the players what will be undone and get their OK; then call it again without preview. For a single oracle call that changed nothing else, retcon is enough.',
      inputSchema: {
        adventureId,
        to: z.enum(['event', 'lastPlay', 'sceneStart']),
        eventId: z.uuid().optional().describe('to "event": the first event to undo.'),
        reason: z
          .string()
          .max(500)
          .optional()
          .describe('What the players did not like, in their language: it shows on the card.'),
        preview: z.boolean().default(false).describe('Only say what would be undone.'),
      },
      annotations: { ...PLAY, destructiveHint: true },
    },
    ({ adventureId: id, preview, reason, ...target }) =>
      run(async () => {
        if (preview) {
          const p = BacktrackPreview.parse(
            await corrections.previewBacktrack(deps, actor, id, BacktrackTarget.parse(target)),
          );
          const where = p.scene
            ? `scene ${String(p.scene.number)}, ${p.scene.open ? 'open' : 'closed'}`
            : 'no scene started';
          return ok(
            `This would undo ${String(p.undone)} event(s), from #${String(p.fromSeq)} on, and leave the adventure at ${where}, Chaos ${String(p.chaos.after)}. Nothing has changed yet: ask the players.`,
            p,
          );
        }
        return playResult(
          ctx,
          await corrections.backtrack(deps, actor, id, BacktrackBody.parse({ ...target, reason })),
          'Went back. Re-read the state below: forget what was undone, and narrate from here (gm_narrate) in one or two sentences before handing the turn to the players.',
        );
      }),
  );

  server.registerTool(
    'gm_correction',
    {
      title: 'Record or settle a correction from the players',
      description:
        'Corrections the players make to your narration. They can write them in the web app: they show up in the state as corrections until they are settled. op "add": record one they told you in the chat and you cannot fix right now (targetEventId: the card it is about). op "resolve": the correction is settled (you fixed it, or the players let it go). Usually you do not need this tool: telling it again with gm_narrate and replaces settles the correction of that narration by itself.',
      inputSchema: {
        adventureId,
        op: z.enum(['add', 'resolve']),
        text: z.string().max(1000).optional().describe('op "add": what should be different.'),
        targetEventId: z.uuid().optional().describe('op "add": the event it is about.'),
        correctionId: z.uuid().optional().describe('op "resolve": from the state → corrections.'),
      },
      annotations: PLAY,
    },
    ({ adventureId: id, ...args }) =>
      run(async () =>
        playResult(ctx, await corrections.correctGm(deps, actor, id, GmCorrectionBody.parse(args))),
      ),
  );
};
