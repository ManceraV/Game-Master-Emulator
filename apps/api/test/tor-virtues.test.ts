/**
 * «Completar The One Ring» por la API (docs/04 D30): Virtudes en las tiradas, marcha forzada,
 * descansos, daño fuera de combate y adversarios propios guardados. Las Virtudes se ponen en la ficha
 * como añadidas a mano (`extraVirtues`), que cuentan igual que las ganadas.
 */
import type { OracleEvent, TorCompany } from '@gme/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

type Play = { events: OracleEvent[]; company: TorCompany };
type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;
type Value = SystemRoll['value'];

let t: TestApp;
let client: Client;
let campaignId: string;
let adventureId: string;
let ana: string;
let tom: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.post(api('/campaigns'), {
    kind: 'campaign',
    title: 'Dones y cansancio',
    rpgSystem: 'The One Ring 2e',
    ruleset: 'tor-strider',
  });
  expect(created.statusCode, created.body).toBe(201);
  const body = created.json<{ campaign: { id: string }; adventureId: string }>();
  campaignId = body.campaign.id;
  adventureId = body.adventureId;
  for (const [playerName, name] of [
    ['Ana', 'Pía'],
    ['Luis', 'Tom'],
  ] as const) {
    const made = await client.post(api(`/campaigns/${campaignId}/tor/heroes`), {
      playerName,
      build: hobbitBuild(name),
    });
    expect(made.statusCode, made.body).toBe(201);
    const heroes = made.json<TorCompany>().heroes;
    if (name === 'Pía') ana = heroes[0]?.id ?? '';
    else tom = heroes[1]?.id ?? '';
  }
});
afterAll(() => t.close());

const playOn = (path: string, payload: unknown = {}) =>
  client.post(api(`/adventures/${adventureId}/tor${path}`), payload);

async function ok(path: string, payload: unknown = {}): Promise<Play> {
  const response = await playOn(path, payload);
  if (response.statusCode !== 200)
    throw new Error(`${path} → ${response.statusCode} ${response.body}`);
  return response.json<Play>();
}

async function fails(path: string, payload: unknown, status: number, message: RegExp) {
  const response = await playOn(path, payload);
  expect(response.statusCode, response.body).toBe(status);
  expect(response.json<{ error: { message: string } }>().error.message).toMatch(message);
}

const valuesOf = (play: Play): Value[] => play.events.map((e) => (e as SystemRoll).value);
const heroIn = (c: TorCompany, id: string) => {
  const hero = c.heroes.find((h) => h.id === id);
  if (!hero) throw new Error(`no hero ${id}`);
  return hero;
};
const getCompany = () => client.json<TorCompany>(client.get(api(`/campaigns/${campaignId}/tor`)));
async function patchHero(id: string, state: Record<string, unknown>) {
  const response = await client.patch(api(`/campaigns/${campaignId}/tor/heroes/${id}`), { state });
  expect(response.statusCode, response.body).toBe(200);
  return heroIn(response.json<TorCompany>(), id);
}
async function patchCompany(body: unknown): Promise<TorCompany> {
  const response = await client.patch(api(`/campaigns/${campaignId}/tor`), body);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<TorCompany>();
}
/** El héroe descansado, con esas Virtudes y sin usos gastados. */
const ready = (id: string, virtues: string[], state: Record<string, unknown> = {}) =>
  patchHero(id, {
    extraVirtues: virtues,
    virtueUses: {},
    brokenSpells: [],
    hope: 99,
    endurance: 99,
    shadow: 0,
    fatigue: 0,
    wounded: false,
    injuryDays: null,
    ...state,
  });

