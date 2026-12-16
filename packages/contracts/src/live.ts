/**
 * Tiempo real (D23): un canal SSE por campaña que solo avisa de que algo cambió. No lleva datos de
 * la partida: quien lo recibe vuelve a pedir por REST lo que tiene en pantalla, con su autorización.
 */
import { z } from 'zod';
import { API_PREFIX, buildPath } from './api.ts';

/** Cada pestaña se identifica en sus cambios para no refrescarse por lo que hizo ella misma. */
export const LIVE_CLIENT_HEADER = 'x-live-client';

/**
 * Saludo del servidor al abrir el canal. Hasta que llega, la web no se fía de la conexión: un proxy
 * que retuviera el flujo daría las cabeceras y ningún aviso.
 */
export const LIVE_READY_EVENT = 'ready';

export const LiveMessage = z.object({
  /** Pestaña que hizo el cambio; `null` si fue Claude por MCP u otro cliente sin identificar. */
  by: z.string().nullable(),
});
export type LiveMessage = z.infer<typeof LiveMessage>;

const LIVE_PATH = '/campaigns/:campaignId/live';
/** Ruta del servidor. No está en `endpoints`: no responde JSON, sino un flujo `text/event-stream`. */
export const LIVE_ROUTE = API_PREFIX + LIVE_PATH;
export const liveUrl = (campaignId: string): string => buildPath(LIVE_PATH, { campaignId });
