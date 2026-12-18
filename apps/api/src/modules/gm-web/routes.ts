/** Rutas del GM en la web (D37): encenderlo por campaña, el chat de la Mesa y reintentar. */
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import type { GmWebService } from './service.ts';

export function registerGmWebRoutes(
  app: FastifyInstance,
  gmWeb: GmWebService,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  on('getGmWeb', ({ actor, params }) => gmWeb.status(actor, params.campaignId));
  on('setGmWeb', ({ actor, params, body }) =>
    gmWeb.setEnabled(actor, params.campaignId, body.enabled),
  );
  on('getGmWebChat', ({ actor, params }) => gmWeb.chat(actor, params.adventureId));
  on('sendGmWebMessage', ({ actor, params, body }) =>
    gmWeb.send(actor, params.adventureId, body.text),
  );
  on('retryGmWeb', ({ actor, params }) => gmWeb.retry(actor, params.adventureId));
  app.addHook('onClose', async () => {
    await gmWeb.close();
  });
}
