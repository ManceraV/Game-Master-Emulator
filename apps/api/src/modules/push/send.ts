/**
 * Entrega de un aviso a un aparato. La dirección la manda el navegador, así que cualquiera con
 * sesión podría poner la que quisiera: solo se escribe a los servicios de avisos conocidos, por
 * HTTPS, sin seguir redirecciones y con plazo.
 */
import { encryptPush, type PushKeys } from './encrypt.ts';
import type { Vapid } from './vapid.ts';

/** Chrome (y casi todos los de Android), Firefox, Safari y Edge. Un punto delante: subdominios. */
const SERVICES = [
  'fcm.googleapis.com',
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
] as const;

const DEADLINE_MS = 10_000;

/** La dirección ya normalizada, o `null` si no es de un servicio de avisos conocido. */
export function pushEndpoint(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const known = SERVICES.some((s) =>
    s.startsWith('.') ? url.hostname.endsWith(s) : url.hostname === s,
  );
  const plain = url.port === '' && url.username === '' && url.password === '' && url.hash === '';
  return url.protocol === 'https:' && known && plain ? url.href : null;
}

export interface PushRequest {
  method: 'POST';
  headers: Record<string, string>;
  body: Uint8Array<ArrayBuffer>;
  redirect: 'manual';
  signal: AbortSignal;
}
/** `fetch`, o el servicio de mentira de las pruebas. */
export type PushFetch = (url: string, request: PushRequest) => Promise<{ status: number }>;

export interface Parcel {
  text: string;
  /** Un aviso sin entregar con el mismo tema se sustituye (32 caracteres como mucho). */
  topic: string;
  /** Con `high`, el celular lo muestra aunque esté en reposo. */
  urgency: 'normal' | 'high';
}

/** Si el celular está apagado más de un día, el aviso ya no interesa. */
const TTL_S = 24 * 60 * 60;

const viaFetch: PushFetch = async (url, request) => {
  const response = await fetch(url, request);
  await response.body?.cancel();
  return response;
};

export type Delivery = 'sent' | 'gone' | 'failed';

export interface PushSender {
  readonly publicKey: string;
  /** Nunca lanza: lo que salga mal se anota en el registro del servidor. */
  send(device: { endpoint: string } & PushKeys, parcel: Parcel): Promise<Delivery>;
}

export function createSender(deps: {
  vapid: Vapid;
  log: { warn(details: Record<string, unknown>, message: string): void };
  fetch?: PushFetch;
}): PushSender {
  const { vapid, log, fetch: post = viaFetch } = deps;
  return {
    publicKey: vapid.publicKey,
    async send({ endpoint, ...keys }, parcel) {
      // Se vuelve a mirar: en la base podría haber quedado una dirección que ya no se acepta.
      const address = pushEndpoint(endpoint);
      if (address === null) return 'gone';
      const { origin, hostname } = new URL(address);
      try {
        const { status } = await post(address, {
          method: 'POST',
          headers: {
            authorization: vapid.authorization(origin),
            'content-encoding': 'aes128gcm',
            'content-type': 'application/octet-stream',
            ttl: String(TTL_S),
            topic: parcel.topic,
            urgency: parcel.urgency,
          },
          body: new Uint8Array(encryptPush(parcel.text, keys)),
          redirect: 'manual',
          signal: AbortSignal.timeout(DEADLINE_MS),
        });
        if (status >= 200 && status < 300) return 'sent';
        if (status === 404 || status === 410) return 'gone';
        // Sin la dirección: quien la tenga podría hacerse pasar por el aparato.
        log.warn({ service: hostname, status }, 'El servicio de avisos no aceptó un aviso.');
      } catch (error) {
        const reason = error instanceof Error ? error.name : 'desconocido';
        log.warn({ service: hostname, reason }, 'No se pudo entregar un aviso.');
      }
      return 'failed';
    },
  };
}
