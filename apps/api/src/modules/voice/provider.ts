/**
 * Proveedores de voz en el servidor (D15, docs/08 §4 fase 2). La Mesa no sabe cuál hay detrás: pide
 * el audio de una narración y, si falla, lee con la voz del navegador. El primero es ElevenLabs.
 */
import { narrationLines, parseNarration, taggedNarration } from '@gme/content';
import type { VoiceConfig } from '../../config.ts';

export interface TtsAudio {
  audio: Uint8Array;
  mime: string;
  /** Código del fallo, si la leyó entera el narrador porque no salió a varias voces (D27). */
  castProblem?: string;
}

/** Lo que dice de seguido una voz, ya con el marcado del proveedor. */
export interface VoiceLine {
  voiceId: string;
  text: string;
}

export interface TtsProvider {
  readonly id: 'elevenlabs';
  readonly model: string;
  /** La voz del narrador en el servidor. */
  readonly voiceId: string;
  /** Reparte la narración por voces: `voiceOf` dice la de cada personaje (`null`, el narrador). */
  prepare(raw: string, voiceOf: (speaker: string | null) => string): VoiceLine[];
  /** Créditos que cuesta decirla. */
  credits(lines: readonly VoiceLine[]): number;
  synthesize(lines: readonly VoiceLine[]): Promise<TtsAudio>;
}

/** Fallo del proveedor; el mensaje no lleva la clave ni el texto de la narración. */
export class TtsError extends Error {
  readonly status: number | null;
  readonly code: string | null;

  constructor(message: string, status: number | null = null, code: string | null = null) {
    super(message);
    this.name = 'TtsError';
    this.status = status;
    this.code = code;
  }
}

const ELEVENLABS_API = 'https://api.elevenlabs.io/v1';
const TIMEOUT_MS = 60_000;

/** Modelos que entienden las etiquetas `[whispers]`, `[pause]`…; los demás las leerían en voz alta. */
const takesTags = (model: string) => /^eleven_v(3|4)/.test(model);

/** Créditos por carácter en la API: la mitad en los modelos rápidos (Turbo, Flash, v3 conversacional). */
const creditsPerCharacter = (model: string) => (/turbo|flash|conversational/.test(model) ? 0.5 : 1);

/** Une lo que dicen dos personajes con la misma voz, sin que el susurro de uno pase al otro. */
function joined(first: string, second: string, reset: string): string {
  const style = parseNarration(first).at(-1)?.style ?? 'normal';
  return style === 'normal' ? `${first} ${second}` : `${first} ${reset} ${second}`;
}

/** Errores que una sola voz también tendría: no sirve de nada volver a intentarlo. */
const HOPELESS = new Set([null, 401, 402, 403, 429]);

export function elevenLabsProvider(
  config: Pick<VoiceConfig, 'apiKey' | 'voiceId' | 'model' | 'dialogueModel'>,
  fetchImpl: typeof fetch = fetch,
): TtsProvider {
  // Solo los modelos con etiquetas hablan a varias voces en una misma petición.
  const dialogueModel = config.dialogueModel ?? (takesTags(config.model) ? config.model : null);

  async function post(path: string, body: Record<string, unknown>): Promise<TtsAudio> {
    let response: Response;
    try {
      response = await fetchImpl(`${ELEVENLABS_API}/${path}?output_format=mp3_44100_64`, {
        method: 'POST',
        headers: {
          'xi-api-key': config.apiKey,
          'content-type': 'application/json',
          accept: 'audio/mpeg',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const timeout = error instanceof Error && error.name === 'TimeoutError';
      throw new TtsError(timeout ? 'ElevenLabs no respondió a tiempo.' : 'ElevenLabs no responde.');
    }
    if (!response.ok) {
      const code = await errorCode(response);
      throw new TtsError(
        `ElevenLabs respondió ${String(response.status)}: ${code}.`,
        response.status,
        code,
      );
    }
    const audio = new Uint8Array(await response.arrayBuffer());
    if (audio.byteLength === 0) throw new TtsError('ElevenLabs devolvió un audio vacío.');
    return { audio, mime: 'audio/mpeg' };
  }

  /** Una sola voz para todo el texto. */
  const speak = (voiceId: string, text: string) =>
    post(`text-to-speech/${encodeURIComponent(voiceId)}`, { text, model_id: config.model });

  return {
    id: 'elevenlabs',
    model: config.model,
    voiceId: config.voiceId,
    prepare(raw, voiceOf) {
      const lines: VoiceLine[] = [];
      for (const { speaker, raw: said } of dialogueModel
        ? narrationLines(raw)
        : [{ speaker: null, raw }]) {
        const voiceId = voiceOf(speaker);
        const last = lines.at(-1);
        // Dos personajes con la misma voz (o la del narrador) van en el mismo trozo.
        if (last?.voiceId === voiceId) last.text = joined(last.text, said, '[normal]');
        else lines.push({ voiceId, text: said });
      }
      const tags = takesTags(lines.length > 1 && dialogueModel ? dialogueModel : config.model);
      return lines
        .map((line) => ({ ...line, text: taggedNarration(line.text, tags) }))
        .filter((line) => line.text !== '');
    },
    credits(lines) {
      const model = lines.length > 1 && dialogueModel ? dialogueModel : config.model;
      const characters = lines.reduce((sum, line) => sum + line.text.length, 0);
      return Math.ceil(characters * creditsPerCharacter(model));
    },
    async synthesize(lines) {
      const [only] = lines;
      if (!only) throw new TtsError('No hay nada que decir.');
      if (lines.length === 1) return speak(only.voiceId, only.text);
      try {
        return await post('text-to-dialogue', {
          inputs: lines.map(({ text, voiceId }) => ({ text, voice_id: voiceId })),
          model_id: dialogueModel,
        });
      } catch (error) {
        // Una voz mal puesta o un modelo que no sabe de diálogos no debe dejar muda la narración.
        if (!(error instanceof TtsError) || HOPELESS.has(error.status)) throw error;
        const text = lines.map((l) => l.text).reduce((a, b) => joined(a, b, '[normal voice]'));
        // El modelo de siempre puede no entender las etiquetas del de los diálogos.
        const whole = await speak(
          config.voiceId,
          takesTags(config.model) ? text : taggedNarration(text, false),
        );
        return { ...whole, castProblem: error.code ?? String(error.status) };
      }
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
