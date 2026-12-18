/**
 * GM en la web (D37, docs/16): Claude dirige la partida desde la app, por la API de Anthropic, con
 * las mismas herramientas que el conector MCP. Los jugadores le escriben en un chat de la Mesa.
 */
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id } from './schemas.ts';

const IsoDateTime = z.iso.datetime();
// Se repiten aquí: importarlos de `api.ts` haría un ciclo al cargar.
const CampaignParams = z.object({ campaignId: Id });
const AdventureParams = z.object({ adventureId: Id });

/** Lo más largo que se puede escribir en el chat de una vez. */
export const GM_WEB_MESSAGE_MAX = 2000;

/** Estado del GM en la web de una campaña. */
export const GmWebStatus = z.object({
  /** ¿El servidor tiene clave? Sin ella no se muestra nada. */
  available: z.boolean(),
  /** ¿Lo encendió el dueño en esta campaña? */
  enabled: z.boolean(),
  /** ¿Quien pregunta puede encenderlo o apagarlo (el dueño)? */
  canManage: z.boolean(),
  /** Gasto estimado de este mes, entre todas las campañas, en dólares. */
  spentUsd: z.number().nonnegative(),
  limitUsd: z.number().nonnegative(),
});
export type GmWebStatus = z.infer<typeof GmWebStatus>;

export const SetGmWebRequest = z.object({ enabled: z.boolean() });

/** Por qué se cortó un turno. */
export const GM_WEB_ERRORS = [
  /** Se acabó el gasto del mes. */
  'budget',
  /** Claude no quiso seguir por seguridad. */
  'refusal',
  /** Usó demasiadas herramientas de una vez. */
  'limit',
  /** Escribió demasiado de una vez. */
  'length',
  /** La API está saturada o pidió esperar. */
  'busy',
  /** La clave no sirve o no tiene saldo. */
  'auth',
  /** Lo apagaron mientras pensaba. */
  'disabled',
  /** El servidor se reinició a medias. */
  'interrupted',
  /** Otro fallo de la API o de la red. */
  'api',
] as const;
export const GmWebError = z.enum(GM_WEB_ERRORS);
export type GmWebError = z.infer<typeof GmWebError>;

export const GmWebTurn = z.object({
  id: Id,
  status: z.enum(['running', 'done', 'failed', 'interrupted']),
  /** Herramienta que está usando (`mythic_ask_fate_question`…), para decir qué hace. */
  activity: z.string().nullable(),
  error: GmWebError.nullable(),
  startedAt: IsoDateTime,
  endedAt: IsoDateTime.nullable(),
});
export type GmWebTurn = z.infer<typeof GmWebTurn>;

export const GmWebMessage = z.object({
  id: Id,
  /** `player`: lo escribió alguien de la mesa; `gm`: lo contestó Claude. */
  kind: z.enum(['player', 'gm']),
  /** Nombre de quien lo escribió; `null` si es del GM o la persona ya no está. */
  authorName: z.string().nullable(),
  mine: z.boolean(),
  text: z.string(),
  /** `pending`: espera a que el GM lo lea; `refused`: el GM no pudo responderlo. */
  state: z.enum(['pending', 'sent', 'refused']),
  createdAt: IsoDateTime,
});
export type GmWebMessage = z.infer<typeof GmWebMessage>;

/** El chat de una aventura: los últimos mensajes y el turno más reciente. */
export const GmWebChat = z.object({
  /** El GM en la web está disponible y encendido en esta campaña. */
  enabled: z.boolean(),
  /** ¿Quien mira puede escribir (dueño o jugador)? */
  canWrite: z.boolean(),
  messages: z.array(GmWebMessage),
  turn: GmWebTurn.nullable(),
});
export type GmWebChat = z.infer<typeof GmWebChat>;

export const SendGmWebMessageRequest = z.object({
  text: z.string().trim().min(1).max(GM_WEB_MESSAGE_MAX),
});

const def = <const E extends EndpointDef>(e: E): E => e;

export const gmWebEndpoints = {
  getGmWeb: def({
    method: 'GET',
    path: '/campaigns/:campaignId/gm-web',
    params: CampaignParams,
    response: GmWebStatus,
  }),
  setGmWeb: def({
    method: 'PATCH',
    path: '/campaigns/:campaignId/gm-web',
    params: CampaignParams,
    body: SetGmWebRequest,
    response: GmWebStatus,
  }),
  getGmWebChat: def({
    method: 'GET',
    path: '/adventures/:adventureId/gm-web',
    params: AdventureParams,
    response: GmWebChat,
  }),
  /** Se contesta enseguida (202): el GM piensa aparte y la Mesa se entera en vivo. */
  sendGmWebMessage: def({
    method: 'POST',
    path: '/adventures/:adventureId/gm-web/messages',
    params: AdventureParams,
    body: SendGmWebMessageRequest,
    response: GmWebChat,
    status: 202,
    rateLimitPerMinute: 30,
  }),
  /** Vuelve a intentar el turno que falló con los mensajes que siguen esperando. */
  retryGmWeb: def({
    method: 'POST',
    path: '/adventures/:adventureId/gm-web/retry',
    params: AdventureParams,
    response: GmWebChat,
    status: 202,
    rateLimitPerMinute: 10,
  }),
};
