/** La entrega de un aviso (D34): cifrado, identidad del servidor y a qué direcciones se escribe. */
import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { encryptPush, PAYLOAD_MAX } from '../src/modules/push/encrypt.ts';
import { createSender, pushEndpoint } from '../src/modules/push/send.ts';
import { excerpt } from '../src/modules/push/text.ts';
import { createVapid, generateVapidKey, parseVapidKey } from '../src/modules/push/vapid.ts';
import { browser, pushService } from './push-fixtures.ts';

const bytes = (text: string) => Buffer.from(text, 'base64url');

describe('Cifrado', () => {
  it('da lo mismo que el ejemplo del RFC 8291', () => {
    const sealed = encryptPush(
      'When I grow up, I want to be a watermelon',
      {
        p256dh:
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      {
        privateKey: bytes('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'),
        salt: bytes('DGv6ra1nlYgDCS1FRnbzlw'),
      },
    );
    expect(sealed.toString('base64url')).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('solo el navegador suscrito lo abre, y nunca pasa de 4096 bytes', () => {
    const device = browser();
    const { keys } = device.subscription;
    const sealed = encryptPush('La niebla cubre el puente — ¡cuidado!', keys);
    expect(device.read(sealed)).toBe('La niebla cubre el puente — ¡cuidado!');
    expect(() => browser().read(sealed)).toThrow();
    expect(encryptPush('a'.repeat(PAYLOAD_MAX), keys)).toHaveLength(4096);
    expect(() => encryptPush('a'.repeat(PAYLOAD_MAX + 1), keys)).toThrow(RangeError);
  });

  it('unas claves que no son de un navegador no valen', () => {
    const off = Buffer.alloc(65, 1);
    off[0] = 4;
    const keys = { p256dh: off.toString('base64url'), auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
    expect(() => encryptPush('', keys)).toThrow();
  });
});

describe('Identidad del servidor', () => {
  it('lee la clave en base64, con los signos de las URL o sin ellos', () => {
    const key = Buffer.alloc(32, 0xfb);
    expect(parseVapidKey(key.toString('base64'))).toEqual(key);
    expect(parseVapidKey(key.toString('base64url'))).toEqual(key);
    expect(parseVapidKey(generateVapidKey())).toHaveLength(32);
  });

  it('una clave rara no vale', () => {
    const odd = [
      '',
      'corta',
      'no es una clave',
      Buffer.alloc(33, 7).toString('base64url'),
      // El cero y lo que pasa del orden de la curva no son claves.
      Buffer.alloc(32, 0).toString('base64url'),
      Buffer.alloc(32, 0xff).toString('base64url'),
    ];
    for (const text of odd) expect(parseVapidKey(text), text).toBeNull();
  });

  it('firma para cada servicio y renueva la firma antes de que caduque', () => {
    let at = Date.parse('2026-12-17T10:00:00Z');
    const vapid = createVapid(
      { privateKey: bytes(generateVapidKey()), subject: 'https://gme.example' },
      () => new Date(at),
    );
    const header = vapid.authorization('https://fcm.googleapis.com');
    const [, head, claims, signature, key] =
      /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header) ?? [];
    expect(key).toBe(vapid.publicKey);
    const point = bytes(vapid.publicKey);
    expect(point).toHaveLength(65);
    const publicKey = createPublicKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: point.subarray(1, 33).toString('base64url'),
        y: point.subarray(33).toString('base64url'),
      },
    });
    expect(
      verify(
        'sha256',
        Buffer.from(`${head ?? ''}.${claims ?? ''}`),
        { key: publicKey, dsaEncoding: 'ieee-p1363' },
        bytes(signature ?? ''),
      ),
    ).toBe(true);
    expect(JSON.parse(bytes(head ?? '').toString())).toEqual({ typ: 'JWT', alg: 'ES256' });
    const body = JSON.parse(bytes(claims ?? '').toString()) as { exp: number };
    expect(body).toMatchObject({
      aud: 'https://fcm.googleapis.com',
      sub: 'https://gme.example',
    });
    // Los servicios rechazan firmas que valgan más de un día.
    expect(body.exp - at / 1000).toBeLessThanOrEqual(24 * 60 * 60);

    at += 60 * 60 * 1000;
    expect(vapid.authorization('https://fcm.googleapis.com')).toBe(header);
    expect(vapid.authorization('https://web.push.apple.com')).not.toBe(header);
    at += 6 * 60 * 60 * 1000;
    expect(vapid.authorization('https://fcm.googleapis.com')).not.toBe(header);
  });
});

