/**
 * Verifica sin conexión un registro exportado (docs/01 §1.8.2):
 *   node tools/verify-log.ts aventura.log.json
 * Comprueba la cadena de hashes, el orden y la firma Ed25519 de cada evento con la clave pública
 * incluida. Para fiarte de esa clave, compárala con la que publica el servidor en
 * /api/v1/oracle/public-key.
 */
import { readFileSync } from 'node:fs';
import { AdventureLog, ledgerBodyOf, verifyChain } from '../packages/contracts/src/index.ts';

const file = process.argv[2];
if (!file) {
  console.error('Uso: node tools/verify-log.ts <log.json>');
  process.exit(2);
}

const log = AdventureLog.parse(JSON.parse(readFileSync(file, 'utf8')));
const result = await verifyChain(
  log.events.map((e) => ({
    body: ledgerBodyOf(e),
    prevHash: e.prevHash,
    hash: e.hash,
    signature: e.signature,
  })),
  log.publicKey.spki,
);

console.log(`Aventura ${log.adventureId} · clave ${log.publicKey.kid} · ${result.checked} eventos`);
if (result.valid) {
  console.log('✔ Registro íntegro: ninguna tirada se alteró, borró ni insertó.');
} else {
  for (const p of result.problems) console.log(`✘ seq ${p.seq}: ${p.problem}`);
  process.exit(1);
}
