import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildPath,
  canonicalJson,
  computeEventHash,
  CreateCampaignRequest,
  endpoints,
  GENESIS_HASH,
  type LedgerBody,
  type LedgerRecord,
  signaturePayload,
  Text,
  verifyChain,
} from '../src/index.ts';

const ID = '5b0c6a52-6a0e-4c43-9b9f-0f2d9a3c1e10';

describe('canonicalJson', () => {
  it('ordena claves, omite undefined y no depende del orden de inserción', () => {
    expect(canonicalJson({ b: 1, a: [true, null, undefined], c: undefined, d: 'x' })).toBe(
      '{"a":[true,null,null],"b":1,"d":"x"}',
    );
    expect(canonicalJson({ x: { z: 1, y: 2 } })).toBe(canonicalJson({ x: { y: 2, z: 1 } }));
  });

  it('rechaza lo que no se puede reproducir', () => {
    expect(() => canonicalJson(Number.NaN)).toThrow();
    expect(() => canonicalJson({ f: () => 1 })).toThrow();
  });
});

describe('Cadena firmada', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');

  const body = (seq: number, extra: Partial<LedgerBody> = {}): LedgerBody => ({
    id: ID,
    adventureId: ID,
    sceneId: null,
    seq,
    kind: 'fateQuestion',
    actorType: 'user',
    actorId: ID,
    rollSource: 'server',
    engineVersion: '0.1.0',
    contentVersions: {},
    input: { question: `q${seq}` },
    value: { answer: 'yes' },
    rolls: [{ sides: 100, result: 42, purpose: 'fate.chart' }],
    trace: [],
    createdAt: '2026-12-14T10:00:00.000Z',
    ...extra,
  });

  async function chain(n: number): Promise<LedgerRecord[]> {
    const records: LedgerRecord[] = [];
    let prevHash: string | null = null;
    for (let seq = 0; seq < n; seq++) {
      const b = body(seq);
      const hash = await computeEventHash(prevHash, b);
      const signature = sign(null, signaturePayload(hash), privateKey).toString('base64');
      records.push({ body: b, prevHash, hash, signature });
      prevHash = hash;
    }
    return records;
  }

  it('una cadena íntegra verifica', async () => {
    const records = await chain(4);
    expect(await verifyChain(records, spki)).toEqual({ valid: true, checked: 4, problems: [] });
    expect(await computeEventHash(null, body(0))).toBe(
      await computeEventHash(GENESIS_HASH, body(0)),
    );
  });

  it('detecta una tirada alterada, un borrado y una firma falsa', async () => {
    const records = await chain(3);
    const [first, second, third] = records as [LedgerRecord, LedgerRecord, LedgerRecord];

    const tampered = [first, { ...second, body: body(1, { value: { answer: 'no' } }) }, third];
    expect((await verifyChain(tampered, spki)).problems).toContainEqual(
      expect.objectContaining({ seq: 1, problem: 'hashMismatch' }),
    );

    const deleted = await verifyChain([first, third], spki);
    expect(deleted.problems.map((p) => p.problem)).toEqual(
      expect.arrayContaining(['seqGap', 'brokenLink']),
    );

    const other = generateKeyPairSync('ed25519').privateKey;
    const forged = {
      ...third,
      signature: sign(null, signaturePayload(third.hash), other).toString('base64'),
    };
    expect((await verifyChain([first, second, forged], spki)).problems).toEqual([
      { seq: 2, problem: 'badSignature' },
    ]);
  });
});

describe('Contrato REST', () => {
  it('construye rutas y exige los parámetros', () => {
    expect(buildPath(endpoints.askFateQuestion.path, { adventureId: ID })).toBe(
      `/api/v1/adventures/${ID}/fate-questions`,
    );
    expect(() => buildPath(endpoints.getCampaign.path)).toThrow(/campaignId/);
  });

  it('rutas únicas por método', () => {
    const keys = Object.values(endpoints).map((e) => `${e.method} ${e.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('el onboarding rellena los valores por defecto', () => {
    const parsed = CreateCampaignRequest.parse({
      kind: 'oneShot',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
    });
    expect(parsed).toMatchObject({
      genres: [],
      playMode: 'solo',
      preset: 'classic',
      firstAdventure: { threads: [], characters: [] },
    });
  });

  it('rechaza el carácter nulo (Postgres no lo admite en jsonb)', () => {
    expect(Text(10).safeParse('a\u0000b').success).toBe(false);
  });
});
