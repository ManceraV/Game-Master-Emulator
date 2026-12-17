/**
 * Cifrado de un aviso (RFC 8291, `aes128gcm`): solo lo abre el navegador suscrito. El servicio de
 * avisos lo entrega sin poder leer qué se narró. Se comprueba con el ejemplo del propio RFC.
 */
import { createCipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';

/** El cuerpo entero no puede pasar de 4096 bytes: cabecera, marca de fin y sello incluidos. */
export const PAYLOAD_MAX = 4096 - 86 - 17;

export interface PushKeys {
  /** Clave pública del navegador: un punto de la curva, 65 bytes en base64url. */
  p256dh: string;
  /** Secreto compartido: 16 bytes en base64url. */
  auth: string;
}

const derive = (secret: Uint8Array, salt: Uint8Array, info: Uint8Array | string, length: number) =>
  Buffer.from(hkdfSync('sha256', secret, salt, info, length));

/** Lanza si las claves no son de un navegador (p. ej. un punto fuera de la curva). */
export function encryptPush(
  text: string,
  keys: PushKeys,
  /** Solo para comprobar el ejemplo del RFC: cada aviso lleva su clave y su sal nuevas. */
  fixed?: { privateKey: Buffer; salt: Buffer },
): Buffer {
  const plain = Buffer.from(text, 'utf8');
  if (plain.length > PAYLOAD_MAX) throw new RangeError('El aviso es demasiado largo.');
  const theirs = Buffer.from(keys.p256dh, 'base64url');
  const ecdh = createECDH('prime256v1');
  if (fixed) ecdh.setPrivateKey(fixed.privateKey);
  else ecdh.generateKeys();
  const ours = ecdh.getPublicKey();
  const salt = fixed?.salt ?? randomBytes(16);

  const info = Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]);
  const shared = ecdh.computeSecret(theirs);
  const secret = derive(shared, Buffer.from(keys.auth, 'base64url'), info, 32);
  const key = derive(secret, salt, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = derive(secret, salt, 'Content-Encoding: nonce\0', 12);

  const header = Buffer.alloc(21);
  salt.copy(header);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(ours.length, 20);
  const cipher = createCipheriv('aes-128-gcm', key, nonce);
  // El 2 marca que es el último trozo (y el único).
  const sealed = [cipher.update(plain), cipher.update(Buffer.of(2)), cipher.final()];
  return Buffer.concat([header, ours, ...sealed, cipher.getAuthTag()]);
}
