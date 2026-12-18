/**
 * Retratos (D29): uno por personaje, pintado o subido; acompañan a las ilustraciones en las que sale
 * su personaje y, si el servicio no los acepta, va solo la descripción. Con pintores falsos.
 */
import { portraits } from '@gme/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageError, type ImageRequest } from '../src/modules/images/provider.ts';
import { STALE_MS } from '../src/modules/images/studio.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { painter, PNG } from './image-fixtures.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

interface Portrait {
  id: string;
  characterId: string;
  characterKind: string;
  characterName: string;
  description: string;
  style: string | null;
  status: string;
  error: string | null;
  service: string | null;
  imageAt: string | null;
  source: string;
  authorName: string | null;
}
interface Illustration {
  id: string;
  status: string;
  portraitIds: string[];
  portraitsSent: number;
}

const IMAGE = Buffer.from(PNG).toString('base64');

let t: TestApp;
let client: Client;
let adventureId: string;
let campaignId: string;
let berit: string;
let osric: string;

/** Cómo acaba el próximo encargo; si no se dice, bien. */
let outcome: ((order: ImageRequest) => Promise<{ image: Uint8Array }>) | null = null;
const openai = painter('openai', (order) => outcome?.(order) ?? Promise.resolve({ image: PNG }));
const ideogram = painter('ideogram', undefined, null);

const list = async () =>
  (
    await client.json<{ portraits: Portrait[] }>(
      client.get(api(`/campaigns/${campaignId}/portraits`)),
    )
  ).portraits;
const paint = (characterId: string, body: object = {}) =>
  client.post(api(`/campaigns/${campaignId}/portraits`), {
    characterId,
    description: 'Barba roja trenzada.',
    ...body,
  });
const upload = (characterId: string, body: object = {}) =>
  client.post(api(`/campaigns/${campaignId}/portraits/upload`), {
    characterId,
    image: IMAGE,
    ...body,
  });
const settled = (characterId: string) =>
  vi.waitFor(async () => {
    const found = (await list()).find((p) => p.characterId === characterId);
    if (!found || found.status === 'pending') throw new Error('Sigue pintándose');
    return found;
  });
const used = async () => (await client.json<{ used: number }>(client.get(api('/images')))).used;
/**
 * El próximo encargo espera a `release`: así la respuesta se lee mientras se pinta. Si acabara
 * solo, con Postgres de verdad podría guardarse antes de que la petición relea el retrato.
 */
const hold = (ends: () => Promise<{ image: Uint8Array }>) => {
  let release: () => void = () => undefined;
  outcome = () =>
    new Promise((resolve, reject) => {
      release = () => {
        ends().then(resolve, reject);
      };
    });
  return () => {
    release();
  };
};

async function illustrate(body: object): Promise<Illustration> {
  const created = await client.json<Illustration>(
    client.post(api(`/adventures/${adventureId}/illustrations`), body),
  );
  return vi.waitFor(async () => {
    const { illustrations } = await client.json<{ illustrations: Illustration[] }>(
      client.get(api(`/adventures/${adventureId}/illustrations`)),
    );
    const found = illustrations.find((i) => i.id === created.id);
    if (!found || found.status === 'pending') throw new Error('Sigue pintándose');
    return found;
  });
}

beforeAll(async () => {
  t = await createTestApp(
    {},
    { imageProviders: [openai, ideogram], fetchImage: () => Promise.resolve(PNG) },
  );
  client = new Client(t.app);
  await client.devLogin('Retratista');
  const created = await client.json<{ adventureId: string; campaign: { id: string } }>(
    client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'D&D 5e',
      genres: ['horror'],
      characters: [{ name: 'Berit', concept: 'enana guerrera' }],
      firstAdventure: { characters: ['Osric el Gris'], threads: ['Hallar la cripta'] },
    }),
  );
  adventureId = created.adventureId;
  campaignId = created.campaign.id;
  const campaign = await client.json<{ characters: { id: string }[] }>(
    client.get(api(`/campaigns/${campaignId}`)),
  );
  berit = campaign.characters[0]?.id ?? '';
  const { elements } = await client.json<{ elements: { id: string; kind: string }[] }>(
    client.get(api(`/campaigns/${campaignId}/elements`)),
  );
  osric = elements.find((e) => e.kind === 'character')?.id ?? '';
  const thread = elements.find((e) => e.kind === 'thread')?.id ?? '';
  expect((await paint(thread)).statusCode).toBe(404);
});
afterAll(() => t.close());
beforeEach(() => {
  outcome = null;
  openai.orders.length = 0;
  ideogram.orders.length = 0;
});

