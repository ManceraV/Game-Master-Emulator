import type { AdventureState, OracleEvent } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';

type State = z.infer<typeof AdventureState>;
type Play = { events: OracleEvent[]; state: State };
type Kind = State['allLists'][number]['kind'];

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let state: State;

const post = (path: string, payload: unknown) =>
  client.post(api(`/adventures/${adventureId}${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await post(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  const body = response.json<Play>();
  state = body.state;
  return body;
}

const listOf = (kind: Kind, label: string | null) => {
  const found = state.allLists.find((l) => l.kind === kind && l.label === label);
  if (!found) throw new Error(`Falta la lista ${kind} «${String(label)}»`);
  return found;
};
const idOf = (name: string) => state.elements.find((e) => e.name === name)?.id ?? '';
const namesOn = (list: State['lists']['threads']) =>
  list.slots
    .filter((s) => s.elementId !== null && !s.crossedOut)
    .map((s) => state.elements.find((e) => e.id === s.elementId)?.name);

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Jugadora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'La ciudad y la mazmorra',
    rpgSystem: 'Fate',
    genres: ['fantasy'],
    preset: 'narrative',
    characters: [{ name: 'Ilse', concept: 'Exploradora' }],
    firstAdventure: {
      threads: ['Encontrar el Ojo', 'Pagar la deuda', 'Abrir la puerta sellada'],
      characters: ['La posadera', 'El carcelero de abajo'],
    },
  });
  expect(created.statusCode).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  await ok('/scenes/first', { strategy: 'idea', idea: 'En la posada' });
});
afterAll(() => t.close());

describe('listas múltiples (p. 169)', () => {
  it('una aventura nace con una lista por tipo, en uso y sin nombre', () => {
    expect(state.allLists.map((l) => [l.kind, l.label, l.main, l.inUse])).toEqual([
      ['threads', null, true, true],
      ['characters', null, true, true],
      ['features', null, true, true],
    ]);
  });

  it('crea una lista de hilos y otra de personajes con el mismo nombre, vacías y sin usar', async () => {
    const { events } = await ok('/list-sets', {
      op: 'create',
      kinds: ['threads', 'characters'],
      label: 'Mazmorra',
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('listSet');
    expect(listOf('threads', 'Mazmorra')).toMatchObject({ main: false, inUse: false });
    expect(namesOn(listOf('characters', 'Mazmorra'))).toEqual([]);
    const repeated = await post('/list-sets', {
      op: 'create',
      kinds: ['threads'],
      label: 'mazmorra',
    });
    expect(repeated.statusCode).toBe(409);
  });

  it('mueve lo de la mazmorra y copia lo que está en las dos', async () => {
    const characters = listOf('characters', null);
    await ok('/list-sets', {
      op: 'move',
      elementId: idOf('El carcelero de abajo'),
      fromListId: characters.id,
      toListId: listOf('characters', 'Mazmorra').id,
    });
    expect(namesOn(state.lists.characters)).toEqual(['La posadera']);
    expect(namesOn(listOf('characters', 'Mazmorra'))).toEqual(['El carcelero de abajo']);

    const threads = {
      fromListId: listOf('threads', null).id,
      toListId: listOf('threads', 'Mazmorra').id,
    };
    await ok('/list-sets', { op: 'copy', elementId: idOf('Encontrar el Ojo'), ...threads });
    await ok('/list-sets', { op: 'move', elementId: idOf('Abrir la puerta sellada'), ...threads });
    expect(namesOn(listOf('threads', 'Mazmorra'))).toEqual([
      'Encontrar el Ojo',
      'Abrir la puerta sellada',
    ]);
    expect(namesOn(state.lists.threads)).toEqual(['Encontrar el Ojo', 'Pagar la deuda']);
    // Repetir la copia no tiene efecto; pasar un hilo a una lista de personajes no se puede.
    const again = await post('/list-sets', {
      op: 'copy',
      elementId: idOf('Encontrar el Ojo'),
      ...threads,
    });
    expect(again.statusCode).toBe(409);
    const crossed = await post('/list-sets', {
      op: 'move',
      elementId: idOf('Pagar la deuda'),
      fromListId: threads.fromListId,
      toListId: listOf('characters', 'Mazmorra').id,
    });
    expect(crossed.statusCode).toBe(422);
  });

  it('la escena siguiente se juega con otras listas: de ellas salen los eventos', async () => {
    await ok('/scenes/current/end', { summary: 'Salgo', pcInControl: true, listUpdates: [] });
    const { events } = await ok('/scenes', {
      expectedScene: 'Bajo a la mazmorra',
      useLists: [listOf('threads', 'Mazmorra').id, listOf('characters', 'Mazmorra').id],
    });
    expect(events.map((e) => e.kind).slice(0, 2)).toEqual(['sceneTest', 'listSet']);
    expect(events[1]?.sceneId).toBe(state.currentScene?.id);
    expect(namesOn(state.lists.characters)).toEqual(['El carcelero de abajo']);
    const roll = await ok('/lists/roll', { list: 'characters' });
    const value = roll.events[0]?.value as { kind: string; elementId?: string };
    if (value.kind === 'element') expect(value.elementId).toBe(idOf('El carcelero de abajo'));
  });

  it('el cierre de escena edita las listas en uso', async () => {
    const { events } = await ok('/scenes/current/end', {
      summary: 'Encuentro al prisionero',
      pcInControl: false,
      listUpdates: [{ op: 'create', list: 'characters', name: 'El prisionero' }],
    });
    expect(namesOn(listOf('characters', 'Mazmorra'))).toEqual([
      'El carcelero de abajo',
      'El prisionero',
    ]);
    expect(namesOn(listOf('characters', null))).toEqual(['La posadera']);
    const end = events.find((e) => e.kind === 'sceneEnd');
    if (end?.kind !== 'sceneEnd') throw new Error('falta el cierre');
    expect(end.value.listChanges[0]?.listLabel).toBe('Mazmorra');
  });

  it('quita un hilo de todas las listas a la vez', async () => {
    await ok('/lists', {
      op: 'remove',
      list: 'threads',
      elementId: idOf('Encontrar el Ojo'),
      everywhere: true,
    });
    expect(namesOn(listOf('threads', null))).toEqual(['Pagar la deuda']);
    expect(namesOn(listOf('threads', 'Mazmorra'))).toEqual(['Abrir la puerta sellada']);
  });

  it('no se quita la principal ni una lista con un hilo que tiene marcador', async () => {
    const main = await post('/list-sets', { op: 'remove', listId: listOf('threads', null).id });
    expect(main.statusCode).toBe(409);
    await ok('/tracks', { op: 'create', threadId: idOf('Abrir la puerta sellada'), length: 10 });
    const guarded = await post('/list-sets', {
      op: 'remove',
      listId: listOf('threads', 'Mazmorra').id,
    });
    expect(guarded.statusCode).toBe(422);
  });

  it('las listas, la que está en uso y los marcadores pasan a la aventura siguiente', async () => {
    const next = await client.json<State>(
      client.post(api(`/campaigns/${campaignId}/adventures`), { carryOver: true }),
    );
    state = next;
    expect(listOf('threads', 'Mazmorra').inUse).toBe(true);
    expect(namesOn(listOf('threads', 'Mazmorra'))).toEqual(['Abrir la puerta sellada']);
    expect(namesOn(listOf('characters', null))).toEqual(['La posadera']);
    expect(next.tracks).toHaveLength(1);
  });

  it('al quitar una lista en uso vuelve la principal', async () => {
    const id = state.adventure.id;
    const response = await client.post(api(`/adventures/${id}/list-sets`), {
      op: 'remove',
      listId: listOf('characters', 'Mazmorra').id,
    });
    expect(response.statusCode).toBe(200);
    state = response.json<Play>().state;
    expect(namesOn(state.lists.characters)).toEqual(['La posadera']);
    expect(state.allLists.filter((l) => l.kind === 'characters')).toHaveLength(1);
  });
});
