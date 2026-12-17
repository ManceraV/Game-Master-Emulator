/** Rutas de las ilustraciones (D26) y de los retratos (D29): pedirlos, subirlos, cambiarlos y verlos. */
import {
  API_PREFIX,
  ILLUSTRATION_IMAGE_PATH,
  IllustrationParams,
  PORTRAIT_IMAGE_PATH,
  PortraitParams,
} from '@gme/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { unauthenticated } from '../../http/errors.ts';
import type { PortraitsService } from './portraits.ts';
import type { ImagesService } from './service.ts';

/** Una dirección sirve siempre la misma imagen: el navegador no la vuelve a pedir. */
const send = (reply: FastifyReply, { image, mime }: { image: Uint8Array; mime: string }) =>
  reply
    .header('content-type', mime)
    .header('cache-control', 'private, max-age=31536000, immutable')
    .send(Buffer.from(image.buffer, image.byteOffset, image.byteLength));

export function registerImageRoutes(
  app: FastifyInstance,
  images: ImagesService,
  portraits: PortraitsService,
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
  on('uploadIllustration', ({ actor, params, body }) =>
    images.upload(actor, params.adventureId, body),
  );
  on('updateIllustration', ({ actor, params, body }) =>
    images.update(actor, params.illustrationId, body),
  );
  on('retryIllustration', ({ actor, params }) => images.retry(actor, params.illustrationId));
  on('deleteIllustration', ({ actor, params }) => images.remove(actor, params.illustrationId));

  on('listPortraits', ({ actor, params }) => portraits.list(actor, params.campaignId));
  on('paintPortrait', ({ actor, params, body }) => portraits.paint(actor, params.campaignId, body));
  on('uploadPortrait', ({ actor, params, body }) =>
    portraits.upload(actor, params.campaignId, body),
  );
  on('updatePortrait', ({ actor, params, body }) =>
    portraits.update(actor, params.portraitId, body),
  );
  on('deletePortrait', ({ actor, params }) => portraits.remove(actor, params.portraitId));

  // Del mismo origen: la Mesa la muestra con <img src> y la CSP no cambia.
  app.get(
    API_PREFIX + ILLUSTRATION_IMAGE_PATH,
    { schema: { hide: true, params: IllustrationParams } },
    async (request, reply) => {
      const actor = await endpointDeps.authenticate(request);
      if (!actor) throw unauthenticated();
      const { illustrationId } = IllustrationParams.parse(request.params);
      return send(reply, await images.image(actor, illustrationId));
    },
  );
  // La web le añade `?v=` con la fecha de la imagen: al repintarlo, cambia.
  app.get(
    API_PREFIX + PORTRAIT_IMAGE_PATH,
    { schema: { hide: true, params: PortraitParams } },
    async (request, reply) => {
      const actor = await endpointDeps.authenticate(request);
      if (!actor) throw unauthenticated();
      const { portraitId } = PortraitParams.parse(request.params);
      return send(reply, await portraits.image(actor, portraitId));
    },
  );
}
