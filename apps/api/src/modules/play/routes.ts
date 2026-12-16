import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { PLAY_ROLES } from '../campaigns/access.ts';
import { adventureFor } from './adventures.ts';
import { eventsPage, exportLog } from './ledger.ts';
import * as play from './service.ts';
import * as corrections from './backtrack.ts';
import * as keyed from './keyed.ts';
import * as listSets from './list-sets.ts';
import * as peril from './peril.ts';
import * as tracks from './tracks.ts';

export function registerPlayRoutes(
  app: FastifyInstance,
  deps: play.PlayDeps,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  const { db, signer } = deps;

  on('askFateQuestion', ({ actor, params, body }) =>
    play.askFateQuestion(deps, actor, params.adventureId, body),
  );
  on('generateRandomEvent', ({ actor, params, body }) =>
    play.generateRandomEvent(deps, actor, params.adventureId, body),
  );
  on('rollMeaning', ({ actor, params, body }) =>
    play.rollMeaning(deps, actor, params.adventureId, body),
  );
  on('startFirstScene', ({ actor, params, body }) =>
    play.startFirstScene(deps, actor, params.adventureId, body),
  );
  on('startScene', ({ actor, params, body }) =>
    play.startScene(deps, actor, params.adventureId, body),
  );
  on('rollSceneAdjustment', ({ actor, params, body }) =>
    play.rollSceneAdjustment(deps, actor, params.adventureId, body),
  );
  on('endScene', ({ actor, params, body }) => play.endScene(deps, actor, params.adventureId, body));
  on('rollOnList', ({ actor, params, body }) =>
    play.rollOnList(deps, actor, params.adventureId, body),
  );
  on('updateList', ({ actor, params, body }) =>
    play.updateList(deps, actor, params.adventureId, body),
  );
  on('npcBehavior', ({ actor, params, body }) =>
    play.npcBehavior(deps, actor, params.adventureId, body),
  );
  on('npcStatistic', ({ actor, params, body }) =>
    play.npcStatistic(deps, actor, params.adventureId, body),
  );
  on('rollDice', ({ actor, params, body }) => play.rollDice(deps, actor, params.adventureId, body));
  on('overrideChaos', ({ actor, params, body }) =>
    play.overrideChaos(deps, actor, params.adventureId, body),
  );
  on('retcon', ({ actor, params, body }) => play.retcon(deps, actor, params.eventId, body));
  on('backtrack', ({ actor, params, body }) =>
    corrections.backtrack(deps, actor, params.adventureId, body),
  );
  on('previewBacktrack', ({ actor, params, body }) =>
    corrections.previewBacktrack(deps, actor, params.adventureId, body),
  );
  on('correctGm', ({ actor, params, body }) =>
    corrections.correctGm(deps, actor, params.adventureId, body),
  );
  on('updateTrack', ({ actor, params, body }) =>
    tracks.updateTrack(deps, actor, params.adventureId, body),
  );
  on('addTrackProgress', ({ actor, params, body }) =>
    tracks.addTrackProgress(deps, actor, params.adventureId, body),
  );
  on('discoveryCheck', ({ actor, params, body }) =>
    tracks.discoveryCheck(deps, actor, params.adventureId, body),
  );
  on('updateKeyedScene', ({ actor, params, body }) =>
    keyed.updateKeyedScene(deps, actor, params.adventureId, body),
  );
  on('spendPerilPoint', ({ actor, params, body }) =>
    peril.spendPerilPoint(deps, actor, params.adventureId, body),
  );
  on('updateListSet', ({ actor, params, body }) =>
    listSets.updateListSet(deps, actor, params.adventureId, body),
  );
  on('playSession', ({ actor, params, body }) =>
    peril.playSession(deps, actor, params.adventureId, body),
  );

  on('listEvents', async ({ actor, params, query }) => {
    await adventureFor(db, actor, params.adventureId);
    return eventsPage(db, params.adventureId, query);
  });
  on('exportLog', async ({ actor, params }) => {
    await adventureFor(db, actor, params.adventureId, { roles: PLAY_ROLES });
    return exportLog(db, signer, params.adventureId, deps.now());
  });
  on('publicKey', () =>
    Promise.resolve({ alg: 'Ed25519' as const, kid: signer.kid, spki: signer.spki }),
  );
}
