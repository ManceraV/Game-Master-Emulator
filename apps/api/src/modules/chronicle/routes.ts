import type { Database } from '@gme/db';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import * as chronicle from './service.ts';

export function registerChronicleRoutes(
  app: FastifyInstance,
  { db, now }: { db: Database; now: () => Date },
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  on('getChronicle', ({ actor, params, query }) =>
    chronicle.getChronicle(db, actor, params.adventureId, query.locale),
  );
  on('updateChapter', ({ actor, params, body }) =>
    chronicle.updateChapter(db, actor, params.adventureId, params.sceneId, body, now),
  );
  on('deleteChapter', ({ actor, params }) =>
    chronicle.deleteChapter(db, actor, params.adventureId, params.sceneId),
  );
}
