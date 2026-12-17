/**
 * Bajar la imagen que Claude hizo con otro conector (D32): la dirección viene de fuera, así que aquí
 * se comprueba sobre todo lo que NO se puede pedir. No se sale a internet.
 */
import { describe, expect, it } from 'vitest';
import {
  fetchRemoteImage,
  isPublicAddress,
  publicLookup,
  REMOTE_MAX_BYTES,
  type RemoteGet,
} from '../src/modules/images/remote.ts';

const FILE = Uint8Array.from([1, 2, 3, 4]);

interface Step {
  status?: number;
  location?: string;
  chunks?: Uint8Array[];
}

/** Responde en orden y apunta a dónde se llamó. */
function internet(...steps: Step[]) {
  const asked: string[] = [];
  let closed = 0;
  const get: RemoteGet = (url) => {
    asked.push(url.href);
    const step = steps[asked.length - 1];
    if (!step) return Promise.reject(new Error('Petición de más'));
    return Promise.resolve({
      status: step.status ?? 200,
      location: step.location ?? null,
      // eslint-disable-next-line @typescript-eslint/require-await
      body: (async function* () {
        yield* step.chunks ?? [FILE];
      })(),
      close: () => {
        closed += 1;
      },
    });
  };
  return { get, asked, closed: () => closed };
}

describe('qué direcciones son de internet', () => {
  it.each([
    '8.8.8.8',
    '172.15.0.1',
    '172.32.0.1',
    '100.128.0.1',
    '2606:4700::6810:84e5',
    '2a00:1450:4003:80e::200e',
  ])('%s sí', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    ['la propia máquina', '127.0.0.1'],
    ['la propia máquina', '::1'],
    ['cualquiera', '0.0.0.0'],
    ['red privada', '10.1.2.3'],
    ['red privada', '172.16.0.1'],
    ['red privada', '172.31.255.255'],
    ['red privada', '192.168.1.1'],
    ['red del proveedor', '100.64.0.1'],
    ['metadatos de la nube', '169.254.169.254'],
    ['multidifusión', '224.0.0.1'],
    ['difusión', '255.255.255.255'],
    ['IPv6 privada', 'fd00::1'],
    ['IPv6 de enlace', 'fe80::1'],
    ['IPv4 dentro de IPv6', '::ffff:10.0.0.1'],
    ['IPv4 traducida', '64:ff9b::a00:1'],
    ['IPv4 en un túnel', '2002:a00:1::'],
    ['no es una dirección', 'example.com'],
  ])('%s, no: %s', (_, address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it('un nombre que apunta a la propia máquina no se resuelve', async () => {
    const result = await new Promise<Error | null>((resolve) => {
      publicLookup('localhost', { all: true }, (error) => {
        resolve(error);
      });
    });
    expect(result?.message).toBe('No es una dirección de internet');
  });
});

describe('bajar la imagen', () => {
  it('la devuelve entera, aunque llegue a trozos y tras una redirección', async () => {
    const { get, asked } = internet(
      { status: 302, location: '/final.png' },
      { chunks: [FILE, FILE] },
    );
    const image = await fetchRemoteImage('https://cdn.example/a?firma=1', get);
    expect([...image]).toEqual([...FILE, ...FILE]);
    expect(asked).toEqual(['https://cdn.example/a?firma=1', 'https://cdn.example/final.png']);
  });

  it.each([
    'http://cdn.example/a.png',
    'file:///etc/passwd',
    'data:image/png;base64,AAAA',
    'https://usuario:clave@cdn.example/a.png',
    'https://cdn.example:8443/a.png',
    'https://127.0.0.1/a.png',
    'https://2130706433/a.png',
    'https://0x7f.1/a.png',
    'https://[::1]/a.png',
    'https://[::ffff:169.254.169.254]/latest/meta-data',
    'no es una dirección',
  ])('ni lo intenta con %s', async (address) => {
    const { get, asked } = internet();
    await expect(fetchRemoteImage(address, get)).rejects.toThrow('enlace https público');
    expect(asked).toEqual([]);
  });

  it('una redirección hacia dentro tampoco vale', async () => {
    const { get, asked } = internet({ status: 301, location: 'https://169.254.169.254/' });
    await expect(fetchRemoteImage('https://cdn.example/a', get)).rejects.toThrow('https público');
    expect(asked).toHaveLength(1);
  });

  it('se cansa de redirecciones', async () => {
    const loop = Array.from({ length: 9 }, () => ({ status: 302, location: '/otra' }));
    const { get, asked } = internet(...loop);
    await expect(fetchRemoteImage('https://cdn.example/a', get)).rejects.toThrow('demasiadas');
    expect(asked).toHaveLength(4);
  });

  it('corta una imagen enorme sin bajarla entera', async () => {
    let sent = 0;
    const chunk = new Uint8Array(1024 * 1024);
    const { get, closed } = internet({
      chunks: {
        *[Symbol.iterator]() {
          for (; sent < 100; sent += 1) yield chunk;
        },
      } as unknown as Uint8Array[],
    });
    await expect(fetchRemoteImage('https://cdn.example/a', get)).rejects.toThrow('pasa de 6 MB');
    expect(sent * chunk.length).toBeLessThanOrEqual(REMOTE_MAX_BYTES + chunk.length);
    expect(closed()).toBe(1);
  });

  it('dice por qué no pudo', async () => {
    const expired = internet({ status: 403 });
    await expect(fetchRemoteImage('https://cdn.example/a', expired.get)).rejects.toThrow(
      'respondió 403',
    );
    await expect(fetchRemoteImage('https://cdn.example/a', internet().get)).rejects.toThrow(
      'No se pudo abrir',
    );
  });
});
