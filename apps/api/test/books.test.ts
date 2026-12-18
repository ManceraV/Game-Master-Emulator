/**
 * Aventuras pre-hechas (D35, docs/13): la biblioteca, empezar desde ella y jugarla sin Claude. Usa la
 * aventura de ejemplo del repositorio, inventada para la app.
 *
 * Lo más importante es lo que no pasa: nada del libro llega al navegador hasta que la mesa lo
 * descubre, y lo que sabe el GM solo lo ve quien subió la aventura.
 */
import { type BookPlay, buildPath, type EndpointName, endpoints } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { molino, uploadBook } from './book-fixtures.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

type Book = ReturnType<typeof molino>;
interface Company {
  heroes: { name: string; id: string }[];
  region: string;
  journey: { terrain: string[]; regions?: string[]; hexes: number } | null;
  council: { goal: string } | null;
  combat: {
    foes: { name: string; stats: { endurance: number; might: number; poolMax: number } }[];
    fit?: { heroes: number; table: number; missing: number; weakened: number } | null;
  } | null;
}
interface Problems {
  error: { message: string; details: { problems: { path: string; message: string }[] } };
}

let t: TestApp;
let owner: Client;
let player: Client;
let stranger: Client;
let bookId = '';
let campaignId = '';
let adventureId = '';

beforeAll(async () => {
  t = await createTestApp();
  owner = new Client(t.app);
  player = new Client(t.app);
  stranger = new Client(t.app);
  await owner.devLogin('Dueña');
  await player.devLogin('Jugador');
  await stranger.devLogin('Ajena');
});
afterAll(() => t.close());

const clone = (): Book => structuredClone(molino());

/** Recorre el archivo y devuelve todos los textos de una lista de campos. */
function texts(value: unknown, fields: ReadonlySet<string>, out: string[] = []): string[] {
  if (Array.isArray(value)) for (const item of value) texts(item, fields, out);
  else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (fields.has(key) && typeof v === 'string') out.push(v);
      else if (fields.has(key) && Array.isArray(v)) {
        out.push(...v.filter((s): s is string => typeof s === 'string'));
      } else texts(v, fields, out);
    }
  }
  return out;
}

/**
 * Lo que la mesa no debe ver al empezar: notas del GM, títulos y resúmenes de escena, lo que cuentan
 * las pistas, lo que sale en las tablas, las cartas aún sin enseñar y las escenas a las que no han
 * llegado. Solo los textos largos, para no confundir una palabra suelta con una fuga.
 */
function secrets(book: Book, except: readonly string[] = []): string[] {
  const all = [
    ...texts(book['gm'], new Set(['background', 'guidance', 'smallTable'])),
    ...texts(book, new Set(['gm', 'portrayal', 'summary', 'failure', 'great'])),
    ...texts(book['scenes'], new Set(['title', 'text', 'read'])),
    ...texts(book['tables'], new Set(['text'])),
    ...texts(book['handouts'], new Set(['text'])),
  ];
  return [...new Set(all)].filter((s) => s.length >= 15 && !except.includes(s));
}

const startRead = (book: Book) =>
  (book['scenes'] as { key: string; read: string[] }[]).find((s) => s.key === 'fonda')?.read ?? [];

/** Todas las respuestas GET que puede pedir el navegador de esta campaña y esta aventura. */
async function everything(client: Client): Promise<string> {
  const ids = { campaignId, adventureId };
  const names = (Object.keys(endpoints) as EndpointName[]).filter((name) => {
    const def = endpoints[name];
    const params = [...def.path.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1] ?? '');
    return (
      def.method === 'GET' &&
      name !== 'getBookNotes' &&
      params.every((p) => p === 'campaignId' || p === 'adventureId')
    );
  });
  expect(names).toEqual(expect.arrayContaining(['getBookPlay', 'getAdventure', 'listEvents']));
  const bodies = await Promise.all(
    names.map(async (name) => {
      const response = await client.get(buildPath(endpoints[name].path, ids));
      expect(response.statusCode, `${name}: ${response.body}`).toBeLessThan(500);
      return response.body;
    }),
  );
  return bodies.join('\n');
}

