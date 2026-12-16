/** Claude prepara escenas programadas por MCP, sube sus contadores al cerrar y las juega. */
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
    title: 'La Ciudad Muerta',
    rpgSystem: 'Fate',
    genres: ['horror'],
    characters: [{ name: 'Rut', concept: 'Superviviente' }],
    firstAdventure: { threads: ['Encontrar un refugio'], characters: [] },
  });
  adventureId = created.json<{ adventureId: string }>().adventureId;
});
afterAll(() => t.close());

interface Explained {
  kind: string;
  explanation: string;
  interpretation: string | null;
}
interface Data {
  events: Explained[];
  state: {
    keyedScenes?: {
      keyedId: string;
      event: string;
      status: string;
      counter?: string;
      diceCheck?: string;
    }[];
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

describe('Escenas programadas por MCP', () => {
  let zombies: string;

  it('prepara una escena con contador y la ve en el estado', async () => {
    const made = await call('mythic_keyed_scene', {
      op: 'create',
      event: 'Un ataque de zombis',
      trigger: 'Dos escenas sin pelea',
      threshold: 2,
      repeatable: true,
    });
    expect(made.isError).toBe(false);
    zombies = made.data.state.keyedScenes?.[0]?.keyedId ?? '';
    expect(made.data.state.keyedScenes?.[0]).toMatchObject({
      event: 'Un ataque de zombis',
      status: 'armed',
      counter: '0/2',
    });
    expect(made.data.events[0]?.interpretation).toContain('keyedCounters');
  });

  it('la que cuenta cada escena avisa de que no hay que subir el contador', async () => {
    const made = await call('mythic_keyed_scene', {
      op: 'create',
      event: 'La luna llena',
      trigger: 'Pasan 9 escenas',
      threshold: 9,
      everyScene: true,
    });
    expect(made.isError).toBe(false);
    expect(made.data.events[0]?.interpretation).toContain('do not raise it');
    const moon = made.data.state.keyedScenes?.find((k) => k.event === 'La luna llena');
    await call('mythic_keyed_scene', { op: 'remove', keyedId: moon?.keyedId });
  });

  it('rechaza una tirada que no puede fallar', async () => {
    const bad = await call('mythic_keyed_scene', {
      op: 'create',
      event: 'Siempre',
      trigger: 'Cada escena',
      diceCheck: { sides: 10, atMost: 10 },
    });
    expect(bad.isError).toBe(true);
  });

  it('el cierre sube el contador y lo disparado ocurre en la escena siguiente', async () => {
    await call('mythic_start_first_scene', { strategy: 'idea', idea: 'Un supermercado vacío' });
    const closed = await call('mythic_end_scene', {
      pcInControl: true,
      keyedCounters: [{ keyedId: zombies, delta: 2 }],
    });
    expect(closed.isError).toBe(false);
    const check = closed.data.events.find((e) => e.kind === 'keyedTrigger');
    expect(check?.interpretation).toContain('Triggered: "Un ataque de zombis"');
    expect(closed.data.state.keyedScenes?.[0]?.status).toBe('triggered');

    const next = await call('mythic_test_scene', { expectedScene: 'Buscamos agua' });
    const kinds = next.data.events.map((e) => e.kind);
    expect(kinds).toContain('keyedTrigger');
    const occurs = next.data.events.find((e) => e.kind === 'keyedTrigger');
    expect(occurs?.interpretation).toContain('happens in this scene');
    const shaped = next.data.events.find(
      (e) => e.kind === 'randomEvent' && e.interpretation?.includes('Keyed Scene'),
    );
    expect(shaped).toBeDefined();
    expect(next.data.state.keyedScenes?.[0]).toMatchObject({ status: 'armed', counter: '0/2' });
  });

  it('la retira cuando ya ocurrió por su cuenta', async () => {
    const done = await call('mythic_keyed_scene', { op: 'done', keyedId: zombies });
    expect(done.isError).toBe(false);
    expect(done.data.state.keyedScenes?.[0]?.status).toBe('spent');
    expect(done.data.events[0]?.interpretation).toContain('already happened');
  });
});
