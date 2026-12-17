/** Claude lleva un marcador de progreso por MCP: lo abre, anota avances, busca pistas y cierra. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

let t: TestApp;
let client: Client;
let access: string;
let adventureId: string;
let threadId: string;
let islandId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  ({ accessToken: access } = await connectMcp(t.app, client));
  const created = await client.post(api('/campaigns'), {
    kind: 'adventure',
    title: 'El Faro Apagado',
    rpgSystem: 'Fate',
    genres: ['mystery'],
    characters: [{ name: 'Oto', concept: 'Farero' }],
    firstAdventure: { threads: ['Quién apagó el faro', 'Huir de la isla'], characters: [] },
  });
  adventureId = created.json<{ adventureId: string }>().adventureId;
  const state = await client.json<{ elements: { id: string; name: string }[] }>(
    client.get(api(`/adventures/${adventureId}`)),
  );
  const id = (name: string) => state.elements.find((e) => e.name === name)?.id ?? '';
  threadId = id('Quién apagó el faro');
  islandId = id('Huir de la isla');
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
    progressTracks?: {
      trackId: string;
      thread: string;
      points: number;
      pendingConclusion?: boolean;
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

describe('Marcadores de progreso por MCP', () => {
  let trackId: string;

  it('abre el marcador y lo ve en el estado', async () => {
    const unclear = await call('mythic_track', { op: 'create', length: 10 });
    expect(unclear.text).toContain('Invalid arguments: threadId:');
    const opened = await call('mythic_track', { op: 'create', threadId, length: 10 });
    expect(opened.isError).toBe(false);
    trackId = opened.data.state.progressTracks?.[0]?.trackId ?? '';
    expect(opened.data.state.progressTracks?.[0]).toMatchObject({
      thread: 'Quién apagó el faro',
      points: 0,
    });
    expect(opened.data.events[0]?.interpretation).toContain('mythic_track_progress');
  });

  it('un avance que cruza la fase trae el Punto crítico con su pista', async () => {
    await call('mythic_start_first_scene', { strategy: 'idea', idea: 'Una noche sin luz' });
    const first = await call('mythic_track_progress', { trackId, points: 3 });
    expect(first.data.events.map((e) => e.kind)).toEqual(['trackProgress']);
    const second = await call('mythic_track_progress', { trackId, points: 3 });
    expect(second.data.events.map((e) => e.kind)).toEqual([
      'trackProgress',
      'randomEvent',
      'trackProgress',
    ]);
    expect(second.data.events[1]?.interpretation).toContain('Flashpoint of the progress track');
    expect(second.data.state.progressTracks?.[0]?.points).toBe(8);
  });

  it('la prueba de descubrimiento no baja de 50/50', async () => {
    const island = await call('mythic_track', { op: 'create', threadId: islandId, length: 20 });
    const islandTrack =
      island.data.state.progressTracks?.find((tr) => tr.thread === 'Huir de la isla')?.trackId ??
      '';
    const low = await mcp(t.app, access, 'tools/call', {
      name: 'mythic_discovery_check',
      arguments: { adventureId, trackId: islandTrack, odds: 'unlikely' },
    });
    expect(low.body).toMatch(/fiftyFifty|invalid/i);
    const check = await call('mythic_discovery_check', { trackId: islandTrack });
    expect(check.isError).toBe(false);
    expect(check.data.events[0]?.kind).toBe('discoveryCheck');
    expect(check.data.events[0]?.interpretation).toBeTruthy();
  });

  it('el progreso del cierre deja la Conclusión para la escena siguiente', async () => {
    const closed = await call('mythic_end_scene', {
      pcInControl: true,
      trackProgress: [{ trackId, points: 3 }],
    });
    expect(closed.isError).toBe(false);
    expect(closed.data.state.progressTracks?.find((tr) => tr.trackId === trackId)).toMatchObject({
      points: 10,
      pendingConclusion: true,
    });
    const next = await call('mythic_test_scene', { expectedScene: 'Subimos al faro' });
    expect(next.data.events.map((e) => e.kind)).toEqual(['sceneTest', 'randomEvent']);
    expect(next.data.events[0]?.interpretation).toContain('Not tested');
    expect(next.data.events[1]?.interpretation).toContain('Conclusion of the progress track');
  });
});
