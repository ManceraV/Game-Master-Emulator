/** Rutas de las ilustraciones (D26): pedirlas, listarlas, corregir el pie, reintentar y la imagen. */
import { API_PREFIX, ILLUSTRATION_IMAGE_PATH, IllustrationParams } from '@gme/contracts';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { unauthenticated } from '../../http/errors.ts';
import type { ImagesService } from './service.ts';

export function registerImageRoutes(
  app: FastifyInstance,
  images: ImagesService,
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  on('getImages', () => images.status());
  on('listIllustrations', ({ actor, params }) => images.list(actor, params.adventureId));
  on('listCampaignIllustrations', ({ actor, params }) =>
    images.listCampaign(actor, params.campaignId),
  );
  on('createIllustration', ({ actor, params, body }) =>
    images.create(actor, params.adventureId, body),
  );
  on('updateIllustration', ({ actor, params, body }) =>
    images.update(actor, params.illustrationId, body),
  );
  on('retryIllustration', ({ actor, params }) => images.retry(actor, params.illustrationId));
  on('deleteIllustration', ({ actor, params }) => images.remove(actor, params.illustrationId));

  // Del mismo origen: la Mesa la muestra con <img src> y la CSP no cambia.
  app.get(
    API_PREFIX + ILLUSTRATION_IMAGE_PATH,
    { schema: { hide: true, params: IllustrationParams } },
    async (request, reply) => {
      const actor = await endpointDeps.authenticate(request);
      if (!actor) throw unauthenticated();
      const { illustrationId } = IllustrationParams.parse(request.params);
      const { image, mime } = await images.image(actor, illustrationId);
      return reply
        .header('content-type', mime)
        .header('cache-control', 'private, max-age=31536000, immutable')
        .send(Buffer.from(image.buffer, image.byteOffset, image.byteLength));
    },
  );
}
