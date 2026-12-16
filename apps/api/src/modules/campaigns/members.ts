/**
 * Mesa compartida entre cuentas (D14): miembros, enlaces de invitación y nombres visibles.
 *
 * - El dueño crea enlaces (`/join/<token>`): reutilizables hasta `INVITE_MAX_USES` uniones, caducan a
 *   los `INVITE_TTL_DAYS` días y se pueden anular. Solo se guarda el SHA-256 del token.
 * - Quien abre el enlace con su cuenta entra como `player`: juega igual que el dueño, pero no borra
 *   la campaña, no cambia sus ajustes ni gestiona miembros.
 * - Todo pasa por `campaignFor`, así que el MCP de cada miembro hereda las mismas reglas.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  type AcceptInviteResponse,
  type CampaignInvite,
  type CreatedInvite,
  INVITE_MAX_USES,
  INVITE_TTL_DAYS,
  type InvitePreview,
  type MembersResponse,
} from '@gme/contracts';
import {
  campaignInvites,
  campaignMembers,
  campaigns,
  type Database,
  type Executor,
  users,
} from '@gme/db';
import { and, asc, count, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { AppError, badRequest, conflict, notFound } from '../../http/errors.ts';
import { audit } from '../audit/audit.ts';
import type { Actor } from '../identity/actor.ts';
import { touchCampaign } from '../live/hub.ts';
import { ANY_ROLE, campaignFor, OWNER_ONLY, type Role } from './access.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Enlaces vivos a la vez por campaña: de sobra para una mesa, y acota el abuso. */
const MAX_ACTIVE_INVITES = 10;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

type InviteRow = typeof campaignInvites.$inferSelect;

const inviteDto = (row: InviteRow): z.input<typeof CampaignInvite> => ({
  id: row.id,
  role: row.role,
  uses: row.uses,
  maxUses: row.maxUses,
  expiresAt: row.expiresAt.toISOString(),
  createdAt: row.createdAt.toISOString(),
});

const activeInvite = (now: Date) =>
  and(
    isNull(campaignInvites.revokedAt),
    gt(campaignInvites.expiresAt, now),
    lt(campaignInvites.uses, campaignInvites.maxUses),
  );

// ── Lectura ────────────────────────────────────────────────────────────────

export interface SharingInfo {
  role: Role;
  memberCount: number;
  ownerName: string;
}

/** Tu papel, cuántos miembros hay y quién creó cada campaña (lista de campañas e inicio). */
export async function sharingInfo(
  db: Executor,
  campaignIds: readonly string[],
  userId: string,
): Promise<Map<string, SharingInfo>> {
  const map = new Map<string, SharingInfo>();
  if (campaignIds.length === 0) return map;
  const ids = [...campaignIds];
  const [mine, counts, owners] = await Promise.all([
    db
      .select({ campaignId: campaignMembers.campaignId, role: campaignMembers.role })
      .from(campaignMembers)
      .where(and(inArray(campaignMembers.campaignId, ids), eq(campaignMembers.userId, userId))),
    db
      .select({ campaignId: campaignMembers.campaignId, n: count() })
      .from(campaignMembers)
      .where(inArray(campaignMembers.campaignId, ids))
      .groupBy(campaignMembers.campaignId),
    db
      .select({ campaignId: campaigns.id, name: users.displayName })
      .from(campaigns)
      .innerJoin(users, eq(users.id, campaigns.ownerId))
      .where(inArray(campaigns.id, ids)),
  ]);
  const countOf = new Map(counts.map((c) => [c.campaignId, c.n]));
  const ownerOf = new Map(owners.map((o) => [o.campaignId, o.name]));
  for (const m of mine) {
    map.set(m.campaignId, {
      role: m.role,
      memberCount: countOf.get(m.campaignId) ?? 1,
      ownerName: ownerOf.get(m.campaignId) ?? '',
    });
  }
  return map;
}

const SOLO: SharingInfo = { role: 'owner', memberCount: 1, ownerName: '' };

export const sharingOf = (map: Map<string, SharingInfo>, campaignId: string): SharingInfo =>
  map.get(campaignId) ?? SOLO;

