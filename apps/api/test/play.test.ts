import {
  type AdventureLog,
  type AdventureState,
  ledgerBodyOf,
  type OracleEvent,
  verifyChain,
} from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

type State = z.infer<typeof AdventureState>;
type Play = { events: OracleEvent[]; state: State };

let t: TestApp;
let client: Client;
let adventureId: string;
let campaignId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Jugadora');
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'La Cripta de Ébano',
    rpgSystem: 'D&D 5e',
    genres: ['fantasy'],
    characters: [{ name: 'Ina', concept: 'Clériga errante' }],
    firstAdventure: { threads: ['Rescatar a Ina'], characters: ['El Liche'] },
  });
  expect(created.statusCode).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
});
afterAll(() => t.close());

const playOn = (path: string, payload: unknown = {}, headers: Record<string, string> = {}) =>
  client.post(api(`/adventures/${adventureId}${path}`), payload, headers);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

describe('Una aventura de principio a fin', () => {
  it('el onboarding deja la aventura lista para la primera escena', async () => {
    const state = await client.json<State>(client.get(api(`/adventures/${adventureId}`)));
    expect(state.phase).toBe('needsFirstScene');
    expect(state.adventure.chaosFactor).toBe(5);
    expect(state.ruleSettings.fateMethod).toBe('chart');
    const threads = state.lists.threads.slots.filter((s) => s.elementId !== null);
    expect(threads).toHaveLength(1);
    expect(state.elements.map((e) => e.name)).toEqual(['Rescatar a Ina', 'El Liche']);
    expect(state.characters[0]?.name).toBe('Ina');
  });

  it('primera escena "Inspírame": Actions y Descriptions', async () => {
    const { events, state } = await ok('/scenes/first', { strategy: 'meaning', idea: 'La cripta' });
    expect(events.map((e) => e.kind)).toEqual(['firstScene', 'meaning', 'meaning']);
    expect(events.map((e) => e.seq)).toEqual([0, 1, 2]);
    expect(events[0]?.prevHash).toBeNull();
    expect(events[1]?.prevHash).toBe(events[0]?.hash);
    expect(events[1]?.contentVersions).toEqual({ test: '1' });
    expect(state.phase).toBe('inScene');
    expect(state.currentScene).toMatchObject({ number: 1, type: 'first', chaosBefore: 5 });
    expect((await playOn('/scenes/first', { strategy: 'idea' })).statusCode).toBe(409);
  });

  it('Pregunta de Destino con dados físicos: Probable con Caos 5, 42 → Sí', async () => {
    const { events } = await ok('/fate-questions', {
      question: '¿Está cerrada la puerta?',
      odds: 'likely',
      manualRolls: [42],
    });
    expect(events).toHaveLength(1);
    const [event] = events;
    if (event?.kind !== 'fateQuestion') throw new Error('tipo inesperado');
    expect(event.rollSource).toBe('manual');
    expect(event.value).toMatchObject({ answer: 'yes', chart: { roll: 42, cell: { yes: 65 } } });
    expect(event.trace.map((s) => s.rule)).toContain('FATE.CHART.LOOKUP');
    expect(event.sceneId).not.toBeNull();
  });

  it('un doble ≤ Caos dispara un Evento Aleatorio encadenado a la pregunta', async () => {
    const { events } = await ok('/fate-questions', {
      question: '¿Nos han oído?',
      odds: 'fiftyFifty',
      manualRolls: [55],
    });
    expect(events.map((e) => e.kind)).toEqual(['fateQuestion', 'randomEvent']);
    const [question, random] = events;
    if (random?.kind !== 'randomEvent') throw new Error('tipo inesperado');
    expect(random.input).toMatchObject({
      cause: 'fateQuestion',
      causeEventId: question?.id,
      context: '¿Nos han oído?',
      meaningTableId: 'test.actions',
    });
    expect(random.rollSource).toBe('server');
    expect(random.value.meaning?.tableId).toBe('test.actions');
  });

  it('dados físicos que sobran o imposibles: 422', async () => {
    const extra = await playOn('/fate-questions', {
      question: '¿Sobra?',
      odds: 'likely',
      manualRolls: [10, 20],
    });
    expect(extra.statusCode).toBe(422);
    expect(extra.json()).toMatchObject({ error: { code: 'INVALID_ROLL' } });
    const impossible = await playOn('/scene-adjustments', { manualRolls: [11] });
    expect(impossible.statusCode).toBe(422);
  });

  it('no se elige el foco si la política es "siempre al azar"', async () => {
    const response = await playOn('/random-events', { focus: 'npcAction' });
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({ error: { code: 'RULE_VIOLATION' } });
    const { events } = await ok('/random-events', { context: 'Bajamos a la cripta' });
    expect(events[0]?.kind).toBe('randomEvent');
  });

  it('PNJ, listas, ajuste de escena y dados del sistema', async () => {
    const state = await client.json<State>(client.get(api(`/adventures/${adventureId}`)));
    const lich = state.elements.find((e) => e.name === 'El Liche');
    const behavior = await ok('/npc/behavior', {
      npcElementId: lich?.id,
      expectedAction: 'Lanza un conjuro',
      odds: 'likely',
    });
    expect(behavior.events[0]?.kind).toBe('npcBehavior');
    const stat = await ok('/npc/statistic', {
      statistic: 'Fuerza',
      expectedValue: 12,
      odds: 'likely',
    });
    expect(stat.events[0]?.kind).toBe('npcStatistic');
    const roll = await ok('/lists/roll', { list: 'characters' });
    if (roll.events[0]?.kind !== 'listRoll') throw new Error('tipo inesperado');
    expect(['element', 'choose']).toContain(roll.events[0].value.kind);
    const adjust = await ok('/scene-adjustments');
    expect(adjust.events[0]?.kind).toBe('sceneAdjustment');
    const dice = await ok('/dice', { expression: '4d6kh3', label: 'Fuerza' });
    if (dice.events[0]?.kind !== 'dice') throw new Error('tipo inesperado');
    expect(dice.events[0].value.terms[0]?.kept).toHaveLength(3);
    const reinforce = await ok('/lists', {
      op: 'reinforce',
      list: 'characters',
      elementId: lich?.id,
    });
    expect(
      reinforce.state.lists.characters.slots.filter((s) => s.elementId === lich?.id),
    ).toHaveLength(2);
    const wrongList = await playOn('/lists', {
      op: 'reinforce',
      list: 'threads',
      elementId: lich?.id,
    });
    expect(wrongList.statusCode).toBe(404);
  });

  it('cierre de escena: listas, caos y resumen al diario', async () => {
    expect((await playOn('/scenes/current/end', { summary: 'x' })).statusCode).toBe(422);
    const { events, state } = await ok('/scenes/current/end', {
      summary: 'Entramos en la cripta y el Liche nos vio.',
      pcInControl: false,
      listUpdates: [{ op: 'create', list: 'threads', name: 'Hallar el sello' }],
    });
    const [end] = events;
    if (end?.kind !== 'sceneEnd') throw new Error('tipo inesperado');
    expect(end.value.chaos).toEqual({ before: 5, after: 6, delta: 1, clamped: false });
    expect(end.value.listChanges[0]).toMatchObject({ op: 'create', applied: true, line: 2 });
    expect(state.phase).toBe('betweenScenes');
    expect(state.adventure.chaosFactor).toBe(6);
    expect(state.scenes[0]).toMatchObject({ chaosAfter: 6, pcInControl: false });
    const journal = await client.json<{ entries: { body: string; sceneId: string }[] }>(
      client.get(api(`/adventures/${adventureId}/journal`)),
    );
    expect(journal.entries[0]?.body).toBe('Entramos en la cripta y el Liche nos vio.');
    expect((await playOn('/scenes/current/end', { pcInControl: true })).statusCode).toBe(409);
  });

  it('siguiente escena: 1d10 = 3 ≤ Caos 6 e impar → Alterada', async () => {
    const { events, state } = await ok('/scenes', {
      expectedScene: 'Huimos por el pasadizo',
      manualRolls: [3],
    });
    if (events[0]?.kind !== 'sceneTest') throw new Error('tipo inesperado');
    expect(events[0].value).toMatchObject({ roll: 3, type: 'altered', sceneNumber: 2 });
    expect(state.currentScene).toMatchObject({ number: 2, type: 'altered', testRoll: 3 });
  });

  it('cambio manual del caos con motivo', async () => {
    const { events, state } = await ok('/chaos', {
      chaosFactor: 8,
      reason: 'La cripta se derrumba',
    });
    expect(events[0]?.kind).toBe('chaosOverride');
    expect(state.adventure.chaosFactor).toBe(8);
  });

  it('interrupción: 1d10 = 4 ≤ Caos par → Interrumpida con Evento Aleatorio', async () => {
    await ok('/scenes/current/end', { pcInControl: true, summary: '' });
    const { events } = await ok('/scenes', { expectedScene: 'Descansamos', manualRolls: [4] });
    expect(events.map((e) => e.kind)).toEqual(['sceneTest', 'randomEvent']);
    if (events[1]?.kind !== 'randomEvent') throw new Error('tipo inesperado');
    expect(events[1].input.cause).toBe('sceneInterrupt');
  });

  it('retcon: no borra, marca el evento y no se repite', async () => {
    const page = await client.json<{ events: OracleEvent[] }>(
      client.get(api(`/adventures/${adventureId}/events?limit=200`)),
    );
    const question = page.events.find((e) => e.kind === 'fateQuestion');
    const sceneEnd = page.events.find((e) => e.kind === 'sceneEnd');
    const retcon = await client.post(api(`/events/${question?.id ?? ''}/retcon`), {
      reason: 'Me equivoqué de probabilidad',
    });
    expect(retcon.statusCode).toBe(200);
    expect(retcon.json<Play>().events[0]).toMatchObject({
      kind: 'retcon',
      input: { targetEventId: question?.id },
    });
    const again = await client.post(api(`/events/${question?.id ?? ''}/retcon`), {
      reason: 'Otra vez',
    });
    expect(again.statusCode).toBe(409);
    const structural = await client.post(api(`/events/${sceneEnd?.id ?? ''}/retcon`), {
      reason: 'No',
    });
    expect(structural.statusCode).toBe(409);
    const after = await client.json<{ events: OracleEvent[] }>(
      client.get(api(`/adventures/${adventureId}/events?limit=200`)),
    );
    expect(after.events.find((e) => e.id === question?.id)?.retconnedBy).toMatchObject({
      reason: 'Me equivoqué de probabilidad',
    });
  });

  it('paginación hacia atrás por seq', async () => {
    const first = await client.json<{ events: OracleEvent[]; nextBefore: number | null }>(
      client.get(api(`/adventures/${adventureId}/events?limit=3`)),
    );
    expect(first.events).toHaveLength(3);
    const seqs = first.events.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(first.nextBefore).toBe(seqs[0]);
    const older = await client.json<{ events: OracleEvent[] }>(
      client.get(api(`/adventures/${adventureId}/events?limit=3&before=${first.nextBefore ?? 0}`)),
    );
    expect(older.events.every((e) => e.seq < (first.nextBefore ?? 0))).toBe(true);
  });
});

