/** Rutas de los avisos (D34): el aparato de esta sesión, los interruptores y la prueba. */
import type { Database } from '@gme/db';
import type { FastifyInstance } from 'fastify';
import { type EndpointDeps, endpointRegistrar } from '../../http/endpoint.ts';
import { campaignFor } from '../campaigns/access.ts';
import type { PushService } from './service.ts';

export function registerPushRoutes(
  app: FastifyInstance,
  deps: { db: Database; push: PushService },
  endpointDeps: EndpointDeps,
): void {
  const { db, push } = deps;
  const on = endpointRegistrar(app, endpointDeps);
  on('getPush', ({ actor }) => push.status(actor));
  on('savePushDevice', ({ actor, body }) => push.saveDevice(actor, body));
  on('removePushDevice', ({ actor }) => push.removeDevice(actor));
  on('updateNotices', ({ actor, body }) => push.updateNotices(actor, body));
  on('testPush', ({ actor }) => push.test(actor));
  on('setLiveView', async ({ actor, params, body }) => {
    await campaignFor(db, actor, params.campaignId);
    endpointDeps.live.setVisible(body.channel, actor.userId, body.visible);
    return { ok: true as const };
  });
  app.addHook('onClose', (_app, done) => {
    push.close();
    done();
  });
}
