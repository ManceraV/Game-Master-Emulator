/**
 * Pertenencia a campañas y DTO básicos, compartidos por campañas, aventuras, juego y diario.
 * La autorización vive en los casos de uso para que el MCP herede las mismas reglas (docs/01 §1.8.4).
 */
import type { CampaignElement, PlayerCharacter } from '@gme/contracts';
import { campaignMembers, campaigns, elements, type Executor, playerCharacters } from '@gme/db';
import { and, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import { notFound } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';

export type CampaignRow = typeof campaigns.$inferSelect;
export type Role = 'owner' | 'player' | 'viewer';

export const ANY_ROLE: readonly Role[] = ['owner', 'player', 'viewer'];
export const PLAY_ROLES: readonly Role[] = ['owner', 'player'];
export const OWNER_ONLY: readonly Role[] = ['owner'];

/** Carga la campaña si el actor es miembro con alguno de los roles; si no, "no existe". */
export async function campaignFor(
  db: Executor,
  actor: Actor,
  campaignId: string,
  roles: readonly Role[] = ANY_ROLE,
): Promise<CampaignRow> {
  const [row] = await db
    .select({ campaign: campaigns })
    .from(campaigns)
    .innerJoin(campaignMembers, eq(campaignMembers.campaignId, campaigns.id))
    .where(
      and(
        eq(campaigns.id, campaignId),
        eq(campaignMembers.userId, actor.userId),
        inArray(campaignMembers.role, [...roles]),
      ),
    )
    .limit(1);
  if (!row) throw notFound('La campaña');
  return row.campaign;
}

export const characterDto = (
  row: typeof playerCharacters.$inferSelect,
): z.input<typeof PlayerCharacter> => ({
  id: row.id,
  campaignId: row.campaignId,
  name: row.name,
  concept: row.concept,
  notes: row.notes,
});

export const elementDto = (row: typeof elements.$inferSelect): z.input<typeof CampaignElement> => ({
  id: row.id,
  campaignId: row.campaignId,
  kind: row.kind,
  name: row.name,
  notes: row.notes,
  status: row.status,
  createdAt: row.createdAt.toISOString(),
});