describe('Jugadas a la vez', () => {
  // Con Postgres de verdad (CI) cada petición va por su conexión: el FOR UPDATE sobre la aventura
  // las pone en fila. El registro tiene que seguir sin huecos ni ramas; lo comprueba el siguiente.
  it('ocho tiradas simultáneas entran una detrás de otra', async () => {
    const latest = await client.json<{ events: OracleEvent[] }>(
      client.get(api(`/adventures/${adventureId}/events?limit=1`)),
    );
    const last = latest.events[0]?.seq ?? -1;
    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, i) => playOn('/dice', { expression: '1d6', label: `d${i}` })),
    );
    for (const response of responses) expect(response.statusCode, response.body).toBe(200);
    const seqs = responses.map((r) => r.json<Play>().events[0]?.seq ?? -1).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: 8 }, (_, i) => last + 1 + i));
  });
});

describe('Registro verificable', () => {
  it('el log exportado verifica sin conexión con la clave pública', async () => {
    const log = await client.json<z.infer<typeof AdventureLog>>(
      client.get(api(`/adventures/${adventureId}/log`)),
    );
    expect(log.format).toBe('gme-oracle-log/v1');
    const key = await client.json<{ spki: string; kid: string }>(
      client.get(api('/oracle/public-key')),
    );
    expect(log.publicKey).toEqual({ alg: 'Ed25519', ...key });
    const records = log.events.map((e) => ({
      body: ledgerBodyOf(e),
      prevHash: e.prevHash,
      hash: e.hash,
      signature: e.signature,
    }));
    const verification = await verifyChain(records, log.publicKey.spki);
    expect(verification.problems).toEqual([]);
    expect(verification.checked).toBeGreaterThan(15);

    // Cambiar una tirada rompe la verificación.
    const tampered = records.map((r, i) =>
      i === 3 ? { ...r, body: { ...r.body, rolls: [{ sides: 100, result: 1, purpose: 'x' }] } } : r,
    );
    expect((await verifyChain(tampered, log.publicKey.spki)).valid).toBe(false);
  });

  it('la base de datos rechaza modificar el registro', async () => {
    const { oracleEvents } = await import('@gme/db');
    await expect(t.handle.db.update(oracleEvents).set({ signature: 'x' })).rejects.toThrow();
  });
});

