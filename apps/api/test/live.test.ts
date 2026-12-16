/**
 * Tiempo real (D23): quien tiene la mesa abierta se entera al momento de lo que hacen los demás y
 * Claude. El canal solo dice que algo cambió; nunca lleva datos de la partida.
 */
import { LIVE_CLIENT_HEADER, LIVE_ROUTE, liveUrl } from '@gme/contracts';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp } from './mcp-helpers.ts';

let t: TestApp;
let base: string;
let owner: Client;
let campaignId: string;
let adventureId: string;
const open: AbortController[] = [];

beforeAll(async () => {
  t = await createTestApp();
  owner = new Client(t.app);
  await owner.devLogin('Ana');
  const created = await owner.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'Mesa viva',
    rpgSystem: 'Fate',
    genres: ['fantasy'],
    preset: 'classic',
    characters: [{ name: 'Ilse', concept: 'Maga' }],
  });
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  // Un flujo que no termina no se puede probar con `inject`: hace falta un puerto de verdad.
  base = await t.app.listen({ host: '127.0.0.1', port: 0 });
});
afterEach(() => {
  for (const controller of open.splice(0)) controller.abort();
});
afterAll(() => t.close());

/** Abre el canal y va juntando lo que llega. */
async function watch(client: Client, id = campaignId) {
  const controller = new AbortController();
  open.push(controller);
  const response = await fetch(base + liveUrl(id), {
    headers: client.cookie ? { cookie: client.cookie } : {},
    signal: controller.signal,
  });
  let text = '';
  const read = async () => {
    const decoder = new TextDecoder();
    for await (const chunk of response.body ?? []) text += decoder.decode(chunk as Uint8Array);
  };
  const ended = read().catch(() => undefined);
  const messages = () =>
    [...text.matchAll(/^data: (.*)$/gm)].map((m) => JSON.parse(m[1] ?? '') as unknown);
  return {
    response,
    messages,
    ended,
    stop: () => {
      controller.abort();
    },
  };
}

const eventually = (check: () => void) =>
  expect
    .poll(
      () => {
        check();
        return true;
      },
      { timeout: 2000, interval: 10 },
    )
    .toBe(true);

const ask = (headers: Record<string, string> = {}) =>
  owner.post(
    api(`/adventures/${adventureId}/fate-questions`),
    { question: '¿Llueve?', odds: 'likely' },
    headers,
  );

describe('canal en tiempo real', () => {
  it('avisa de una jugada y dice qué pestaña la hizo', async () => {
    const table = await watch(owner);
    expect(table.response.status).toBe(200);
    expect(table.response.headers.get('content-type')).toContain('text/event-stream');
    expect(table.response.headers.get('cache-control')).toContain('no-cache');
    expect(table.response.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect((await ask({ [LIVE_CLIENT_HEADER]: 'pestana-1' })).statusCode).toBe(200);
    await eventually(() => {
      expect(table.messages()).toEqual([{ by: 'pestana-1' }]);
    });
    // Un identificador con forma rara se ignora.
    await ask({ [LIVE_CLIENT_HEADER]: '<script>' });
    await eventually(() => {
      expect(table.messages()).toEqual([{ by: 'pestana-1' }, { by: null }]);
    });
  });

  it('las notas, los ajustes y quien se une también avisan; leer, no', async () => {
    const table = await watch(owner);
    await owner.get(api(`/adventures/${adventureId}`));
    await owner.get(api(`/campaigns/${campaignId}`));
    await owner.post(api(`/adventures/${adventureId}/journal`), { body: 'Una nota' });
    await owner.patch(api(`/campaigns/${campaignId}`), { title: 'Mesa muy viva' });
    const invite = await owner.post(api(`/campaigns/${campaignId}/invites`));
    const { token } = invite.json<{ token: string }>();
    const guest = new Client(t.app);
    await guest.devLogin('Beto');
    await guest.post(api('/invites/accept'), { token });
    await eventually(() => {
      expect(table.messages()).toHaveLength(4);
    });
  });

  it('lo que hace Claude por MCP llega sin pestaña; una jugada rechazada no avisa', async () => {
    const { accessToken } = await connectMcp(t.app, owner);
    const table = await watch(owner);
    const rejected = await owner.post(api(`/adventures/${adventureId}/scenes/current/end`), {
      summary: 'No hay escena',
      pcInControl: true,
      listUpdates: [],
    });
    expect(rejected.statusCode).toBe(409);
    await mcp(t.app, accessToken, 'tools/call', {
      name: 'get_adventure_state',
      arguments: { adventureId },
    });
    await mcp(t.app, accessToken, 'tools/call', {
      name: 'roll_dice',
      arguments: { adventureId, expression: '2d6' },
    });
    await eventually(() => {
      expect(table.messages()).toEqual([{ by: null }]);
    });
  });

  it('solo avisa a quien mira esa campaña, y solo entra quien es miembro', async () => {
    const other = await owner.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'Otra',
      rpgSystem: 'Fate',
      genres: [],
      preset: 'classic',
      characters: [],
    });
    const otherId = other.json<{ campaign: { id: string } }>().campaign.id;
    const table = await watch(owner, otherId);
    const mine = await watch(owner);
    await ask();
    await eventually(() => {
      expect(mine.messages()).toHaveLength(1);
    });
    expect(table.messages()).toEqual([]);

    const stranger = new Client(t.app);
    await stranger.devLogin('Carla');
    expect((await watch(stranger)).response.status).toBe(404);
    expect((await watch(new Client(t.app))).response.status).toBe(401);
    expect((await watch(owner, 'no-es-un-id')).response.status).toBe(404);
  });

  it('cada persona tiene un tope de canales: al pasarse se cierra el más antiguo', async () => {
    const first = await watch(owner);
    for (let i = 0; i < 12; i++) await watch(owner);
    await first.ended;
    await ask();
    expect(first.messages()).toEqual([]);
  });

  it('cerrar el servidor no se queda esperando a los canales abiertos', async () => {
    const app = await createTestApp();
    const client = new Client(app.app);
    await client.devLogin('Ana');
    const created = await client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'Corta',
      rpgSystem: 'Fate',
      genres: [],
      preset: 'classic',
      characters: [],
    });
    const id = created.json<{ campaign: { id: string } }>().campaign.id;
    const address = await app.app.listen({ host: '127.0.0.1', port: 0 });
    const response = await fetch(address + LIVE_ROUTE.replace(':campaignId', id), {
      headers: { cookie: client.cookie ?? '' },
    });
    const ended = response.text();
    await app.close();
    expect(await ended).toContain('retry: 2000');
  });
});
