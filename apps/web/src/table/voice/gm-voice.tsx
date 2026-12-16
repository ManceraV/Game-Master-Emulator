/**
 * Voz del GM en la Mesa (D15, docs/08): una cola de narraciones que esta pantalla lee en voz alta,
 * con el audio del servidor si hay créditos o con la voz del navegador. Las preferencias son de cada
 * pantalla (`localStorage`): en la misma habitación, que narre una sola.
 */
import { narrationSpeakers } from '@gme/content';
import { API_PREFIX, NARRATION_AUDIO_PATH } from '@gme/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocale } from '../../i18n/index.ts';
import { campaignVoicesQuery, voiceQuery } from '../../lib/queries.ts';
import type { NarrationEventT, OracleEvent, VoiceStatus } from '../../lib/types.ts';
import { castingOf } from './casting.ts';
import {
  DEFAULT_SETTINGS,
  playServerAudio,
  speakWithBrowser,
  speechSupported,
  type VoiceSettings,
} from './engines.ts';

const STORAGE_KEY = 'gme.voice';

function loadSettings(): VoiceSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const saved = JSON.parse(raw) as Partial<VoiceSettings>;
    return {
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : DEFAULT_SETTINGS.enabled,
      server: typeof saved.server === 'boolean' ? saved.server : DEFAULT_SETTINGS.server,
      voiceURI: typeof saved.voiceURI === 'string' ? saved.voiceURI : null,
      rate: typeof saved.rate === 'number' ? saved.rate : DEFAULT_SETTINGS.rate,
      volume: typeof saved.volume === 'number' ? saved.volume : DEFAULT_SETTINGS.volume,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const narrationAudioUrl = (adventureId: string, eventId: string): string =>
  API_PREFIX +
  NARRATION_AUDIO_PATH.replace(':adventureId', encodeURIComponent(adventureId)).replace(
    ':eventId',
    encodeURIComponent(eventId),
  );

/** El navegador aún no ha visto un gesto del usuario: no dejaría hablar ni reproducir audio. */
const needsGesture = (): boolean =>
  typeof navigator !== 'undefined' &&
  'userActivation' in navigator &&
  !navigator.userActivation.hasBeenActive;

export interface GmVoice {
  campaignId: string;
  settings: VoiceSettings;
  update: (patch: Partial<VoiceSettings>) => void;
  /** Voz del servidor (proveedor y créditos), si ya se sabe. */
  server: VoiceStatus | undefined;
  browserSupported: boolean;
  /** La narración que suena ahora. */
  speaking: string | null;
  /** Narraciones nuevas que esperan un gesto (el navegador no deja hablar sin uno). */
  waiting: number;
  /** Lee esta narración ya, cortando lo que suene (tras un clic). */
  play: (event: NarrationEventT) => void;
  /** Lee las que esperaban un gesto. */
  resume: () => void;
  /** Prueba la voz con una frase. */
  sample: (text: string) => void;
  stop: () => void;
}

const GmVoiceContext = createContext<GmVoice | null>(null);

/** La voz de la Mesa; `null` fuera de ella (las tarjetas no muestran sus botones). */
export function useGmVoice(): GmVoice | null {
  return useContext(GmVoiceContext);
}

interface Item {
  id: string;
  text: string;
  /** Sin audio del servidor (la prueba de voz). */
  browserOnly: boolean;
  /** Acaba de llegar: quien habla puede no estar aún en el reparto que tiene esta pantalla. */
  fresh?: boolean;
}

export function GmVoiceProvider({
  campaignId,
  adventureId,
  events,
  ready,
  children,
}: {
  campaignId: string;
  adventureId: string;
  /** El registro de la aventura: lo nuevo que sea narración se lee solo. */
  events: readonly OracleEvent[];
  /** El registro ya cargó (aunque esté vacío). */
  ready: boolean;
  children: ReactNode;
}) {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<VoiceSettings>(loadSettings);
  const status = useQuery(voiceQuery).data;
  const voices = useQuery(campaignVoicesQuery(campaignId)).data;
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Item[]>([]);
  const browserSupported = speechSupported();

  const settingsRef = useRef(settings);
  const statusRef = useRef(status);
  const voicesRef = useRef(voices);
  const localeRef = useRef(locale);
  useEffect(() => {
    settingsRef.current = settings;
    statusRef.current = status;
    voicesRef.current = voices;
    localeRef.current = locale;
  }, [settings, status, voices, locale]);

  const queue = useRef<Item[]>([]);
  const current = useRef<AbortController | null>(null);
  const draining = useRef(false);

  const speak = useCallback(
    async (item: Item, signal: AbortSignal) => {
      const prefs = settingsRef.current;
      if (!item.browserOnly && prefs.server && statusRef.current?.available) {
        try {
          await playServerAudio(narrationAudioUrl(adventureId, item.id), prefs.volume, signal);
          return;
        } catch {
          if (signal.aborted) return;
          // Sin créditos, sin red o sin gesto: la voz del navegador.
        }
      }
      if (!speechSupported()) return;
      let latest = voicesRef.current;
      if (item.fresh && narrationSpeakers(item.text).length > 0) {
        // Sin conexión, con el reparto que haya.
        latest = await queryClient
          .query({ ...campaignVoicesQuery(campaignId), staleTime: 0 })
          .catch(() => latest);
      }
      const casting = castingOf(latest?.cast ?? []);
      await speakWithBrowser(item.text, prefs, localeRef.current, signal, casting);
    },
    [adventureId, campaignId, queryClient],
  );

  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      for (let next = queue.current.shift(); next; next = queue.current.shift()) {
        const controller = new AbortController();
        current.current = controller;
        setSpeaking(next.id);
        try {
          await speak(next, controller.signal);
        } catch {
          // Una narración que no se pudo leer no para la cola.
        } finally {
          current.current = null;
          setSpeaking(null);
        }
      }
    } finally {
      draining.current = false;
    }
  }, [speak]);

  const stop = useCallback(() => {
    queue.current = [];
    current.current?.abort();
  }, []);

  const playItems = useCallback(
    (items: Item[]) => {
      stop();
      queue.current = items;
      void drain();
    },
    [drain, stop],
  );

  // Lo nuevo del registro: solo lo que llega después de abrir la Mesa (el historial no se lee).
  const baseline = useRef<number | null>(null);
  const heard = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    const top = Math.max(-1, ...events.map((e) => e.seq));
    if (baseline.current === null) {
      baseline.current = top;
      return;
    }
    const fresh = events.filter(
      (e): e is NarrationEventT =>
        e.kind === 'narration' &&
        e.seq > (baseline.current ?? top) &&
        e.retconnedBy === null &&
        !heard.current.has(e.id),
    );
    if (fresh.length === 0) return;
    for (const e of fresh) heard.current.add(e.id);
    if (!settingsRef.current.enabled) return;
    const items = fresh
      .sort((a, b) => a.seq - b.seq)
      .map((e) => ({ id: e.id, text: e.input.text, browserOnly: false, fresh: true }));
    if (needsGesture()) {
      setWaiting((w) => [...w, ...items]);
      return;
    }
    queue.current.push(...items);
    void drain();
  }, [events, ready, drain]);

  useEffect(() => stop, [stop]);

  const value = useMemo<GmVoice>(
    () => ({
      campaignId,
      settings,
      update: (patch) => {
        const next = { ...settings, ...patch };
        settingsRef.current = next;
        setSettings(next);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Sin almacenamiento (modo privado): vale para esta visita.
        }
        if (patch.enabled === false) {
          queue.current = [];
          setWaiting([]);
        }
      },
      server: status,
      browserSupported,
      speaking,
      waiting: waiting.length,
      play: (event) => {
        playItems([{ id: event.id, text: event.input.text, browserOnly: false }]);
      },
      resume: () => {
        const items = waiting;
        setWaiting([]);
        playItems(items);
      },
      sample: (text) => {
        playItems([{ id: 'sample', text, browserOnly: true }]);
      },
      stop,
    }),
    [campaignId, settings, status, browserSupported, speaking, waiting, playItems, stop],
  );

  return <GmVoiceContext.Provider value={value}>{children}</GmVoiceContext.Provider>;
}
