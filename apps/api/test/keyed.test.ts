import type { AdventureState, OracleEvent } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

type State = z.infer<typeof AdventureState>;
type Play = { events: OracleEvent[]; state: State };

let t: TestApp;
let client: Client;
let adventureId: string;
let campaignId: string;
/** «Dos escenas sin pelea»: contador 2, se repite, con Evento Aleatorio. */
let fight: string;
/** «Un monstruo errante»: 1–99 en 1d100 cada escena, se repite. */
let monster: string;
/** «Una reliquia extraña»: a mano, una vez, sin Evento Aleatorio. */
let relic: string;
/** «Tras una escena»: suma 1 sola al cerrar cada escena. */
let clock: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Jugadora');
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'La Ciudad Muerta',
    rpgSystem: 'Fate',
    genres: ['horror'],
    characters: [{ name: 'Rut', concept: 'Superviviente' }],
    firstAdventure: { threads: ['Encontrar un refugio'], characters: [] },
  });
  expect(created.statusCode).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
});
afterAll(() => t.close());

const playOn = (path: string, payload: unknown = {}) =>
  client.post(api(`/adventures/${adventureId}${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

const kinds = (events: OracleEvent[]) => events.map((e) => e.kind);
const keyedIn = (state: State, id: string) => state.keyedScenes.find((k) => k.id === id);
const created = (play: Play) => {
  const [event] = play.events;
  if (event?.kind !== 'keyedUpdate') throw new Error('tipo inesperado');
  return event.value.keyedId;
};

describe('Escenas programadas', () => {
  it('se preparan con contador, con tirada o a mano', async () => {
    const first = await ok('/keyed-scenes', {
      op: 'create',
      event: 'Una pelea',
      trigger: 'Dos escenas seguidas sin pelear',
      threshold: 2,
      repeatable: true,
    });
    expect(kinds(first.events)).toEqual(['keyedUpdate']);
    fight = created(first);
    expect(keyedIn(first.state, fight)).toMatchObject({
      counter: { value: 0, threshold: 2 },
      everyScene: false,
      diceCheck: null,
      repeatable: true,
      randomEvent: true,
      status: 'armed',
    });

    monster = created(
      await ok('/keyed-scenes', {
        op: 'create',
        event: 'Un monstruo errante',
        trigger: '1–99 en 1d100 cada escena',
        diceCheck: { sides: 100, atMost: 99 },
        repeatable: true,
      }),
    );
    relic = created(
      await ok('/keyed-scenes', {
        op: 'create',
        event: 'Una reliquia extraña',
        trigger: 'Cuando lo decida',
        randomEvent: false,
      }),
    );

    const certain = await playOn('/keyed-scenes', {
      op: 'create',
      event: 'x',
      trigger: 'x',
      diceCheck: { sides: 10, atMost: 10 },
    });
    expect(certain.statusCode).toBe(400);
    const empty = await playOn('/keyed-scenes', { op: 'create', event: ' ', trigger: 'x' });
    expect(empty.statusCode).toBe(400);
  });

  it('el cierre ajusta los contadores y comprueba las condiciones', async () => {
    await ok('/scenes/first', { strategy: 'idea', idea: 'Calles vacías' });
    const noCounter = await playOn('/scenes/current/end', {
      pcInControl: true,
      keyedCounters: [{ keyedId: monster, delta: 1 }],
    });
    expect(noCounter.statusCode).toBe(422);

    // La reliquia se dispara a mano: ocurrirá al empezar la escena siguiente.
    const manual = await ok('/keyed-scenes', { op: 'trigger', keyedId: relic });
    expect(keyedIn(manual.state, relic)?.status).toBe('triggered');
    expect((await playOn('/keyed-scenes', { op: 'trigger', keyedId: relic })).statusCode).toBe(409);

    const { events, state } = await ok('/scenes/current/end', {
      pcInControl: true,
      keyedCounters: [{ keyedId: fight, delta: 1 }],
    });
    expect(kinds(events)).toEqual(['sceneEnd', 'keyedTrigger']);
    const [, check] = events;
    if (check?.kind !== 'keyedTrigger' || check.value.phase !== 'check')
      throw new Error('tipo inesperado');
    expect(check.rollSource).toBe('server');
    const byId = new Map(check.value.checks.map((c) => [c.keyedId, c]));
    expect(byId.get(fight)).toMatchObject({
      counter: { before: 0, after: 1, threshold: 2 },
      dice: null,
      triggered: false,
    });
    const rolled = byId.get(monster);
    expect(rolled?.dice).toMatchObject({ sides: 100, atMost: 99 });
    expect(rolled?.triggered).toBe((rolled?.dice?.roll ?? 100) <= 99);
    expect(byId.has(relic)).toBe(false);
    expect(keyedIn(state, fight)?.counter).toEqual({ value: 1, threshold: 2 });
    expect(keyedIn(state, monster)?.status).toBe(rolled?.triggered ? 'triggered' : 'armed');
  });

  it('lo disparado ocurre al empezar la escena siguiente', async () => {
    const before = (await client.json<State>(client.get(api(`/adventures/${adventureId}`))))
      .keyedScenes;
    const monsterFired = before.find((k) => k.id === monster)?.status === 'triggered';
    const { events, state } = await ok('/scenes', {
      expectedScene: 'Buscamos agua',
      manualRolls: [10],
    });
    const occurs = events.filter((e) => e.kind === 'keyedTrigger' && e.value.phase === 'occurs');
    expect(occurs.map((e) => (e.kind === 'keyedTrigger' ? e.value : null))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ keyedId: relic, event: 'Una reliquia extraña' }),
      ]),
    );
    expect(occurs).toHaveLength(monsterFired ? 2 : 1);
    // La reliquia no pide Evento Aleatorio; el monstruo, sí.
    const shaped = events.filter((e) => e.kind === 'randomEvent');
    expect(shaped).toHaveLength(monsterFired ? 1 : 0);
    expect(keyedIn(state, relic)?.status).toBe('spent');
    expect(keyedIn(state, monster)?.status).toBe('armed');
    expect((await playOn('/keyed-scenes', { op: 'trigger', keyedId: relic })).statusCode).toBe(409);
  });

  it('el contador que llega dispara: Evento Aleatorio con foco Contexto actual', async () => {
    clock = created(
      await ok('/keyed-scenes', {
        op: 'create',
        event: 'Cae la noche',
        trigger: 'Tras una escena',
        threshold: 1,
        everyScene: true,
        randomEvent: false,
      }),
    );
    const closed = await ok('/scenes/current/end', {
      pcInControl: true,
      keyedCounters: [{ keyedId: fight, delta: 1 }],
    });
    expect(keyedIn(closed.state, fight)?.status).toBe('triggered');
    expect(keyedIn(closed.state, clock)).toMatchObject({
      status: 'triggered',
      counter: { value: 1, threshold: 1 },
    });

    const { events, state } = await ok('/scenes', {
      expectedScene: 'Volvemos al refugio',
      manualRolls: [10],
    });
    const fightOccurs = events.find(
      (e) => e.kind === 'keyedTrigger' && e.value.phase === 'occurs' && e.value.keyedId === fight,
    );
    const shaped = events.find(
      (e) => e.kind === 'randomEvent' && e.input.causeEventId === fightOccurs?.id,
    );
    if (shaped?.kind !== 'randomEvent') throw new Error('falta el Evento Aleatorio');
    expect(shaped.input).toMatchObject({
      cause: 'keyedScene',
      context: 'Una pelea',
      focus: 'currentContext',
    });
    // Se repite: vuelve a esperar con el contador a cero. La noche cae una sola vez.
    expect(keyedIn(state, fight)).toMatchObject({
      status: 'armed',
      counter: { value: 0, threshold: 2 },
    });
    expect(keyedIn(state, clock)?.status).toBe('spent');
  });

  it('se da por ocurrida o se quita', async () => {
    const done = await ok('/keyed-scenes', { op: 'done', keyedId: monster });
    expect(keyedIn(done.state, monster)?.status).toBe('spent');
    expect((await playOn('/keyed-scenes', { op: 'done', keyedId: monster })).statusCode).toBe(409);
    const removed = await ok('/keyed-scenes', { op: 'remove', keyedId: fight });
    expect(kinds(removed.events)).toEqual(['keyedUpdate']);
    expect(keyedIn(removed.state, fight)).toBeUndefined();
    expect((await playOn('/keyed-scenes', { op: 'remove', keyedId: fight })).statusCode).toBe(404);
  });

  it('son reglas de cada aventura: no pasan a la siguiente', async () => {
    const next = await client.post(api(`/campaigns/${campaignId}/adventures`), {});
    expect(next.statusCode).toBe(201);
    expect(next.json<State>().keyedScenes).toEqual([]);
  });
});