function expectHidden(body: string, hidden: readonly string[]) {
  const leaked = hidden.filter((s) => body.includes(s) || body.includes(JSON.stringify(s)));
  expect(leaked).toEqual([]);
}

const play = (client: Client = owner) =>
  client.json<BookPlay>(client.get(api(`/adventures/${adventureId}/book`)));
async function step(path: string, body: unknown = {}, client: Client = owner) {
  const response = await client.post(api(`/adventures/${adventureId}/book${path}`), body);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<BookPlay>();
}
interface State {
  adventure: { title: string };
  book?: boolean;
  ruleSettings: { preparedAdventure: { enabled: boolean } };
  lists: Record<string, { slots: { elementId: string | null }[] }>;
  elements: { id: string; name: string }[];
}
/** Los nombres de una lista de la aventura. */
async function listed(kind: string): Promise<string[]> {
  const state = await owner.json<State>(owner.get(api(`/adventures/${adventureId}`)));
  return (state.lists[kind]?.slots ?? []).flatMap(
    (s) => state.elements.find((e) => e.id === s.elementId)?.name ?? [],
  );
}

async function endCombat() {
  const response = await owner.post(api(`/adventures/${adventureId}/tor/combat/end`), {});
  expect(response.statusCode, response.body).toBe(200);
}

const company = () => owner.json<Company>(owner.get(api(`/campaigns/${campaignId}/tor`)));

describe('La biblioteca', () => {
  it('rechaza lo que no es una aventura y dice qué falla de una que lo es', async () => {
    const other = await owner.post(api('/library'), { file: { title: 'x' } });
    expect(other.statusCode).toBe(400);
    expect(other.json<Problems>().error.message).toMatch(/no es una aventura/);

    const newer = await owner.post(api('/library'), { file: { ...clone(), version: 99 } });
    expect(newer.json<Problems>().error.message).toMatch(/más nueva/);

    // Lo que no encaja con el formato, nombrando las cosas por su clave.
    const shapeless = clone();
    (shapeless['scenes'] as { exits: { to: string }[] }[])[0]?.exits.push({ to: 'subida' });
    const shape = await owner.post(api('/library'), { file: shapeless });
    expect(shape.statusCode).toBe(400);
    expect(shape.json<Problems>().error.details.problems).toEqual([
      expect.objectContaining({ path: 'scenes.fonda.exits.1.label' }),
    ]);

    // Y lo que el formato no ve: enlaces rotos, escenas a las que no se llega…
    const broken = clone();
    (broken['scenes'] as { exits: { to: string; label: string }[] }[])[0]?.exits.push({
      to: 'no-existe',
      label: 'Por aquí',
    });
    broken['start'] = 'subida';
    const links = await owner.post(api('/library'), { file: broken });
    expect(links.statusCode).toBe(400);
    expect(links.json<Problems>().error.details.problems).toEqual(
      expect.arrayContaining([
        { path: 'scenes.fonda.exits.1', message: 'No existe «no-existe» en scenes.' },
        { path: 'scenes.fonda', message: 'No se llega a ella desde el principio.' },
      ]),
    );
  });

  it('guarda una y de ella solo enseña la ficha', async () => {
    bookId = await uploadBook(owner);
    const { books } = await owner.json<{ books: Record<string, unknown>[] }>(
      owner.get(api('/library')),
    );
    expect(books).toHaveLength(1);
    expect(books[0]).toMatchObject({
      id: bookId,
      title: 'El molino que no duerme',
      ruleset: 'tor-strider',
      heroes: { min: 3, max: 4 },
      scenes: 7,
      images: 2,
      pregens: [expect.objectContaining({ key: 'lino' }), expect.objectContaining({ key: 'runa' })],
      playing: [],
    });
    expectHidden(JSON.stringify(books), secrets(molino()));
  });

  it('no la guarda dos veces: la misma aventura se reemplaza', async () => {
    const again = await owner.post(api('/library'), { file: clone() });
    expect(again.statusCode).toBe(409);
    expect(again.json<{ error: { details: { bookId: string } } }>().error.details.bookId).toBe(
      bookId,
    );

    const other = { ...clone(), key: 'otra-aventura' };
    const wrong = await owner.post(api(`/library/${bookId}/file`), { file: other });
    expect(wrong.statusCode).toBe(409);

    const fixed = { ...clone(), title: 'El molino que nunca duerme' };
    const replaced = await owner.post(api(`/library/${bookId}/file`), { file: fixed });
    expect(replaced.statusCode, replaced.body).toBe(200);
    expect(replaced.json<{ title: string }>().title).toBe('El molino que nunca duerme');
    await owner.post(api(`/library/${bookId}/file`), { file: clone() });
  });

  it('es de cada cuenta: otra no la ve, ni la usa, ni la cambia', async () => {
    const { books } = await stranger.json<{ books: unknown[] }>(stranger.get(api('/library')));
    expect(books).toEqual([]);
    const start = await stranger.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'Robada',
      rpgSystem: 'The One Ring 2e',
      ruleset: 'tor-strider',
      firstAdventure: { book: { bookId } },
    });
    expect(start.statusCode).toBe(404);
    expect((await stranger.post(api(`/library/${bookId}/file`), { file: {} })).statusCode).toBe(
      404,
    );
    expect((await stranger.delete(api(`/library/${bookId}`))).statusCode).toBe(404);
  });

  it('una aventura de The One Ring no se empieza en una campaña de otro juego', async () => {
    const response = await owner.post(api('/campaigns'), {
      kind: 'oneShot',
      title: 'Otra cosa',
      rpgSystem: 'Mothership',
      firstAdventure: { book: { bookId } },
    });
    expect(response.statusCode).toBe(409);
    expect(response.json<Problems>().error.message).toMatch(/The One Ring/);
  });
});

