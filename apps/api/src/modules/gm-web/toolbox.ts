/**
 * Las tools del GM en la web (D37) son las del conector MCP, sin copiar ninguna: se arma el mismo
 * servidor dentro del proceso y se le habla con un cliente MCP por un transporte en memoria. Lo que
 * se añada al MCP (p. ej. otro sistema de reglas) le llega solo al GM en la web.
 */
import type {
  BetaTool,
  BetaToolResultBlockParam,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { ENGINE_VERSION } from '@gme/engine';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Actor } from '../identity/actor.ts';
import type { McpPrincipal } from '../mcp/oauth.ts';
import type { McpDeps } from '../mcp/routes.ts';
import { buildMcpServer } from '../mcp/server.ts';

/**
 * Tools que no tienen sentido aquí: el GM en la web está atado a una aventura. Crear campañas o
 * aventuras, o buscar otras, se hace desde la app.
 */
export const HIDDEN_TOOLS: ReadonlySet<string> = new Set([
  'list_campaigns',
  'create_campaign',
  'start_adventure',
]);

export interface ToolOutcome {
  content: BetaToolResultBlockParam['content'];
  isError: boolean;
}

export interface Toolbox {
  /** En el formato de la API de Anthropic, en el mismo orden siempre (la caché lo necesita). */
  tools: BetaTool[];
  /** Texto de una tool de solo lectura (las guías), o `null` si no existe. */
  read(name: string): Promise<string | null>;
  call(name: string, input: unknown): Promise<ToolOutcome>;
  close(): Promise<void>;
}

interface Scope {
  campaignId: string;
  adventureId: string;
}

const failed = (text: string): ToolOutcome => ({
  content: [{ type: 'text', text }],
  isError: true,
});

/** Solo su campaña y su aventura: el dueño puede tener otras y el GM no debe tocarlas. */
function outOfScope(input: unknown, scope: Scope): string | null {
  if (typeof input !== 'object' || input === null) return null;
  const args = input as Record<string, unknown>;
  if ('campaignId' in args && args['campaignId'] !== scope.campaignId) {
    return `This in-app session can only use campaignId ${scope.campaignId}.`;
  }
  if ('adventureId' in args && args['adventureId'] !== scope.adventureId) {
    return `This in-app session can only use adventureId ${scope.adventureId}.`;
  }
  return null;
}

type ResultBlocks = Exclude<BetaToolResultBlockParam['content'], string | undefined>;

const SUPPORTED_IMAGES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

/** Contenido de un resultado MCP → contenido de un `tool_result` de Anthropic. */
function toBlocks(content: unknown): ResultBlocks {
  const blocks: ResultBlocks = [];
  for (const item of Array.isArray(content) ? (content as Record<string, unknown>[]) : []) {
    if (item['type'] === 'text' && typeof item['text'] === 'string') {
      blocks.push({ type: 'text', text: item['text'] });
    } else if (
      item['type'] === 'image' &&
      typeof item['data'] === 'string' &&
      typeof item['mimeType'] === 'string' &&
      SUPPORTED_IMAGES.has(item['mimeType'])
    ) {
      blocks.push({
        type: 'image',
        source: {
          type: 'base64',
          data: item['data'],
          media_type: item['mimeType'] as 'image/png',
        },
      });
    } else {
      blocks.push({ type: 'text', text: JSON.stringify(item) });
    }
  }
  return blocks.length > 0 ? blocks : [{ type: 'text', text: '(no content)' }];
}

export async function openToolbox(
  deps: McpDeps,
  principal: McpPrincipal,
  actor: Actor,
  scope: Scope,
): Promise<Toolbox> {
  const server = buildMcpServer(deps, principal, actor);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'gme-web-gm', version: ENGINE_VERSION });
  await server.connect(serverSide);
  await client.connect(clientSide);

  const listed = await client.listTools();
  const tools: BetaTool[] = listed.tools
    .filter((tool) => !HIDDEN_TOOLS.has(tool.name))
    .map((tool) => {
      // `$schema` no hace falta: la API quiere solo el objeto con sus propiedades.
      const schema = Object.fromEntries(
        Object.entries(tool.inputSchema).filter(([key]) => key !== '$schema'),
      );
      return {
        name: tool.name,
        description: tool.description ?? tool.title ?? tool.name,
        input_schema: { ...schema, type: 'object' },
      };
    });
  const names = new Set(tools.map((t) => t.name));

  return {
    tools,
    async read(name) {
      if (!names.has(name)) return null;
      const result = await client.callTool({ name, arguments: {} });
      if (result.isError) return null;
      const text = toBlocks(result.content)
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('\n');
      return text || null;
    },
    async call(name, input) {
      if (!names.has(name)) return failed(`Unknown tool: ${name}.`);
      const scoped = outOfScope(input, scope);
      if (scoped) return failed(scoped);
      try {
        const result = await client.callTool({
          name,
          arguments: (input ?? {}) as Record<string, unknown>,
        });
        return { content: toBlocks(result.content), isError: result.isError === true };
      } catch (error) {
        return failed(`Tool error: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}
