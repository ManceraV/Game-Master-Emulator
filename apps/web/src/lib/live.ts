/**
 * Tiempo real (D23): mientras una página de la campaña está abierta, un canal SSE avisa de que algo
 * cambió y se vuelve a pedir lo que está en pantalla. El aviso no trae datos. Si el canal no
 * funciona, las páginas siguen con su sondeo de siempre.
 */
import { LIVE_READY_EVENT, LiveMessage, liveUrl } from '@gme/contracts';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, liveClientId } from './api.ts';
import { keys } from './queries.ts';

/** Varios avisos seguidos (Claude encadena jugadas) se juntan en un solo refresco. */
export const LIVE_GATHER_MS = 60;
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 60_000;

interface LiveHandlers {
  /** Otra persona, Claude u otra pestaña cambió algo, o pudo cambiar mientras no había conexión. */
  onChange: () => void;
  onStatus: (connected: boolean) => void;
}

function madeHere(data: unknown): boolean {
  try {
    const message = LiveMessage.safeParse(JSON.parse(String(data)));
    return message.success && message.data.by === liveClientId;
  } catch {
    return false;
  }
}

/** Abre el canal de una campaña y lo mantiene abierto. Devuelve cómo cerrarlo. */
export function openLive(campaignId: string, { onChange, onStatus }: LiveHandlers): () => void {
  // Los navegadores que usamos lo tienen; jsdom no.
  if (typeof EventSource === 'undefined') return () => undefined;
  let source: EventSource | null = null;
  let gather: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let wait = FIRST_RETRY_MS;
  /** El nombre que da el servidor a este canal, para decirle si la pantalla se ve (D34). */
  let channel = '';
  // Quien tiene la campaña a la vista no recibe avisos en el celular; con la pestaña detrás o el
  // celular bloqueado, sí.
  const tellView = () => {
    if (!channel) return;
    void api('setLiveView', {
      params: { campaignId },
      body: { channel, visible: document.visibilityState === 'visible' },
      keepalive: true,
    }).catch(() => undefined);
  };

  const changed = () => {
    gather ??= setTimeout(() => {
      gather = undefined;
      onChange();
    }, LIVE_GATHER_MS);
  };
  const connect = () => {
    const current = new EventSource(liveUrl(campaignId));
    source = current;
    current.addEventListener(LIVE_READY_EVENT, (event) => {
      wait = FIRST_RETRY_MS;
      channel = event instanceof MessageEvent ? event.lastEventId : '';
      // El servidor da cada canal por visto: solo hace falta decirle lo contrario.
      if (document.visibilityState === 'hidden') tellView();
      onStatus(true);
      // Lo que pasó antes de conectar (o durante un corte) no se avisó.
      changed();
    });
    current.onmessage = (message) => {
      if (!madeHere(message.data)) changed();
    };
    current.onerror = () => {
      onStatus(false);
      // Un corte de red lo reintenta el navegador. Una respuesta con error (el servidor se está
      // reiniciando), no: queda cerrado y hay que volver a abrirlo.
      if (current.readyState !== EventSource.CLOSED) return;
      clearTimeout(retry);
      retry = setTimeout(connect, wait);
      wait = Math.min(wait * 2, MAX_RETRY_MS);
    };
  };
  connect();
  document.addEventListener('visibilitychange', tellView);

  return () => {
    document.removeEventListener('visibilitychange', tellView);
    clearTimeout(gather);
    clearTimeout(retry);
    source?.close();
  };
}

/**
 * Vuelve a pedir lo que se está viendo de la campaña; lo demás queda marcado para cuando se abra.
 * Las claves por aventura van por prefijo: en pantalla solo hay una.
 */
export function refreshCampaign(queryClient: QueryClient, campaignId: string): void {
  for (const queryKey of [
    keys.campaigns,
    keys.campaign(campaignId),
    keys.adventures(campaignId),
    keys.elements(campaignId),
    keys.members(campaignId),
    keys.torCompany(campaignId),
    ['adventure'],
    ['events'],
    ['journal'],
    ['chronicle'],
    ['illustrations'],
    ['album'],
    ['bookPlay'],
    keys.library,
    keys.portraits(campaignId),
    ['voice'],
    ['campaignVoices'],
    keys.gmWeb(campaignId),
    ['gmWebChat'],
  ]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

/** Mantiene al día la campaña que se está viendo. Dice si el canal está conectado. */
export function useLiveCampaign(campaignId: string | undefined): boolean {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (campaignId === undefined) return;
    const close = openLive(campaignId, {
      onChange: () => {
        refreshCampaign(queryClient, campaignId);
      },
      onStatus: setConnected,
    });
    return () => {
      close();
      setConnected(false);
    };
  }, [campaignId, queryClient]);
  return connected;
}