describe('Empezar desde la biblioteca', () => {
  it('crea la campaña con la aventura, sus listas, sus reglas y el héroe elegido', async () => {
    const created = await owner.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'Vado Quedo',
      rpgSystem: 'The One Ring 2e',
      ruleset: 'tor-strider',
      firstAdventure: { book: { bookId, pregens: ['lino'] } },
    });
    expect(created.statusCode, created.body).toBe(201);
    ({
      campaign: { id: campaignId },
      adventureId,
    } = created.json<{ campaign: { id: string }; adventureId: string }>());
    await owner.patch(api(`/campaigns/${campaignId}/tor`), { useFortuneTables: false });

    const state = await owner.json<State>(owner.get(api(`/adventures/${adventureId}`)));
    expect(state.adventure.title).toBe('El molino que no duerme');
    expect(state.book).toBe(true);
    expect(state.ruleSettings.preparedAdventure.enabled).toBe(true);
    expect(await listed('threads')).toContain('Averiguar por qué gira el molino');
    expect(await listed('characters')).toContain('Nerea, la fondera de Vado Quedo');
    expect(await listed('features')).toContain('Monedas demasiado nuevas');

    const { heroes } = await company();
    expect(heroes.map((h) => h.name)).toEqual(['Lino Zarzal']);
    const { books } = await owner.json<{ books: { playing: unknown[] }[] }>(
      owner.get(api('/library')),
    );
    expect(books[0]?.playing).toEqual([
      { adventureId, title: 'El molino que no duerme', campaign: 'Vado Quedo' },
    ]);
  });

  it('se puede unir alguien más a la mesa', async () => {
    const { token } = await owner.json<{ token: string }>(
      owner.post(api(`/campaigns/${campaignId}/invites`)),
    );
    expect((await player.post(api('/invites/accept'), { token })).statusCode).toBe(200);
  });

  it('la mesa ve la primera escena y nada más', async () => {
    const now = await play(player);
    expect(now.book).toMatchObject({ title: 'El molino que no duerme', mine: false });
    expect((await play()).book?.mine).toBe(true);
    expect(now.scene).toMatchObject({
      key: 'fonda',
      label: 'La fonda del Vado',
      part: '1. Vado Quedo',
      read: startRead(molino()),
      exits: [],
    });
    // «Preguntar quién paga» espera a que se sepa lo de las monedas.
    expect(now.scene?.clues.map((c) => [c.key, c.result])).toEqual([
      ['cartel', null],
      ['monedas', null],
    ]);
    expect(now.reveals.map((r) => [r.kind, r.key])).toEqual([['scene', 'fonda']]);

    const hidden = secrets(molino(), startRead(molino()));
    expect(hidden.length).toBeGreaterThan(40);
    expectHidden(await everything(owner), hidden);
    expectHidden(await everything(player), hidden);
  });

  it('lo que sabe el GM es solo de quien subió la aventura', async () => {
    const notes = await owner.json<{ scene: string; gm: string; entries: { kind: string }[] }>(
      owner.get(api(`/adventures/${adventureId}/book/notes`)),
    );
    expect(notes.scene).toBe('Nerea necesita a alguien');
    expect(notes.gm).toMatch(/Nadie en la sala/);
    expect(notes.entries.map((e) => e.kind)).toEqual(
      expect.arrayContaining(['clue', 'place', 'character']),
    );
    const theirs = await player.get(api(`/adventures/${adventureId}/book/notes`));
    expect(theirs.statusCode).toBe(403);
    expect(theirs.body).not.toMatch(/Nadie en la sala/);
  });
});

