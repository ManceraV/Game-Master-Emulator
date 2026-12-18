/**
 * Pertenencia a campañas y DTO básicos, compartidos por campañas, aventuras, juego y diario.
 * La autorización vive en los casos de uso para que el MCP herede las mismas reglas (docs/01 §1.8.4).
 */
import type { CampaignElement, PlayerCharacter } from '@gme/contracts';
import {
  campaignMembers,
  campaigns,
  elements,
  type Executor,
  gmWebCampaigns,
  playerCharacters,
} from '@gme/db';
import { and, eq } from 'drizzle-orm';
import type { z } from 'zod';
import { conflict, forbidden, notFound } from '../../http/errors.ts';
import type { Actor } from '../identity/actor.ts';
import { touchCampaign } from '../live/hub.ts';

export type CampaignRow = typeof campaigns.$inferSelect;
export type Role = 'owner' | 'player' | 'viewer';

export const ANY_ROLE: readonly Role[] = ['owner', 'player', 'viewer'];
export const PLAY_ROLES: readonly Role[] = ['owner', 'player'];
export const OWNER_ONLY: readonly Role[] = ['owner'];

/**
 * Carga la campaña si el actor es miembro. Quien no es miembro recibe "no existe" (404, no se revela
 * que la campaña exista); un miembro sin el papel necesario recibe 403. Pedir un papel es querer
 * escribir: la campaña queda anotada y, si el cambio sale bien, las mesas abiertas se enteran (D23).
 */
export async function campaignFor(
  db: Executor,
  actor: Actor,
  campaignId: string,
  roles: readonly Role[] = ANY_ROLE,
): Promise<CampaignRow> {
  const [row] = await db
    .select({ campaign: campaigns, role: campaignMembers.role })
    .from(campaigns)
    .innerJoin(campaignMembers, eq(campaignMembers.campaignId, campaigns.id))
    .where(and(eq(campaigns.id, campaignId), eq(campaignMembers.userId, actor.userId)))
    .limit(1);
  if (!row) throw notFound('La campaña');
  if (!roles.includes(row.role)) throw forbidden(FORBIDDEN_BY_ROLE[row.role]);
  if (roles !== ANY_ROLE && isConnector(actor)) await connectorMayWrite(db, campaignId);
  if (roles !== ANY_ROLE) touchCampaign(campaignId);
  return row.campaign;
}

/** Claude por el conector MCP (no el GM de la app, que usa `gm-web:`). */
const isConnector = (actor: Actor) =>
  actor.type === 'mcpClient' && actor.sessionId.startsWith('mcp:');

/**
 * Dos GM a la vez no (D37): con el GM de la app encendido, Claude por el conector solo puede mirar.
 * El mensaje es para Claude, en inglés, y le dice qué tiene que pedir.
 */
async function connectorMayWrite(db: Executor, campaignId: string): Promise<void> {
  const [web] = await db
    .select({ id: gmWebCampaigns.campaignId })
    .from(gmWebCampaigns)
    .where(eq(gmWebCampaigns.campaignId, campaignId))
    .limit(1);
  if (web) {
    throw conflict(
      'The in-app Game Master is running this campaign, so this connector can only read it. To play from here, the campaign owner must turn off "GM in the app" on the campaign page.',
    );
  }
}

const FORBIDDEN_BY_ROLE: Record<Role, string> = {
  owner: 'No tienes permiso para esto.',
  player: 'Solo quien creó la campaña puede hacer esto.',
  viewer: 'Estás como espectador: puedes mirar, pero no jugar.',
};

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