/** Lo mismo para una sola campaña. */
export async function sharingFor(
  db: Executor,
  campaignId: string,
  userId: string,
): Promise<SharingInfo> {
  return sharingOf(await sharingInfo(db, [campaignId], userId), campaignId);
}

/** Nombre visible de cada usuario (autoría en la Mesa y el diario). */
export async function displayNames(
  db: Executor,
  userIds: readonly string[],
): Promise<Map<string, string>> {
  const ids = [...new Set(userIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: users.id, name: users.displayName })
    .from(users)
    .where(inArray(users.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}

export async function listMembers(
  db: Database,
  actor: Actor,
  campaignId: string,
  now: Date,
): Promise<z.input<typeof MembersResponse>> {
  await campaignFor(db, actor, campaignId, ANY_ROLE);
  const members = await db
    .select({
      userId: campaignMembers.userId,
      role: campaignMembers.role,
      joinedAt: campaignMembers.createdAt,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
    })
    .from(campaignMembers)
    .innerJoin(users, eq(users.id, campaignMembers.userId))
    .where(eq(campaignMembers.campaignId, campaignId))
    .orderBy(
      sql`case when ${campaignMembers.role} = 'owner' then 0 else 1 end`,
      asc(campaignMembers.createdAt),
    );
  const yourRole = members.find((m) => m.userId === actor.userId)?.role ?? 'viewer';
  const invites =
    yourRole === 'owner'
      ? await db
          .select()
          .from(campaignInvites)
          .where(and(eq(campaignInvites.campaignId, campaignId), activeInvite(now)))
          .orderBy(asc(campaignInvites.createdAt))
      : [];
  return {
    yourRole,
    members: members.map((m) => ({
      userId: m.userId,
      displayName: m.displayName,
      avatarUrl: m.avatarUrl,
      role: m.role,
      joinedAt: m.joinedAt.toISOString(),
      you: m.userId === actor.userId,
    })),
    invites: invites.map(inviteDto),
  };
}

// ── Invitaciones (solo el dueño) ───────────────────────────────────────────

export async function createInvite(
  db: Database,
  actor: Actor,
  campaignId: string,
  now: Date,
): Promise<z.input<typeof CreatedInvite>> {
  await campaignFor(db, actor, campaignId, OWNER_ONLY);
  const [active] = await db
    .select({ n: count() })
    .from(campaignInvites)
    .where(and(eq(campaignInvites.campaignId, campaignId), activeInvite(now)));
  if ((active?.n ?? 0) >= MAX_ACTIVE_INVITES) {
    throw conflict('Ya hay demasiados enlaces activos. Anula alguno antes de crear otro.');
  }
  const token = randomBytes(32).toString('base64url');
  const [row] = await db
    .insert(campaignInvites)
    .values({
      campaignId,
      createdBy: actor.userId,
      tokenHash: hashToken(token),
      role: 'player',
      maxUses: INVITE_MAX_USES,
      expiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * DAY_MS),
    })
    .returning();
  if (!row) throw new Error('No se pudo crear la invitación.');
  await audit(db, 'inviteCreated', actor.userId, { campaignId, inviteId: row.id });
  return { ...inviteDto(row), token };
}

export async function revokeInvite(
  db: Database,
  actor: Actor,
  campaignId: string,
  inviteId: string,
  now: Date,
) {
  await campaignFor(db, actor, campaignId, OWNER_ONLY);
  const [row] = await db
    .update(campaignInvites)
    .set({ revokedAt: now })
    .where(
      and(
        eq(campaignInvites.id, inviteId),
        eq(campaignInvites.campaignId, campaignId),
        isNull(campaignInvites.revokedAt),
      ),
    )
    .returning({ id: campaignInvites.id });
  if (!row) throw notFound('La invitación');
  await audit(db, 'inviteRevoked', actor.userId, { campaignId, inviteId });
  return { ok: true as const };
}

// ── Unirse con un enlace ───────────────────────────────────────────────────

const invalidInvite = () =>
  new AppError(
    'NOT_FOUND',
    'Este enlace de invitación no existe, ha caducado o fue anulado. Pide uno nuevo.',
    404,
  );

async function usableInvite(db: Executor, token: string, now: Date, lock = false) {
  const query = db
    .select()
    .from(campaignInvites)
    .where(eq(campaignInvites.tokenHash, hashToken(token)))
    .limit(1);
  const [row] = lock ? await query.for('update') : await query;
  if (!row || row.revokedAt !== null || row.expiresAt <= now) throw invalidInvite();
  return row;
}

async function membership(db: Executor, campaignId: string, userId: string) {
  const [row] = await db
    .select({ role: campaignMembers.role })
    .from(campaignMembers)
    .where(and(eq(campaignMembers.campaignId, campaignId), eq(campaignMembers.userId, userId)))
    .limit(1);
  return row;
}

export async function previewInvite(
  db: Database,
  actor: Actor,
  token: string,
  now: Date,
): Promise<z.input<typeof InvitePreview>> {
  const invite = await usableInvite(db, token, now);
  const member = await membership(db, invite.campaignId, actor.userId);
  if (!member && invite.uses >= invite.maxUses) throw invalidInvite();
  const [row] = await db
    .select({ title: campaigns.title, rpgSystem: campaigns.rpgSystem, by: users.displayName })
    .from(campaigns)
    .innerJoin(users, eq(users.id, invite.createdBy))
    .where(eq(campaigns.id, invite.campaignId))
    .limit(1);
  if (!row) throw invalidInvite();
  return {
    campaignId: invite.campaignId,
    campaignTitle: row.title,
    rpgSystem: row.rpgSystem,
    invitedBy: row.by,
    role: invite.role,
    expiresAt: invite.expiresAt.toISOString(),
    alreadyMember: member !== undefined,
  };
}

export async function acceptInvite(
  db: Database,
  actor: Actor,
  token: string,
  now: Date,
): Promise<z.input<typeof AcceptInviteResponse>> {
  return db.transaction(async (tx) => {
    const invite = await usableInvite(tx, token, now, true);
    const member = await membership(tx, invite.campaignId, actor.userId);
    // Volver a abrir el enlace siendo ya miembro no gasta una unión ni cambia tu papel.
    if (member) return { campaignId: invite.campaignId, role: member.role };
    if (invite.uses >= invite.maxUses) throw invalidInvite();
    await tx
      .insert(campaignMembers)
      .values({ campaignId: invite.campaignId, userId: actor.userId, role: invite.role });
    await tx
      .update(campaignInvites)
      .set({ uses: invite.uses + 1 })
      .where(eq(campaignInvites.id, invite.id));
    await tx
      .update(campaigns)
      .set({ playMode: 'group', updatedAt: now })
      .where(eq(campaigns.id, invite.campaignId));
    await audit(tx, 'memberJoined', actor.userId, {
      campaignId: invite.campaignId,
      inviteId: invite.id,
    });
    touchCampaign(invite.campaignId);
    return { campaignId: invite.campaignId, role: invite.role };
  });
}

// ── Salir y expulsar ───────────────────────────────────────────────────────

export async function removeMember(db: Database, actor: Actor, campaignId: string, userId: string) {
  await campaignFor(db, actor, campaignId, OWNER_ONLY);
  if (userId === actor.userId) {
    throw badRequest('No puedes quitarte a ti mismo: quien creó la campaña puede borrarla.');
  }
  const [row] = await db
    .delete(campaignMembers)
    .where(and(eq(campaignMembers.campaignId, campaignId), eq(campaignMembers.userId, userId)))
    .returning({ userId: campaignMembers.userId });
  if (!row) throw notFound('El miembro');
  await audit(db, 'memberRemoved', actor.userId, { campaignId, userId });
  return { ok: true as const };
}

export async function leaveCampaign(db: Database, actor: Actor, campaignId: string) {
  await campaignFor(db, actor, campaignId, ANY_ROLE);
  touchCampaign(campaignId);
  const member = await membership(db, campaignId, actor.userId);
  if (member?.role === 'owner') {
    throw conflict('Quien creó la campaña no puede abandonarla; si ya no la quieres, bórrala.');
  }
  await db
    .delete(campaignMembers)
    .where(
      and(eq(campaignMembers.campaignId, campaignId), eq(campaignMembers.userId, actor.userId)),
    );
  await audit(db, 'memberLeft', actor.userId, { campaignId });
  return { ok: true as const };
}
