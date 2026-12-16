/**
 * Voz del GM (D15, docs/08): `gm_narrate` publica la narración en el registro de la aventura y la
 * Mesa la lee en voz alta, con la voz del servidor (ElevenLabs) si hay créditos o con la del
 * navegador. Vale para cualquier reglamento.
 */
import { NARRATION_MARKS } from '@gme/content';
import { NARRATION_MAX } from '@gme/contracts';
import { z } from 'zod';
import { narrate } from '../../voice/service.ts';
import { type McpToolModule, PLAY, playResult, run } from './kit.ts';

export const voiceTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;

  server.registerTool(
    'gm_narrate',
    {
      title: 'Narrate aloud at the Table',
      description: `Publish your narration to the adventure so the Table (the web app the players have open) reads it aloud. Use it for every piece of narration meant to be heard: scene openings, descriptions, NPC lines, outcomes. Write for the ear (see how_to_gm → "Voice at the Table"): short sentences, no markdown, lists or emojis, mechanics left out (put rolls and numbers in the chat instead), at most ~120 words, end with a question to the players. Optional voice marks, written inline in the players' language: ${NARRATION_MARKS.join(' ')}. A style mark ([susurro], [grito], [lento], [dramático], [tenso], [suave]) holds until the next one; [normal] returns to the plain voice; pauses and [suspiro] are instant. The players hear it and read it on a card, so do not repeat the narration word for word in the chat.`,
      inputSchema: {
        adventureId: z
          .uuid()
          .describe('Adventure id (from list_campaigns or get_adventure_state).'),
        text: z
          .string()
          .min(1)
          .max(NARRATION_MAX)
          .describe('The narration, with optional voice marks.'),
        replaces: z
          .uuid()
          .optional()
          .describe(
            'Event id of an earlier narration that this one corrects: it is crossed out, and the players’ correction about it is settled.',
          ),
      },
      annotations: PLAY,
    },
    (args) =>
      run(async () => {
        const result = await narrate(deps, deps.voice, actor, args.adventureId, {
          text: args.text,
          ...(args.replaces && { replaces: args.replaces }),
        });
        const voice = await deps.voice.status();
        const how = voice.available
          ? `The server voices it with ${voice.model ?? 'its model'} (${String(voice.creditsUsed)}/${String(voice.creditsLimit)} credits used this month).`
          : "Each screen reads it with the browser's voice.";
        return playResult(ctx, result, `Narration published to the Table. ${how}`);
      }),
  );
};