describe('Direcciones', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:123',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QGuQyavXutnMH',
    'https://wns2-par02p.notify.windows.com/w/?token=BQYAAAD%2f',
  ])('acepta las de los servicios conocidos: %s', (address) => {
    expect(pushEndpoint(address)).toBe(address);
  });

  it.each([
    ['sin cifrar', 'http://fcm.googleapis.com/fcm/send/abc'],
    ['otro sitio', 'https://example.com/fcm/send/abc'],
    ['la red de dentro', 'https://localhost/x'],
    ['una IP', 'https://169.254.169.254/latest/meta-data'],
    ['un nombre que termina parecido', 'https://evilnotify.windows.com/x'],
    ['un nombre que empieza igual', 'https://fcm.googleapis.com.example.com/x'],
    ['un subdominio de Google que no es ese', 'https://x.fcm.googleapis.com/x'],
    ['el dominio a secas', 'https://push.apple.com/x'],
    ['otro puerto', 'https://fcm.googleapis.com:8443/x'],
    ['con usuario', 'https://fcm.googleapis.com@example.com/x'],
    ['con usuario en un servicio conocido', 'https://yo:clave@fcm.googleapis.com/x'],
    ['otro protocolo', 'file:///etc/passwd'],
    ['nada', 'no es una dirección'],
  ])('rechaza %s', (_what, address) => {
    expect(pushEndpoint(address)).toBeNull();
  });
});

describe('Entrega', () => {
  const parcel = { text: '{}', topic: 'tema', urgency: 'normal' } as const;
  const setUp = () => {
    const service = pushService();
    const warnings: unknown[] = [];
    const sender = createSender({
      vapid: createVapid(
        { privateKey: bytes(generateVapidKey()), subject: 'mailto:dev@localhost' },
        () => new Date(),
      ),
      log: { warn: (details) => warnings.push(details) },
      fetch: service.fetch,
    });
    return { service, sender, warnings };
  };

  it('va con plazo y sin seguir redirecciones', async () => {
    const { service, sender } = setUp();
    const device = browser();
    expect(
      await sender.send({ endpoint: device.endpoint, ...device.subscription.keys }, parcel),
    ).toBe('sent');
    const [sent] = service.to(device);
    expect(sent?.request.redirect).toBe('manual');
    expect(sent?.request.signal).toBeInstanceOf(AbortSignal);
    expect(sent?.request.headers).toMatchObject({
      'content-encoding': 'aes128gcm',
      topic: 'tema',
      ttl: '86400',
      urgency: 'normal',
    });
  });

  it('dice qué pasó sin lanzar ni apuntar la dirección', async () => {
    const { service, sender, warnings } = setUp();
    const device = browser();
    const target = { endpoint: device.endpoint, ...device.subscription.keys };
    for (const [status, outcome] of [
      [201, 'sent'],
      [404, 'gone'],
      [410, 'gone'],
      [302, 'failed'],
      [403, 'failed'],
      [429, 'failed'],
      [503, 'failed'],
    ] as const) {
      service.answer(() => ({ status }));
      expect(await sender.send(target, parcel), String(status)).toBe(outcome);
    }
    service.answer(() => Promise.reject(new TypeError(`fetch failed ${device.endpoint}`)));
    expect(await sender.send(target, parcel)).toBe('failed');
    expect(warnings).toHaveLength(5);
    expect(JSON.stringify(warnings)).not.toContain(device.endpoint);
  });

  it('una dirección guardada que ya no se acepta ni se intenta', async () => {
    const { service, sender } = setUp();
    const { keys } = browser().subscription;
    expect(await sender.send({ endpoint: 'https://example.com/x', ...keys }, parcel)).toBe('gone');
    expect(service.requests).toEqual([]);
  });
});

describe('El principio de lo narrado', () => {
  it('cabe en una línea y no parte palabras', () => {
    expect(excerpt('  La puerta\n\ncruje.  ')).toBe('La puerta cruje.');
    const long = excerpt('Los lobos aúllan en la noche, y '.repeat(20));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long).toMatch(/(noche|lobos|aúllan|la|en|y|Los)…$/);
  });

  it('un texto sin espacios se corta sin romper un emoji', () => {
    const cut = excerpt('🎲'.repeat(30), 20);
    expect(cut).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(cut.length).toBeLessThanOrEqual(20);
  });
});
