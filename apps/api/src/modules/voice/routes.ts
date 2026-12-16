/** Rutas de la voz del GM (D15): narrar, el estado de la voz del servidor y el audio de cada narración. */
import { API_PREFIX, Id, NARRATION_AUDIO_PATH } from '@gme/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { unauthenticated } from '../../http/errors.ts';
import type { PlayDeps } from '../play/service.ts';
import { getCampaignVoices, updateCampaignVoices } from './cast.ts';
import { narrate, type VoiceService } from './service.ts';

const AudioParams = z.object({ adventureId: Id, eventId: Id });

export function registerVoiceRoutes(
  app: FastifyInstance,
  deps: { play: PlayDeps; voice: VoiceService },
  endpointDeps: EndpointDeps,
): void {
  const on = endpointRegistrar(app, endpointDeps);
  const { db } = deps.play;
  on(
    'narrate',
    async ({ actor, params, body }) =>
      (await narrate(deps.play, deps.voice, actor, params.adventureId, body)).result,
  );
  on('getVoice', () => deps.voice.status());
  on('getCampaignVoices', ({ actor, params }) =>
    getCampaignVoices(db, deps.voice.server, actor, params.campaignId),
  );
  on('updateCampaignVoices', ({ actor, params, body }) =>
    updateCampaignVoices(db, deps.voice.server, actor, params.campaignId, body),
  );

  // MP3 del mismo origen: la Mesa lo reproduce con <audio src> y la CSP no cambia (D15).
  app.get(
    API_PREFIX + NARRATION_AUDIO_PATH,
    { schema: { hide: true, params: AudioParams } },
    async (request, reply) => {
      const actor = await endpointDeps.authenticate(request);
      if (!actor) throw unauthenticated();
      const { adventureId, eventId } = AudioParams.parse(request.params);
      const { audio, mime } = await deps.voice.audio(actor, adventureId, eventId);
      return reply
        .header('content-type', mime)
        .header('cache-control', 'private, max-age=604800, immutable')
        .send(Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength));
    },
  );
}
