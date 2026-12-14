/**
 * Genera la clave Ed25519 del registro del oráculo para producción.
 *   node src/tools/generate-signing-key.ts ../../secrets/oracle_signing_key.pem
 * Guárdala como Docker secret; si se pierde, los registros ya exportados siguen verificándose con
 * la clave pública antigua, pero el servidor no podrá firmar con ella.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createSigner, generateSigningKeyPem } from '../modules/play/signer.ts';

const target = resolve(process.argv[2] ?? '../../secrets/oracle_signing_key.pem');
if (existsSync(target)) {
  console.error(`Ya existe ${target}; no se sobrescribe.`);
  process.exit(1);
}
const pem = generateSigningKeyPem();
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, pem, { mode: 0o600 });
console.log(`Clave escrita en ${target} (kid ${createSigner(pem).kid}).`);
