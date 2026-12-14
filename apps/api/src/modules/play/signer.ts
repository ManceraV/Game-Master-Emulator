import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { signaturePayload } from '@gme/contracts';

/** Firma Ed25519 del registro del oráculo (docs/01 §1.8.2). */
export interface OracleSigner {
  kid: string;
  /** Clave pública SPKI DER en base64. */
  spki: string;
  sign(hash: string): string;
}

export function createSigner(privateKeyPem: string): OracleSigner {
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('La clave de firma debe ser Ed25519.');
  const spkiDer = createPublicKey(key).export({ format: 'der', type: 'spki' });
  return {
    kid: createHash('sha256').update(spkiDer).digest('hex').slice(0, 16),
    spki: spkiDer.toString('base64'),
    sign: (hash) => sign(null, signaturePayload(hash), key).toString('base64'),
  };
}

export function generateSigningKeyPem(): string {
  const { privateKey } = generateKeyPairSync('ed25519');
  return privateKey.export({ format: 'pem', type: 'pkcs8' });
}

/** Solo en desarrollo: crea y reutiliza una clave local para que el registro siga verificable. */
export function loadOrCreateDevKey(path: string): string {
  if (existsSync(path)) return readFileSync(path, 'utf8');
  const pem = generateSigningKeyPem();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, pem, { mode: 0o600 });
  return pem;
}
