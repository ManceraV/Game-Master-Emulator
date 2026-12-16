/**
 * Ilustrar momentos clave (D26, docs/10): Claude describe la imagen y un servicio externo la pinta.
 * Se ve en la Mesa y se guarda en el diario de la aventura. Vale para cualquier reglamento.
 */
import {
  CreateIllustrationRequest,
  type Illustration,
  ILLUSTRATION_CAPTION_MAX,
  ILLUSTRATION_DESCRIPTION_MAX,
  IllustrationShape,
  IllustrationStyle,
  ImageService,
} from '@gme/contracts';
import { z } from 'zod';
import { type McpToolModule, ok, PLAY, run } from './kit.ts';

type IllustrationDto = z.input<typeof Illustration>;

/** Lo que Claude necesita de una ilustración: qué es y cómo va. */
export const illustrationView = (i: IllustrationDto) => ({
  id: i.id,
  caption: i.caption,
  status: i.status,
  ...(i.error && { error: i.error }),
  style: i.style,
  ...(i.eventId && { eventId: i.eventId }),
  createdAt: i.createdAt,
});

export const illustrationTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;

  server.registerTool(
    'gm_illustrate',
    {
      title: 'Illustrate a key moment',
      description:
        'Have an image service paint a key moment of the story. The picture appears at the Table (the web app the players have open) and is kept in the adventure’s journal and the campaign’s album. Use it when the players ask for it, and on your own only for a moment worth remembering: a first sight of an important place, the reveal of the villain, a turning point, the last image of an adventure. Each picture costs real money and counts against a monthly limit: at most about one per scene, and never two of the same moment. The image service knows nothing about the game, so describe everything that is seen, in one or two sentences per element: the place, the light, the action, and what every character in it looks like (species, build, hair, clothes, gear), using the same words each time so they stay recognisable. Only what the characters can already see: no spoilers. Describe original designs, never "as in the film" or a real person. It is painted in the background (usually under a minute): do not wait for it, keep playing. read_journal shows how it went.',
      inputSchema: {
        adventureId: z
          .uuid()
          .describe('Adventure id (from list_campaigns or get_adventure_state).'),
        description: z
          .string()
          .min(1)
          .max(ILLUSTRATION_DESCRIPTION_MAX)
          .describe('What is seen in the picture, in any language.'),
        caption: z
          .string()
          .min(1)
          .max(ILLUSTRATION_CAPTION_MAX)
          .describe('Short caption in the players’ language, like a chapter illustration.'),
        style: IllustrationStyle.optional().describe(
          'Leave it out to keep the style of the adventure’s last picture (or the one that fits the genre); change it only if the players ask.',
        ),
        shape: IllustrationShape.optional().describe(
          'landscape (default) for places and action, portrait for a character.',
        ),
        service: ImageService.optional().describe(
          'Only if the players ask for a specific service.',
        ),
        eventId: z
          .uuid()
          .optional()
          .describe('The event it illustrates (for example, the id of your narration).'),
      },
      annotations: { ...PLAY, openWorldHint: true },
    },
    ({ adventureId, ...args }) =>
      run(async () => {
        const illustration = await deps.images.create(
          actor,
          adventureId,
          CreateIllustrationRequest.parse(args),
        );
        const { used, limit } = await deps.images.status();
        return ok(
          `Being painted with ${illustration.service} (${String(used)}/${String(limit)} pictures this month). It will show up at the Table by itself: keep playing.`,
          illustrationView(illustration),
        );
      }),
  );
};
