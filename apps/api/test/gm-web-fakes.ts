/**
 * Un Claude de mentira para el GM en la web (D37): contesta lo que le diga cada prueba, en orden, y
 * guarda lo que le llegó. Nunca se llama a la API de verdad.
 */
import type { GmModel } from '../src/modules/gm-web/model.ts';
import type { BetaMessage, BetaMessageStreamParams } from '../src/modules/gm-web/model.ts';

type Step =
  | BetaMessage
  | Error
  | ((params: BetaMessageStreamParams, signal: AbortSignal) => Promise<BetaMessage>);

let counter = 0;

export function message(
  content: Record<string, unknown>[],
  stop: string,
  extra: Record<string, unknown> = {},
): BetaMessage {
  counter += 1;
  return {
    id: `msg_${String(counter)}`,
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason: stop,
    stop_sequence: null,
    stop_details: null,
    container: null,
    context_management: null,
    diagnostics: null,
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      cache_creation: null,
      iterations: null,
    },
    ...extra,
  } as unknown as BetaMessage;
}

export const text = (value: string) => ({ type: 'text', text: value, citations: null });
/** Así llega el pensamiento de Claude Opus 5.5: vacío, con firma. Hay que devolverlo tal cual. */
export const thinking = (signature: string) => ({ type: 'thinking', thinking: '', signature });
export const toolUse = (id: string, name: string, input: Record<string, unknown>) => ({
  type: 'tool_use',
  id,
  name,
  input,
});

export const reply = (value: string) => message([thinking('sig-reply'), text(value)], 'end_turn');
export const useTools = (...uses: ReturnType<typeof toolUse>[]) =>
  message([thinking('sig-tools'), ...uses], 'tool_use');
export const refusal = (category: string) =>
  message([], 'refusal', { stop_details: { type: 'refusal', category, explanation: null } });

export class ScriptedModel implements GmModel {
  readonly requests: BetaMessageStreamParams[] = [];
  private readonly steps: Step[] = [];

  push(...steps: Step[]): this {
    this.steps.push(...steps);
    return this;
  }

  get left(): number {
    return this.steps.length;
  }

  async send(params: BetaMessageStreamParams, signal: AbortSignal): Promise<BetaMessage> {
    this.requests.push(structuredClone(params));
    const step = this.steps.shift();
    if (step === undefined) throw new Error('El guion de la prueba se acabó.');
    if (step instanceof Error) throw step;
    if (typeof step === 'function') return step(params, signal);
    return Promise.resolve(step);
  }
}
