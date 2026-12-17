/**
 * Ilustrar momentos clave (D26) y retratar personajes (D29), docs/10: Claude describe la imagen y un
 * servicio externo la pinta, o trae la que acaba de hacer con otro conector (D32). Vale para
 * cualquier reglamento.
 */
import {
  CreateIllustrationRequest,
  type Illustration,
  ILLUSTRATION_CAPTION_MAX,
  ILLUSTRATION_DESCRIPTION_MAX,
  ILLUSTRATION_PORTRAITS_MAX,
  IllustrationShape,
  IllustrationStyle,
  ImageService,
  type Portrait,
  PORTRAIT_DESCRIPTION_MAX,
} from '@gme/contracts';
import { elements, playerCharacters } from '@gme/db';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { badRequest, conflict } from '../../../http/errors.ts';
import { PLAY_ROLES } from '../../campaigns/access.ts';
import { adventureFor } from '../../play/adventures.ts';
import { type McpToolContext, type McpToolModule, ok, PLAY, run } from './kit.ts';

type IllustrationDto = z.input<typeof Illustration>;

/** Lo que Claude necesita de una ilustración: qué es y cómo va. */
export const illustrationView = (i: IllustrationDto) => ({
  id: i.id,
  caption: i.caption,
  status: i.status,
  ...(i.error && { error: i.error }),
  ...(i.style && { style: i.style }),
  ...(!i.service &&
    (i.source === 'mcpClient' ? { madeElsewhere: true } : { uploadedByPlayers: true })),
  ...(i.eventId && { eventId: i.eventId }),
  createdAt: i.createdAt,
});

/** Quién tiene retrato y cómo es, para `get_adventure_state`. */
export const portraitView = (p: z.input<typeof Portrait>) => ({
  id: p.id,
  character: p.characterName,
  appearance: p.description,
  status: p.status,
  ...(p.error && { error: p.error }),
});

/** La imagen que Claude hizo con otro conector (Higgsfield, por ejemplo), en vez de encargarla. */
const imageUrl = z
  .url({ protocol: /^https$/ })
  .max(2000)
  .optional()
  .describe(
    'Only for a picture you have just made with another connector of this chat (for example Higgsfield, which spends the player’s own plan): the direct https link to the image file (PNG, JPEG or WebP, up to 6 MB, so ask for 1K). It is copied here and nothing is painted or charged. Never the link of a web page or of someone else’s picture.',
  );

const fold = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('es');

/** El personaje al que se refiere Claude, por su id o por su nombre tal como está en la lista. */
async function characterNamed({ deps: { db } }: McpToolContext, campaignId: string, who: string) {
  const players = await db
    .select({ id: playerCharacters.id, name: playerCharacters.name })
    .from(playerCharacters)
    .where(eq(playerCharacters.campaignId, campaignId));
  const listed = await db
    .select({ id: elements.id, name: elements.name })
    .from(elements)
    .where(
      and(
        eq(elements.campaignId, campaignId),
        eq(elements.kind, 'character'),
        eq(elements.status, 'active'),
      ),
    );
  const all = [...players, ...listed];
  const found = all.find((c) => c.id === who) ?? all.find((c) => fold(c.name) === fold(who));
  if (found) return found;
  throw badRequest(
    'No hay ningún personaje con ese nombre. Tiene que ser un personaje jugador o estar en la lista de Personajes (mythic_update_list).',
    { characters: all.map((c) => c.name) },
  );
}

/** Si el servidor no puede pintar, qué le queda a Claude: otro conector o que la mesa la suba. */
async function assertCanPaint({ deps }: McpToolContext): Promise<void> {
  const { available, services } = await deps.images.status();
  if (available) return;
  throw conflict(
    `The server cannot paint right now: ${services.length > 0 ? 'this month’s pictures are used up' : 'it has no image service'}. If this chat has another connector that makes pictures (for example Higgsfield), paint it there and call this tool again with the direct link in imageUrl. Otherwise, the players can upload a picture in the web app.`,
  );
}

