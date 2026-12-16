/** Claude marca las sesiones por MCP y gasta un Punto de Peligro cuando los jugadores lo piden. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

let t: TestApp;
let client: Client;
let access: string;
let adventureId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  ({ accessToken: access } = await connectMcp(t.app, client));
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'El Puente Roto',
    rpgSystem: 'Fate',
    genres: ['fantasy'],
    preset: 'narrative',
    characters: [{ name: 'Ilse', concept: 'Maga joven' }],
  });
  adventureId = created.json<{ adventureId: string }>().adventureId;
});
afterAll(() => t.close());

interface Data {
  events: { kind: string; interpretation: string | null }[];
  state: {
    perilPoints?: { remaining: number; quantity: number };
    session: { number: number; active: boolean };
  };
}

const call = async (name: string, args: Record<string, unknown>) => {
  const response = await mcp(t.app, access, 'tools/call', {
    name,
    arguments: { adventureId, ...args },
  });
  const text = toolText(response);
  const isError = response.json<{ result: { isError?: boolean } }>().result.isError === true;
  const json = text.includes('\n\n') ? text.slice(text.lastIndexOf('\n\n') + 2) : '{}';
  return { text, isError, data: (isError ? {} : JSON.parse(json)) as Data };
};

describe('Sesiones y Puntos de Peligro por MCP', () => {
  it('empieza la sesión con la pista de repasar la historia', async () => {
    const started = await call('mythic_session', { op: 'start' });
    expect(started.isError).toBe(false);
    expect(started.data.state.session).toEqual({
      number: 1,
      active: true,
      startedAt: expect.any(String) as unknown,
    });
    expect(started.data.state.perilPoints).toMatchObject({ remaining: 2, quantity: 2 });
    expect(started.data.events[0]?.interpretation).toContain('Recap');
  });

  it('gasta un Punto de Peligro y dice cuántos quedan', async () => {
    const spent = await call('mythic_spend_peril_point', { note: 'El puente cede' });
    expect(spent.isError).toBe(false);
    expect(spent.data.state.perilPoints?.remaining).toBe(1);
    expect(spent.data.events[0]?.interpretation).toContain('1 of 2 left');
  });

  it('termina la sesión y no deja terminarla dos veces', async () => {
    const ended = await call('mythic_session', { op: 'end' });
    expect(ended.data.state.session.active).toBe(false);
    expect((await call('mythic_session', { op: 'end' })).isError).toBe(true);
  });
});
