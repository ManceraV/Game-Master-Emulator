/**
 * Claves de caché y consultas de TanStack Query. Las jugadas no vuelven a pedir el estado: la
 * respuesta trae `state` (sustituye la aventura en caché) y `events` (se añaden al feed).
 */
import type { EndpointName, Endpoints } from '@gme/contracts';
import {
  type InfiniteData,
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { readDevice } from '../push/device.ts';
import { api, type CallArgs, isApiClientError, newIdempotencyKey } from './api.ts';
import type { EventsPage, OracleEvent, PlayResponse } from './types.ts';

export const keys = {
  session: ['session'] as const,
  authConfig: ['authConfig'] as const,
  sessions: ['sessions'] as const,
  campaigns: ['campaigns'] as const,
  campaign: (id: string) => ['campaign', id] as const,
  adventures: (campaignId: string) => ['adventures', campaignId] as const,
  elements: (campaignId: string) => ['elements', campaignId] as const,
  adventure: (id: string) => ['adventure', id] as const,
  events: (id: string) => ['events', id] as const,
  journal: (id: string) => ['journal', id] as const,
  chronicle: (adventureId: string) => ['chronicle', adventureId] as const,
  health: ['health'] as const,
  meaningTables: ['meaningTables'] as const,
  connectedApps: ['connectedApps'] as const,
  members: (campaignId: string) => ['members', campaignId] as const,
  torCompany: (campaignId: string) => ['torCompany', campaignId] as const,
  voice: ['voice'] as const,
  campaignVoices: (campaignId: string) => ['campaignVoices', campaignId] as const,
  images: ['images'] as const,
  illustrations: (adventureId: string) => ['illustrations', adventureId] as const,
  album: (campaignId: string) => ['album', campaignId] as const,
  portraits: (campaignId: string) => ['portraits', campaignId] as const,
  push: ['push'] as const,
  pushDevice: ['pushDevice'] as const,
  library: ['library'] as const,
  bookPlay: (adventureId: string) => ['bookPlay', adventureId] as const,
  gmWeb: (campaignId: string) => ['gmWeb', campaignId] as const,
  gmWebChat: (adventureId: string) => ['gmWebChat', adventureId] as const,
};

/**
 * Claude puede jugar por MCP mientras la Mesa está abierta: sin el canal en vivo (D23), la aventura
 * y el feed se refrescan cada pocos segundos, solo con la pestaña visible (TanStack pausa el
 * intervalo en segundo plano).
 */
export const LIVE_REFETCH_MS = 4000;
/** Mesa compartida (D14) sin el canal en vivo: con más de una persona, todo cada 2,5 s. */
export const SHARED_REFETCH_MS = 2500;
/** Con el canal en vivo los cambios llegan solos; este sondeo lento es por si se pierde un aviso. */
export const BACKUP_REFETCH_MS = 60_000;

/** Intervalo de refresco: `false` = solo al volver a la pestaña o tras una jugada. */
type Interval = number | false;

/** Usuario actual o `null` si no hay sesión (401). */
export const sessionQuery = queryOptions({
  queryKey: keys.session,
  queryFn: async () => {
    try {
      return (await api('session')).user;
    } catch (error) {
      if (isApiClientError(error) && error.status === 401) return null;
      throw error;
    }
  },
  staleTime: 5 * 60_000,
});

export const authConfigQuery = queryOptions({
  queryKey: keys.authConfig,
  queryFn: () => api('authConfig'),
  staleTime: Infinity,
});

export const campaignsQuery = queryOptions({
  queryKey: keys.campaigns,
  queryFn: () => api('listCampaigns'),
});

export const campaignQuery = (campaignId: string) =>
  queryOptions({
    queryKey: keys.campaign(campaignId),
    queryFn: () => api('getCampaign', { params: { campaignId } }),
  });

export const adventuresQuery = (campaignId: string, live: Interval = false) =>
  queryOptions({
    queryKey: keys.adventures(campaignId),
    queryFn: () => api('listAdventures', { params: { campaignId } }),
    refetchInterval: live,
  });

export const elementsQuery = (campaignId: string, live: Interval = false) =>
  queryOptions({
    queryKey: keys.elements(campaignId),
    queryFn: () => api('listElements', { params: { campaignId } }),
    refetchInterval: live,
  });

export const adventureQuery = (adventureId: string, live: Interval = LIVE_REFETCH_MS) =>
  queryOptions({
    queryKey: keys.adventure(adventureId),
    queryFn: () => api('getAdventure', { params: { adventureId } }),
    refetchInterval: live,
  });

export const journalQuery = (adventureId: string, live: Interval = false) =>
  queryOptions({
    queryKey: keys.journal(adventureId),
    queryFn: () => api('listJournal', { params: { adventureId } }),
    refetchInterval: live,
  });

export const meaningTablesQuery = queryOptions({
  queryKey: keys.meaningTables,
  queryFn: () => api('meaningTables'),
  staleTime: 10 * 60_000,
});

/** Voz del GM en el servidor (D15): proveedor y créditos del mes. */
export const voiceQuery = queryOptions({
  queryKey: keys.voice,
  queryFn: () => api('getVoice'),
  staleTime: 60_000,
});

/** Reparto de voces de la campaña (D27). */
export const campaignVoicesQuery = (campaignId: string) =>
  queryOptions({
    queryKey: keys.campaignVoices(campaignId),
    queryFn: () => api('getCampaignVoices', { params: { campaignId } }),
    staleTime: 60_000,
  });

/** Compañía de The One Ring (héroes, Comunidad, Ojo). En la Mesa se refresca como el feed. */
export const torCompanyQuery = (campaignId: string, live: Interval = false) =>
  queryOptions({
    queryKey: keys.torCompany(campaignId),
    queryFn: () => api('getTorCompany', { params: { campaignId } }),
    refetchInterval: live,
  });

/** Avisos (D34): la clave del servidor, si este dispositivo los recibe y cuáles quiere la persona. */
export const pushQuery = queryOptions({
  queryKey: keys.push,
  queryFn: () => api('getPush'),
});

/** Lo que dice el navegador: si puede, el permiso y si está suscrito. Cambia fuera de la app. */
export const pushDeviceQuery = queryOptions({
  queryKey: keys.pushDevice,
  queryFn: readDevice,
  staleTime: 0,
  refetchOnWindowFocus: 'always',
});
/** La biblioteca de aventuras pre-hechas de la cuenta (D35). */
export const libraryQuery = queryOptions({
  queryKey: keys.library,
  queryFn: () => api('listBooks'),
});

/** La aventura de la biblioteca en curso: la escena y lo descubierto, nada más (D35). */
export const bookPlayQuery = (adventureId: string, live: Interval = false) =>
  queryOptions({
    queryKey: keys.bookPlay(adventureId),
    queryFn: () => api('getBookPlay', { params: { adventureId } }),
    refetchInterval: live,
  });

/** GM en la web (D37): si se puede encender en la campaña y cuánto se gastó este mes. */
export const gmWebQuery = (campaignId: string) =>
  queryOptions({
    queryKey: keys.gmWeb(campaignId),
    queryFn: () => api('getGmWeb', { params: { campaignId } }),
  });

/** Mientras el GM piensa se pregunta más a menudo, por si el canal en vivo no está. */
export const GM_THINKING_REFETCH_MS = 2500;

/** El chat de la Mesa con el GM en la web (D37). */
export const gmWebChatQuery = (adventureId: string, live: Interval = false) =>
  queryOptions({
    queryKey: keys.gmWebChat(adventureId),
    queryFn: () => api('getGmWebChat', { params: { adventureId } }),
    refetchInterval: (query) =>
      query.state.data?.turn?.status === 'running' ? GM_THINKING_REFETCH_MS : live,
  });

export const sessionsQuery = queryOptions({
  queryKey: keys.sessions,
  queryFn: () => api('listSessions'),
});

export type EventsData = InfiniteData<EventsPage>;

/** Páginas hacia atrás: la primera es la más reciente; cada página viene en orden ascendente. */
export const eventsQuery = (adventureId: string, live: Interval = LIVE_REFETCH_MS) =>
  infiniteQueryOptions({
    queryKey: keys.events(adventureId),
    queryFn: ({ pageParam }) =>
      api('listEvents', {
        params: { adventureId },
        query: pageParam === undefined ? { limit: 50 } : { before: pageParam, limit: 50 },
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    refetchInterval: live,
  });

/** Feed en orden cronológico a partir de las páginas cargadas. */
export function flattenEvents(data: EventsData | undefined): OracleEvent[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.events);
}

/**
 * Añade eventos nuevos a la página más reciente (sin duplicar: un reintento idempotente devuelve
 * los mismos) y marca como anulado lo que anula un retcon o deshace una vuelta atrás.
 */
export function mergeEvents(data: EventsData | undefined, events: OracleEvent[]): EventsData {
  const base: EventsData = data ?? {
    pages: [{ events: [], nextBefore: null }],
    pageParams: [undefined],
  };
  const known = new Set(base.pages.flatMap((p) => p.events.map((e) => e.id)));
  const fresh = events.filter((e) => !known.has(e.id));
  const retcons = new Map<string, NonNullable<OracleEvent['retconnedBy']>>();
  const back = events.find((e) => e.kind === 'backtrack');
  for (const e of events) {
    if (e.kind === 'retcon')
      retcons.set(e.input.targetEventId, { eventId: e.id, reason: e.input.reason });
  }
  const pages = base.pages.map((page, index) => {
    let pageEvents = page.events.map((e) => {
      if (back && e.seq >= back.value.fromSeq && e.seq < back.seq) {
        const reason = back.input.reason ?? '';
        return { ...e, retconnedBy: { eventId: back.id, reason, backtrack: true } };
      }
      const retcon = retcons.get(e.id);
      return retcon ? { ...e, retconnedBy: retcon } : e;
    });
    if (index === 0) pageEvents = [...pageEvents, ...fresh].sort((a, b) => a.seq - b.seq);
    return { ...page, events: pageEvents };
  });
  if (pages.length === 0) pages.push({ events: fresh, nextBefore: null });
  return { ...base, pages };
}

export function applyPlayResponse(
  queryClient: QueryClient,
  adventureId: string,
  response: PlayResponse,
): void {
  queryClient.setQueryData(keys.adventure(adventureId), response.state);
  queryClient.setQueryData<EventsData>(keys.events(adventureId), (data) =>
    mergeEvents(data, response.events),
  );
  // La lista de aventuras (Caos, escenas) y los elementos de la campaña pueden haber cambiado.
  void queryClient.invalidateQueries({ queryKey: keys.adventures(response.state.campaign.id) });
  void queryClient.invalidateQueries({ queryKey: keys.elements(response.state.campaign.id) });
  // Volver atrás cambia el diario, la Compañía, la escena del libro y, si deshace otra vuelta
  // atrás, tarjetas viejas.
  if (response.events.some((event) => event.kind === 'backtrack')) {
    void queryClient.invalidateQueries({ queryKey: keys.bookPlay(adventureId) });
    void queryClient.invalidateQueries({ queryKey: keys.events(adventureId) });
    void queryClient.invalidateQueries({ queryKey: keys.journal(adventureId) });
    void queryClient.invalidateQueries({ queryKey: keys.torCompany(response.state.campaign.id) });
  }
  // Cerrar una escena guarda su resumen en el diario desde el servidor.
  if (response.events.some((event) => event.kind === 'sceneEnd')) {
    void queryClient.invalidateQueries({ queryKey: keys.journal(adventureId) });
  }
}

/** Nombres de endpoints que son jugadas del oráculo. */
export type PlayName = {
  [K in EndpointName]: Endpoints[K] extends { play: true } ? K : never;
}[EndpointName];

/** Todas las jugadas responden con `PlayResponse`; el contrato lo garantiza. */
const callPlay = api as unknown as (
  name: PlayName,
  args: CallArgs<PlayName>,
) => Promise<PlayResponse>;

interface PlayVariables {
  name: PlayName;
  args: CallArgs<PlayName>;
}

/**
 * Lanza jugadas sobre una aventura. Cada acción del usuario genera una `Idempotency-Key` que se
 * reutiliza en los reintentos automáticos (solo ante errores de red).
 */
export function usePlay(adventureId: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ name, args }: PlayVariables) => callPlay(name, args),
    retry: (count, error) => count < 2 && isApiClientError(error) && error.code === 'NETWORK',
    onSuccess: (response) => {
      applyPlayResponse(queryClient, adventureId, response);
    },
  });

  const { mutateAsync } = mutation;
  const run = useCallback(
    async <N extends PlayName>(name: N, args: CallArgs<N>) => {
      const withKey = { ...args, idempotencyKey: args.idempotencyKey ?? newIdempotencyKey() };
      return mutateAsync({ name, args: withKey as unknown as CallArgs<PlayName> });
    },
    [mutateAsync],
  );

  return { run, isPending: mutation.isPending, error: mutation.error, reset: mutation.reset };
}
