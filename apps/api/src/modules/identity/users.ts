import type { User } from '@gme/contracts';
import { accounts, allowPurge, type Database, type Executor, users } from '@gme/db';
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict } from '../../http/errors.ts';
import type { OAuthIdentity } from './oauth.ts';

type UserRow = typeof users.$inferSelect;
type UserDto = z.input<typeof User>;

export async function userDto(db: Executor, user: UserRow): Promise<UserDto> {
  const linked = await db
    .select({ provider: accounts.provider })
    .from(accounts)
    .where(eq(accounts.userId, user.id));
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    avatarUrl: user.avatarUrl,
    locale: user.locale,
    providers: linked
      .map((a) => a.provider)
      .filter((p): p is 'google' | 'discord' => p === 'google' || p === 'discord'),
    createdAt: user.createdAt.toISOString(),
  };
}

/** Busca la cuenta del proveedor o crea usuario y cuenta. Refresca email y avatar. */
export async function findOrCreateUser(
  db: Database,
  identity: OAuthIdentity | (Omit<OAuthIdentity, 'provider'> & { provider: 'dev' | 'accessCode' }),
  locale: 'es' | 'en',
): Promise<UserRow> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ user: users })
      .from(accounts)
      .innerJoin(users, eq(users.id, accounts.userId))
      .where(
        and(
          eq(accounts.provider, identity.provider),
          eq(accounts.providerAccountId, identity.providerAccountId),
        ),
      )
      .limit(1);
    if (existing) {
      const [updated] = await tx
        .update(users)
        .set({
          email: identity.email ?? existing.user.email,
          avatarUrl: identity.avatarUrl ?? existing.user.avatarUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.user.id))
        .returning();
      return updated ?? existing.user;
    }
    const [user] = await tx
      .insert(users)
      .values({
        displayName: identity.displayName.slice(0, 80),
        email: identity.email,
        avatarUrl: identity.avatarUrl,
        locale,
      })
      .returning();
    if (!user) throw new Error('No se pudo crear el usuario.');
    await tx.insert(accounts).values({
      userId: user.id,
      provider: identity.provider,
      providerAccountId: identity.providerAccountId,
      email: identity.email,
    });
    return user;
  });
}

/** Vincula otro proveedor al usuario con sesión abierta. */
export async function linkAccount(db: Database, userId: string, identity: OAuthIdentity) {
  const [existing] = await db
    .select()
    .from(accounts)
    .where(
      and(
        eq(accounts.provider, identity.provider),
        eq(accounts.providerAccountId, identity.providerAccountId),
      ),
    )
    .limit(1);
  if (existing) {
    if (existing.userId !== userId) {
      throw conflict('Esa cuenta ya está vinculada a otro usuario.');
    }
    return;
  }
  await db.insert(accounts).values({
    userId,
    provider: identity.provider,
    providerAccountId: identity.providerAccountId,
    email: identity.email,
  });
}

export async function updateUser(
  db: Database,
  userId: string,
  patch: { displayName?: string | undefined; locale?: 'es' | 'en' | undefined },
): Promise<UserRow> {
  const [user] = await db
    .update(users)
    .set({
      ...(patch.displayName !== undefined && { displayName: patch.displayName }),
      ...(patch.locale !== undefined && { locale: patch.locale }),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
    .returning();
  if (!user) throw new Error('Usuario no encontrado.');
  return user;
}

/** Borra la cuenta y todo lo que cuelga de ella, registro del oráculo incluido. */
export async function deleteUser(db: Database, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await allowPurge(tx);
    await tx.delete(users).where(eq(users.id, userId));
  });
}
