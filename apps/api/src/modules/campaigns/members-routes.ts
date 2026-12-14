import type { Database } from '@gme/db';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import * as members from './members.ts';

/** Rutas de la mesa compartida (D14). */
export function registerSharingRoutes(
  app: FastifyInstance,
  deps: { db: Database; now: () => Date },
  endpointDeps: EndpointDeps,
): void {
  const { db, now } = deps;
  const on = endpointRegistrar(app, endpointDeps);

  on('listMembers', ({ actor, params }) =>
    members.listMembers(db, actor, params.campaignId, now()),
  );
  on('createInvite', ({ actor, params }) =>
    members.createInvite(db, actor, params.campaignId, now()),
  );
  on('revokeInvite', ({ actor, params }) =>
    members.revokeInvite(db, actor, params.campaignId, params.inviteId, now()),
  );
  on('removeMember', ({ actor, params }) =>
    members.removeMember(db, actor, params.campaignId, params.userId),
  );
  on('leaveCampaign', ({ actor, params }) =>
    members.leaveCampaign(db, actor, params.campaignId),
  );
  on('previewInvite', ({ actor, body }) => members.previewInvite(db, actor, body.token, now()));
  on('acceptInvite', ({ actor, body }) => members.acceptInvite(db, actor, body.token, now()));
}
