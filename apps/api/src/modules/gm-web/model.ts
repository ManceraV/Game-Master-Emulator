/**
 * La llamada a Claude del GM en la web (D37), detrás de una interfaz pequeña: los tests y el e2e
 * ponen un modelo de mentira con respuestas escritas a mano y nunca se gasta nada de verdad.
 */
import Anthropic from '@anthropic-ai/sdk';
import type {
  BetaMessage,
  BetaMessageStreamParams,
  BetaUsage,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { GmWebConfig } from '../../config.ts';

export type { BetaMessage, BetaMessageStreamParams };

export interface GmModel {
  /** Una llamada a la API de mensajes. Lanza los errores tipados del SDK. */
  send(params: BetaMessageStreamParams, signal: AbortSignal): Promise<BetaMessage>;
}

/**
 * Con el SDK oficial y en streaming: una respuesta larga no choca con el tiempo máximo de la
 * petición, y `finalMessage()` junta los trozos en el mensaje entero. El SDK reintenta solo
 * (con espera) los 429, 529 y cortes de red.
 */
export function anthropicModel(config: GmWebConfig): GmModel {
  const client = new Anthropic({
    apiKey: config.apiKey,
    ...(config.baseUrl && { baseURL: config.baseUrl }),
  });
  return {
    send: (params, signal) => client.beta.messages.stream(params, { signal }).finalMessage(),
  };
}

/** Precio por millón de tokens, en dólares: entrada, salida, lectura de caché y escritura (5 min). */
interface Price {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cacheWrite1h: number;
}

const price = (input: number, output: number, cacheRead: number): Price => ({
  input,
  output,
  cacheRead,
  cacheWrite: input * 1.25,
  cacheWrite1h: input * 2,
});

/**
 * Precios de la API de Anthropic (2026-12). Con `fallbacks` puede contestar otro modelo; cada
 * vuelta de la respuesta dice cuál, y se cobra a su precio.
 */
const PRICES: Readonly<Record<string, Price>> = {
  'claude-opus-5-5': price(4, 20, 0.2),
  'claude-opus-5': price(5, 25, 0.5),
  'claude-opus-4-8': price(5, 25, 0.5),
  'claude-opus-4-7': price(5, 25, 0.5),
  'claude-opus-4-6': price(5, 25, 0.5),
  'claude-fable-5-2': price(8, 40, 0.2),
  'claude-fable-5-1': price(10, 50, 0.25),
  'claude-fable-5': price(10, 50, 1),
  'claude-mythos-5-2': price(8, 40, 0.2),
  'claude-mythos-5-1': price(10, 50, 0.25),
  'claude-mythos-5': price(10, 50, 1),
  'claude-sonnet-5-5': price(2, 10, 0.1),
  'claude-sonnet-5': price(2, 10, 0.2),
  'claude-sonnet-4-6': price(3, 15, 0.3),
  'claude-haiku-5-5': price(0.1, 0.5, 0.01),
  'claude-haiku-4-5': price(1, 5, 0.1),
};
/** Un modelo que no está en la tabla se cuenta al precio más alto: mejor pasarse que quedarse corto. */
const UNKNOWN = price(10, 50, 1);

export const priceOf = (model: string): Price => PRICES[model] ?? UNKNOWN;

export interface Spend {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Millonésimas de dólar: tokens × precio por millón. */
  costMicros: number;
}

interface Tokens {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_1h_input_tokens: number; ephemeral_5m_input_tokens: number } | null;
  model?: string | null;
}

function costOf(tokens: Tokens, model: string): Spend {
  const p = priceOf(tokens.model ?? model);
  const read = tokens.cache_read_input_tokens ?? 0;
  const write = tokens.cache_creation_input_tokens ?? 0;
  const write1h = tokens.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return {
    inputTokens: tokens.input_tokens,
    outputTokens: tokens.output_tokens,
    cacheReadTokens: read,
    cacheWriteTokens: write,
    costMicros:
      tokens.input_tokens * p.input +
      tokens.output_tokens * p.output +
      read * p.cacheRead +
      (write - write1h) * p.cacheWrite +
      write1h * p.cacheWrite1h,
  };
}

/**
 * Lo que costó una respuesta. Con compactación o con `fallbacks` la API hace varias vueltas y el
 * total de arriba no las cuenta todas: se suman las de `usage.iterations` si vienen.
 */
export function spendOf(usage: BetaUsage, model: string): Spend {
  const parts: Tokens[] = usage.iterations?.length ? usage.iterations : [usage];
  const total: Spend = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costMicros: 0,
  };
  for (const part of parts) {
    const spend = costOf(part, model);
    total.inputTokens += spend.inputTokens;
    total.outputTokens += spend.outputTokens;
    total.cacheReadTokens += spend.cacheReadTokens;
    total.cacheWriteTokens += spend.cacheWriteTokens;
    total.costMicros += spend.costMicros;
  }
  total.costMicros = Math.ceil(total.costMicros);
  return total;
}
