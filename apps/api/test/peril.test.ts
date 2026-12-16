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
let settings: State['ruleSettings'];

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Jugadora');
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'El Puente Roto',
    rpgSystem: 'Fate',
    genres: ['fantasy'],
    preset: 'narrative',
    characters: [{ name: 'Ilse', concept: 'Maga joven' }],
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

const stateNow = () => client.json<State>(client.get(api(`/adventures/${adventureId}`)));

describe('Puntos de Peligro', () => {
  it('el preajuste narrativo trae 2 y sin sesión empezada', async () => {
    const state = await stateNow();
    settings = state.ruleSettings;
    expect(state.perilPoints).toEqual({ quantity: 2, remaining: 2, replenishEachSession: false });
    expect(state.session).toEqual({ number: 0, active: false, startedAt: null, endedAt: null });
  });

  it('se gastan con una nota hasta que no quedan', async () => {
    const spent = await ok('/peril', { note: 'El puente cede y caigo al río' });
    const [event] = spent.events;
    expect(event?.kind).toBe('perilSpent');
    if (event?.kind !== 'perilSpent') throw new Error('tipo inesperado');
    expect(event.value).toEqual({ before: 2, remaining: 1, quantity: 2 });
    expect(event.trace.map((s) => s.rule)).toEqual(['PERIL.SPENT']);
    expect(spent.state.perilPoints?.remaining).toBe(1);

    await ok('/peril');
    const none = await playOn('/peril');
    expect(none.statusCode).toBe(409);
  });

  it('se reponen al empezar sesión solo si así se ajustó', async () => {
    const first = await ok('/session', { op: 'start' });
    const [start] = first.events;
    if (start?.kind !== 'playSession') throw new Error('tipo inesperado');
    expect(start.value).toEqual({ number: 1, peril: null });
    expect(first.state.perilPoints?.remaining).toBe(0);
    expect(first.state.session).toMatchObject({ number: 1, active: true, endedAt: null });

    const twice = await playOn('/session', { op: 'start' });
    expect(twice.statusCode).toBe(409);
    await ok('/session', { op: 'end' });
    expect((await playOn('/session', { op: 'end' })).statusCode).toBe(409);

    const patched = await client.patch(api(`/campaigns/${campaignId}`), {
      ruleSettings: {
        ...settings,
        perilPoints: { enabled: true, quantity: 3, replenishEachSession: true },
      },
    });
    expect(patched.statusCode).toBe(200);
    const second = await ok('/session', { op: 'start' });
    const [again] = second.events;
    if (again?.kind !== 'playSession') throw new Error('tipo inesperado');
    expect(again.value).toEqual({ number: 2, peril: { before: 0, after: 3 } });
    expect(again.trace.map((s) => s.rule)).toEqual(['PERIL.REPLENISH']);
    expect(second.state.perilPoints).toEqual({
      quantity: 3,
      remaining: 3,
      replenishEachSession: true,
    });
  });

  it('pasan a la aventura siguiente junto con la sesión, aun sin arrastre', async () => {
    await ok('/peril');
    const next = await client.post(api(`/campaigns/${campaignId}/adventures`), {
      carryOver: false,
    });
    expect(next.statusCode).toBe(201);
    const state = next.json<State>();
    expect(state.perilPoints?.remaining).toBe(2);
    expect(state.session).toMatchObject({ number: 2, active: true });
  });

  it('la sesión se termina aunque la aventura ya haya acabado', async () => {
    const done = await client.patch(api(`/adventures/${adventureId}`), { status: 'completed' });
    expect(done.statusCode).toBe(200);
    expect((await playOn('/session', { op: 'start' })).statusCode).toBe(409);
    expect((await playOn('/peril')).statusCode).toBe(409);
    const { state } = await ok('/session', { op: 'end' });
    expect(state.phase).toBe('completed');
    expect(state.session).toMatchObject({ number: 2, active: false });

    await client.patch(api(`/adventures/${adventureId}`), { status: 'active' });
    await ok('/session', { op: 'start' });
  });

  it('apagados en los ajustes no se pueden gastar', async () => {
    await client.patch(api(`/campaigns/${campaignId}`), {
      ruleSettings: { ...settings, perilPoints: { ...settings.perilPoints, enabled: false } },
    });
    const state = await stateNow();
    expect(state.perilPoints).toBeNull();
    expect((await playOn('/peril')).statusCode).toBe(422);
    // Las sesiones siguen funcionando.
    await ok('/session', { op: 'end' });
  });
});
