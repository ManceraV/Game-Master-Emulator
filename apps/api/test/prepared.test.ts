import type { AdventureState, OracleEvent } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

type State = z.infer<typeof AdventureState>;
type Play = { events: OracleEvent[]; state: State };

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;

const featureNames = (state: State) =>
  state.lists.features.slots
    .filter((s) => s.elementId !== null)
    .map((s) => state.elements.find((e) => e.id === s.elementId)?.name);

const stateOf = (id: string) => client.json<State>(client.get(api(`/adventures/${id}`)));

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await client.post(api(`/adventures/${adventureId}${path}`), payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Jugadora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'El Castillo del Valle',
    rpgSystem: 'D&D 5e',
    genres: ['horror'],
    // Permite elegir el foco de los eventos.
    preset: 'narrative',
    characters: [{ name: 'Ilse', concept: 'Cazadora' }],
    firstAdventure: {
      threads: ['Acabar con el señor del castillo'],
      characters: ['La alcaldesa'],
      features: ['Monstruo errante', 'El señor del castillo ataca'],
      preparedAdventure: { enabled: true, diminisher: '1/3' },
    },
  });
  expect(created.statusCode).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
});
afterAll(() => t.close());

describe('Aventuras preparadas', () => {
  it('la primera aventura nace con sus Rasgos y su Disminuidor, sin tocar la campaña', async () => {
    const state = await stateOf(adventureId);
    expect(state.ruleSettings.preparedAdventure).toEqual({ enabled: true, diminisher: '1/3' });
    expect(featureNames(state)).toEqual(['Monstruo errante', 'El señor del castillo ataca']);
    const campaign = await client.json<{ ruleSettings: State['ruleSettings'] }>(
      client.get(api(`/campaigns/${campaignId}`)),
    );
    expect(campaign.ruleSettings.preparedAdventure.enabled).toBe(false);
  });

  it('la escena no se altera: dentro del Caos empieza con un evento de su propia tabla', async () => {
    await ok('/scenes/first', { strategy: 'idea', idea: 'Llego a la aldea del valle' });
    await ok('/scenes/current/end', { pcInControl: false });
    const { events, state } = await ok('/scenes', {
      expectedScene: 'Bajo a las catacumbas',
      manualRolls: [1],
    });
    expect(events.map((e) => e.kind)).toEqual(['sceneTest', 'randomEvent']);
    expect(state.currentScene?.type).toBe('expected');
    const [, event] = events;
    if (event?.kind !== 'randomEvent') throw new Error('tipo inesperado');
    expect(event.input.cause).toBe('preparedScene');
    expect(event.trace.map((s) => s.rule)).toContain('EVENT.FOCUS.PREPARED');
  });

  it('se puede pedir un evento con un Rasgo', async () => {
    const { events } = await ok('/random-events', { focus: 'adventureFeature' });
    const [event] = events;
    if (event?.kind !== 'randomEvent') throw new Error('tipo inesperado');
    expect(event.value).toMatchObject({ focus: 'adventureFeature', listKind: 'features' });
  });

  it('se cambia desde la aventura y la respuesta ya trae el ajuste nuevo', async () => {
    const off = await client.patch(api(`/adventures/${adventureId}`), {
      preparedAdventure: { enabled: false, diminisher: null },
    });
    expect(off.json<State>().ruleSettings.preparedAdventure.enabled).toBe(false);
    const refused = await client.post(api(`/adventures/${adventureId}/random-events`), {
      focus: 'adventureFeature',
    });
    expect(refused.statusCode).toBe(422);
    await client.patch(api(`/adventures/${adventureId}`), {
      preparedAdventure: { enabled: true, diminisher: '1/2' },
    });
  });

  it('los Rasgos solo pasan a otra aventura preparada', async () => {
    const next = async (body: unknown) => {
      const response = await client.post(api(`/campaigns/${campaignId}/adventures`), body);
      expect(response.statusCode).toBe(201);
      return response.json<State>();
    };
    const second = await next({ preparedAdventure: { enabled: true, diminisher: null } });
    expect(featureNames(second)).toEqual(['Monstruo errante', 'El señor del castillo ataca']);
    const improvised = await next({});
    expect(improvised.ruleSettings.preparedAdventure.enabled).toBe(false);
    expect(featureNames(improvised)).toEqual([]);
    // Los hilos y personajes sí siguen.
    expect(improvised.lists.threads.slots.some((s) => s.elementId !== null)).toBe(true);
  });
});
