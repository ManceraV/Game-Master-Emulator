/** Quién ejecuta un caso de uso: una persona en la web o Claude en su nombre (token OAuth del MCP). */
export interface Actor {
  type: 'user' | 'mcpClient';
  userId: string;
  sessionId: string;
  locale: 'es' | 'en';
}
