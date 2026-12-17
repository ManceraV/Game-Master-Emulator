/** Navegadores y servicio de avisos de mentira (D34): no se llama a ningún servicio de verdad. */
import { createDecipheriv, createECDH, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import type { PushNotice } from '@gme/contracts';
import type { PushFetch, PushRequest } from '../src/modules/push/send.ts';
import { generateVapidKey } from '../src/modules/push/vapid.ts';

export const VAPID_PRIVATE_KEY = generateVapidKey();

/** Un navegador suscrito: solo él puede abrir lo que se le manda. */
export function browser(origin = 'https://fcm.googleapis.com/fcm/send') {
  const ecdh = createECDH('prime256v1');
  const ours = ecdh.generateKeys();
  const auth = randomBytes(16);
  const endpoint = `${origin}/${randomUUID()}`;
  return {
    endpoint,
    subscription: {
      endpoint,
      keys: { p256dh: ours.toString('base64url'), auth: auth.toString('base64url') },
    },
    /** Lo que hace el navegador con un aviso `aes128gcm` (RFC 8291). */
    read(body: Uint8Array): string {
      const sealed = Buffer.from(body);
      const salt = sealed.subarray(0, 16);
      const theirs = sealed.subarray(21, 21 + (sealed[20] ?? 0));
      const rest = sealed.subarray(21 + theirs.length);
      const derive = (secret: Uint8Array, from: Uint8Array, info: Uint8Array, length: number) =>
        Buffer.from(hkdfSync('sha256', secret, from, info, length));
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), ours, theirs]);
      const secret = derive(ecdh.computeSecret(theirs), auth, info, 32);
      const key = derive(secret, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
      const nonce = derive(secret, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
      const decipher = createDecipheriv('aes-128-gcm', key, nonce);
      decipher.setAuthTag(rest.subarray(-16));
      const plain = Buffer.concat([decipher.update(rest.subarray(0, -16)), decipher.final()]);
      if (plain.at(-1) !== 2) throw new Error('Falta la marca del último trozo');
      return plain.subarray(0, -1).toString('utf8');
    },
  };
}
export type Browser = ReturnType<typeof browser>;

/** El servicio de avisos: apunta lo que le llega y contesta lo que se le diga. */
export function pushService() {
  const requests: { url: string; request: PushRequest }[] = [];
  let answer: (url: string) => Promise<{ status: number }> | { status: number } = () => ({
    status: 201,
  });
  const fetch: PushFetch = async (url, request) => {
    requests.push({ url, request });
    return answer(url);
  };
  const to = (device: Browser) => requests.filter((r) => r.url === device.endpoint);
  return {
    fetch,
    requests,
    to,
    /** Los avisos que ese navegador abrió, en orden. */
    inbox: (device: Browser) =>
      to(device).map((r) => JSON.parse(device.read(r.request.body)) as PushNotice),
    answer(next: typeof answer) {
      answer = next;
    },
    clear() {
      requests.length = 0;
      answer = () => ({ status: 201 });
    },
  };
}
