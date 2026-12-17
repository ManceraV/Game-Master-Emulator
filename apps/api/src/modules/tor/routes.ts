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
  on('torCombatStart', ({ actor, params, body }) =>
    tor.torCombatStart(deps, actor, params.adventureId, body),
  );
  on('torCombatUnadjust', ({ actor, params }) =>
    tor.torCombatUnadjust(deps, actor, params.adventureId),
  );
  on('torCombatStance', ({ actor, params, body }) =>
    tor.torCombatStance(deps, actor, params.adventureId, body),
  );
  on('torCombatAttack', ({ actor, params, body }) =>
    tor.torCombatAttack(deps, actor, params.adventureId, body),
  );
  on('torCombatFoes', ({ actor, params, body }) =>
    tor.torCombatFoes(deps, actor, params.adventureId, body),
  );
  on('torCombatTask', ({ actor, params, body }) =>
    tor.torCombatTask(deps, actor, params.adventureId, body),
  );
  on('torCombatRound', ({ actor, params }) => tor.torCombatRound(deps, actor, params.adventureId));
  on('torRest', ({ actor, params, body }) => tor.torRest(deps, actor, params.adventureId, body));
  on('torHarm', ({ actor, params, body }) => tor.torHarm(deps, actor, params.adventureId, body));
  on('torCombatEnd', ({ actor, params, body }) =>
    tor.torCombatEnd(deps, actor, params.adventureId, body),
  );
  on('torMilestone', ({ actor, params, body }) =>
    tor.torMilestone(deps, actor, params.adventureId, body),
  );
  on('torFellowshipStart', ({ actor, params, body }) =>
    tor.torFellowshipStart(deps, actor, params.adventureId, body),
  );
  on('torFellowshipShadow', ({ actor, params, body }) =>
    tor.torFellowshipShadow(deps, actor, params.adventureId, body),
  );
  on('torAdvance', ({ actor, params, body }) =>
    tor.torAdvance(deps, actor, params.adventureId, body),
  );
  on('torUndertaking', ({ actor, params, body }) =>
    tor.torUndertaking(deps, actor, params.adventureId, body),
  );
  on('torFellowshipEnd', ({ actor, params, body }) =>
    tor.torFellowshipEnd(deps, actor, params.adventureId, body),
  );
  on('torCouncilStart', ({ actor, params, body }) =>
    tor.torCouncilStart(deps, actor, params.adventureId, body),
  );
  on('torCouncilEnd', ({ actor, params, body }) =>
    tor.torCouncilEnd(deps, actor, params.adventureId, body),
  );
  on('torMadness', ({ actor, params, body }) =>
    tor.torMadness(deps, actor, params.adventureId, body),
  );
  on('torHardenWill', ({ actor, params, body }) =>
    tor.torHardenWill(deps, actor, params.adventureId, body),
  );
  on('torQuestStart', ({ actor, params, body }) =>
    tor.torQuestStart(deps, actor, params.adventureId, body),
  );
  on('torQuestEnd', ({ actor, params, body }) =>
    tor.torQuestEnd(deps, actor, params.adventureId, body),
  );
  on('torFocusHarm', ({ actor, params, body }) =>
    tor.torFocusHarm(deps, actor, params.adventureId, body),
  );
}