describe('el retrato', () => {
  it('se pinta en segundo plano, con su concepto y el estilo de la campaña', async () => {
    const release = hold(() => Promise.resolve({ image: PNG }));
    const response = await paint(berit);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json<Portrait>()).toMatchObject({
      characterId: berit,
      characterKind: 'player',
      characterName: 'Berit',
      status: 'pending',
      style: 'ink',
      service: 'openai',
      imageAt: null,
      authorName: 'Retratista',
    });
    release();
    const done = await settled(berit);
    expect(done).toMatchObject({ status: 'ready', error: null });
    expect(done.imageAt).not.toBeNull();
    expect(openai.orders[0]?.shape).toBe('square');
    expect(openai.prompts[0]).toContain('Character: enana guerrera. Barba roja trenzada.');
    const image = await client.get(api(`/portraits/${done.id}/image`));
    expect(image.headers['content-type']).toBe('image/png');
    expect([...image.rawPayload]).toEqual([...PNG]);
    expect(await used()).toBe(1);
  });

  it('el siguiente va a juego y, al repintar, el anterior se queda hasta que llega el nuevo', async () => {
    await paint(berit, { style: 'watercolor' });
    await settled(berit);
    expect((await paint(osric)).json<Portrait>().style).toBe('watercolor');
    const before = await settled(osric);
    expect(before.characterName).toBe('Osric el Gris');

    const count = await used();
    const refuse = hold(() => Promise.reject(new ImageError('refused', 'No lo pinta.', 400)));
    const again = (await paint(osric, { description: 'Capa gris.' })).json<Portrait>();
    expect(again).toMatchObject({ id: before.id, status: 'pending', imageAt: before.imageAt });
    refuse();
    expect(await settled(osric)).toMatchObject({
      status: 'failed',
      error: 'refused',
      imageAt: before.imageAt,
    });
    expect(await used()).toBe(count);
    expect((await client.get(api(`/portraits/${before.id}/image`))).statusCode).toBe(200);
  });

  it('mientras se pinta no se pide otro; si se sube uno, ese es el que queda', async () => {
    let finish: (painted: { image: Uint8Array }) => void = () => undefined;
    outcome = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    await paint(osric);
    const twice = await paint(osric);
    expect(twice.statusCode).toBe(409);
    expect(twice.body).toContain('ya se está pintando');

    const uploaded = (await upload(osric, { description: 'Canoso.' })).json<Portrait>();
    expect(uploaded).toMatchObject({ status: 'ready', service: null, style: null });
    finish({ image: Uint8Array.from([...PNG, 9]) });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const [image, now] = [
      await client.get(api(`/portraits/${uploaded.id}/image`)),
      await settled(osric),
    ];
    expect(image.rawPayload).toHaveLength(PNG.length);
    expect(now.imageAt).toBe(uploaded.imageAt);
  });

  it('cómo es se corrige sin repintar; subir otro no lo borra', async () => {
    const [portrait] = (await list()).filter((p) => p.characterId === osric);
    const id = portrait?.id ?? '';
    const patched = await client.patch(api(`/portraits/${id}`), { description: 'Muy alto.' });
    expect(patched.json<Portrait>()).toMatchObject({
      description: 'Muy alto.',
      imageAt: portrait?.imageAt,
    });
    expect((await upload(osric)).json<Portrait>().description).toBe('Muy alto.');
    expect((await upload(osric, { image: 'aG9sYQ==' })).statusCode).toBe(400);
  });

  it('uno que quedó colgado se puede volver a pedir', async () => {
    outcome = () => new Promise(() => undefined);
    await paint(osric);
    await t.handle.db
      .update(portraits)
      .set({ startedAt: new Date(Date.now() - STALE_MS - 1000) })
      .where(eq(portraits.elementId, osric));
    expect(await settled(osric)).toMatchObject({ status: 'failed', error: 'interrupted' });
    outcome = null;
    expect((await paint(osric, { description: 'Capa gris.' })).statusCode).toBe(200);
    expect(await settled(osric)).toMatchObject({ status: 'ready' });
  });
});

