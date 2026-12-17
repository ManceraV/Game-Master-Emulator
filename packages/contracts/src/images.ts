/**
 * Ilustraciones (D26) y retratos (D29), docs/10: imágenes de momentos de la partida y de sus
 * personajes, que pinta un servicio externo o sube la mesa. No son jugadas: no pasan por el registro
 * firmado y se pueden borrar.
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
  'higgsfield',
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
export const PORTRAIT_DESCRIPTION_MAX = 600;
/** Retratos que se mandan como mucho con una ilustración. */
export const ILLUSTRATION_PORTRAITS_MAX = 4;

/** Tope de una imagen subida. El navegador la reduce antes, así que casi nunca se llega. */
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
/** En base64 ocupa un tercio más. */
const UploadedImage = z.base64().max(Math.ceil(UPLOAD_MAX_BYTES / 3) * 4);
const UPLOAD_BODY_LIMIT = 3 * 1024 * 1024;

const ImageStatus = z.enum(['pending', 'ready', 'failed']);

export const Illustration = z.object({
  id: Id,
  adventureId: Id,
  sceneId: Id.nullable(),
  /** La tarjeta de la Mesa que ilustra, si salió de una. */
  eventId: Id.nullable(),
  /** Pie de la imagen. */
  caption: z.string(),
  /** Lo que se pidió pintar. Vacío si la subió alguien de la mesa. */
  description: z.string(),
  /** Sin estilo, servicio ni modelo: la subió la mesa o la trajo Claude de otro conector (D32). */
  style: IllustrationStyle.nullable(),
  shape: IllustrationShape,
  status: ImageStatus,
  error: IllustrationError.nullable(),
  service: ImageService.nullable(),
  model: z.string().nullable(),
  /** Retratos de quienes salen: su aspecto se le dio al servicio. */
  portraitIds: z.array(Id),
  /** Cuántos de ellos aceptó como imagen; los demás, solo descritos con palabras. */
  portraitsSent: z.int().nonnegative(),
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
  /** Retratos de quienes salen. Sin la lista, los de quienes nombre la descripción. */
  portraits: z.array(Id).max(ILLUSTRATION_PORTRAITS_MAX).optional(),
});
export const UpdateIllustrationRequest = z.object({ caption: Line(ILLUSTRATION_CAPTION_MAX) });
/** Una imagen propia para el diario. */
export const UploadIllustrationRequest = z.object({
  image: UploadedImage,
  caption: Line(ILLUSTRATION_CAPTION_MAX),
  eventId: Id.optional(),
  sceneId: Id.optional(),
});

/**
 * Retrato de un personaje jugador o de la lista de Personajes: uno por personaje. Sirve de
 * referencia para que se parezca de una ilustración a otra.
 */
export const Portrait = z.object({
  id: Id,
  campaignId: Id,
  characterId: Id,
  characterKind: z.enum(['player', 'listed']),
  characterName: z.string(),
  /** Cómo es: se añade a las ilustraciones en las que sale. */
  description: z.string(),
  /** Sin estilo, servicio ni modelo: lo subió la mesa o lo trajo Claude de otro conector (D32). */
  style: IllustrationStyle.nullable(),
  /** Del último intento. Mientras se repinta, o si falla, se sigue viendo el anterior. */
  status: ImageStatus,
  error: IllustrationError.nullable(),
  service: ImageService.nullable(),
  model: z.string().nullable(),
  width: z.int().nullable(),
  height: z.int().nullable(),
  /** Desde cuándo está la imagen que se ve; `null` si aún no hay ninguna. */
  imageAt: Timestamp.nullable(),
  source: z.enum(['user', 'mcpClient']),
  authorName: z.string().nullable(),
  createdAt: Timestamp,
});
export type Portrait = z.infer<typeof Portrait>;
export const PortraitList = z.object({ portraits: z.array(Portrait) });

export const PaintPortraitRequest = z.object({
  characterId: Id,
  description: Line(PORTRAIT_DESCRIPTION_MAX),
  /** Sin estilo, el de los demás retratos de la campaña o el que va con el género. */
  style: IllustrationStyle.optional(),
  service: ImageService.optional(),
});
export const UploadPortraitRequest = z.object({
  characterId: Id,
  image: UploadedImage,
  description: z.string().trim().max(PORTRAIT_DESCRIPTION_MAX).optional(),
});
export const UpdatePortraitRequest = z.object({
  description: z.string().trim().max(PORTRAIT_DESCRIPTION_MAX),
});

/** Servicios listos y cuántas imágenes quedan este mes (UTC). */
export const ImagesStatus = z.object({
  /** El primero es el de por defecto. Vacío: nadie puso una clave. */
  services: z.array(
    z.object({
      id: ImageService,
      model: z.string(),
      /** Acepta retratos como referencia; si no, solo se los describe con palabras. */
      references: z.boolean(),
    }),
  ),
  used: z.int().nonnegative(),
  limit: z.int().nonnegative(),
  /** Hay servicio y quedan imágenes este mes. */
  available: z.boolean(),
});

const AdventureParams = z.object({ adventureId: Id });
const CampaignParams = z.object({ campaignId: Id });
export const IllustrationParams = z.object({ illustrationId: Id });
export const PortraitParams = z.object({ portraitId: Id });

/** Rutas de las imágenes (no están en `endpoints`: responden la imagen, no JSON). */
export const ILLUSTRATION_IMAGE_PATH = '/illustrations/:illustrationId/image';
export const PORTRAIT_IMAGE_PATH = '/portraits/:portraitId/image';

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
    params: CampaignParams,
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
  uploadIllustration: def({
    method: 'POST',
    path: '/adventures/:adventureId/illustrations/upload',
    params: AdventureParams,
    body: UploadIllustrationRequest,
    response: Illustration,
    status: 201,
    rateLimitPerMinute: 20,
    bodyLimit: UPLOAD_BODY_LIMIT,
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
  listPortraits: def({
    method: 'GET',
    path: '/campaigns/:campaignId/portraits',
    params: CampaignParams,
    response: PortraitList,
  }),
  /** Pinta el retrato de un personaje, o lo repinta si ya tenía. Responde enseguida, `pending`. */
  paintPortrait: def({
    method: 'POST',
    path: '/campaigns/:campaignId/portraits',
    params: CampaignParams,
    body: PaintPortraitRequest,
    response: Portrait,
    rateLimitPerMinute: 20,
  }),
  uploadPortrait: def({
    method: 'POST',
    path: '/campaigns/:campaignId/portraits/upload',
    params: CampaignParams,
    body: UploadPortraitRequest,
    response: Portrait,
    rateLimitPerMinute: 20,
    bodyLimit: UPLOAD_BODY_LIMIT,
  }),
  /** Corrige cómo es, sin repintarlo. */
  updatePortrait: def({
    method: 'PATCH',
    path: '/portraits/:portraitId',
    params: PortraitParams,
    body: UpdatePortraitRequest,
    response: Portrait,
  }),
  deletePortrait: def({
    method: 'DELETE',
    path: '/portraits/:portraitId',
    params: PortraitParams,
    response: Ok,
  }),
} as const;
