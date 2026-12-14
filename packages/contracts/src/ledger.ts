/**
 * Registro verificable del oráculo (docs/01-arquitectura.md §1.8.2).
 *
 * hash      = SHA-256( prevHash ‖ "\n" ‖ JSON canónico del cuerpo )   (hex)
 * signature = Ed25519( "gme-oracle-event/v1:" ‖ hash )                 (base64)
 *
 * El primer evento de una aventura usa `GENESIS_HASH` como `prevHash`. Solo usa Web Crypto, así
 * que el mismo código verifica en el servidor, en la web y en `tools/verify-log.ts`.
 */

export const LEDGER_FORMAT = 'gme-oracle-event/v1';
export const GENESIS_HASH = '0'.repeat(64);

/** Lo que entra en el hash. El orden de las claves no importa: se canonicaliza. */
export interface LedgerBody {
  id: string;
  adventureId: string;
  sceneId: string | null;
  seq: number;
  kind: string;
  actorType: string;
  actorId: string;
  rollSource: string;
  engineVersion: string;
  contentVersions: Record<string, string>;
  input: unknown;
  value: unknown;
  rolls: unknown;
  trace: unknown;
  createdAt: string;
}

export interface LedgerRecord {
  body: LedgerBody;
  prevHash: string | null;
  hash: string;
  signature: string;
}

// Web Crypto mínimo: el repo compila sin tipos DOM ni de Node (`types: []`).
interface CryptoKeyLike {
  readonly type: string;
}
interface SubtleLike {
  digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
  importKey(
    format: 'spki',
    keyData: Uint8Array,
    algorithm: { name: 'Ed25519' },
    extractable: boolean,
    usages: readonly 'verify'[],
  ): Promise<CryptoKeyLike>;
  verify(
    algorithm: { name: 'Ed25519' },
    key: CryptoKeyLike,
    signature: Uint8Array,
    data: Uint8Array,
  ): Promise<boolean>;
}
interface TextEncoderLike {
  encode(input: string): Uint8Array;
}

const runtime = globalThis as unknown as {
  crypto?: { subtle?: SubtleLike };
  TextEncoder?: new () => TextEncoderLike;
  atob?: (data: string) => string;
};

function subtle(): SubtleLike {
  const s = runtime.crypto?.subtle;
  if (!s) throw new Error('Web Crypto (crypto.subtle) no está disponible.');
  return s;
}

function utf8(text: string): Uint8Array {
  if (!runtime.TextEncoder) throw new Error('TextEncoder no está disponible.');
  return new runtime.TextEncoder().encode(text);
}

function fromBase64(data: string): Uint8Array {
  if (!runtime.atob) throw new Error('atob no está disponible.');
  const binary = runtime.atob(data);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * JSON con claves ordenadas y sin espacios. Igual que `JSON.stringify` en lo demás: se omiten las
 * claves `undefined` y los `undefined` de un array pasan a `null`. Rechaza números no finitos.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('El registro no admite números no finitos.');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v: unknown) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  throw new Error(`Tipo no serializable en el registro: ${typeof value}.`);
}

export async function computeEventHash(prevHash: string | null, body: LedgerBody): Promise<string> {
  const payload = `${prevHash ?? GENESIS_HASH}\n${canonicalJson(body)}`;
  return toHex(await subtle().digest('SHA-256', utf8(payload)));
}

/** Bytes que firma el servidor (con separación de dominio). */
export const signaturePayload = (hash: string): Uint8Array => utf8(`${LEDGER_FORMAT}:${hash}`);

export type ChainProblem =
  | { seq: number; problem: 'brokenLink'; expectedPrevHash: string | null }
  | { seq: number; problem: 'hashMismatch'; expected: string }
  | { seq: number; problem: 'badSignature' }
  | { seq: number; problem: 'seqGap'; expectedSeq: number };

export interface ChainVerification {
  valid: boolean;
  checked: number;
  problems: ChainProblem[];
}

/**
 * Verifica una cadena completa (orden ascendente por `seq`, empezando en 0): enlaces, hashes y
 * firmas con la clave pública SPKI (base64).
 */
export async function verifyChain(
  records: readonly LedgerRecord[],
  publicKeySpkiBase64: string,
): Promise<ChainVerification> {
  const key = await subtle().importKey(
    'spki',
    fromBase64(publicKeySpkiBase64),
    { name: 'Ed25519' },
    false,
    ['verify'],
  );
  const problems: ChainProblem[] = [];
  let previous: string | null = null;
  for (const [index, record] of records.entries()) {
    const { seq } = record.body;
    if (seq !== index) problems.push({ seq, problem: 'seqGap', expectedSeq: index });
    if (record.prevHash !== previous) {
      problems.push({ seq, problem: 'brokenLink', expectedPrevHash: previous });
    }
    const expected = await computeEventHash(record.prevHash, record.body);
    if (expected !== record.hash) problems.push({ seq, problem: 'hashMismatch', expected });
    const signatureOk = await subtle().verify(
      { name: 'Ed25519' },
      key,
      fromBase64(record.signature),
      signaturePayload(record.hash),
    );
    if (!signatureOk) problems.push({ seq, problem: 'badSignature' });
    previous = record.hash;
  }
  return { valid: problems.length === 0, checked: records.length, problems };
}

/** Cuerpo del hash a partir de un evento tal como lo devuelve la API. */
export function ledgerBodyOf(event: LedgerBody): LedgerBody {
  return {
    id: event.id,
    adventureId: event.adventureId,
    sceneId: event.sceneId,
    seq: event.seq,
    kind: event.kind,
    actorType: event.actorType,
    actorId: event.actorId,
    rollSource: event.rollSource,
    engineVersion: event.engineVersion,
    contentVersions: event.contentVersions,
    input: event.input,
    value: event.value,
    rolls: event.rolls,
    trace: event.trace,
    createdAt: event.createdAt,
  };
}
