import { auditLog, type Executor } from '@gme/db';

export type AuditKind =
  | 'login'
  | 'logout'
  | 'accountLinked'
  | 'sessionRevoked'
  | 'accountDeleted'
  | 'campaignDeleted'
  | 'mcpAuthorized'
  | 'mcpRevoked'
  | 'inviteCreated'
  | 'inviteRevoked'
  | 'memberJoined'
  | 'memberRemoved'
  | 'memberLeft';

/** Registro de seguridad. Nada de PII: ids y metadatos técnicos. */
export async function audit(
  db: Executor,
  kind: AuditKind,
  userId: string | null,
  data: Record<string, unknown> = {},
): Promise<void> {
  await db.insert(auditLog).values({ kind, userId, data });
}
