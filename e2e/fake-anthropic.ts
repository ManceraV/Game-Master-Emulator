/**
 * Claude de mentira para el GM de la app (D37): habla como la API de mensajes de Anthropic, en
 * streaming (SSE), y sigue un guion fijo según lo que le llega. La API de la app apunta aquí
 * (ANTHROPIC_BASE_URL), así que no se gasta nada ni sale nada a internet.
 *
 * - Primer mensaje de la partida: abre la primera escena con la idea del jugador y la narra.
 * - Otro mensaje: lo narra.
 * - Con resultados de tools: contesta en el chat.
 */
import { createServer, type ServerResponse } from 'node:http';

const PORT = Number(process.env['PORT']);
/** Lo que «piensa»: lo justo para ver en la Mesa qué está haciendo. */
const DELAY_MS = 1500;

interface Block {
  type: string;
  text?: string;
  content?: unknown;
}
interface Message {
  role: 'user' | 'assistant';
  content: string | Block[];
}

const blocks = (message: Message | undefined): Block[] =>
  typeof message?.content === 'string'
    ? [{ type: 'text', text: message.content }]
    : (message?.content ?? []);

const textOf = (message: Message | undefined) =>
  blocks(message)
    .map((b) => b.text ?? '')
    .join('\n');

let counter = 0;

function send(response: ServerResponse, content: Record<string, unknown>[], stop: string): void {
  counter += 1;
  response.writeHead(200, { 'content-type': 'text/event-stream', 'request-id': `req_${counter}` });
  const event = (type: string, data: Record<string, unknown>) => {
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  };
  event('message_start', {
    message: {
      id: `msg_fake_${String(counter)}`,
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 1200, output_tokens: 1 },
    },
  });
  content.forEach((block, index) => {
    if (block['type'] === 'tool_use') {
      event('content_block_start', {
        index,
        content_block: { type: 'tool_use', id: block['id'], name: block['name'], input: {} },
      });
      event('content_block_delta', {
        index,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(block['input']) },
      });
    } else {
      event('content_block_start', { index, content_block: { type: 'text', text: '' } });
      event('content_block_delta', {
        index,
        delta: { type: 'text_delta', text: String(block['text']) },
      });
    }
    event('content_block_stop', { index });
  });
  event('message_delta', {
    delta: { stop_reason: stop, stop_sequence: null },
    usage: { output_tokens: 150 },
  });
  event('message_stop', {});
  response.end();
}

createServer((request, response) => {
  if (request.method !== 'POST') {
    response.end('ok');
    return;
  }
  const parts: Buffer[] = [];
  request.on('data', (part: Buffer) => parts.push(part));
  request.on('end', () => {
    const body = JSON.parse(Buffer.concat(parts).toString()) as { messages: Message[] };
    const messages = body.messages;
    const last = messages.at(-1);
    const adventureId = /adventureId ([0-9a-f-]{36})/.exec(textOf(messages[0]))?.[1] ?? '';
    const said = /: (.+)$/.exec(textOf(last).trim())?.[1] ?? '';

    setTimeout(() => {
      if (blocks(last).some((b) => b.type === 'tool_result')) {
        send(
          response,
          [{ type: 'text', text: 'Bajan con cuidado. ¿Qué hacen ahora?' }],
          'end_turn',
        );
        return;
      }
      counter += 1;
      const narrate = {
        type: 'tool_use',
        id: `toolu_narrate_${String(counter)}`,
        name: 'gm_narrate',
        input: { adventureId, text: `El GM narra: ${said}` },
      };
      // La primera vez la escena aún no existe: la abre con la idea del jugador.
      const first = messages.length === 1;
      send(
        response,
        first
          ? [
              {
                type: 'tool_use',
                id: `toolu_scene_${String(counter)}`,
                name: 'mythic_start_first_scene',
                input: { adventureId, strategy: 'idea', idea: said },
              },
              narrate,
            ]
          : [narrate],
        'tool_use',
      );
    }, DELAY_MS);
  });
}).listen(PORT, '127.0.0.1');
