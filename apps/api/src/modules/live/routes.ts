/** `GET /api/v1/campaigns/:campaignId/live`: el canal SSE de una campaña (D23). */
import { LIVE_ROUTE } from '@gme/contracts';
import type { Database } from '@gme/db';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { EndpointDeps } from '../../http/endpoint.ts';
import { notFound, unauthenticated } from '../../http/errors.ts';
import { campaignFor } from '../campaigns/access.ts';
import type { LiveHub } from './hub.ts';

const Params = z.object({ campaignId: z.uuid() });

export function registerLiveRoutes(
  app: FastifyInstance,
  deps: { db: Database; hub: LiveHub },
  endpointDeps: EndpointDeps,
): void {
  const { db, hub } = deps;
  app.get(LIVE_ROUTE, { schema: { hide: true } }, async (request, reply) => {
    const actor = await endpointDeps.authenticate(request);
    if (!actor) throw unauthenticated();
    const params = Params.safeParse(request.params);
    if (!params.success) throw notFound('La campaña');
    await campaignFor(db, actor, params.data.campaignId);

    const stream = hub.open(params.data.campaignId, actor.userId);
    // La pestaña se cerró: el flujo no acaba solo, hay que soltarlo.
    reply.raw.once('close', () => stream.destroy());
    return reply
      .type('text/event-stream; charset=utf-8')
      .header('cache-control', 'no-cache, no-transform')
      .header('x-accel-buffering', 'no')
      .send(stream);
  });
  // Los canales abiertos no dejarían cerrar el servidor.
  app.addHook('preClose', (done) => {
    hub.closeAll();
    done();
  });
}
