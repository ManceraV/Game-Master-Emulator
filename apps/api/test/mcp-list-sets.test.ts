/** El agente separa las listas, elige las de la escena y ve qué hay en las demás (p. 169). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

let t: TestApp;
let client: Client;
let access: string;
let adventureId: string;

interface Line {
  elementId: string;
  name: string;
}
interface Data {
  events: { kind: string; interpretation: string | null }[];
  state: {
    characters: Line[];
    lists?: {
      listId: string;
      kind: string;
      name: string;
      inUse: boolean;
      elements?: Line[];
    }[];
  };
}

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  ({ accessToken: access } = await connectMcp(t.app, client));
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'La mazmorra',
    rpgSystem: 'Fate',
    genres: ['fantasy'],
    preset: 'narrative',
    characters: [{ name: 'Ilse', concept: 'Maga joven' }],
    firstAdventure: { threads: ['Bajar'], characters: ['La posadera', 'El carcelero'] },
  });
  adventureId = created.json<{ adventureId: string }>().adventureId;
  await client.post(api(`/adventures/${adventureId}/scenes/first`), {
    strategy: 'idea',
    idea: 'En la posada',
  });
});
afterAll(() => t.close());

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

describe('listas múltiples por MCP', () => {
  it('crea las listas y solo entonces las enseña en el estado', async () => {
    const before = await call('mythic_roll_on_list', { list: 'threads' });
    expect(before.data.state.lists).toBeUndefined();
    const created = await call('mythic_lists', {
      op: 'create',
      kinds: ['characters'],
      label: 'Mazmorra',
    });
    expect(created.isError).toBe(false);
    expect(created.data.state.lists?.map((l) => [l.kind, l.name, l.inUse])).toEqual([
      ['characters', 'main', true],
      ['characters', 'Mazmorra', false],
    ]);
    expect(created.data.events[0]?.interpretation).toContain('New empty lists');
  });

  it('mueve un personaje y empieza la escena con esa lista', async () => {
    const { data } = await call('mythic_update_list', {
      op: 'create',
      list: 'characters',
      name: 'La rata',
    });
    const [main, dungeon] = data.state.lists ?? [];
    const jailer = data.state.characters.find((c) => c.name === 'El carcelero');
    const moved = await call('mythic_lists', {
      op: 'move',
      elementId: jailer?.elementId,
      fromListId: main?.listId,
      toListId: dungeon?.listId,
    });
    expect(moved.data.state.lists?.[1]?.elements).toEqual([
      { elementId: jailer?.elementId, name: 'El carcelero' },
    ]);
    await call('mythic_end_scene', { summary: 'Bajo', pcInControl: true });
    const scene = await call('mythic_test_scene', {
      expectedScene: 'Las celdas',
      useLists: [dungeon?.listId],
    });
    expect(scene.data.events.map((e) => e.kind).slice(0, 2)).toEqual(['sceneTest', 'listSet']);
    expect(scene.data.state.characters.map((c) => c.name)).toEqual(['El carcelero']);
  });

  it('explica lo que falta cuando la petición no está completa', async () => {
    expect((await call('mythic_lists', { op: 'move' })).isError).toBe(true);
  });
});
