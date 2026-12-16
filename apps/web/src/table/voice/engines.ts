/**
 * Las dos voces de la Mesa (D15): la del navegador (Web Speech API) y el audio que genera el
 * servidor (ElevenLabs). Las dos se cortan con un `AbortSignal`.
 */
import { type NarrationStyle, parseNarration } from '@gme/content';
import { browserVoiceFor, type Casting } from './casting.ts';

export interface VoiceSettings {
  /** «Narrar en esta pantalla»: lee sola cada narración nueva. */
  enabled: boolean;
  /** Usar el audio del servidor si hay; si no, o si falla, la voz del navegador. */
  server: boolean;
  /** Voz del navegador elegida (`voiceURI`); `null` = la mejor en el idioma de la partida. */
  voiceURI: string | null;
  rate: number;
  volume: number;
}

export const DEFAULT_SETTINGS: VoiceSettings = {
  enabled: false,
  server: true,
  voiceURI: null,
  rate: 0.95,
  volume: 1,
};

/** Cómo suena cada marca de estilo con la voz del navegador (Edge no cambia el tono). */
const PROSODY: Readonly<Record<NarrationStyle, { rate: number; volume: number }>> = {
  normal: { rate: 1, volume: 1 },
  whisper: { rate: 0.85, volume: 0.5 },
  shout: { rate: 1.1, volume: 1 },
  slow: { rate: 0.8, volume: 1 },
  dramatic: { rate: 0.9, volume: 1 },
  tense: { rate: 1.05, volume: 0.9 },
  soft: { rate: 0.95, volume: 0.7 },
};

/** Idiomas preferidos, en orden: primero el español de México (D15). */
const PREFERRED: Readonly<Record<'es' | 'en', readonly string[]>> = {
  es: ['es-mx', 'es-us', 'es-419', 'es'],
  en: ['en-us', 'en-gb', 'en'],
};

export const speechSupported = (): boolean =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof SpeechSynthesisUtterance !== 'undefined';

function rank(voice: SpeechSynthesisVoice, locale: 'es' | 'en'): number {
  const lang = voice.lang.toLowerCase().replace('_', '-');
  const order = PREFERRED[locale];
  const exact = order.indexOf(lang);
  if (exact >= 0) return exact;
  const prefix = order.indexOf(lang.split('-')[0] ?? '');
  if (prefix >= 0) return order.length + prefix;
  return Number.POSITIVE_INFINITY;
}

/**
 * Las voces del navegador en el idioma de la partida, de la más a la menos preferida. Dentro de
 * cada idioma, primero las naturales en línea (Edge: «Natural»).
 */
export function voicesFor(
  voices: readonly SpeechSynthesisVoice[],
  locale: 'es' | 'en',
): SpeechSynthesisVoice[] {
  const natural = (v: SpeechSynthesisVoice) => (/natural|online/i.test(v.name) ? 0 : 1);
  return voices
    .filter((v) => Number.isFinite(rank(v, locale)))
    .sort((a, b) => rank(a, locale) - rank(b, locale) || natural(a) - natural(b));
}

export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  locale: 'es' | 'en',
  voiceURI: string | null,
): SpeechSynthesisVoice | null {
  const ours = voicesFor(voices, locale);
  return ours.find((v) => v.voiceURI === voiceURI) ?? ours[0] ?? null;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (ms <= 0 || signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

function say(utterance: SpeechSynthesisUtterance, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    utterance.onend = () => {
      resolve();
    };
    utterance.onerror = (event) => {
      // Al cortar (`cancel`) llega «interrupted» o «canceled»: no es un fallo.
      if (signal.aborted || event.error === 'interrupted' || event.error === 'canceled') resolve();
      else reject(new Error(event.error));
    };
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Lee la narración con la voz del navegador, frase a frase (las voces de Google en Chrome se cortan
 * a los ~14 s), con el estilo y las pausas del marcado y la voz de cada personaje (D27).
 */
export async function speakWithBrowser(
  raw: string,
  settings: VoiceSettings,
  locale: 'es' | 'en',
  signal: AbortSignal,
  casting: Casting,
): Promise<void> {
  if (!speechSupported()) throw new Error('speech-unsupported');
  const synth = window.speechSynthesis;
  const voices = voicesFor(synth.getVoices(), locale);
  const narrator = pickVoice(voices, locale, settings.voiceURI);
  const onAbort = () => {
    synth.cancel();
  };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    for (const piece of parseNarration(raw)) {
      if (signal.aborted) return;
      if (piece.text) {
        const utterance = new SpeechSynthesisUtterance(piece.text);
        const prosody = PROSODY[piece.style];
        const { voice, pitch, rate } = piece.speaker
          ? browserVoiceFor(casting(piece.speaker), voices, narrator)
          : { voice: narrator, pitch: 1, rate: 1 };
        utterance.lang = voice?.lang ?? (locale === 'es' ? 'es-MX' : 'en-US');
        if (voice) utterance.voice = voice;
        utterance.pitch = pitch;
        utterance.rate = clamp(settings.rate * prosody.rate * rate, 0.5, 2);
        utterance.volume = clamp(settings.volume * prosody.volume, 0, 1);
        await say(utterance, signal);
      }
      await wait(piece.pauseAfterMs, signal);
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/** Reproduce el audio del servidor; falla (para pasar a la voz del navegador) si no llega. */
export function playServerAudio(url: string, volume: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const audio = new Audio(url);
    audio.volume = clamp(volume, 0, 1);
    const done = () => {
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      audio.pause();
      done();
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
    audio.addEventListener('ended', () => {
      done();
      resolve();
    });
    audio.addEventListener('error', () => {
      done();
      reject(new Error('server-audio'));
    });
    audio.play().catch((error: unknown) => {
      done();
      reject(error instanceof Error ? error : new Error('server-audio'));
    });
  });
}