describe('Virtudes en las tiradas', () => {
  it('las que siempre valen se aplican solas', async () => {
    await ready(ana, ['strength-of-will', 'against-the-unseen']);
    const play = await ok('/roll', {
      heroId: ana,
      kind: 'shadow',
      shadowSource: 'dread',
      spirit: true,
      shadowPoints: 1,
    });
    const value = valuesOf(play)[0];
    expect(value).toMatchObject({
      favoured: 'favoured',
      virtues: ['strength-of-will', 'against-the-unseen'],
      virtueShadow: 0,
    });
    const event = play.events[0] as SystemRoll;
    expect(event.trace.filter((s) => s.rule === 'TOR.VIRTUE')).toHaveLength(2);
    if (value?.action === 'roll')
      expect(value.dice).toBe(heroIn(play.company, ana).state.valour + 2);
  });

  it('«Valor desesperado»: gasta Esperanza, gana Sombra y alerta al Ojo', async () => {
    const before = await ready(ana, ['desperate-courage']);
    const eye = (await getCompany()).eye.current;
    const play = await ok('/roll', {
      heroId: ana,
      kind: 'skill',
      skill: 'explore',
      virtue: 'desperate-courage',
      manualRolls: [5, 4, 1, 2, 3, 1, 2, 1].slice(0, before.sheet.skills.explore.rank + 4),
    });
    expect(valuesOf(play)[0]).toMatchObject({
      hopeSpent: 1,
      virtues: ['desperate-courage'],
      virtueShadow: 1,
      eye: { from: eye, to: eye + 1 },
    });
    expect(heroIn(play.company, ana).state).toMatchObject({
      hope: before.sheet.maxHope - 1,
      shadow: 1,
    });
  });

  it('un éxito mágico cuesta 1 de Esperanza y no tira el dado de Proeza', async () => {
    const before = await ready(ana, ['broken-spells']);
    const roll = { heroId: ana, kind: 'skill', skill: 'lore', virtue: 'broken-spells' };
    const play = await ok('/roll', roll);
    expect(valuesOf(play)[0]).toMatchObject({
      success: true,
      automatic: 'magical',
      feat: null,
      hopeSpent: 1,
      virtues: ['broken-spells'],
    });
    expect(heroIn(play.company, ana).state).toMatchObject({
      hope: before.sheet.maxHope - 1,
      brokenSpells: ['lore'],
    });
    // LORE marca la habilidad de INGENIO: con otra de INGENIO ya no vale.
    await fails('/roll', { ...roll, skill: 'riddle' }, 422, /otra habilidad marcada/);
    // Sin Esperanza no hay hechizo, y no se pierde nada.
    await patchHero(ana, { hope: 0 });
    await fails('/roll', roll, 422, /no tiene Esperanza/);
  });

  it('quien no la tiene no la puede usar', async () => {
    await ready(tom, []);
    await fails(
      '/roll',
      { heroId: tom, kind: 'skill', skill: 'explore', virtue: 'ways-of-the-wild' },
      422,
      /no tiene esa Virtud/,
    );
  });

  it('«El lenguaje de las aves»: una vez por viaje, y otro viaje la devuelve', async () => {
    await ready(ana, ['the-language-of-birds']);
    const roll = {
      heroId: ana,
      kind: 'skill',
      skill: 'explore',
      virtue: 'the-language-of-birds',
    };
    await fails('/roll', roll, 422, /combate, un consejo o un viaje/);
    await patchCompany({ journey: { from: 'Bree', to: 'Weathertop' } });
    const play = await ok('/roll', roll);
    expect(heroIn(play.company, ana).state.virtueUses).toEqual({
      'the-language-of-birds@journey': 1,
    });
    await fails('/roll', roll, 422, /ya se gastó/);
    // Corregir el mismo viaje no la recupera; empezar otro, sí.
    expect(heroIn(await patchCompany({ journey: { days: 1 } }), ana).state.virtueUses).not.toEqual(
      {},
    );
    const next = await patchCompany({ journey: { from: 'Weathertop', to: 'Rivendell' } });
    expect(heroIn(next, ana).state.virtueUses).toEqual({});
    await patchCompany({ journey: null });
  });
});