describe('Jugar sin Claude', () => {
  it('no se puede saltar a una escena que no está a la vista', async () => {
    const response = await player.post(api(`/adventures/${adventureId}/book/move`), {
      to: 'taller',
    });
    expect(response.statusCode).toBe(409);
  });

  it('una pista se abre con lo que salió y trae sus cartas y sus caminos', async () => {
    const after = await step('/clues/cartel', {}, player);
    expect(after.scene?.exits).toEqual([
      { to: 'subida', label: 'Subir hacia el molino', visited: false },
    ]);
    const handout = after.reveals.find((r) => r.kind === 'handout');
    expect(handout).toMatchObject({ key: 'cartel', title: 'El cartel de la fonda' });
    expect(handout?.illustrationId).toBeTruthy();
    expect(after.reveals.find((r) => r.kind === 'clue')).toMatchObject({
      key: 'fonda/cartel',
      result: 'success',
    });
  });

  it('fallar no abre lo que viene detrás, y conseguirlo después sí', async () => {
    const failed = await step('/clues/monedas', { result: 'failure' }, player);
    const card = failed.reveals.find((r) => r.key === 'fonda/monedas');
    expect(card?.result).toBe('failure');
    expect(card?.text).toMatch(/tapa las/);
    expect(failed.scene?.clues.map((c) => c.key)).not.toContain('quien-paga');

    const great = await step('/clues/monedas', { result: 'great' }, player);
    expect(great.reveals.filter((r) => r.key === 'fonda/monedas')).toHaveLength(1);
    expect(great.reveals.find((r) => r.key === 'fonda/monedas')?.text).toMatch(/pesan de menos/);
    expect(great.scene?.clues.map((c) => c.key)).toContain('quien-paga');

    // Lo sabido no se olvida: un fallo después no lo tapa.
    const again = await step('/clues/monedas', { result: 'failure' }, player);
    expect(again.reveals.find((r) => r.key === 'fonda/monedas')?.result).toBe('great');

    expect(await listed('threads')).toContain('Seguir el rastro de las monedas falsas');
  });

  it('lo descubierto se ve; lo demás sigue oculto', async () => {
    const book = molino();
    const known = [
      ...startRead(book),
      'Hay monedas demasiado nuevas. El borde es perfecto: no las ha tocado casi nadie.',
      'Además pesan de menos. Son falsas, y quien las hizo tiene una buena fragua.',
      'Nerea ofrece dos noches y cena a quien suba al molino de Cerro Pelado. Lleva una semana clavado y nadie se ha ofrecido.',
      'SE BUSCA quien suba al molino de Cerro Pelado y vuelva. Dos noches pagadas y la cena. Preguntar en la barra.',
    ];
    const body = await everything(player);
    for (const text of known) expect(body).toContain(JSON.stringify(text).slice(1, -1));
    // El fallo se vio, pero lo tapó el gran éxito.
    const failure = 'Nerea tapa las monedas con el trapo y cambia de tema.';
    expectHidden(body, secrets(book, [...known, failure]));
  });

  it('sigue por un camino a la vista y tira en la tabla de la escena', async () => {
    const moved = await step('/move', { to: 'subida' }, player);
    expect(moved.scene?.key).toBe('subida');
    expect(moved.visited.map((v) => v.key)).toEqual(['fonda', 'subida']);
    expect(moved.scene?.tables).toEqual([
      { key: 'encuentros', label: 'Encuentros en la subida', die: 'd6' },
    ]);
    // Se tira hasta que sale el puente, que se abre como camino.
    let rolled = moved;
    for (let i = 0; i < 30 && !rolled.scene?.exits.some((e) => e.to === 'puente'); i++) {
      rolled = await step('/tables/encuentros');
    }
    expect(rolled.scene?.exits.map((e) => e.to)).toEqual(['patio', 'puente']);
    const last = rolled.reveals.filter((r) => r.kind === 'table').at(-1);
    expect(last?.title).toMatch(/^Encuentros en la subida: [12]$/);
    expect(last?.text).toMatch(/puente de tablas/);
  });

  it('el viaje del libro lleva su terreno y sus regiones', async () => {
    const response = await player.post(
      api(`/adventures/${adventureId}/book/journeys/a-cerro-pelado`),
    );
    expect(response.statusCode, response.body).toBe(200);
    const { journey, region } = response.json<Company>();
    expect(journey?.terrain).toEqual(['road', 'road', 'road', 'hard', 'hard']);
    expect(journey?.regions).toEqual(['border', 'border', 'border', 'wild', 'wild']);
    expect(region).toBe('border');
    await owner.patch(api(`/campaigns/${campaignId}/tor`), { journey: null });
  });

  it('volver atrás devuelve la escena de entonces, pero no olvida lo descubierto', async () => {
    // Una jugada que cambia algo guarda cómo estaba todo, también por dónde iban.
    const eye = await owner.post(api(`/adventures/${adventureId}/tor/eye`), { delta: 1 });
    expect(eye.statusCode, eye.body).toBe(200);
    const moved = await step('/move', { to: 'puente' });
    const back = await owner.post(api(`/adventures/${adventureId}/backtrack`), {
      to: 'lastPlay',
      reason: 'Prueba',
    });
    expect(back.statusCode, back.body).toBe(200);
    const after = await play();
    expect(after.scene?.key).toBe('subida');
    expect(after.reveals).toEqual(moved.reveals);
  });

  it('el consejo del libro empieza con su meta y su Resistencia', async () => {
    await step('/move', { to: 'patio' }, player);
    const council = await step('/councils/con-hilda', {}, player);
    expect(council.scene?.key).toBe('patio');
    expect((await company()).council).toMatchObject({
      goal: 'Que Hilda les cuente qué pasa en el molino',
    });
    expect(
      (await owner.post(api(`/adventures/${adventureId}/tor/council/end`), {})).statusCode,
    ).toBe(200);
  });

  it('un combate para más héroes se ajusta, y el ajuste se puede quitar', async () => {
    await step('/clues/verdad', {}, player);
    const at = await step('/move', { to: 'taller' }, player);
    const fight = at.scene?.combats.find((c) => c.key === 'el-taller');
    expect(fight?.fit).toEqual({ heroes: 1, table: 3, booked: 3, foes: 1 });
    // «Suben más desde el sótano» es por héroe: con uno ya está a la medida.
    expect(at.scene?.combats.find((c) => c.key === 'los-del-sotano')?.fit).toBeNull();

    await step('/combats/el-taller', {}, player);
    let { combat } = await company();
    expect(combat?.foes.map((f) => f.name)).toEqual(['Brasa']);
    expect(combat?.foes[0]?.stats).toMatchObject({ endurance: 12, poolMax: 3, might: 1 });
    expect(combat?.fit).toEqual({ heroes: 1, table: 3, missing: 2, weakened: 1 });
    expect(JSON.stringify(combat)).not.toMatch(/Salteador/);

    await step('/combats/los-del-sotano', {}, player);
    ({ combat } = await company());
    expect(combat?.foes.map((f) => f.name)).toEqual(['Brasa', 'Salteador']);

    const undo = await player.post(api(`/adventures/${adventureId}/tor/combat/unadjust`));
    expect(undo.statusCode, undo.body).toBe(200);
    ({ combat } = await company());
    expect(combat?.foes.map((f) => f.name)).toEqual([
      'Brasa',
      'Salteador',
      'Salteador',
      'Salteador',
    ]);
    expect(combat?.foes[0]?.stats).toMatchObject({ endurance: 18, poolMax: 4 });
    expect(combat?.fit ?? null).toBeNull();
    const events = await owner.json<{
      events: { value: { action?: string; adjusted?: unknown } }[];
    }>(owner.get(api(`/adventures/${adventureId}/events`)));
    expect(events.events.some((e) => e.value.action === 'combatStart' && e.value.adjusted)).toBe(
      true,
    );
    await endCombat();
  });

  it('sin ajuste, el combate es el del libro', async () => {
    await step('/combats/el-taller', { adjust: false }, player);
    const { combat } = await company();
    expect(combat?.foes).toHaveLength(3);
    expect(combat?.fit ?? null).toBeNull();
    await endCombat();
  });

  it('un mapa del GM no se puede enseñar ni pedir sin ser quien subió la aventura', async () => {
    const notes = await owner.json<{ entries: { kind: string; image: string | null }[] }>(
      owner.get(api(`/adventures/${adventureId}/book/notes`)),
    );
    // El plano está en el patio; desde el taller no aparece.
    expect(notes.entries.some((e) => e.image)).toBe(false);
    const path = `/adventures/${adventureId}/book/images/plano`;
    expect((await owner.get(api(path))).statusCode).toBe(200);
    expect((await owner.get(api(path))).headers['cache-control']).toMatch(/no-store/);
    expect((await player.get(api(path))).statusCode).toBe(403);
    expect((await stranger.get(api(path))).statusCode).toBe(404);
  });

  it('al borrarla de la biblioteca, la partida conserva lo descubierto', async () => {
    const before = await play(player);
    expect((await owner.delete(api(`/library/${bookId}`))).statusCode).toBe(200);
    const after = await play(player);
    expect(after.book).toBeNull();
    expect(after.scene).toBeNull();
    expect(after.reveals).toEqual(before.reveals);
    const response = await player.post(api(`/adventures/${adventureId}/book/move`), {
      to: 'amanecer',
    });
    expect(response.statusCode).toBe(409);
  });
});

