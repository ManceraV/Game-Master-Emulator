/**
 * Mesa compartida entre cuentas (D14, docs/05-api.md §Compañeros de mesa).
 *
 * El dueño crea un enlace de invitación (`/join/<token>`); quien lo abre con su propia cuenta entra
 * como `player`. El token viaja en el cuerpo de las peticiones, nunca en la URL de la API, para que no
 * quede en los registros de acceso.
 */
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id } from './schemas.ts';

const Timestamp = z.iso.datetime();
const Ok = z.object({ ok: z.literal(true) });

export const MemberRole = z.enum(['owner', 'player', 'viewer']);

/** Uniones que admite un enlace antes de agotarse, y su vida. */
export const INVITE_MAX_USES = 8;
export const INVITE_TTL_DAYS = 7;

/** Token de invitación: 32 bytes aleatorios en base64url (43 caracteres). */
export const InviteToken = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Enlace de invitación no válido.');

export const CampaignMember = z.object({
  userId: Id,
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  role: MemberRole,
  joinedAt: Timestamp,
  /** `true` para quien hace la petición. */
  you: z.boolean(),
});

export const CampaignInvite = z.object({
  id: Id,
  role: MemberRole,
  uses: z.int().nonnegative(),
  maxUses: z.int().positive(),
  expiresAt: Timestamp,
  createdAt: Timestamp,
});

export const MembersResponse = z.object({
  yourRole: MemberRole,
  members: z.array(CampaignMember),
  /** Enlaces vigentes; solo los ve el dueño (vacío para los demás). */
  invites: z.array(CampaignInvite),
});

export const CreatedInvite = CampaignInvite.extend({
  /** El token en claro: solo se devuelve aquí, una vez. */
  token: InviteToken,
});

export const InviteTokenRequest = z.object({ token: InviteToken });

export const InvitePreview = z.object({
  campaignId: Id,
  campaignTitle: z.string(),
  rpgSystem: z.string(),
  invitedBy: z.string(),
  role: MemberRole,
  expiresAt: Timestamp,
  /** Si quien mira ya es miembro (se le lleva directo a la campaña). */
  alreadyMember: z.boolean(),
});

export const AcceptInviteResponse = z.object({ campaignId: Id, role: MemberRole });

const InviteParams = z.object({ campaignId: Id, inviteId: Id });
const MemberParams = z.object({ campaignId: Id, userId: Id });
const CampaignParams = z.object({ campaignId: Id });

const def = <const E extends EndpointDef>(e: E): E => e;

export const sharingEndpoints = {
  listMembers: def({
    method: 'GET',
    path: '/campaigns/:campaignId/members',
    params: CampaignParams,
    response: MembersResponse,
  }),
  createInvite: def({
    method: 'POST',
    path: '/campaigns/:campaignId/invites',
    params: CampaignParams,
    response: CreatedInvite,
    status: 201,
  }),
  revokeInvite: def({
    method: 'DELETE',
    path: '/campaigns/:campaignId/invites/:inviteId',
    params: InviteParams,
    response: Ok,
  }),
  removeMember: def({
    method: 'DELETE',
    path: '/campaigns/:campaignId/members/:userId',
    params: MemberParams,
    response: Ok,
  }),
  leaveCampaign: def({
    method: 'POST',
    path: '/campaigns/:campaignId/leave',
    params: CampaignParams,
    response: Ok,
  }),
  previewInvite: def({
    method: 'POST',
    path: '/invites/preview',
    body: InviteTokenRequest,
    response: InvitePreview,
    rateLimitPerMinute: 20,
  }),
  acceptInvite: def({
    method: 'POST',
    path: '/invites/accept',
    body: InviteTokenRequest,
    response: AcceptInviteResponse,
    rateLimitPerMinute: 10,
  }),
} as const;