describe('Rumores', () => {
  it('«Extraño como noticias de Bree»: en la Fase de Comunidad, un éxito trae un rumor', async () => {
    await ready(ana, ['strange-as-news-from-bree']);
    const roll = {
      heroId: ana,
      kind: 'skill',
      skill: 'riddle',
      virtue: 'strange-as-news-from-bree',
      tn: 1,
    };
    await fails('/roll', roll, 422, /en esta fase/);
    await ok('/fellowship/start', { yule: false, days: 7 });
    const play = await ok('/roll', roll);
    const values = valuesOf(play);
    const first = values[0];
    if (first?.action !== 'roll') throw new Error('falta la tirada');
    // El NO 1 sale siempre, salvo con el Ojo y sin dados que sumen.
    expect(values.some((v) => v.action === 'lore')).toBe(first.success);
    await fails('/roll', roll, 422, /ya se gastó/);
    await ok('/fellowship/shadow', { amount: 0 });
    await ok('/fellowship/end', {});
  });
});

describe('Consejos', () => {
  it('«Amistoso y familiar»: una tirada más y la audiencia es Amistosa con su héroe', async () => {
    await ready(ana, ['friendly-and-familiar']);
    await ready(tom, []);
    await ok('/council/start', {
      goal: 'Que abran la puerta',
      resistance: 3,
      attitude: 'reluctant',
    });
    const intro = await ok('/roll', {
      heroId: tom,
      kind: 'skill',
      skill: 'courtesy',
      council: true,
      virtue: undefined,
    });
    const first = valuesOf(intro)[0];
    if (first?.action !== 'roll' || !first.council) throw new Error('falta el consejo');
    expect(first.council.timeLimit).toBe(3 + (first.success ? first.icons : 0) + 1);
    expect(first.virtues).toEqual(['friendly-and-familiar']);
    // A Pía le hablan como a una amiga (+1d); a Tom, no (−1d).
    const speak = (heroId: string) =>
      ok('/roll', { heroId, kind: 'skill', skill: 'persuade', council: true });
    const friend = valuesOf(await speak(ana))[0];
    expect(friend).toMatchObject({ council: { attitudeDice: 1 } });
    const company = await getCompany();
    if (company.council) {
      expect(valuesOf(await speak(tom))[0]).toMatchObject({ council: { attitudeDice: -1 } });
    }
    if ((await getCompany()).council) await ok('/council/end', {});
  });
});

describe('Marcha forzada', () => {
  it('a pie, la mitad de días y 1 de Fatiga por día; a caballo, no', async () => {
    await ready(ana, ['endurance-of-the-ranger']);
    await ready(tom, []);
    const start = await patchCompany({
      region: 'wild',
      journey: { from: 'Allá', to: 'Acá', hexes: 12, season: 'summer', forced: true },
    });
    expect(start.journey).toMatchObject({ forced: true, mounted: false });
    expect((await patchCompany({ journey: { mounted: true } })).journey).toMatchObject({
      forced: false,
      mounted: true,
    });
    expect((await patchCompany({ journey: { forced: true } })).journey).toMatchObject({
      forced: true,
      mounted: false,
    });
    const play = await ok('/roll', { heroId: ana, kind: 'skill', skill: 'travel', march: true });
    const value = valuesOf(play)[0];
    if (value?.action !== 'roll' || !value.march) throw new Error('falta la marcha');
    const { march } = value;
    expect(march.days).toBe(Math.ceil((march.to - march.from) / 2));
    expect(march).toMatchObject({ forced: true, mounted: false, fatigue: march.days });
    expect(march.reliefs).toEqual([
      { heroId: ana, heroName: 'Pía', fatigue: 0, virtue: 'endurance-of-the-ranger' },
    ]);
  });

  it('un suceso dice quién se cansa menos y quién recuerda estas tierras', async () => {
    await ready(ana, ['memory-of-ancient-days', 'cram']);
    const play = await ok('/journey-event', { heroId: ana, region: 'dark' });
    const value = valuesOf(play)[0];
    if (value?.action !== 'journeyEvent') throw new Error('falta el suceso');
    expect(value.remembered).toBe(true);
    expect(value.reliefs).toEqual(
      value.fatigue > 0
        ? [{ heroId: ana, heroName: 'Pía', fatigue: value.fatigue - 1, virtue: 'cram' }]
        : [],
    );
    const other = await ok('/journey-event', { heroId: tom, region: 'dark' });
    expect(valuesOf(other)[0]).toMatchObject({ remembered: false });
    await patchCompany({ journey: null });
  });
});