export const illustrationTools: McpToolModule = (server, ctx) => {
  const { deps, actor } = ctx;

  server.registerTool(
    'gm_illustrate',
    {
      title: 'Illustrate a key moment',
      description:
        'Have an image service paint a key moment of the story. The picture appears at the Table (the web app the players have open) and is kept in the adventure’s journal and the campaign’s album. Use it when the players ask for it, and on your own only for a moment worth remembering: a first sight of an important place, the reveal of the villain, a turning point, the last image of an adventure. Each picture costs real money and counts against a monthly limit: at most about one per scene, and never two of the same moment. The image service knows nothing about the game, so describe everything that is seen, in one or two sentences per element: the place, the light, the action, and what every character in it looks like (species, build, hair, clothes, gear), using the same words each time so they stay recognisable. Characters with a portrait (get_adventure_state → portraits) are the exception: call them by the name in the list and their portrait goes along by itself, so say only what they are doing and what has changed about them. Only what the characters can already see: no spoilers. Describe original designs, never "as in the film" or a real person. It is painted in the background (usually under a minute): do not wait for it, keep playing. read_journal shows how it went. If you made the picture yourself with another connector, pass its link in imageUrl.',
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
        imageUrl,
        portraits: z
          .array(z.uuid())
          .max(ILLUSTRATION_PORTRAITS_MAX)
          .optional()
          .describe(
            'Ids of the portraits to follow. Leave it out: the ones of the characters you name are used. Pass [] only to ignore them (a disguise, a flashback).',
          ),
      },
      annotations: { ...PLAY, openWorldHint: true },
    },
    ({ adventureId, imageUrl: madeElsewhere, ...args }) =>
      run(async () => {
        if (madeElsewhere) {
          await adventureFor(deps.db, actor, adventureId, { roles: PLAY_ROLES });
          const image = await deps.fetchImage(madeElsewhere);
          const { description, caption, eventId } = args;
          return ok(
            'Saved: it is already at the Table and in the journal.',
            illustrationView(
              await deps.images.upload(actor, adventureId, {
                image,
                description,
                caption,
                eventId,
              }),
            ),
          );
        }
        await assertCanPaint(ctx);
        const illustration = await deps.images.create(
          actor,
          adventureId,
          CreateIllustrationRequest.parse(args),
        );
        const { used, limit } = await deps.images.status();
        const likeness = illustration.portraitIds.length;
        return ok(
          `Being painted with ${illustration.service ?? 'a service'} (${String(used)}/${String(limit)} pictures this month)${
            likeness > 0 ? `, following ${String(likeness)} portrait${likeness > 1 ? 's' : ''}` : ''
          }. It will show up at the Table by itself: keep playing.`,
          illustrationView(illustration),
        );
      }),
  );

  server.registerTool(
    'gm_portrait',
    {
      title: 'Paint a character’s portrait',
      description:
        'Have an image service paint the portrait of a player character or of a character in the Characters list, so they look the same in every picture from then on (gm_illustrate follows it by itself when you name them). The players see it next to the name at the Table, on the campaign page and in the album. You may do it on your own for someone who matters and will come back: the villain, a patron, a companion; at most one per scene, and never for passers-by. Always do it when the players ask. Each one costs real money and counts against the same monthly limit as the illustrations. For a player character, use the look their player has described, or ask them first. It is painted in the background: do not wait for it, keep playing. If you made it yourself with another connector, pass its link in imageUrl.',
      inputSchema: {
        adventureId: z
          .uuid()
          .describe('Adventure id (from list_campaigns or get_adventure_state).'),
        character: z
          .string()
          .min(1)
          .max(200)
          .describe('Name (as written in the Characters list) or id of the character.'),
        appearance: z
          .string()
          .min(1)
          .max(PORTRAIT_DESCRIPTION_MAX)
          .describe(
            'What anyone can see of them, in any language: species, age, build, face, hair, clothes, something that sets them apart. Lasting traits, not what they are doing now. No secrets: the players can read it. An original design, never "as in the film" or a real person.',
          ),
        style: IllustrationStyle.optional().describe(
          'Leave it out to match the campaign’s other portraits (or the genre); change it only if the players ask.',
        ),
        service: ImageService.optional().describe(
          'Only if the players ask for a specific service.',
        ),
        replace: z
          .boolean()
          .default(false)
          .describe(
            'Paint again someone who already has a portrait: because the players asked, or because their looks changed for good.',
          ),
        imageUrl,
      },
      annotations: { ...PLAY, openWorldHint: true },
    },
    ({ adventureId, character, appearance, style, service, replace, imageUrl: madeElsewhere }) =>
      run(async () => {
        const { campaign } = await adventureFor(deps.db, actor, adventureId, {
          roles: PLAY_ROLES,
        });
        const { id, name } = await characterNamed(ctx, campaign.id, character);
        const { portraits } = await deps.portraits.list(actor, campaign.id);
        const current = portraits.find((p) => p.characterId === id);
        if (current?.imageAt && !replace) {
          throw conflict(
            `${name} ya tiene retrato. Para cambiarlo, repite la petición con replace: true.`,
            portraitView(current),
          );
        }
        if (madeElsewhere) {
          const image = await deps.fetchImage(madeElsewhere);
          return ok(
            `Saved as the portrait of ${name}: the players can already see it.`,
            portraitView(
              await deps.portraits.upload(actor, campaign.id, {
                characterId: id,
                description: appearance,
                image,
              }),
            ),
          );
        }
        await assertCanPaint(ctx);
        const portrait = await deps.portraits.paint(actor, campaign.id, {
          characterId: id,
          description: appearance,
          ...(style && { style }),
          ...(service && { service }),
        });
        const { used, limit } = await deps.images.status();
        return ok(
          `The portrait of ${name} is being painted with ${portrait.service ?? 'a service'} (${String(used)}/${String(limit)} pictures this month). It will show up by itself: keep playing.`,
          portraitView(portrait),
        );
      }),
  );
};