describe('en las ilustraciones', () => {
  it('van los de quienes se nombran, con su imagen y su aspecto', async () => {
    const done = await illustrate({ description: 'Osric entrega la llave a Berit.' });
    const order = openai.orders[0];
    expect(order?.references).toHaveLength(2);
    expect([...(order?.references?.[0]?.image ?? [])]).toEqual([...PNG]);
    expect(order?.prompt).toContain('- Berit: enana guerrera. Barba roja trenzada.');
    expect(order?.prompt).toContain('- Osric el Gris: Capa gris.');
    expect(order?.prompt).toContain(
      'Image 1 is a portrait of Berit; Image 2 is a portrait of Osric el Gris.',
    );
    expect(done).toMatchObject({ status: 'ready', portraitsSent: 2 });
    expect(done.portraitIds).toHaveLength(2);

    await illustrate({ description: 'Una cripta vacía.' });
    expect(openai.orders[1]?.references).toBeUndefined();
  });

  it('se pueden elegir a mano, o no mandar ninguno', async () => {
    const osricPortrait = (await list()).find((p) => p.characterId === osric)?.id ?? '';
    const description = 'Berit mira a un encapuchado.';
    const chosen = await illustrate({ description, portraits: [osricPortrait] });
    expect(chosen.portraitIds).toEqual([osricPortrait]);
    expect(openai.prompts[0]).toContain('Image 1 is a portrait of Osric el Gris.');
    // El concepto de un personaje jugador va siempre; el aspecto, solo con su retrato.
    expect(openai.prompts[0]).toContain('- Berit: enana guerrera.');
    expect(openai.prompts[0]).not.toContain('trenzada');

    const none = await illustrate({ description, portraits: [] });
    expect(none).toMatchObject({ portraitIds: [], portraitsSent: 0 });

    const foreign = await client.post(api(`/adventures/${adventureId}/illustrations`), {
      description,
      portraits: ['00000000-0000-4000-8000-000000000001'],
    });
    expect(foreign.statusCode).toBe(400);
  });

  it('un servicio que no los acepta recibe solo la descripción', async () => {
    const done = await illustrate({ description: 'Berit espera.', service: 'ideogram' });
    expect(ideogram.orders[0]?.references).toBeUndefined();
    expect(ideogram.prompts[0]).toContain('Barba roja trenzada');
    expect(ideogram.prompts[0]).not.toContain('Reference images');
    expect(done.portraitsSent).toBe(0);
    expect(done.portraitIds).toHaveLength(1);
  });

  it('si el servicio no entiende las imágenes, la pinta sin ellas y cobra una', async () => {
    outcome = ({ references }) =>
      references
        ? Promise.reject(new ImageError('failed', 'OpenAI respondió 400: invalid_image.', 400))
        : Promise.resolve({ image: PNG });
    const before = await used();
    const done = await illustrate({ description: 'Berit espera.' });
    expect(openai.orders).toHaveLength(2);
    expect(openai.prompts[1]).not.toContain('Reference images');
    expect(done).toMatchObject({ status: 'ready', portraitsSent: 0 });
    expect(await used()).toBe(before + 1);
  });

  it('un rechazo por sus normas no se repite', async () => {
    outcome = () => Promise.reject(new ImageError('refused', 'No lo pinta.', 400));
    expect(await illustrate({ description: 'Berit espera.' })).toMatchObject({ status: 'failed' });
    expect(openai.orders).toHaveLength(1);
  });
});

describe('Claude', () => {
  let call: (name: string, args: object) => Promise<string>;
  beforeAll(async () => {
    const { accessToken } = await connectMcp(t.app, client);
    call = async (name, args) =>
      toolText(
        await mcp(t.app, accessToken, 'tools/call', {
          name,
          arguments: { adventureId, ...args },
        }),
      );
  });

  it('ve quién tiene retrato y cómo es, y sus ilustraciones lo siguen', async () => {
    const state = await call('get_adventure_state', {});
    expect(state).toContain('"character":"Berit","appearance":"Barba roja trenzada."');
    const asked = await call('gm_illustrate', { description: 'Berit waits.', caption: 'Espera' });
    expect(asked).toContain('following 1 portrait');
  });

  it('retrata por el nombre; a quien ya tiene, solo si se lo piden', async () => {
    const again = await call('gm_portrait', { character: 'osric EL gris', appearance: 'A man.' });
    expect(again).toContain('ya tiene retrato');
    const replaced = await call('gm_portrait', {
      character: 'Osric el Gris',
      appearance: 'A tall man in a grey cloak.',
      replace: true,
    });
    expect(replaced).toContain('The portrait of Osric el Gris is being painted with openai');
    expect(await settled(osric)).toMatchObject({
      source: 'mcpClient',
      description: 'A tall man in a grey cloak.',
    });
    // La que hizo con otro conector sigue la misma regla, y no pasa por ningún servicio (D32).
    const orders = openai.orders.length;
    const made = {
      character: 'Osric el Gris',
      appearance: 'A tall man, one eye covered.',
      imageUrl: 'https://cdn.example/osric.png',
    };
    expect(await call('gm_portrait', made)).toContain('ya tiene retrato');
    expect(await call('gm_portrait', { ...made, replace: true })).toContain(
      'Saved as the portrait',
    );
    expect(await settled(osric)).toMatchObject({
      status: 'ready',
      source: 'mcpClient',
      service: null,
      description: 'A tall man, one eye covered.',
    });
    expect(openai.orders).toHaveLength(orders);
    const unknown = await call('gm_portrait', { character: 'Nadie', appearance: 'x' });
    expect(unknown).toContain('No hay ningún personaje');
    expect(unknown).toContain('Osric el Gris');
  });
});

describe('permisos y borrado', () => {
  it('quien no está en la campaña no ve nada', async () => {
    const [mine] = await list();
    const intruder = new Client(t.app);
    await intruder.devLogin('Intruso');
    for (const path of [
      `/campaigns/${campaignId}/portraits`,
      `/portraits/${mine?.id ?? ''}/image`,
    ]) {
      expect((await intruder.get(api(path))).statusCode, path).toBe(404);
    }
  });

  it('se quita, y al borrar a su personaje se va con él', async () => {
    const osricPortrait = (await list()).find((p) => p.characterId === osric)?.id ?? '';
    expect((await client.delete(api(`/portraits/${osricPortrait}`))).statusCode).toBe(200);
    await client.delete(api(`/characters/${berit}`));
    expect(await list()).toEqual([]);
  });
});