describe('Descansos', () => {
  it('corto: FUERZA en Aguante; quien está Herido, nada', async () => {
    const pia = await ready(ana, [], { endurance: 5 });
    await ready(tom, [], { endurance: 5, wounded: true, injuryDays: 4 });
    const play = await ok('/rest', { kind: 'short' });
    const { strength } = pia.sheet.attributes;
    expect(heroIn(play.company, ana).state.endurance).toBe(5 + strength);
    expect(heroIn(play.company, tom).state.endurance).toBe(5);
    expect(valuesOf(play)[0]).toMatchObject({ action: 'rest', kind: 'short', fellowship: 0 });
  });

  it('prolongado en un refugio, con Comunidad gastada en Esperanza', async () => {
    await ready(ana, [], { endurance: 5, hope: 0, fatigue: 2 });
    await ready(tom, []);
    const { fellowship } = await patchCompany({ fellowship: 2 });
    expect(fellowship.current).toBe(2);
    const play = await ok('/rest', { kind: 'prolonged', refuge: true, fellowship: { [ana]: 2 } });
    const pia = heroIn(play.company, ana);
    expect(pia.state).toMatchObject({ endurance: pia.sheet.maxEndurance, hope: 3, fatigue: 1 });
    expect(play.company.fellowship.current).toBe(0);
    expect(valuesOf(play)[0]).toMatchObject({ fellowship: 2, fellowshipLeft: 0 });
    await patchHero(ana, { hope: 1 });
    await fails('/rest', { kind: 'short', fellowship: { [ana]: 1 } }, 422, /puntos de Comunidad/);
    // Nadie recupera más Esperanza de la que le cabe, y no se gasta nada.
    await patchCompany({ fellowship: 2 });
    await patchHero(ana, { hope: 99 });
    await fails('/rest', { kind: 'short', fellowship: { [ana]: 1 } }, 422, /no le cabe/);
  });
});

describe('Daño fuera de combate', () => {
  it('resta Aguante; a 0, una caída deja Herido y da Sombra a quien lo tiene como Foco', async () => {
    await ready(ana, [], { endurance: 20 });
    await ready(tom, [], { fellowshipFocus: ana });
    const burn = await ok('/harm', {
      heroId: ana,
      source: 'fire',
      level: 'moderate',
      manualRolls: [7, 3],
    });
    expect(valuesOf(burn)[0]).toMatchObject({ action: 'harm', endurance: { from: 20, to: 17 } });
    expect(heroIn(burn.company, ana).state.endurance).toBe(17);
    const fall = await ok('/harm', {
      heroId: ana,
      source: 'falling',
      level: 'severe',
      note: 'Se parte la cornisa',
      manualRolls: [11, 4],
    });
    expect(valuesOf(fall)[0]).toMatchObject({ wound: 'severe', injuryDays: 4, dying: false });
    expect(heroIn(fall.company, ana).state).toMatchObject({
      endurance: 0,
      wounded: true,
      injuryDays: 4,
    });
    expect(valuesOf(fall)[1]).toMatchObject({ action: 'focusShadow', reason: 'wounded' });
    expect(heroIn(fall.company, tom).state.shadow).toBe(1);
    await patchHero(tom, { fellowshipFocus: null });
  });

  it('«Alto destino»: la segunda Herida no lo mata y sube 2 su Esperanza máxima, una vez', async () => {
    const before = await ready(ana, ['high-destiny'], { endurance: 3, wounded: true });
    const saved = await ok('/harm', {
      heroId: ana,
      source: 'fire',
      level: 'severe',
      manualRolls: [9],
    });
    expect(valuesOf(saved)[0]).toMatchObject({ dying: false, virtues: ['high-destiny'] });
    const pia = heroIn(saved.company, ana);
    expect(pia.advancement.highDestiny).toBe(true);
    expect(pia.sheet.maxHope).toBe(before.sheet.maxHope + 2);
    await patchHero(ana, { endurance: 3 });
    const again = await ok('/harm', {
      heroId: ana,
      source: 'fire',
      level: 'severe',
      manualRolls: [9],
    });
    expect(valuesOf(again)[0]).toMatchObject({ wound: 'dying', dying: true, virtues: [] });
  });
});