describe('Otros sistemas', () => {
  it('un combate se enseña como tarjeta, con cuántos son', async () => {
    const book: Book = {
      ...clone(),
      key: 'molino-generico',
      ruleset: 'generic',
      system: 'Cualquiera',
      journeys: [],
      councils: [],
      pregens: [{ key: 'lino', name: 'Lino', concept: 'Curioso.' }],
      adversaries: [
        { key: 'salteador', name: 'Salteador', sheet: 'Garrote, poca paciencia.' },
        { key: 'jefe', name: 'Brasa', sheet: 'Martillo.' },
      ],
    };
    for (const scene of book['scenes'] as { journeys?: string[]; councils?: string[] }[]) {
      scene.journeys = [];
      scene.councils = [];
    }
    const id = await uploadBook(owner, book);
    const created = await owner.post(api('/campaigns'), {
      kind: 'oneShot',
      title: 'Genérica',
      rpgSystem: 'Cualquiera',
      firstAdventure: { book: { bookId: id, pregens: ['lino'] } },
    });
    expect(created.statusCode, created.body).toBe(201);
    const { campaign, adventureId: generic } = created.json<{
      campaign: { characters: { name: string }[] };
      adventureId: string;
    }>();
    expect(campaign.characters.map((c) => c.name)).toEqual(['Lino']);
    const base = `/adventures/${generic}/book`;
    await owner.post(api(`${base}/clues/cartel`));
    await owner.post(api(`${base}/move`), { to: 'subida' });
    await owner.post(api(`${base}/move`), { to: 'patio' });
    const response = await owner.post(api(`${base}/combats/la-ronda`), {});
    expect(response.statusCode, response.body).toBe(200);
    const card = response.json<BookPlay>().reveals.find((r) => r.kind === 'combat');
    expect(card).toMatchObject({ title: 'Plantar cara a quienes rondan el patio' });
    expect(card?.text).toMatch(/1 × Salteador\nGarrote/);
  });
});

