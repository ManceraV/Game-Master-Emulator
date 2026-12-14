/** Rutas REST de The One Ring + Strider Mode (docs/07-the-one-ring.md). */
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import type { PlayDeps } from '../play/service.ts';
import * as tor from './service.ts';

export function registerTorRoutes(
  app: FastifyInstance,
  deps: PlayDeps,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  const { db } = deps;

  on('getTorCompany', ({ actor, params }) => tor.getTorCompany(db, actor, params.campaignId));
  on('updateTorCompany', ({ actor, params, body }) =>
    tor.updateTorCompany(db, actor, params.campaignId, body),
  );
  on('previewTorHero', ({ body }) => Promise.resolve(tor.previewTorHero(body)));
  on('createTorHero', ({ actor, params, body }) =>
    tor.createTorHero(db, actor, params.campaignId, body),
  );
  on('updateTorHero', ({ actor, params, body }) =>
    tor.updateTorHero(db, actor, params.campaignId, params.heroId, body),
  );
  on('deleteTorHero', ({ actor, params }) =>
    tor.deleteTorHero(db, actor, params.campaignId, params.heroId),
  );
  on('torRoll', ({ actor, params, body }) => tor.torRoll(deps, actor, params.adventureId, body));
  on('torTelling', ({ actor, params, body }) =>
    tor.torTelling(deps, actor, params.adventureId, body),
  );
  on('torLore', ({ actor, params, body }) => tor.torLore(deps, actor, params.adventureId, body));
  on('torFortune', ({ actor, params, body }) =>
    tor.torFortune(deps, actor, params.adventureId, body),
  );
  on('torJourneyEvent', ({ actor, params, body }) =>
    tor.torJourneyEvent(deps, actor, params.adventureId, body),
  );
  on('torEye', ({ actor, params, body }) => tor.torEye(deps, actor, params.adventureId, body));
  on('torRevelation', ({ actor, params, body }) =>
    tor.torRevelation(deps, actor, params.adventureId, body),
  );
}
