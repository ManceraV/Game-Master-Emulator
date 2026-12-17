/**
 * Registro de tools MCP.
 *
 * Cada sistema aporta un módulo `(server, ctx) => void` que registra sus tools con
 * `server.registerTool(...)` usando los ayudantes de `./kit.ts` (`ok`, `run`, `explainEvents`…).
 * Para añadir un sistema nuevo (p. ej. The One Ring):
 *
 *   1. crea `tools/tor.ts` exportando `export const torTools: McpToolModule = (server, ctx) => {…}`;
 *   2. añádelo a `TOOL_MODULES` aquí abajo (una línea de import y una entrada en la lista).
 *
 * Reglas para las tools: nombres en snake_case con prefijo del sistema (`tor_…`), descripciones
 * que enseñen al modelo cuándo usarlas, entradas validadas con Zod y llamadas a los mismos casos de
 * uso que REST (nunca escribir en la base de datos por otro camino: el registro firmado lo exige).
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { advancedTools } from './advanced.ts';
import { bookTools } from './books.ts';
import { campaignTools } from './campaign.ts';
import { chronicleTools } from './chronicle.ts';
import { correctionTools } from './corrections.ts';
import { illustrationTools } from './illustrations.ts';
import type { McpToolContext, McpToolModule } from './kit.ts';
import { mythicTools } from './mythic.ts';
import { tolkienTools } from './tolkien.ts';
import { torTools } from './tor.ts';
import { voiceTools } from './voice.ts';

export type { McpToolContext, McpToolModule } from './kit.ts';

export const TOOL_MODULES: readonly McpToolModule[] = [
  mythicTools,
  advancedTools,
  campaignTools,
  bookTools,
  torTools,
  tolkienTools,
  voiceTools,
  correctionTools,
  illustrationTools,
  chronicleTools,
];

export function registerAllTools(server: McpServer, ctx: McpToolContext): void {
  for (const register of TOOL_MODULES) register(server, ctx);
}
