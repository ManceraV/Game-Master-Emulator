import { createHash, randomBytes } from 'node:crypto';
import { type Database, type Executor, pushSubscriptions, sessions, users } from '@gme/db';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';

/** Prefijo `__Host-`: solo HTTPS, sin `Domain` y con `Path=/` (docs/01 §1.8.1). */
export const sessionCookieName = (secure: boolean) =>
  secure ? '__Host-gme_session' : 'gme_session';
export const oauthCookieName = (secure: boolean) => (secure ? '__Host-gme_oauth' : 'gme_oauth');

const TOUCH_EVERY_MS = 5 * 60 * 1000;

export const hashToken = (token: string): string =>
  createHash('sha256').update(token, 'utf8').digest('hex');

export async function createSession(
  db: Executor,
  input: { userId: string; userAgent: string | null; ttlDays: number; now: Date },
): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(input.now.getTime() + input.ttlDays * 24 * 60 * 60 * 1000);
  const [row] = await db
    .insert(sessions)
    .values({
      userId: input.userId,
      tokenHash: hashToken(token),
      userAgent: input.userAgent?.slice(0, 300) ?? null,
      createdAt: input.now,
      lastSeenAt: input.now,
      expiresAt,
    })
    .returning({ id: sessions.id });
  if (!row) throw new Error('No se pudo crear la sesión.');
  return { token, sessionId: row.id, expiresAt };
}

export interface ResolvedSession {
  sessionId: string;
  user: typeof users.$inferSelect;
}

export async function resolveSession(
  db: Database,
  token: string,
  now: Date,
): Promise<ResolvedSession | null> {
  if (token.length < 20 || token.length > 100) return null;
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (now.getTime() - row.session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.session.id));
  }
  return { sessionId: row.session.id, user: row.user };
}

export async function revokeSession(
  db: Executor,
  userId: string,
  sessionId: string,
  now: Date,
): Promise<boolean> {
  const revoked = await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .returning({ id: sessions.id });
  // Cerrada la sesión, ese aparato deja de recibir avisos (D34).
  for (const { id } of revoked) {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.sessionId, id));
  }
  return revoked.length > 0;
}

export async function listSessions(db: Database, userId: string, now: Date) {
  return db
    .select()
    .from(sessions)
    .where(
      and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)),
    )
    .orderBy(desc(sessions.lastSeenAt));
}
