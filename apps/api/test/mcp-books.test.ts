/**
 * Claude dirige una aventura de la biblioteca (D35, docs/13 §6): lee el plan y las escenas, apunta
 * por dónde van, revela pistas y cartas, y empieza el viaje, el consejo y los combates del libro con
 * las tools tor_* de siempre. Solo con la cuenta que subió la aventura.
 */
import type { BookPlay } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uploadBook } from './book-fixtures.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';

let t: TestApp;
let owner: Client;
let player: Client;
let access = '';
let theirs = '';
let bookId = '';
let campaignId = '';
let adventureId = '';

beforeAll(async () => {
  t = await createTestApp();
  owner = new Client(t.app);
  player = new Client(t.app);
  await owner.devLogin('Dueña');
  await player.devLogin('Jugador');
  bookId = await uploadBook(owner);
  ({ accessToken: access } = await connectMcp(t.app, owner));
  ({ accessToken: theirs } = await connectMcp(t.app, player));
});
afterAll(() => t.close());

async function call(name: string, args: Record<string, unknown>, token = access) {
  const response = await mcp(t.app, token, 'tools/call', { name, arguments: args });
  const text = toolText(response);
  const isError = response.json<{ result: { isError?: boolean } }>().result.isError === true;
  return { text, isError, data: () => JSON.parse(text.slice(text.indexOf('\n\n') + 2)) as never };
}
/** Lo que devuelve una tool que no falla; `data` se tipa al guardarlo. */
interface Done<T = Record<string, unknown>> {
  text: string;
  data: T;
}
async function okCall(name: string, args: Record<string, unknown>): Promise<Done<never>> {
  const result = await call(name, args);
  expect(result.isError, result.text).toBe(false);
  return { text: result.text, data: result.data() };
}

const play = () => owner.json<BookPlay>(owner.get(api(`/adventures/${adventureId}/book`)));

