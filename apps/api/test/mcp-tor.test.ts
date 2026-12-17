import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp, mcp, toolText } from './mcp-helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

let t: TestApp;
let client: Client;
let access: string;
let campaignId: string;
let adventureId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.json<{ campaign: { id: string }; adventureId: string }>(
    client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'El Camino Verde',
      rpgSystem: 'The One Ring 2e',
      ruleset: 'tor-strider',
    }),
  );
  campaignId = created.campaign.id;
  adventureId = created.adventureId;
  ({ accessToken: access } = await connectMcp(t.app, client));
});
afterAll(() => t.close());

const call = async (name: string, args: Record<string, unknown>) => {
  const response = await mcp(t.app, access, 'tools/call', { name, arguments: args });
  return {
    text: toolText(response),
    isError: response.json<{ result: { isError?: boolean } }>().result.isError === true,
  };
};

describe('Claude dirige The One Ring por MCP', () => {
  it('lista las tools tor_*', async () => {
    const list = await mcp(t.app, access, 'tools/list');
    const names = list
      .json<{ result: { tools: { name: string }[] } }>()
      .result.tools.map((x) => x.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'tor_how_to_play',
        'tor_get_company',
        'tor_roll',
        'tor_ask',
        'tor_lore',
        'tor_journey_event',
        'tor_fortune',
        'tor_eye',
        'tor_revelation',
        'tor_update_hero',
        'tor_update_company',
        'tor_preview_hero',
        'tor_create_hero',
        'tor_adversaries',
        'tor_combat_start',
        'tor_set_stance',
        'tor_attack',
        'tor_combat_task',
        'tor_adversary_attack',
        'tor_combat_round',
        'tor_combat_status',
        'tor_combat_end',
        'tor_milestone',
        'tor_fellowship_start',
        'tor_spiritual_recovery',
        'tor_advance',
        'tor_undertaking',
        'tor_fellowship_end',
        'tor_council_start',
        'tor_council_roll',
        'tor_council_end',
        'tor_bout_of_madness',
        'tor_harden_will',
        'tor_patron_quest',
        'tor_quest_end',
        'tor_focus_harm',
        'tor_rest',
        'tor_harm',
      ]),
    );
  });

  it('crea un héroe, tira y consulta los oráculos de Strider', async () => {
    const preview = await call('tor_preview_hero', { build: hobbitBuild() });
    expect(preview.text).toContain('The build is valid.');
    expect(preview.text).toContain('"options":{"attributeRows":[');
    const unspent = await call('tor_preview_hero', {
      build: { ...hobbitBuild(), experienceSkills: {}, experienceProficiencies: {} },
    });
    expect(unspent.text).toContain('15 of 15 Previous Experience points are still unspent');

    const bad = await call('tor_create_hero', {
      campaignId,
      build: { ...hobbitBuild(), features: ['tall', 'merry'] },
    });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain('is not a feature of this culture');

    const created = await call('tor_create_hero', {
      campaignId,
      playerName: 'Ana',
      build: hobbitBuild(),
    });
    expect(created.isError, created.text).toBe(false);
    expect(created.text).toContain('Pía Tallarrisas joined the Company.');

    const company = await call('tor_get_company', { campaignId });
    const heroId = /"heroes":\[\{"id":"([0-9a-f-]+)"/.exec(company.text)?.[1] ?? '';
    expect(heroId).not.toBe('');

    const roll = await call('tor_roll', {
      adventureId,
      heroId,
      kind: 'skill',
      skill: 'scan',
      intent: 'Otear el camino',
    });
    expect(roll.isError, roll.text).toBe(false);
    expect(roll.text).toContain('"kind":"systemRoll"');
    expect(roll.text).toMatch(/success|Failure/);

    const ask = await call('tor_ask', {
      adventureId,
      question: '¿Hay alguien en el puente?',
      odds: 'likely',
    });
    expect(ask.text).toMatch(/"interpretation":"(Yes|No)/);
    // Solo lo que se mueve: las hojas enteras llenarían la conversación en unas pocas tiradas.
    expect(ask.text).toMatch(/"endurance":"\d+\/\d+"/);
    expect(ask.text).not.toContain('"skills"');
    expect(ask.text.length).toBeLessThan(1200);

    const lore = await call('tor_lore', { adventureId });
    expect(lore.text).toContain('Lore Table:');

    const journey = await call('tor_journey_event', { adventureId, terrain: 'road' });
    expect(journey.text).toContain('Journey event');

    const planned = await call('tor_update_company', {
      campaignId,
      journey: { from: 'Bree', to: 'Rivendell', season: 'winter' },
    });
    expect(planned.isError, planned.text).toBe(false);
    expect(planned.text).toContain('Last Bridge (hex 20)');
    expect(planned.text).toMatch(/Rivendell \(hex \d+\)/);
    const marched = await call('tor_roll', {
      adventureId,
      heroId,
      kind: 'skill',
      skill: 'travel',
      march: true,
    });
    expect(marched.isError, marched.text).toBe(false);
    expect(marched.text).toContain('Marching Test');
    expect(marched.text).toMatch(/advances \d+ hexes/);
    expect(marched.text).toContain('"next":"Next: tor_journey_event.');
    const there = await call('tor_journey_event', { adventureId });
    expect(there.text).toMatch(/at hex \d+/);
    // Quién lo afronta va siempre en una lista, aunque sea un solo héroe.
    expect(there.text).toMatch(/"heroIds":\["[0-9a-f-]{36}"\]/);
    await call('tor_update_company', { campaignId, journey: null });

    const eye = await call('tor_eye', { adventureId, delta: 2, reason: 'Sombra en la ciénaga' });
    expect(eye.text).toContain('"eyeAwareness"');

    const tracked = await call('tor_update_hero', {
      campaignId,
      heroId,
      state: { fatigue: 1 },
    });
    expect(tracked.text).toContain('"fatigue":1');

    const foes = await call('tor_adversaries', {});
    expect(foes.text).toContain('Orc Soldier');

    const started = await call('tor_combat_start', {
      adventureId,
      foes: [{ adversary: 'orc-soldier' }, { adversary: 'wild-wolf', count: 2 }],
    });
    expect(started.isError, started.text).toBe(false);
    expect(started.text).toContain('Combat begins');
    expect(started.text).toContain('"abilities"');
    const stance = await call('tor_set_stance', { adventureId, stances: { [heroId]: 'skirmish' } });
    expect(stance.isError, stance.text).toBe(false);
    const attack = await call('tor_attack', { adventureId, heroId });
    expect(attack.isError, attack.text).toBe(false);
    expect(attack.text).toMatch(/"interpretation":"Pía Tallarrisas (hits|misses)/);
    expect(attack.text).toContain('"engagedWith"');
    expect(attack.text).not.toContain('"abilities"');
    const status = await call('tor_combat_status', { campaignId });
    expect(status.text).toContain('Round 1. Order: Pía Tallarrisas.');
    const turn = await call('tor_adversary_attack', { adventureId });
    expect(turn.isError, turn.text).toBe(false);
    expect(turn.text).toContain('Round 2 begins.');
    const task = await call('tor_combat_task', { adventureId, heroId, task: 'gain-ground' });
    expect(task.isError, task.text).toBe(false);
    const round = await call('tor_combat_round', { adventureId });
    expect(round.text).toContain('Round 3 begins.');
    const end = await call('tor_combat_end', { adventureId, outcome: 'victory' });
    expect(end.text).toContain('Combat over after 3 round(s): Victory.');
    const none = await call('tor_combat_status', { campaignId });
    expect(none.text).toContain('No combat in progress.');

    const events = await client.json<{ events: { kind: string; actorType: string }[] }>(
      client.get(api(`/adventures/${adventureId}/events`)),
    );
    expect(events.events.some((e) => e.kind === 'systemRoll')).toBe(true);
    expect(events.events.every((e) => e.actorType === 'mcpClient')).toBe(true);
  });

  it('lleva un consejo: Resistencia, Presentación, Interacción y retirada', async () => {
    const company = await call('tor_get_company', { campaignId });
    const heroId = /"heroes":\[\{"id":"([0-9a-f-]+)"/.exec(company.text)?.[1] ?? '';

    const early = await call('tor_council_roll', { adventureId, heroId, skill: 'courtesy' });
    expect(early.isError).toBe(true);

    const start = await call('tor_council_start', {
      adventureId,
      goal: 'Que Elrond los reciba',
      audience: 'Elrond',
      resistance: 9,
      attitude: { likely: 'friendly', other: 'open' },
    });
    expect(start.isError, start.text).toBe(false);
    expect(start.text).toContain(
      'Council before Elrond: \\"Que Elrond los reciba\\". Resistance 9',
    );
    expect(start.text).toContain('(the Telling Table decided)');

    const intro = await call('tor_council_roll', {
      adventureId,
      heroId,
      skill: 'courtesy',
      intent: 'Saludar en élfico',
    });
    expect(intro.isError, intro.text).toBe(false);
    expect(intro.text).toMatch(/Introduction.*Interaction roll\(s\) to reach 9 successes/);

    const talk = await call('tor_council_roll', { adventureId, heroId, skill: 'persuade' });
    expect(talk.isError, talk.text).toBe(false);
    expect(talk.text).toMatch(/\d+\/9 successes after 1\/\d+ rolls/);
    const status = await call('tor_get_company', { campaignId });
    expect(status.text).toContain('"council":{"goal":"Que Elrond los reciba"');

    const end = await call('tor_council_end', { adventureId });
    expect(end.isError, end.text).toBe(false);
    expect(end.text).toContain('Council over: Failure');
    expect(end.text).toContain('The Company withdrew');
  });

  it('lleva la Sombra: al borde de la locura, el ataque, un Defecto y endurecer la voluntad', async () => {
    const company = await call('tor_get_company', { campaignId });
    const heroId = /"heroes":\[\{"id":"([0-9a-f-]+)"/.exec(company.text)?.[1] ?? '';
    const maxHope = Number(/"hope":"\d+\/(\d+)"/.exec(company.text)?.[1]);
    const edge = await call('tor_update_hero', {
      campaignId,
      heroId,
      state: { shadow: maxHope, shadowScars: 0, flaws: [] },
    });
    expect(edge.isError, edge.text).toBe(false);
    expect(edge.text).toContain('At the edge of madness');

    const bout = await call('tor_bout_of_madness', { adventureId, heroId, source: 'dread' });
    expect(bout.isError, bout.text).toBe(false);
    expect(bout.text).toContain('suffers a bout of madness (Fear');
    expect(bout.text).toContain('becomes Grasping');
    expect(bout.text).toContain('"flaws":[{"id":"grasping","name":"Grasping"}]');

    const flawed = await call('tor_roll', {
      adventureId,
      heroId,
      kind: 'skill',
      skill: 'courtesy',
      flaw: 'grasping',
    });
    expect(flawed.isError, flawed.text).toBe(false);

    await call('tor_update_hero', { campaignId, heroId, state: { shadow: 2 } });
    const harden = await call('tor_harden_will', { adventureId, heroId });
    expect(harden.isError, harden.text).toBe(false);
    expect(harden.text).toContain('hardens their will: 2 Shadow removed for a single scar');
  });

  it('lleva una misión de Mecenas: pedirla, verla en la Compañía y cumplirla', async () => {
    const quest = await call('tor_patron_quest', {
      adventureId,
      patron: 'gilraen',
      how: 'pick',
      number: 1,
    });
    expect(quest.isError, quest.text).toBe(false);
    expect(quest.text).toContain("The table chose it: Gilraen the Fair's quest 1");
    expect(quest.text).toContain('A Ranger has gone missing');
    expect(quest.text).toContain('accept-patron-mission');

    const company = await call('tor_get_company', { campaignId });
    expect(company.text).toContain('"task":"A Ranger has gone missing: find them."');

    const again = await call('tor_patron_quest', { adventureId, how: 'roll' });
    expect(again.isError).toBe(true);

    const end = await call('tor_quest_end', { adventureId, outcome: 'completed' });
    expect(end.isError, end.text).toBe(false);
    expect(end.text).toContain('Quest completed');
    expect(end.text).toContain('complete-patron-mission');
  });

  it('Foco de Comunidad: lo elige un héroe y un daño serio a su Foco le da Sombra', async () => {
    const made = await call('tor_create_hero', { campaignId, build: hobbitBuild('Tom') });
    expect(made.isError, made.text).toBe(false);
    const company = await client.json<{ heroes: { id: string }[] }>(
      client.get(api(`/campaigns/${campaignId}/tor`)),
    );
    const [pia, tom] = company.heroes.map((h) => h.id);
    const focus = await call('tor_update_hero', {
      campaignId,
      heroId: pia,
      state: { fellowshipFocus: tom, shadow: 0 },
    });
    expect(focus.isError, focus.text).toBe(false);
    expect(focus.text).toContain('"fellowshipFocus":"Tom"');

    const harm = await call('tor_focus_harm', { adventureId, heroId: tom, note: 'Atrapado' });
    expect(harm.isError, harm.text).toBe(false);
    expect(harm.text).toContain('Tom came to serious harm');
    expect(harm.text).toContain('Shadow 0 → 1');
  });

  it('descansos, daño y Virtudes que elige el jugador', async () => {
    const heroes = (
      await client.json<{ heroes: { id: string }[] }>(
        client.get(api(`/campaigns/${campaignId}/tor`)),
      )
    ).heroes.map((h) => h.id);
    const updated = await call('tor_update_hero', {
      campaignId,
      heroId: heroes[0],
      state: { extraVirtues: ['ways-of-the-wild'], hope: 5, endurance: 99 },
    });
    expect(updated.text).toContain('"virtuesToChoose":[{"virtue":"ways-of-the-wild"');

    const magic = await call('tor_roll', {
      adventureId,
      heroId: heroes[0],
      kind: 'skill',
      skill: 'explore',
      virtue: 'ways-of-the-wild',
    });
    expect(magic.isError, magic.text).toBe(false);
    expect(magic.text).toContain('Virtue: Ways of the Wild.');

    const harm = await call('tor_harm', {
      adventureId,
      heroId: heroes[0],
      source: 'cold',
      level: 'moderate',
      note: 'Cruzan el vado helado',
    });
    expect(harm.isError, harm.text).toBe(false);
    expect(harm.text).toContain('moderate harm from extreme cold');
    expect(harm.text).toContain('every half hour');

    const rest = await call('tor_rest', { adventureId, kind: 'prolonged', refuge: true });
    expect(rest.isError, rest.text).toBe(false);
    expect(rest.text).toContain('Prolonged Rest');
    expect(rest.text).toContain('Already applied.');
  });
});

describe('Mesa compartida: el Claude de quien fue invitado', () => {
  it('ve la campaña compartida con su papel y juega con la Compañía', async () => {
    const link = await client.json<{ token: string }>(
      client.post(api(`/campaigns/${campaignId}/invites`)),
    );
    const guest = new Client(t.app);
    await guest.devLogin('Invitado');
    expect((await guest.post(api('/invites/accept'), { token: link.token })).statusCode).toBe(200);
    const { accessToken } = await connectMcp(t.app, guest);
    const guestCall = async (name: string, args: Record<string, unknown>) =>
      toolText(await mcp(t.app, accessToken, 'tools/call', { name, arguments: args }));

    const listed = await guestCall('list_campaigns', {});
    expect(listed).toContain('"role":"player"');
    expect(listed).toContain('"sharedBy":"Narradora"');
    expect(listed).toContain(campaignId);

    const company = await client.json<{ heroes: { id: string }[] }>(
      client.get(api(`/campaigns/${campaignId}/tor`)),
    );
    const heroId = company.heroes[0]?.id ?? '';
    const rolled = await guestCall('tor_roll', {
      adventureId,
      heroId,
      kind: 'skill',
      skill: 'scan',
      intent: 'Vigilar el vado',
    });
    expect(rolled).toContain('"kind":"systemRoll"');

    // La Compañía es de toda la mesa: su Claude también lleva las notas.
    const notes = await guestCall('tor_update_company', {
      campaignId,
      notes: 'Notas del invitado',
    });
    expect(notes).toContain('Company updated.');
    const after = await client.json<{ notes: string }>(
      client.get(api(`/campaigns/${campaignId}/tor`)),
    );
    expect(after.notes).toBe('Notas del invitado');

    // Y la tirada queda a nombre de quien conectó a Claude.
    const events = await client.json<{ events: { actorType: string; actorName?: string }[] }>(
      client.get(api(`/adventures/${adventureId}/events`)),
    );
    expect(events.events.at(-1)).toMatchObject({ actorType: 'mcpClient', actorName: 'Invitado' });
  });
});
