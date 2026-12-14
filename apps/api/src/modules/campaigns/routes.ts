import type { Database } from '@gme/db';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import type { MeaningCatalog } from '../content/catalog.ts';
import {
  createAdventure,
  getAdventure,
  listAdventures,
  updateAdventure,
} from '../play/adventures.ts';
import * as campaigns from './service.ts';

export function registerCampaignRoutes(
  app: FastifyInstance,
  deps: { db: Database; catalog: MeaningCatalog },
  endpointDeps: EndpointDeps,
): void {
  const { db, catalog } = deps;
  const on = endpointRegistrar(app, endpointDeps);

  on('listCampaigns', ({ actor }) => campaigns.listCampaigns(db, actor));
  on('createCampaign', ({ actor, body }) => campaigns.createCampaign(db, catalog, actor, body));
  on('getCampaign', ({ actor, params }) => campaigns.getCampaign(db, actor, params.campaignId));
  on('updateCampaign', ({ actor, params, body }) =>
    campaigns.updateCampaign(db, actor, params.campaignId, body),
  );
  on('deleteCampaign', ({ actor, params }) =>
    campaigns.deleteCampaign(db, actor, params.campaignId),
  );
  on('createCharacter', ({ actor, params, body }) =>
    campaigns.createCharacter(db, actor, params.campaignId, body),
  );
  on('updateCharacter', ({ actor, params, body }) =>
    campaigns.updateCharacter(db, actor, params.characterId, body),
  );
  on('deleteCharacter', ({ actor, params }) =>
    campaigns.deleteCharacter(db, actor, params.characterId),
  );
  on('listElements', ({ actor, params }) => campaigns.listElements(db, actor, params.campaignId));
  on('createElement', ({ actor, params, body }) =>
    campaigns.createElement(db, actor, params.campaignId, body),
  );
  on('updateElement', ({ actor, params, body }) =>
    campaigns.updateElement(db, actor, params.elementId, body),
  );
  on('listAdventures', ({ actor, params }) => listAdventures(db, actor, params.campaignId));
  on('createAdventure', ({ actor, params, body }) =>
    createAdventure(db, actor, params.campaignId, body),
  );
  on('getAdventure', ({ actor, params }) => getAdventure(db, actor, params.adventureId));
  on('updateAdventure', ({ actor, params, body }) =>
    updateAdventure(db, actor, params.adventureId, body),
  );
}
