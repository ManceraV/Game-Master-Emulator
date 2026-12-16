/**
 * Sombra y locura de The One Ring por la API: Defectos en las tiradas, ataque de locura, Sendero
 * completa y endurecer la voluntad (docs/07-the-one-ring.md §Locura).
 */
import type { OracleEvent, TorCompany } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type Play = { events: OracleEvent[]; company: TorCompany };
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let heroId: string;
let maxHope: number;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'La Senda oscura',
    rpgSystem: 'The One Ring 2e',
    ruleset: 'tor-strider',
  });
  expect(created.statusCode, created.body).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  const made = await client.post(api(`/campaigns/${campaignId}/tor/heroes`), {
    playerName: 'Ana',
    build: hobbitBuild(),
  });
  expect(made.statusCode, made.body).toBe(201);
  const hero = made.json<TorCompany>().heroes[0];
  heroId = hero?.id ?? '';
  maxHope = hero?.sheet.maxHope ?? 0;
});
afterAll(() => t.close());

const playOn = (path: string, payload: unknown = {}) =>
  client.post(api(`/adventures/${adventureId}/tor${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

async function fails(path: string, payload: unknown, status: number, message?: RegExp) {
  const response = await playOn(path, payload);
  expect(response.statusCode, response.body).toBe(status);
  if (message)
    expect(response.json<{ error: { message: string } }>().error.message).toMatch(message);
}

const setState = async (state: Record<string, unknown>) => {
  const response = await client.patch(api(`/campaigns/${campaignId}/tor/heroes/${heroId}`), {
    state,
  });
  expect(response.statusCode, response.body).toBe(200);
};

const heroIn = (play: Play) => play.company.heroes.find((h) => h.id === heroId);
const valueOf = (play: Play, index = 0) => (play.events[index] as SystemRoll).value;

describe('Sombra y locura', () => {
  it('antes del límite no hay ataque de locura', async () => {
    await setState({ shadow: 1, shadowScars: 0, flaws: [] });
    await fails('/madness', { heroId }, 422, /aún no está al borde/);
  });

  it('endurecer la voluntad: toda la Sombra por una cicatriz', async () => {
    await setState({ shadow: 3, shadowScars: 0 });
    const play = await ok('/harden-will', { heroId });
    expect(valueOf(play)).toMatchObject({ action: 'hardenWill', removed: 3, scars: 1 });
    expect(heroIn(play)?.state).toMatchObject({ shadow: 0, shadowScars: 1 });
    await fails('/harden-will', { heroId }, 422, /no tiene Sombra/);
  });

  it('al límite: Desfavorecida en todo, y el ataque da el primer Defecto del Sendero', async () => {
    await setState({ shadow: maxHope - 1, shadowScars: 1 });
    await fails('/harden-will', { heroId }, 422, /solo le queda un ataque/);
    const roll = await ok('/roll', { heroId, kind: 'skill', skill: 'lore' });
    expect(valueOf(roll)).toMatchObject({ action: 'roll', favoured: 'illFavoured' });

    const play = await ok('/madness', {
      heroId,
      source: 'greed',
      description: 'Esconde el anillo del trol',
    });
    expect(valueOf(play)).toMatchObject({
      action: 'madness',
      shadowPath: 'dragon-sickness',
      flaw: 'grasping',
      step: 1,
      removed: maxHope - 1,
      bout: 'lust',
      lastStep: false,
    });
    expect(play.events[0]?.input).toMatchObject({ description: 'Esconde el anillo del trol' });
    expect(heroIn(play)?.state).toMatchObject({ shadow: 0, shadowScars: 1, flaws: ['grasping'] });
    expect(heroIn(play)?.conditions.illFavouredAll).toBe(false);
  });

  it('un Defecto que empeora la tirada la hace Desfavorecida; uno que no tiene, no vale', async () => {
    const roll = await ok('/roll', { heroId, kind: 'skill', skill: 'courtesy', flaw: 'grasping' });
    expect(valueOf(roll)).toMatchObject({ favoured: 'illFavoured' });
    expect(roll.events[0]?.input).toMatchObject({ flaw: 'grasping' });
    await fails('/roll', { heroId, kind: 'skill', skill: 'courtesy', flaw: 'cruel' }, 422);
  });

  it('con los cuatro Defectos, la próxima vez cae ante la Sombra', async () => {
    await setState({
      shadow: maxHope,
      shadowScars: 0,
      flaws: ['grasping', 'mistrustful', 'deceitful', 'thieving'],
    });
    await fails('/madness', { heroId }, 422, /cae ante la Sombra/);
  });

  it('en la Fase de Comunidad ya no hay ataque: quien llegó al borde deja la Compañía', async () => {
    await setState({ shadow: maxHope, shadowScars: 0, flaws: [] });
    await ok('/fellowship/start', { days: 7 });
    await fails('/madness', { heroId }, 409, /deja la Compañía/);
  });
});
