/**
 * Ciclo de la partida por MCP: Claude crea la campaña, juega, corrige con un retcon, lleva
 * personajes, notas y listas, cierra la aventura y empieza la siguiente.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

let t: TestApp;
let client: Client;
let access: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  ({ accessToken: access } = await connectMcp(t.app, client));
});
afterAll(() => t.close());

const call = async (name: string, args: Record<string, unknown>) => {
  const response = await mcp(t.app, access, 'tools/call', { name, arguments: args });
  const text = toolText(response);
  const isError = response.json<{ result: { isError?: boolean } }>().result.isError === true;
  // `ok()`: la frase, una línea en blanco y los datos en JSON (sin saltos de línea).
  const json = text.includes('\n\n') ? text.slice(text.lastIndexOf('\n\n') + 2) : '{}';
  return { text, isError, data: (isError ? {} : JSON.parse(json)) as Record<string, unknown> };
};

interface Explained {
  id: string;
  seq: number;
  kind: string;
  retconned?: string;
}

describe('Claude lleva la campaña de principio a fin', () => {
  it('lista las tools, el prompt de TOR y su guía', async () => {
    const tools = (await mcp(t.app, access, 'tools/list')).json<{
      result: { tools: { name: string }[] };
    }>().result.tools;
    expect(tools.map((x) => x.name)).toEqual(
      expect.arrayContaining([
        'create_campaign',
        'start_adventure',
        'update_adventure',
        'read_events',
        'retcon',
        'add_player_character',
        'update_player_character',
        'remove_player_character',
        'edit_journal_note',
        'delete_journal_note',
        'mythic_edit_list_entry',
        'mythic_npc_statistic',
        'mythic_set_chaos',
        'tor_retire_hero',
      ]),
    );
    const prompts = (await mcp(t.app, access, 'prompts/list')).json<{
      result: { prompts: { name: string }[] };
    }>().result.prompts;
    expect(prompts.map((p) => p.name)).toEqual(
      expect.arrayContaining(['run_session', 'tor_session']),
    );
    const prompt = (await mcp(t.app, access, 'prompts/get', { name: 'tor_session' })).json<{
      result: { messages: { content: { text: string } }[] };
    }>().result.messages;
    expect(prompt[0]?.content.text).toContain('tor_get_company');
    const resources = (await mcp(t.app, access, 'resources/list')).json<{
      result: { resources: { uri: string }[] };
    }>().result.resources;
    expect(resources.map((r) => r.uri)).toEqual(
      expect.arrayContaining(['gme://guide', 'gme://tor-guide']),
    );
  });

  it('una campaña genérica: crear, jugar, corregir y pasar a la siguiente aventura', async () => {
    const missing = await call('create_campaign', { title: 'Sin sistema' });
    expect(missing.isError).toBe(true);

    const created = await call('create_campaign', {
      title: 'La Torre Hundida',
      rpgSystem: 'D&D 5e',
      genres: ['fantasy'],
      characters: [{ name: 'Kael', concept: 'Explorador' }],
      firstAdventure: { threads: ['Encontrar el mapa'], characters: ['La bruja del pantano'] },
    });
    expect(created.isError).toBe(false);
    const campaignId = created.data['campaignId'] as string;
    const adventureId = created.data['adventureId'] as string;

    // Personajes y listas.
    const state = await call('get_adventure_state', { adventureId });
    const pcs = state.data['playerCharacters'] as { id: string; name: string }[];
    const kael = pcs.find((p) => p.name === 'Kael');
    expect(kael).toBeDefined();
    const updated = await call('update_player_character', {
      characterId: kael?.id,
      notes: 'Lleva la llave de bronce.',
    });
    expect(updated.text).toContain('Kael updated.');
    const added = await call('add_player_character', { campaignId, name: 'Mira' });
    expect(added.text).toContain('Mira joined');
    const removed = await call('remove_player_character', { characterId: added.data['id'] });
    expect(removed.text).toContain('Character removed.');

    const npcs = state.data['characters'] as { elementId: string; name: string }[];
    const witch = npcs.find((n) => n.name === 'La bruja del pantano');
    await call('mythic_edit_list_entry', {
      elementId: witch?.elementId,
      notes: 'Quiere el mapa para sí.',
    });
    const after = await call('get_adventure_state', { adventureId });
    expect(after.text).toContain('Quiere el mapa para sí.');
    expect(after.text).toContain('Lleva la llave de bronce.');

    // Jugadas, Caos y estadística de un PNJ.
    await call('mythic_start_first_scene', { adventureId, strategy: 'idea', idea: 'Llegamos.' });
    const question = await call('mythic_ask_fate_question', {
      adventureId,
      question: '¿Hay guardias?',
      odds: 'likely',
    });
    const asked = (question.data['events'] as Explained[]).find((e) => e.kind === 'fateQuestion');
    expect(asked?.id).toMatch(/^[0-9a-f-]{36}$/);
    const statistic = await call('mythic_npc_statistic', {
      adventureId,
      statistic: 'Fuerza',
      expectedValue: 12,
      odds: 'fiftyFifty',
    });
    expect(statistic.text).toContain('Suggested value');
    const chaos = await call('mythic_set_chaos', { adventureId, chaosFactor: 7, reason: 'Caos' });
    expect(chaos.text).toContain('7');

    // Retcon de la pregunta y registro.
    const retcon = await call('retcon', { eventId: asked?.id, reason: 'Pregunta repetida' });
    expect(retcon.text).toContain('Event cancelled.');
    const log = await call('read_events', { adventureId, limit: 10 });
    const events = log.data['events'] as Explained[];
    expect(events[0]?.kind).toBe('retcon');
    expect(events.find((e) => e.id === asked?.id)?.retconned).toBe('Pregunta repetida');
    const sceneOpen = events.find((e) => e.kind === 'firstScene');
    const structural = await call('retcon', { eventId: sceneOpen?.id, reason: 'No' });
    expect(structural.isError).toBe(true);
    const older = await call('read_events', { adventureId, limit: 2, before: events[1]?.seq });
    expect((older.data['events'] as Explained[]).every((e) => e.seq < (events[1]?.seq ?? 0))).toBe(
      true,
    );

    // Diario.
    await call('add_journal_note', { adventureId, text: 'El mapa está en la cripta.' });
    const journal = await call('read_journal', { adventureId });
    const entry = (journal.data['entries'] as { id: string; body: string }[]).find(
      (e) => e.body === 'El mapa está en la cripta.',
    );
    await call('edit_journal_note', { entryId: entry?.id, text: 'El mapa está en el pozo.' });
    expect((await call('read_journal', { adventureId })).text).toContain('el pozo');
    await call('delete_journal_note', { entryId: entry?.id });
    expect((await call('read_journal', { adventureId })).text).not.toContain('el pozo');

    // Cerrar y empezar la siguiente.
    const renamed = await call('update_adventure', { adventureId, title: 'La cripta' });
    expect(renamed.text).toContain('"La cripta" is active.');
    const next = await call('start_adventure', { campaignId, title: 'El pozo' });
    expect(next.text).toContain('Adventure 2 "El pozo" started (finished: La cripta)');
    expect(next.text).toContain('Encontrar el mapa');
    const adventures = await client.json<{ adventures: { title: string; status: string }[] }>(
      client.get(api(`/campaigns/${campaignId}/adventures`)),
    );
    expect(adventures.adventures.map((a) => [a.title, a.status])).toEqual(
      expect.arrayContaining([
        ['La cripta', 'completed'],
        ['El pozo', 'active'],
      ]),
    );
    const finished = await call('get_adventure_state', { adventureId });
    expect(finished.text).toContain('start_adventure');
  });

  it('una aventura preparada: Rasgos, Disminuidor y ajuste por aventura', async () => {
    const created = await call('create_campaign', {
      title: 'El Templo Verde',
      rpgSystem: 'D&D 5e',
      firstAdventure: {
        features: ['Monstruo errante'],
        preparedAdventure: { enabled: true, diminisher: '1/4' },
      },
    });
    expect(created.isError).toBe(false);
    const adventureId = created.data['adventureId'] as string;
    const state = await call('get_adventure_state', { adventureId });
    expect(state.data['preparedAdventure']).toEqual({ diminisher: '1/4' });
    expect(state.data['features']).toMatchObject([{ name: 'Monstruo errante' }]);
    const off = await call('update_adventure', {
      adventureId,
      preparedAdventure: { enabled: false },
    });
    expect(off.data).not.toHaveProperty('preparedAdventure');
    const next = await call('start_adventure', {
      campaignId: created.data['campaignId'],
      preparedAdventure: { enabled: true, diminisher: '1/2' },
    });
    expect(next.data['preparedAdventure']).toEqual({ diminisher: '1/2' });
  });

  it('una campaña de The One Ring: héroes aparte, retcon de las tablas y retirar', async () => {
    const created = await call('create_campaign', {
      title: 'El Camino Verde',
      ruleset: 'tor-strider',
    });
    expect(created.text).toContain('tor_create_hero');
    const campaignId = created.data['campaignId'] as string;
    const adventureId = created.data['adventureId'] as string;
    const campaign = await client.json<{ rpgSystem: string; ruleset: string; genres: string[] }>(
      client.get(api(`/campaigns/${campaignId}`)),
    );
    expect(campaign).toMatchObject({
      rpgSystem: 'The One Ring',
      ruleset: 'tor-strider',
      genres: ['fantasy'],
    });

    // Los personajes genéricos no valen: son héroes.
    const pc = await call('add_player_character', { campaignId, name: 'Intrusa' });
    expect(pc.isError).toBe(true);
    expect(pc.text).toContain('CONFLICT');

    const hero = await call('tor_create_hero', { campaignId, build: hobbitBuild() });
    expect(hero.isError).toBe(false);
    const heroes = (hero.data['heroes'] as { id: string }[] | undefined) ?? [];
    const heroId = heroes[0]?.id;
    const asWebCharacter = await client.patch(api(`/characters/${heroId ?? ''}`), {
      name: 'Otra',
    });
    expect(asWebCharacter.statusCode).toBe(409);

    // La Tabla de Respuestas y la del Saber se pueden anular; una tirada de héroe no.
    const asked = await call('tor_ask', { adventureId, question: '¿Hay luz en la ventana?' });
    const telling = (asked.data['events'] as Explained[]).find((e) => e.kind === 'systemRoll');
    const undone = await call('retcon', { eventId: telling?.id, reason: 'Mal planteada' });
    expect(undone.isError).toBe(false);
    const lore = await call('tor_lore', { adventureId });
    const loreEvent = (lore.data['events'] as Explained[]).find((e) => e.kind === 'systemRoll');
    expect((await call('retcon', { eventId: loreEvent?.id, reason: 'Otra vez' })).isError).toBe(
      false,
    );
    const roll = await call('tor_roll', { adventureId, heroId, kind: 'skill', skill: 'riddle' });
    const rollEvent = (roll.data['events'] as Explained[]).find((e) => e.kind === 'systemRoll');
    expect((await call('retcon', { eventId: rollEvent?.id, reason: 'No' })).isError).toBe(true);

    const retired = await call('tor_retire_hero', { campaignId, heroId });
    expect(retired.text).toContain('left the Company');
    expect(retired.data['heroes']).toEqual([]);
  });
});
