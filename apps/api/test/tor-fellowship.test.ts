/**
 * Experiencia y Fase de Comunidad de The One Ring por la API: hitos, descanso, Sombra, mejoras,
 * empresas, canciones y heredero (docs/07-the-one-ring.md §Experiencia).
 */
import type { OracleEvent, TorCompany } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type Play = { events: OracleEvent[]; company: TorCompany };
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let heroId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'Inviernos en Bree',
    rpgSystem: 'The One Ring 2e',
    ruleset: 'tor-strider',
  });
  expect(created.statusCode, created.body).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  const hero = await client.post(torPath('/heroes'), {
    playerName: 'Ana',
    build: { ...hobbitBuild(), age: 33 },
  });
  expect(hero.statusCode, hero.body).toBe(201);
  heroId = hero.json<TorCompany>().heroes[0]?.id ?? '';
  const updated = await client.patch(torPath(`/heroes/${heroId}`), {
    state: { hope: 2, endurance: 5, fatigue: 4, shadow: 3, treasure: 20 },
  });
  expect(updated.statusCode, updated.body).toBe(200);
});
afterAll(() => t.close());

const torPath = (path = '') => api(`/campaigns/${campaignId}/tor${path}`);
const playOn = (path: string, payload: unknown = {}) =>
  client.post(api(`/adventures/${adventureId}/tor${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

async function fails(path: string, payload: unknown, status: number, message?: RegExp) {
  const response = await playOn(path, payload);
  expect(response.statusCode, response.body).toBe(status);
  if (message)
    expect(response.json<{ error: { message: string } }>().error.message).toMatch(message);
}

const valueOf = (play: Play, index = 0) => {
  const event = play.events[index] as SystemRoll;
  expect(event.kind).toBe('systemRoll');
  return event.value;
};
const heroIn = (play: Play) => {
  const hero = play.company.heroes.find((h) => h.id === heroId);
  if (!hero) throw new Error('sin héroe');
  return hero;
};

describe('Hitos', () => {
  it('un hito da sus puntos a todos los héroes', async () => {
    const play = await ok('/milestone', { milestone: 'complete-meaningful-journey' });
    const value = valueOf(play);
    expect(value).toMatchObject({
      action: 'milestone',
      milestone: 'complete-meaningful-journey',
      skillPoints: 2,
      adventurePoints: 0,
      sourceEventId: null,
    });
    expect(heroIn(play).state.skillPoints).toBe(2);
  });

  it('guarda la tarjeta que lo sugirió', async () => {
    const before = await ok('/milestone', { milestone: 'survive-dangerous-combat' });
    const source = before.events[0]?.id ?? '';
    const play = await ok('/milestone', {
      milestone: 'reveal-location-or-discovery',
      heroIds: [heroId],
      sourceEventId: source,
    });
    expect(valueOf(play)).toMatchObject({ sourceEventId: source });
    expect(heroIn(play).state.adventurePoints).toBe(2);
  });

  it('un héroe que no está en la Compañía no existe', async () => {
    await fails(
      '/milestone',
      { milestone: 'noteworthy-encounter', heroIds: ['00000000-0000-4000-8000-000000000009'] },
      404,
    );
  });
});

describe('Fase de Comunidad', () => {
  it('sin Fase en curso no se gastan puntos ni se eligen empresas', async () => {
    await fails('/fellowship/advance', { heroId, skills: ['riddle'] }, 409);
    await fails('/fellowship/undertaking', { undertaking: 'gather-rumours' }, 409);
    await fails('/fellowship/shadow', { amount: 1 }, 409);
  });

  it('Yule: descanso completo, puntos de INGENIO y un año más', async () => {
    const company = await client.json<TorCompany>(client.get(torPath()));
    const before = company.heroes[0];
    if (!before) throw new Error('sin héroe');
    const play = await ok('/fellowship/start', { yule: true, haven: 'Bree' });
    const value = valueOf(play);
    expect(value).toMatchObject({ action: 'fellowshipStart', yule: true, days: 90, haven: 'Bree' });
    const hero = heroIn(play);
    expect(hero.state.hope).toBe(hero.sheet.maxHope);
    expect(hero.state.endurance).toBe(hero.sheet.maxEndurance);
    expect(hero.state.fatigue).toBe(0);
    expect(hero.state.skillPoints).toBe(before.state.skillPoints + before.sheet.attributes.wits);
    expect(hero.build.age).toBe(34);
    expect(play.company).toMatchObject({
      phase: 'fellowship',
      safeHaven: 'Bree',
      fellowshipPhase: { yule: true, days: 90, shadowDone: false, undertakings: [] },
    });
    await fails('/fellowship/start', {}, 409, /ya hay una Fase/i);
  });

  it('la recuperación espiritual quita Sombra una sola vez', async () => {
    const play = await ok('/fellowship/shadow', { amount: 2 });
    expect(valueOf(play)).toMatchObject({ action: 'fellowshipShadow', amount: 2 });
    expect(heroIn(play).state.shadow).toBe(1);
    await fails('/fellowship/shadow', { amount: 1 }, 409);
  });

  it('gasta puntos: una habilidad y SABIDURÍA con su Virtud', async () => {
    await client.patch(torPath(`/heroes/${heroId}`), {
      state: { skillPoints: 30, adventurePoints: 30 },
    });
    const company = await client.json<TorCompany>(client.get(torPath()));
    const before = company.heroes[0];
    if (!before) throw new Error('sin héroe');
    const riddle = before.sheet.skills.riddle.rank;
    const play = await ok('/fellowship/advance', {
      heroId,
      skills: ['riddle'],
      wisdom: { virtue: 'confidence' },
    });
    expect(valueOf(play)).toMatchObject({
      action: 'advance',
      skills: [{ skill: 'riddle', from: riddle, to: riddle + 1 }],
      wisdom: { from: 1, to: 2, cost: 8, virtue: { virtue: 'confidence' } },
    });
    const hero = heroIn(play);
    expect(hero.sheet.skills.riddle.rank).toBe(riddle + 1);
    expect(hero.state.wisdom).toBe(2);
    expect(hero.advancement.virtues).toEqual([{ virtue: 'confidence' }]);
    // Confianza sube la Esperanza máxima; estaba llena y sigue llena.
    expect(hero.sheet.maxHope).toBe(before.sheet.maxHope + 2);
    expect(hero.state.hope).toBe(hero.sheet.maxHope);
    expect(play.company.fellowshipPhase?.raised[heroId]).toEqual({
      skills: ['riddle'],
      proficiencies: [],
      trait: 'wisdom',
    });
    await fails('/fellowship/advance', { heroId, skills: ['riddle'] }, 422, /ya subió/);
    await fails(
      '/fellowship/advance',
      { heroId, valour: { reward: 'keen', target: 'bow' } },
      422,
      /VALOR o SABIDURÍA/,
    );
  });

  it('Yule: criar un heredero y la empresa gratuita de la vocación', async () => {
    const play = await ok('/fellowship/undertaking', {
      undertaking: 'raise-heir',
      heroId,
      heirName: 'Frodo',
      amount: 5,
    });
    expect(valueOf(play)).toMatchObject({
      action: 'undertaking',
      undertaking: 'raise-heir',
      heir: { name: 'Frodo', amount: 5, reserve: { from: 0, to: 5 } },
    });
    expect(heroIn(play).advancement.heir).toEqual({ name: 'Frodo', reserve: 5 });
    expect(heroIn(play).state.treasure).toBe(15);
    await fails(
      '/fellowship/undertaking',
      { undertaking: 'ponder-maps', heroId },
      422,
      /una sola empresa/,
    );
    // Buscatesoros: «Estudiar objetos mágicos» gratis.
    const free = await ok('/fellowship/undertaking', {
      undertaking: 'study-magical-items',
      free: true,
    });
    expect(valueOf(free)).toMatchObject({ free: true, heroId: null });
    expect(free.company.fellowshipPhase?.undertakings).toHaveLength(2);
  });

  it('volver a la aventura reinicia el Ojo y cierra la Fase', async () => {
    const play = await ok('/fellowship/end');
    expect(valueOf(play)).toMatchObject({ action: 'fellowshipEnd', songs: 0 });
    expect(play.company).toMatchObject({ phase: 'adventuring', fellowshipPhase: null });
    expect(play.company.eye.current).toBe(play.company.eye.starting);
    await fails('/fellowship/end', {}, 409);
  });

  it('una Fase normal: una empresa de la Compañía; canción y mapas', async () => {
    const start = await ok('/fellowship/start', { days: 14 });
    expect(valueOf(start)).toMatchObject({ yule: false, days: 14 });
    await fails('/fellowship/undertaking', { undertaking: 'raise-heir', heroId }, 422, /Yule/);
    const song = await ok('/fellowship/undertaking', {
      undertaking: 'write-a-song',
      songKind: 'walking',
      songTitle: 'La Senda Verde',
    });
    expect(song.company.songs).toEqual([{ kind: 'walking', title: 'La Senda Verde', used: false }]);
    await fails('/fellowship/undertaking', { undertaking: 'ponder-maps' }, 422, /una sola empresa/);
    // Una canción cantada vuelve a estar disponible en la aventura siguiente.
    await client.patch(torPath(), {
      songs: [{ kind: 'walking', title: 'La Senda Verde', used: true }],
    });
    const end = await ok('/fellowship/end');
    expect(valueOf(end)).toMatchObject({ songs: 1 });
    expect(end.company.songs[0]?.used).toBe(false);
  });

  it('«Estudiar mapas» suma 1 al dado de Proeza de los sucesos de viaje', async () => {
    await ok('/fellowship/start', { days: 7 });
    const maps = await ok('/fellowship/undertaking', { undertaking: 'ponder-maps' });
    expect(maps.company.ponderedMaps).toBe(true);
    await ok('/fellowship/end');
    // Región fronteriza: dos dados de Proeza (el mejor, 5 → 6) y el d6 del detalle.
    const event = await ok('/journey-event', { manualRolls: [5, 2, 3] });
    expect(valueOf(event)).toMatchObject({ action: 'journeyEvent', face: 6, featBonus: 1 });
  });

  it('«Reforzar la comunidad» sube la Comunidad hasta la próxima Fase', async () => {
    const before = await client.json<TorCompany>(client.get(torPath()));
    // Un solo héroe sin Capitán: no es gratuita, pero sí la empresa de la Fase.
    await ok('/fellowship/start', { days: 7 });
    const play = await ok('/fellowship/undertaking', { undertaking: 'strengthen-fellowship' });
    expect(play.company.strengthened).toBe(true);
    expect(play.company.fellowship.max).toBe(before.fellowship.max + 1);
    await ok('/fellowship/end');
    const next = await ok('/fellowship/start', { days: 7 });
    expect(next.company.strengthened).toBe(false);
    expect(next.company.fellowship.max).toBe(before.fellowship.max);
    await ok('/fellowship/end');
  });
});

describe('Heredero', () => {
  const heirBuild = (heritage: string) => ({
    ...hobbitBuild('Frodo'),
    heir: { parentName: '-', heritage, standard: 'poor', budget: 0 },
  });

  it('hace falta una reserva de 10', async () => {
    const response = await client.post(torPath('/heroes'), {
      build: heirBuild('explore'),
      heirOf: { parentId: heroId, heirlooms: [] },
    });
    expect(response.statusCode, response.body).toBe(422);
    expect(response.body).toMatch(/10 puntos de reserva/);
  });

  it('con 10 de reserva, el heredero ocupa el sitio del héroe', async () => {
    await ok('/fellowship/start', { yule: true });
    await client.patch(torPath(`/heroes/${heroId}`), {
      state: { treasure: 20, adventurePoints: 20 },
    });
    await ok('/fellowship/undertaking', { undertaking: 'raise-heir', heroId, amount: 5 });
    await ok('/fellowship/end');

    const badHeritage = await client.post(torPath('/heroes'), {
      build: heirBuild('awe'),
      heirOf: { parentId: heroId, heirlooms: [] },
    });
    expect(badHeritage.statusCode, badHeritage.body).toBe(422);
    const heirloom = await client.post(torPath('/heroes'), {
      build: heirBuild('explore'),
      heirOf: { parentId: heroId, heirlooms: ['armour'] },
    });
    expect(heirloom.statusCode, heirloom.body).toBe(422);
    expect(heirloom.body).toMatch(/15 puntos/);

    const parent = (await client.json<TorCompany>(client.get(torPath()))).heroes[0];
    const response = await client.post(torPath('/heroes'), {
      build: heirBuild('explore'),
      heirOf: { parentId: heroId, heirlooms: [] },
    });
    expect(response.statusCode, response.body).toBe(201);
    const company = response.json<TorCompany>();
    expect(company.heroes).toHaveLength(1);
    const heir = company.heroes[0];
    expect(heir?.name).toBe('Frodo');
    expect(heir?.playerName).toBe('Ana');
    expect(heir?.build.heir).toEqual({
      parentName: 'Pía Tallarrisas',
      heritage: 'explore',
      standard: parent?.sheet.standard,
      budget: 10,
    });
    expect(heir?.sheet.experienceBudget).toBe(10);
    expect(heir?.advancement.heir).toBeNull();
  });
});
