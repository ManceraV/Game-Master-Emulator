/**
 * Baja la imagen que Claude hizo con otro conector (D32, docs/10 §3). La dirección la escribe Claude,
 * así que no se confía en ella: solo `https` hacia internet, nunca hacia la red del servidor, con
 * plazo y tope de tamaño. Si es de verdad una imagen se comprueba después, por sus bytes.
 */
import { lookup } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP, isIPv4, type LookupFunction } from 'node:net';
import { badRequest } from '../../http/errors.ts';

/** Una imagen de 1 megapíxel ocupa 1–3 MB en PNG. Se guarda tal cual, así que el tope es corto. */
export const REMOTE_MAX_BYTES = 6 * 1024 * 1024;
const DEADLINE_MS = 25_000;
const MAX_REDIRECTS = 3;

/** Lo que no es internet: redes privadas, la propia máquina, metadatos de la nube y reservadas. */
const PRIVATE_V4 = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  PRIVATE_V4.addSubnet(net, prefix, 'ipv4');
}
/** En IPv6, al revés: solo vale lo que es internet, menos los túneles que esconden una IPv4. */
const GLOBAL_V6 = new BlockList();
GLOBAL_V6.addSubnet('2000::', 3, 'ipv6');
const TUNNEL_V6 = new BlockList();
TUNNEL_V6.addSubnet('2001::', 23, 'ipv6');
TUNNEL_V6.addSubnet('2001:db8::', 32, 'ipv6');
TUNNEL_V6.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string): boolean {
  if (isIPv4(address)) return !PRIVATE_V4.check(address, 'ipv4');
  return (
    isIP(address) === 6 && GLOBAL_V6.check(address, 'ipv6') && !TUNNEL_V6.check(address, 'ipv6')
  );
}

/**
 * Resuelve el nombre y comprueba a dónde apunta. Se usa en la propia conexión: así la dirección
 * comprobada es a la que se conecta, aunque el DNS cambie entre medias.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    const [first] = addresses;
    if (error || !first) {
      callback(error ?? new Error('Sin dirección'), '', 0);
    } else if (!addresses.every((a) => isPublicAddress(a.address))) {
      callback(new Error('No es una dirección de internet'), '', 0);
    } else if (options.all) {
      callback(null, addresses);
    } else {
      callback(null, first.address, first.family);
    }
  });
};

export interface RemoteReply {
  status: number;
  location: string | null;
  body: AsyncIterable<Uint8Array>;
  /** Corta la descarga: ya no interesa lo que falta. */
  close: () => void;
}
export type RemoteGet = (url: URL, signal: AbortSignal) => Promise<RemoteReply>;

const get: RemoteGet = (url, signal) =>
  new Promise((resolve, reject) => {
    const headers = { accept: 'image/webp, image/jpeg, image/png', 'user-agent': 'image-fetch/1' };
    request(url, { lookup: publicLookup, signal, headers }, (response) => {
      resolve({
        status: response.statusCode ?? 0,
        location: response.headers.location ?? null,
        body: response,
        close: () => response.destroy(),
      });
    })
      .on('error', reject)
      .end();
  });

/** La dirección, si se puede pedir. Una IP escrita a mano no pasa por el DNS: se mira aquí. */
function checked(address: string, base?: URL): URL {
  const url = URL.canParse(address, base) ? new URL(address, base) : null;
  const host = url?.hostname.replace(/^\[|\]$/g, '') ?? '';
  const valid =
    url?.protocol === 'https:' &&
    url.port === '' &&
    !url.username &&
    !url.password &&
    (isIP(host) === 0 || isPublicAddress(host));
  if (!valid) {
    throw badRequest('Esa dirección no vale: tiene que ser un enlace https público a la imagen.');
  }
  return url;
}

export async function fetchRemoteImage(address: string, load = get): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(DEADLINE_MS);
  let url = checked(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let reply: RemoteReply;
    try {
      reply = await load(url, signal);
    } catch {
      throw badRequest('No se pudo abrir esa dirección. Comprueba que el enlace sea público.');
    }
    if (reply.location && reply.status >= 300 && reply.status < 400) {
      reply.close();
      url = checked(reply.location, url);
      continue;
    }
    if (reply.status !== 200) {
      reply.close();
      throw badRequest(
        `Esa dirección respondió ${String(reply.status)}. Si el enlace caducó, pide otro.`,
      );
    }
    return collect(reply);
  }
  throw badRequest('Esa dirección redirige demasiadas veces.');
}

async function collect({ body, close }: RemoteReply): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const chunk of body) {
      size += chunk.byteLength;
      if (size > REMOTE_MAX_BYTES) break;
      chunks.push(chunk);
    }
  } catch {
    throw badRequest('La descarga de la imagen se cortó. Prueba otra vez.');
  }
  if (size > REMOTE_MAX_BYTES) {
    close();
    throw badRequest(
      `La imagen pasa de ${String(REMOTE_MAX_BYTES / 1024 / 1024)} MB. Pídela más pequeña: a 1K, en JPEG o en WebP.`,
    );
  }
  return new Uint8Array(Buffer.concat(chunks));
}
