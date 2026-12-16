/**
 * Misiones de Mecenas de Strider Mode por la API: pedir una (tirar, elegir o la siguiente), notas,
 * terminarla cumplida o abandonada, y que la Compañía adopte al Mecenas si no tenía (docs/07 §13).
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

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'Encargos del Gris',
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

const valueOf = (play: Play) => (play.events[0] as SystemRoll).value;
const patchCompany = (body: unknown) => client.patch(api(`/campaigns/${campaignId}/tor`), body);

describe('Misiones de Mecenas', () => {
  it('sin Mecenas hay que elegir uno; el que da la misión pasa a serlo', async () => {
    await fails('/quest/start', { how: 'roll' }, 422, /no tiene Mecenas/);
    const before = await client.get(api(`/campaigns/${campaignId}/tor`));
    const fellowship = before.json<TorCompany>().fellowship.max;

    const play = await ok('/quest/start', { patron: 'gandalf', how: 'roll', manualRolls: [4] });
    expect(valueOf(play)).toEqual({
      action: 'questStart',
      patron: 'gandalf',
      number: 4,
      how: 'roll',
      die: 4,
      adopted: true,
    });
    expect(play.company.patron).toBe('gandalf');
    expect(play.company.quest).toEqual({ patron: 'gandalf', number: 4, notes: '' });
    // Gandalf suma 2 a la Comunidad.
    expect(play.company.fellowship.max).toBe(fellowship + 2);
  });

  it('una misión a la vez, con sus notas', async () => {
    await fails('/quest/start', { how: 'next' }, 409, /ya hay una misión/i);
    const notes = await patchCompany({ questNotes: 'El prisionero está en las Quebradas' });
    expect(notes.statusCode, notes.body).toBe(200);
    expect(notes.json<TorCompany>().quest?.notes).toBe('El prisionero está en las Quebradas');
  });

  it('cumplida queda apuntada; «la siguiente» salta las cumplidas', async () => {
    const end = await ok('/quest/end', { outcome: 'completed', note: 'Lo trajeron vivo' });
    expect(valueOf(end)).toEqual({
      action: 'questEnd',
      patron: 'gandalf',
      number: 4,
      outcome: 'completed',
    });
    expect(end.events[0]?.input).toMatchObject({ note: 'Lo trajeron vivo' });
    expect(end.company.quest).toBeNull();
    expect(end.company.questsDone).toEqual([{ patron: 'gandalf', number: 4 }]);

    const next = await ok('/quest/start', { how: 'next' });
    expect(valueOf(next)).toMatchObject({
      patron: 'gandalf',
      number: 1,
      how: 'next',
      adopted: false,
    });
  });

  it('abandonada no cuenta; elegir una concreta, también de otro Mecenas', async () => {
    const end = await ok('/quest/end', { outcome: 'abandoned' });
    expect(end.company.questsDone).toEqual([{ patron: 'gandalf', number: 4 }]);
    await fails('/quest/end', { outcome: 'completed' }, 409, /ninguna misión/);
    const noQuest = await patchCompany({ questNotes: 'x' });
    expect(noQuest.statusCode).toBe(409);

    const pick = await ok('/quest/start', { patron: 'bilbo', how: 'pick', number: 6 });
    expect(valueOf(pick)).toMatchObject({ patron: 'bilbo', number: 6, how: 'pick', die: null });
    // El Mecenas de la Compañía no cambia.
    expect(pick.company.patron).toBe('gandalf');
  });
});