describe('Un héroe pregenerado con su hoja del libro', () => {
  interface Hero {
    id: string;
    name: string;
    build: Record<string, unknown>;
    sheet: { skills: Record<string, { favoured: boolean }> };
    problems: unknown[];
  }
  const heroes = async (id: string) =>
    (await owner.json<{ heroes: Hero[] }>(owner.get(api(`/campaigns/${id}/tor`)))).heroes;

  it('trae su Experiencia y su habilidad Favorecida de más, y editarlo no las quita ni las pone', async () => {
    const book: Book = { ...clone(), key: 'molino-hoja' };
    const pregens = book['pregens'] as { tor: { build: Record<string, unknown> } }[];
    const lino = pregens[0]?.tor.build ?? {};
    // 11 puntos: en una Compañía de tres o más héroes solo hay 10.
    lino['experienceSkills'] = { lore: 2, awareness: 2 };
    lino['fromBook'] = { experience: 11, favoured: ['athletics'] };
    const id = await uploadBook(owner, book);
    const created = await owner.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La hoja del libro',
      rpgSystem: 'The One Ring 2e',
      ruleset: 'tor-strider',
      firstAdventure: { book: { bookId: id, pregens: ['lino', 'runa'] } },
    });
    expect(created.statusCode, created.body).toBe(201);
    const campaign = created.json<{ campaign: { id: string } }>().campaign.id;
    // Crear un héroe a mano no acepta lo que trae la hoja de un libro.
    const create = (experienceSkills: Record<string, number>) =>
      owner.post(api(`/campaigns/${campaign}/tor/heroes`), {
        playerName: 'Ana',
        build: {
          ...lino,
          name: 'Otra',
          experienceSkills,
          fromBook: { experience: 20, favoured: ['awe'] },
        },
      });
    expect((await create({ lore: 2, awareness: 2 })).statusCode).toBe(422);
    expect((await create({ lore: 2 })).statusCode).toBe(201);

    // Con tres héroes, la Compañía tiene 10 puntos: al del libro le valen sus 11.
    const [book1, , other] = await heroes(campaign);
    expect(book1?.sheet.skills['athletics']?.favoured).toBe(true);
    expect(book1?.problems).toEqual([]);
    expect(other?.build['fromBook']).toBeNull();
    expect(other?.sheet.skills['awe']?.favoured).toBe(false);

    const plain = Object.fromEntries(
      Object.entries(book1?.build ?? {}).filter(([key]) => key !== 'fromBook'),
    );
    const edited = await owner.patch(api(`/campaigns/${campaign}/tor/heroes/${book1?.id ?? ''}`), {
      build: { ...plain, name: 'Lino el del libro' },
    });
    expect(edited.statusCode, edited.body).toBe(200);
    const [after] = await heroes(campaign);
    expect(after?.name).toBe('Lino el del libro');
    expect(after?.build['fromBook']).toEqual({ experience: 11, favoured: ['athletics'] });
    expect(after?.sheet.skills['athletics']?.favoured).toBe(true);
    expect(after?.problems).toEqual([]);
  });
});
