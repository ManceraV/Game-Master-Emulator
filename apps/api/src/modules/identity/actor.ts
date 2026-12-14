/** Quién ejecuta un caso de uso. En la fase 2 se añade `mcpClient` (token OAuth de Claude). */
export interface Actor {
  type: 'user';
  userId: string;
  sessionId: string;
  locale: 'es' | 'en';
}
