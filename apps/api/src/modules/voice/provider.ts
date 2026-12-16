/**
 * Proveedores de voz en el servidor (D15, docs/08 §4 fase 2). La Mesa no sabe cuál hay detrás: pide
 * el audio de una narración y, si falla, lee con la voz del navegador. El primero es ElevenLabs.
 */
import { taggedNarration } from '@gme/content';
import type { VoiceConfig } from '../../config.ts';

export interface TtsAudio {
  audio: Uint8Array;
  mime: string;
}

export interface TtsProvider {
  readonly id: 'elevenlabs';
  readonly model: string;
  readonly voiceId: string;
  /** El texto que se manda: la narración con su marcado traducido al del proveedor. */
  prepare(raw: string): string;
  /** Créditos que cuesta decir `text` (ya preparado). */
  credits(text: string): number;
  synthesize(text: string): Promise<TtsAudio>;
}

/** Fallo del proveedor; el mensaje no lleva la clave ni el texto de la narración. */
export class TtsError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'TtsError';
    this.status = status;
  }
}

const ELEVENLABS_API = 'https://api.elevenlabs.io/v1';
const TIMEOUT_MS = 60_000;

/** Modelos que entienden las etiquetas `[whispers]`, `[pause]`…; los demás las leerían en voz alta. */
const takesTags = (model: string) => /^eleven_v(3|4)/.test(model);

/** Créditos por carácter en la API: la mitad en los modelos rápidos (Turbo, Flash, v3 conversacional). */
const creditsPerCharacter = (model: string) => (/turbo|flash|conversational/.test(model) ? 0.5 : 1);

export function elevenLabsProvider(
  config: Pick<VoiceConfig, 'apiKey' | 'voiceId' | 'model'>,
  fetchImpl: typeof fetch = fetch,
): TtsProvider {
  const tags = takesTags(config.model);
  const rate = creditsPerCharacter(config.model);
  return {
    id: 'elevenlabs',
    model: config.model,
    voiceId: config.voiceId,
    prepare: (raw) => taggedNarration(raw, tags),
    credits: (text) => Math.ceil(text.length * rate),
    async synthesize(text) {
      const url = `${ELEVENLABS_API}/text-to-speech/${encodeURIComponent(config.voiceId)}?output_format=mp3_44100_64`;
      let response: Response;
      try {
        response = await fetchImpl(url, {
          method: 'POST',
          headers: {
            'xi-api-key': config.apiKey,
            'content-type': 'application/json',
            accept: 'audio/mpeg',
          },
          body: JSON.stringify({ text, model_id: config.model }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        const timeout = error instanceof Error && error.name === 'TimeoutError';
        throw new TtsError(
          timeout ? 'ElevenLabs no respondió a tiempo.' : 'ElevenLabs no responde.',
        );
      }
      if (!response.ok) {
        throw new TtsError(
          `ElevenLabs respondió ${String(response.status)}: ${await errorCode(response)}.`,
          response.status,
        );
      }
      const audio = new Uint8Array(await response.arrayBuffer());
      if (audio.byteLength === 0) throw new TtsError('ElevenLabs devolvió un audio vacío.');
      return { audio, mime: 'audio/mpeg' };
    },
  };
}

/** El código de error de ElevenLabs (`quota_exceeded`, `voice_not_found`…), sin más detalle. */
async function errorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: { status?: unknown; code?: unknown } };
    const code = body.detail?.code ?? body.detail?.status;
    return typeof code === 'string' ? code.replace(/[^\w.-]/g, '').slice(0, 60) : 'sin código';
  } catch {
    return 'sin código';
  }
}