describe('Claude dirige una aventura de la biblioteca', () => {
  it('ve la biblioteca y empieza la campaña con dos pregenerados', async () => {
    const list: Done<{ bookId: string; heroes: { min: number } }[]> = await okCall(
      'library_list',
      {},
    );
    expect(list.data).toEqual([expect.objectContaining({ bookId, heroes: { min: 3, max: 4 } })]);

    const created: Done<{ campaignId: string; adventureId: string }> = await okCall(
      'create_campaign',
      {
        title: 'Vado Quedo',
        ruleset: 'tor-strider',
        firstAdventure: { book: { bookId, pregens: ['lino', 'runa'] } },
      },
    );
    expect(created.text).toMatch(/book_outline/);
    ({ campaignId, adventureId } = created.data);
    await owner.patch(api(`/campaigns/${campaignId}/tor`), { useFortuneTables: false });
    const company: Done<{ heroes: { name: string }[] }> = await okCall('tor_get_company', {
      campaignId,
    });
    expect(company.data.heroes.map((h) => h.name)).toEqual(['Lino Zarzal', 'Runa Yunquefrío']);

    const state: Done<{ book?: string }> = await okCall('get_adventure_state', { adventureId });
    expect(state.data.book).toMatch(/book_outline/);
  });

  it('lee el plan con la regla de mesa pequeña, y una escena con lo del GM', async () => {
    const outline: Done<{
      background: string;
      smallTable?: { rule: string; book: string };
      parts: { scenes: string[] }[];
      index: { adversaries: string[] };
    }> = await okCall('book_outline', { adventureId });
    expect(outline.data.background).toMatch(/monedas falsas/);
    expect(outline.data.smallTable?.rule).toMatch(/written for 3-4 heroes and the Company has 2/);
    expect(outline.data.smallTable?.book).toMatch(/Hilda/);
    expect(outline.data.parts[0]?.scenes[0]).toBe(
      'fonda: Nerea necesita a alguien — Nerea les pide que suban al molino.',
    );
    expect(outline.data.index.adversaries).toEqual(['salteador: Salteador', 'jefe: Brasa']);

    const scene: Done<{
      key: string;
      gm: string;
      clues: { key: string; text: string; hidden?: boolean }[];
      characters: { portrayal: string }[];
    }> = await okCall('book_scene', { adventureId });
    expect(scene.data.key).toBe('fonda');
    expect(scene.data.gm).toMatch(/Nadie en la sala/);
    expect(scene.data.clues.find((c) => c.key === 'quien-paga')?.hidden).toBe(true);
    expect(scene.data.characters[0]?.portrayal).toMatch(/seca siempre el mismo vaso/);

    const foe: Done<{ stats: { endurance: number } }> = await okCall('book_lookup', {
      adventureId,
      kind: 'adversaries',
      key: 'jefe',
    });
    expect(foe.data.stats.endurance).toBe(18);
  });

  it('revela una pista con lo que salió y la mesa la ve', async () => {
    const clue: Done<{ text: string; great?: string }> = await okCall('book_reveal', {
      adventureId,
      kind: 'clue',
      key: 'monedas',
      result: 'great',
    });
    expect(clue.data.great).toMatch(/pesan de menos/);
    const now = await play();
    expect(now.reveals.find((r) => r.key === 'fonda/monedas')).toMatchObject({
      result: 'great',
      source: 'mcpClient',
    });
    expect(now.scene?.clues.map((c) => c.key)).toContain('quien-paga');
  });

  it('enseña una carta, pero no un mapa del GM', async () => {
    await okCall('book_reveal', { adventureId, kind: 'handout', key: 'cartel' });
    const secret = await call('book_reveal', { adventureId, kind: 'handout', key: 'plano' });
    expect(secret.isError).toBe(true);
    expect(secret.text).toMatch(/solo para el GM/);
    expect((await play()).reveals.filter((r) => r.kind === 'handout').map((r) => r.key)).toEqual([
      'cartel',
    ]);
  });

  it('viaja con el camino del libro y tira en su tabla', async () => {
    const moved: Done<{ key: string; journeys: { key: string; hexes: number }[] }> = await okCall(
      'book_move',
      { adventureId, to: 'subida' },
    );
    expect(moved.data.journeys).toEqual([
      expect.objectContaining({ key: 'a-cerro-pelado', hexes: 5 }),
    ]);
    const journey: Done<{ journey: { terrain: string[] } | null }> = await okCall(
      'tor_update_company',
      {
        campaignId,
        bookJourney: { adventureId, key: 'a-cerro-pelado' },
      },
    );
    expect(journey.text).toMatch(/Journey started/);
    expect((await play()).scene?.key).toBe('subida');
    await okCall('tor_update_company', { campaignId, journey: null });

    const rolled: Done<{ text: string }> = await okCall('book_reveal', {
      adventureId,
      kind: 'table',
      key: 'encuentros',
    });
    expect(rolled.text).toMatch(/^Encuentros en la subida: [1-6]\./);
  });

  it('empieza el consejo del libro por su clave', async () => {
    await okCall('book_move', { adventureId, to: 'patio' });
    const council: Done = await okCall('tor_council_start', { adventureId, book: 'con-hilda' });
    expect(council.text).toMatch(/Hilda/);
    await okCall('tor_council_end', { adventureId });
  });

  it('un combate del libro llega ajustado a dos héroes, y se puede quitar el ajuste', async () => {
    await okCall('book_move', { adventureId, to: 'taller' });
    const started: Done = await okCall('tor_combat_start', { adventureId, book: 'el-taller' });
    expect(started.text).toMatch(/Brasa/);
    const status: Done<{
      combat: { fit?: string; foes: { name: string; endurance?: number }[] };
    }> = await okCall('tor_combat_status', { campaignId });
    expect(status.data.combat.fit).toMatch(
      /Adjusted for 2 hero\(es\), the adventure wants 3: 1 foe/,
    );
    expect(status.data.combat.foes.map((f) => f.name)).toEqual(['Brasa', 'Salteador']);

    await okCall('tor_combat_unadjust', { adventureId });
    const full: Done<{ combat: { fit?: string; foes: unknown[] } }> = await okCall(
      'tor_combat_status',
      {
        campaignId,
      },
    );
    expect(full.data.combat.foes).toHaveLength(3);
    expect(full.data.combat.fit).toBeUndefined();
    await okCall('tor_combat_end', { adventureId });
  });

  it('usa un adversario del libro por su clave en un combate propio', async () => {
    await okCall('tor_combat_start', { adventureId, foes: [{ book: 'jefe' }] });
    const status: Done<{ combat: { foes: { name: string }[] } }> = await okCall(
      'tor_combat_status',
      {
        campaignId,
      },
    );
    expect(status.data.combat.foes.map((f) => f.name)).toEqual(['Brasa']);
    await okCall('tor_combat_end', { adventureId });
  });

  it('lo del GM no es para el Claude de otra cuenta', async () => {
    const { token } = await owner.json<{ token: string }>(
      owner.post(api(`/campaigns/${campaignId}/invites`)),
    );
    await player.post(api('/invites/accept'), { token });
    const outline = await call('book_outline', { adventureId }, theirs);
    expect(outline.isError).toBe(true);
    expect(outline.text).toMatch(/Solo quien subió la aventura/);
    const scene = await call('book_scene', { adventureId }, theirs);
    expect(scene.text).not.toMatch(/Brasa ofrece/);
    expect((await call('library_list', {}, theirs)).text).toMatch(/library is empty/);
  });
});