describe('Idempotency-Key', () => {
  it('un reintento devuelve la misma tirada; otra petición con la misma clave, 422', async () => {
    const key = 'reintento-0001';
    const payload = { question: '¿Llueve?', odds: 'fiftyFifty' };
    const first = await playOn('/fate-questions', payload, { 'idempotency-key': key });
    const second = await playOn('/fate-questions', payload, { 'idempotency-key': key });
    expect(second.statusCode).toBe(200);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.json<Play>().events[0]?.id).toBe(first.json<Play>().events[0]?.id);
    const different = await playOn(
      '/fate-questions',
      { ...payload, odds: 'likely' },
      { 'idempotency-key': key },
    );
    expect(different.statusCode).toBe(422);
  });
});

describe('Nueva aventura de la campaña', () => {
  it('arrastra listas y caos de la anterior', async () => {
    const created = await client.post(api(`/campaigns/${campaignId}/adventures`), {});
    expect(created.statusCode).toBe(201);
    const state = created.json<State>();
    expect(state.adventure.number).toBe(2);
    // 8 tras el cambio manual, −1 al cerrar con el PJ en control.
    expect(state.adventure.chaosFactor).toBe(7);
    expect(state.phase).toBe('needsFirstScene');
    expect(state.lists.threads.slots.filter((s) => s.elementId !== null)).toHaveLength(2);
    const campaign = await client.json<{ adventureCount: number }>(
      client.get(api(`/campaigns/${campaignId}`)),
    );
    expect(campaign.adventureCount).toBe(2);
  });

  it('borrar la campaña purga también el registro', async () => {
    expect((await client.delete(api(`/campaigns/${campaignId}`))).statusCode).toBe(200);
    expect((await client.get(api(`/adventures/${adventureId}`))).statusCode).toBe(404);
    const { oracleEvents } = await import('@gme/db');
    expect(await t.handle.db.select().from(oracleEvents)).toEqual([]);
  });
});
