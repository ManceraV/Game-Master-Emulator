/**
 * La identidad del servidor ante los servicios de avisos (VAPID, RFC 8292): una clave P-256. La
 * privada son 32 bytes aleatorios y la pública sale de ella, así que basta guardar un secreto. Los
 * navegadores se suscriben con la pública; si cambia, hay que volver a activar los avisos.
 */
import { createECDH, createPrivateKey, randomBytes, sign } from 'node:crypto';

const CURVE = 'prime256v1';
/** Apple pide no renovar la firma más de una vez por hora y que no valga más de un día. */
const TOKEN_LIFE_S = 12 * 60 * 60;
const TOKEN_REUSE_MS = 6 * 60 * 60 * 1000;

const b64url = (data: string | Uint8Array) => Buffer.from(data).toString('base64url');

/** 32 bytes en base64, con o sin los signos de las URL. Es lo que genera Render por su cuenta. */
export function parseVapidKey(text: string): Buffer | null {
  if (!/^[A-Za-z0-9+/_-]{43}=?$/.test(text)) return null;
  const key = Buffer.from(text, 'base64');
  try {
    // Un puñado de números no valen como clave (el cero, los que se salen de la curva).
    createECDH(CURVE).setPrivateKey(key);
    return key;
  } catch {
    return null;
  }
}

export const generateVapidKey = (): string => {
  for (;;) {
    const key = randomBytes(32).toString('base64url');
    if (parseVapidKey(key)) return key;
  }
};

export interface Vapid {
  /** La que usan los navegadores para suscribirse (65 bytes en base64url). */
  publicKey: string;
  /** Cabecera `Authorization` para un servicio de avisos (su origen). */
  authorization(audience: string): string;
}

export function createVapid(
  config: { privateKey: Buffer; subject: string },
  now: () => Date,
): Vapid {
  const ecdh = createECDH(CURVE);
  ecdh.setPrivateKey(config.privateKey);
  const point = ecdh.getPublicKey();
  const publicKey = b64url(point);
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: b64url(config.privateKey),
      x: b64url(point.subarray(1, 33)),
      y: b64url(point.subarray(33)),
    },
  });
  const tokens = new Map<string, { header: string; madeAt: number }>();

  return {
    publicKey,
    authorization(audience) {
      const at = now().getTime();
      const known = tokens.get(audience);
      if (known && at - known.madeAt < TOKEN_REUSE_MS) return known.header;
      const body = [
        { typ: 'JWT', alg: 'ES256' },
        { aud: audience, exp: Math.floor(at / 1000) + TOKEN_LIFE_S, sub: config.subject },
      ]
        .map((part) => b64url(JSON.stringify(part)))
        .join('.');
      const signature = sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' });
      const header = `vapid t=${body}.${b64url(signature)}, k=${publicKey}`;
      tokens.set(audience, { header, madeAt: at });
      return header;
    },
  };
}
