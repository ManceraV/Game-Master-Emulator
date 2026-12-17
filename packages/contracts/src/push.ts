/**
 * Avisos en el celular (D34, docs/12): qué aparato los recibe y cuáles quiere cada persona. Van por
 * Web Push: el navegador da una dirección en su servicio de avisos y el servidor le escribe ahí.
 */
import { z } from 'zod';
import type { EndpointDef } from './api.ts';
import { Id } from './schemas.ts';

/** El GM narró, alguien jugó en la web, una ilustración quedó lista. */
export const NOTICE_KINDS = ['narration', 'play', 'illustration'] as const;
export const NoticeKind = z.enum(NOTICE_KINDS);
export type NoticeKind = z.infer<typeof NoticeKind>;

/** Qué avisos quiere la persona, en todos sus aparatos. */
export const NoticeSettings = z.record(NoticeKind, z.boolean());
export type NoticeSettings = z.infer<typeof NoticeSettings>;

export const PushStatus = z.object({
  /** Clave pública del servidor, para suscribirse; `null` si los avisos no están configurados. */
  publicKey: z.string().nullable(),
  /** ¿Esta sesión tiene los avisos activados? */
  thisDevice: z.boolean(),
  /** En cuántos aparatos los tiene la persona. */
  devices: z.int().nonnegative(),
  notices: NoticeSettings,
});
export type PushStatus = z.infer<typeof PushStatus>;

const Base64Url = z.string().regex(/^[A-Za-z0-9_-]+$/);

/** Lo que da `PushSubscription.toJSON()`. El servidor solo acepta los servicios que conoce. */
export const PushDeviceRequest = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2000),
  keys: z.object({ p256dh: Base64Url.length(87), auth: Base64Url.length(22) }),
});
export type PushDeviceRequest = z.infer<typeof PushDeviceRequest>;

export const UpdateNoticesRequest = z.partialRecord(NoticeKind, z.boolean());

export const PushTestResponse = z.object({
  /** `gone`: el aparato ya no está suscrito y hay que activarlo otra vez. */
  result: z.enum(['sent', 'gone', 'failed']),
});

/** Lo que recibe el service worker (`apps/web/public/sw.js`), ya en el idioma de la persona. */
export interface PushNotice {
  title: string;
  body: string;
  /** Los avisos con la misma etiqueta se sustituyen: hay uno por aventura. */
  tag: string;
  /** Página que se abre al tocarlo. */
  url: string;
  lang: 'es' | 'en';
}

const def = <const E extends EndpointDef>(e: E): E => e;

export const pushEndpoints = {
  getPush: def({ method: 'GET', path: '/push', response: PushStatus }),
  savePushDevice: def({
    method: 'POST',
    path: '/push/device',
    body: PushDeviceRequest,
    response: PushStatus,
    rateLimitPerMinute: 30,
  }),
  removePushDevice: def({ method: 'DELETE', path: '/push/device', response: PushStatus }),
  updateNotices: def({
    method: 'PATCH',
    path: '/push/notices',
    body: UpdateNoticesRequest,
    response: PushStatus,
  }),
  testPush: def({
    method: 'POST',
    path: '/push/test',
    response: PushTestResponse,
    rateLimitPerMinute: 10,
  }),
  /** ¿Esta pantalla está a la vista? Quien ya mira la campaña no recibe avisos de ella. */
  setLiveView: def({
    method: 'POST',
    path: '/campaigns/:campaignId/live/view',
    params: z.object({ campaignId: Id }),
    body: z.object({
      /** El `id` del saludo del canal en vivo. */
      channel: Id,
      visible: z.boolean(),
    }),
    response: z.object({ ok: z.literal(true) }),
  }),
} as const;