describe('Adversarios propios guardados', () => {
  const stats = {
    attributeLevel: 4,
    endurance: 16,
    might: 1,
    pool: 'hate',
    poolMax: 3,
    parry: 1,
    armour: 2,
    attacks: [{ id: 'club', rating: 2, damage: 3, injury: 14, specials: [], ranged: false }],
    abilities: [],
    family: 'orcs',
    size: 'normal',
    fearPoints: 0,
    hatred: null,
  };

  it('se guardan al empezar un combate y se repiten por su nombre', async () => {
    await ready(ana, []);
    await ready(tom, []);
    await fails('/combat/start', { foes: [{ stats, keep: true }] }, 422, /Ponle nombre/);
    await fails('/combat/start', { foes: [{ saved: 'Grishkar' }] }, 422, /Grishkar/);
    const start = await ok('/combat/start', { foes: [{ stats, name: 'Grishkar', keep: true }] });
    expect(start.company.ownFoes).toMatchObject([{ name: 'Grishkar', stats: { endurance: 16 } }]);
    await fails('/rest', { kind: 'short' }, 409, /antes de descansar/);
    await ok('/combat/end', { outcome: 'victory' });
    const again = await ok('/combat/start', {
      foes: [{ saved: ' grishkar ', count: 2 }],
      cramped: true,
    });
    expect(again.company.combat).toMatchObject({ cramped: true });
    expect(again.company.combat?.foes).toHaveLength(2);
    expect(again.company.combat?.foes[0]).toMatchObject({
      name: 'Grishkar',
      stats: { endurance: 16, parry: 1 },
    });
    await ok('/combat/end', { outcome: 'victory' });
    // Guardar otro con el mismo nombre lo sustituye; la lista se puede vaciar.
    const stronger = await ok('/combat/start', {
      foes: [{ stats: { ...stats, endurance: 30 }, name: 'grishkar', keep: true }],
    });
    expect(stronger.company.ownFoes).toMatchObject([
      { name: 'grishkar', stats: { endurance: 30 } },
    ]);
    await ok('/combat/end', { outcome: 'victory' });
    expect((await patchCompany({ ownFoes: [] })).ownFoes).toEqual([]);
  });
});

describe('Virtudes en combate', () => {
  it('la que se gasta en un ataque queda apuntada en la ficha', async () => {
    await ready(ana, ['elbereth-gilthoniel']);
    await ready(tom, []);
    await ok('/combat/start', { foes: [{ adversary: 'orc-soldier' }] });
    const hit = await ok('/combat/attack', { heroId: ana, virtue: 'elbereth-gilthoniel' });
    expect(valuesOf(hit)[0]).toMatchObject({
      action: 'combatAttack',
      hopeSpent: 1,
      virtues: ['elbereth-gilthoniel'],
    });
    expect(heroIn(hit.company, ana).state.virtueUses).toEqual({ 'elbereth-gilthoniel': 1 });
    await fails(
      '/combat/task',
      { heroId: tom, task: 'rally-comrades', secondary: true },
      422,
      /acción secundaria/,
    );
    await ok('/combat/end', { outcome: 'escape' });
  });
});
