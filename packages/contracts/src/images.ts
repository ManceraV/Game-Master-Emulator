/**
 * Ilustraciones (D26, docs/10): imágenes de momentos de la partida que pinta un servicio externo.
 * No son jugadas: no pasan por el registro firmado, se guardan con el diario y se pueden borrar.
 */
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id } from './schemas.ts';

const Timestamp = z.iso.datetime();
const Ok = z.object({ ok: z.literal(true) });
const Line = (max: number) => z.string().trim().min(1).max(max);

/** Servicios con los que sabe hablar el servidor. Solo valen los que tienen su clave puesta. */
export const IMAGE_SERVICES = [
  'openai',
  'gemini',
  'flux',
  'xai',
  'ideogram',
  'fal',
  'replicate',
  'elevenlabs',
] as const;
export const ImageService = z.enum(IMAGE_SERVICES);
export type ImageService = z.infer<typeof ImageService>;

export const ILLUSTRATION_STYLES = [
  'watercolor',
  'oil',
  'ink',
  'engraving',
  'storybook',
  'comic',
  'cinematic',
  'noir',
  'neon',
] as const;
export const IllustrationStyle = z.enum(ILLUSTRATION_STYLES);
export type IllustrationStyle = z.infer<typeof IllustrationStyle>;

export const IllustrationShape = z.enum(['landscape', 'portrait', 'square']);
export type IllustrationShape = z.infer<typeof IllustrationShape>;

/** Por qué no salió una imagen: la web lo explica en el idioma de cada quien. */
export const ILLUSTRATION_ERRORS = [
  /** El servicio no quiso pintarla por sus normas. */
  'refused',
  /** Sin saldo, sin cuota o con demasiadas peticiones en el servicio. */
  'credits',
  /** La clave no vale o no tiene permiso. */
  'key',
  'timeout',
  /** El servidor se reinició a mitad. */
  'interrupted',
  'failed',
] as const;
export const IllustrationError = z.enum(ILLUSTRATION_ERRORS);
export type IllustrationError = z.infer<typeof IllustrationError>;

export const ILLUSTRATION_DESCRIPTION_MAX = 1500;
export const ILLUSTRATION_CAPTION_MAX = 200;

export const Illustration = z.object({
  id: Id,
  adventureId: Id,
  sceneId: Id.nullable(),
  /** La tarjeta de la Mesa que ilustra, si salió de una. */
  eventId: Id.nullable(),
  /** Pie de la imagen. */
  caption: z.string(),
  /** Lo que se pidió pintar. */
  description: z.string(),
  style: IllustrationStyle,
  shape: IllustrationShape,
  status: z.enum(['pending', 'ready', 'failed']),
  error: IllustrationError.nullable(),
  service: ImageService,
  model: z.string(),
  width: z.int().nullable(),
  height: z.int().nullable(),
  /** `mcpClient`: la pidió Claude. */
  source: z.enum(['user', 'mcpClient']),
  authorId: Id,
  authorName: z.string().nullable(),
  createdAt: Timestamp,
});
export type Illustration = z.infer<typeof Illustration>;
export const IllustrationList = z.object({ illustrations: z.array(Illustration) });

export const CreateIllustrationRequest = z.object({
  description: Line(ILLUSTRATION_DESCRIPTION_MAX),
  /** Sin pie, se usa el principio de la descripción. */
  caption: Line(ILLUSTRATION_CAPTION_MAX).optional(),
  /** Sin estilo, el de la última de la aventura o el que va con el género. */
  style: IllustrationStyle.optional(),
  shape: IllustrationShape.default('landscape'),
  /** Sin servicio, el que el servidor tiene por defecto. */
  service: ImageService.optional(),
  eventId: Id.optional(),
  /** Sin escena, la de la tarjeta o la que esté abierta. */
  sceneId: Id.optional(),
});
export const UpdateIllustrationRequest = z.object({ caption: Line(ILLUSTRATION_CAPTION_MAX) });

/** Servicios listos y cuántas imágenes quedan este mes (UTC). */
export const ImagesStatus = z.object({
  /** El primero es el de por defecto. Vacío: nadie puso una clave. */
  services: z.array(z.object({ id: ImageService, model: z.string() })),
  used: z.int().nonnegative(),
  limit: z.int().nonnegative(),
  /** Hay servicio y quedan imágenes este mes. */
  available: z.boolean(),
});

const AdventureParams = z.object({ adventureId: Id });
export const IllustrationParams = z.object({ illustrationId: Id });

/** Ruta de la imagen (no está en `endpoints`: responde la imagen, no JSON). */
export const ILLUSTRATION_IMAGE_PATH = '/illustrations/:illustrationId/image';

const def = <const E extends EndpointDef>(e: E): E => e;

export const imageEndpoints = {
  getImages: def({ method: 'GET', path: '/images', response: ImagesStatus }),
  listIllustrations: def({
    method: 'GET',
    path: '/adventures/:adventureId/illustrations',
    params: AdventureParams,
    response: IllustrationList,
  }),
  listCampaignIllustrations: def({
    method: 'GET',
    path: '/campaigns/:campaignId/illustrations',
    params: z.object({ campaignId: Id }),
    response: IllustrationList,
  }),
  /** Responde enseguida con la imagen `pending`; se pinta en segundo plano. */
  createIllustration: def({
    method: 'POST',
    path: '/adventures/:adventureId/illustrations',
    params: AdventureParams,
    body: CreateIllustrationRequest,
    response: Illustration,
    status: 201,
    rateLimitPerMinute: 20,
  }),
  updateIllustration: def({
    method: 'PATCH',
    path: '/illustrations/:illustrationId',
    params: IllustrationParams,
    body: UpdateIllustrationRequest,
    response: Illustration,
  }),
  /** Vuelve a pintar una que falló, con lo mismo que se pidió. */
  retryIllustration: def({
    method: 'POST',
    path: '/illustrations/:illustrationId/retry',
    params: IllustrationParams,
    response: Illustration,
    rateLimitPerMinute: 20,
  }),
  deleteIllustration: def({
    method: 'DELETE',
    path: '/illustrations/:illustrationId',
    params: IllustrationParams,
    response: Ok,
  }),
} as const;
