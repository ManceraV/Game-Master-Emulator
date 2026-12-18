/**
 * Autorización (docs/01 §1.8.4): cada endpoint con un id se prueba con un usuario ajeno y debe
 * responder 404, igual que si no existiera. El mapa es exhaustivo: un endpoint nuevo sin entrada
 * aquí no compila.
 */
import { buildPath, type EndpointName, endpoints } from '@gme/contracts';
import { illustrations, portraits } from '@gme/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uploadBook } from './book-fixtures.ts';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { connectMcp } from './mcp-helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

let t: TestApp;
const owner = { client: null as unknown as Client };
const intruder = { client: null as unknown as Client };
const ids: Record<string, string> = {};

beforeAll(async () => {
  t = await createTestApp();
  owner.client = new Client(t.app);
  intruder.client = new Client(t.app);
  ids['userId'] = (await owner.client.devLogin('Dueña')).id;
  await intruder.client.devLogin('Intrusa');

  const created = await owner.client.json<{
    campaign: { id: string; characters: { id: string }[] };
    adventureId: string;
  }>(
    owner.client.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'Privada',
      rpgSystem: 'Mothership',
      characters: [{ name: 'Rook' }],
      firstAdventure: { threads: ['Escapar'] },
    }),
  );
  ids['campaignId'] = created.campaign.id;
  ids['adventureId'] = created.adventureId;
  ids['characterId'] = created.campaign.characters[0]?.id ?? '';
  const state = await owner.client.json<{ elements: { id: string }[] }>(
    owner.client.get(api(`/adventures/${created.adventureId}`)),
  );
  ids['elementId'] = state.elements[0]?.id ?? '';
  const play = await owner.client.json<{ events: { id: string }[] }>(
    owner.client.post(api(`/adventures/${created.adventureId}/scenes/first`), {
      strategy: 'meaning',
    }),
  );
  ids['eventId'] = play.events[1]?.id ?? '';
  const entry = await owner.client.json<{ id: string }>(
    owner.client.post(api(`/adventures/${created.adventureId}/journal`), { body: 'Secreto' }),
  );
  ids['entryId'] = entry.id;
  const sessions = await owner.client.json<{ sessions: { id: string }[] }>(
    owner.client.get(api('/auth/sessions')),
  );
  ids['sessionId'] = sessions.sessions[0]?.id ?? '';
  await connectMcp(t.app, owner.client);
  const connected = await owner.client.json<{ apps: { id: string }[] }>(
    owner.client.get(api('/me/connected-apps')),
  );
  ids['grantId'] = connected.apps[0]?.id ?? '';
  const invite = await owner.client.json<{ id: string }>(
    owner.client.post(api(`/campaigns/${created.campaign.id}/invites`)),
  );
  ids['inviteId'] = invite.id;
  // Directa a la base de datos: en las pruebas no hay ningún servicio que la pinte.
  const [illustration] = await t.handle.db
    .insert(illustrations)
    .values({
      adventureId: created.adventureId,
      authorId: ids['userId'],
      caption: 'Privada',
      description: 'Privada',
      style: 'oil',
      shape: 'square',
      service: 'openai',
      model: 'x',
      source: 'user',
    })
    .returning({ id: illustrations.id });
  ids['illustrationId'] = illustration?.id ?? '';
  const [portrait] = await t.handle.db
    .insert(portraits)
    .values({
      campaignId: created.campaign.id,
      elementId: ids['elementId'],
      source: 'user',
      description: 'Privado',
    })
    .returning({ id: portraits.id });
  ids['portraitId'] = portrait?.id ?? '';
  ids['bookId'] = await uploadBook(owner.client);
  // Pistas, combates, tablas… del libro: la clave va en la ruta.
  ids['key'] = 'cartel';
  // Los endpoints de héroes de TOR solo necesitan un id con forma válida: el intruso no llega.
  ids['heroId'] = '00000000-0000-4000-8000-000000000001';
  // Lo mismo con los capítulos de la crónica: la campaña se comprueba antes que la escena.
  ids['sceneId'] = '00000000-0000-4000-8000-000000000001';
});
afterAll(() => t.close());

/** Cuerpo válido para cada endpoint (para que la validación no tape la autorización). */
const SAMPLE_BODIES = {
  health: undefined,
  authConfig: undefined,
  session: undefined,
  devLogin: { name: 'x' },
  accessCodeLogin: { code: 'x', name: 'x' },
  logout: undefined,
  listSessions: undefined,
  revokeSession: undefined,
  updateMe: {},
  deleteMe: { confirm: 'DELETE' },
  listCampaigns: undefined,
  createCampaign: { kind: 'oneShot', title: 't', rpgSystem: 's' },
  getCampaign: undefined,
  updateCampaign: { title: 'Mía' },
  deleteCampaign: undefined,
  createCharacter: { name: 'Intruso' },
  updateCharacter: { name: 'Intruso' },
  deleteCharacter: undefined,
  listElements: undefined,
  createElement: { kind: 'thread', name: 'Intruso' },
  updateElement: { name: 'Intruso' },
  listAdventures: undefined,
  createAdventure: {},
  getAdventure: undefined,
  updateAdventure: { title: 'Mía' },
  askFateQuestion: { question: '¿?', odds: 'likely' },
  generateRandomEvent: {},
  rollMeaning: { tableId: 'test.actions' },
  startFirstScene: { strategy: 'idea' },
  startScene: { expectedScene: 'x' },
  rollSceneAdjustment: {},
  endScene: { pcInControl: true },
  rollOnList: { list: 'threads' },
  updateList: { op: 'create', list: 'threads', name: 'x' },
  npcBehavior: { expectedAction: 'x', odds: 'likely' },
  npcStatistic: { statistic: 'x', expectedValue: 1, odds: 'likely' },
  rollDice: { expression: '1d6' },
  overrideChaos: { chaosFactor: 9, reason: 'x' },
  retcon: { reason: 'x' },
  listEvents: undefined,
  exportLog: undefined,
  publicKey: undefined,
  listJournal: undefined,
  createJournalEntry: { body: 'x' },
  updateJournalEntry: { body: 'x' },
  deleteJournalEntry: undefined,
  meaningTables: undefined,
  oauthConsentInfo: undefined,
  oauthDecision: undefined,
  listConnectedApps: undefined,
  revokeConnectedApp: undefined,
  listMembers: undefined,
  createInvite: undefined,
  revokeInvite: undefined,
  removeMember: undefined,
  leaveCampaign: undefined,
  previewInvite: { token: 'x'.repeat(43) },
  acceptInvite: { token: 'x'.repeat(43) },
  getTorCompany: undefined,
  updateTorCompany: { notes: 'x' },
  previewTorHero: { build: hobbitBuild() },
  createTorHero: { build: hobbitBuild() },
  updateTorHero: { playerName: 'x' },
  deleteTorHero: undefined,
  torRoll: { heroId: '00000000-0000-4000-8000-000000000001', kind: 'valour' },
  torTelling: {},
  torLore: {},
  torFortune: { table: 'fortune' },
  torJourneyEvent: {},
  torEye: { delta: 1 },
  torRest: { kind: 'short' },
  torHarm: { heroId: '00000000-0000-4000-8000-000000000001', source: 'fire', level: 'severe' },
  torRevelation: {},
  torCombatStart: { foes: [{ adversary: 'orc-soldier' }] },
  torCombatStance: { stances: {} },
  torCombatAttack: { heroId: '00000000-0000-4000-8000-000000000001' },
  torCombatFoes: {},
  torCombatTask: { heroId: '00000000-0000-4000-8000-000000000001', task: 'intimidate-foe' },
  torCombatRound: {},
  torCombatEnd: {},
  torMilestone: { milestone: 'noteworthy-encounter' },
  torFellowshipStart: {},
  torFellowshipShadow: { amount: 1 },
  torAdvance: { heroId: '00000000-0000-4000-8000-000000000001', skills: ['riddle'] },
  torUndertaking: { undertaking: 'gather-rumours' },
  torFellowshipEnd: {},
  torCouncilStart: { goal: 'Pedir paso', resistance: 3 },
  torCouncilEnd: {},
  torMadness: { heroId: '00000000-0000-4000-8000-000000000001' },
  torHardenWill: { heroId: '00000000-0000-4000-8000-000000000001' },
  torQuestStart: { patron: 'gandalf', how: 'roll' },
  torQuestEnd: { outcome: 'completed' },
  torFocusHarm: { heroId: '00000000-0000-4000-8000-000000000001' },
  narrate: { text: 'La puerta cede.' },
  updateTrack: { op: 'create', threadId: '00000000-0000-4000-8000-000000000001', length: 10 },
  addTrackProgress: { trackId: '00000000-0000-4000-8000-000000000001' },
  discoveryCheck: { trackId: '00000000-0000-4000-8000-000000000001', odds: 'fiftyFifty' },
  updateKeyedScene: { op: 'create', event: 'Zombis', trigger: 'Cada escena' },
  spendPerilPoint: {},
  playSession: { op: 'start' },
  updateListSet: { op: 'create', kinds: ['threads'], label: 'Mazmorra' },
  getVoice: undefined,
  backtrack: { to: 'lastPlay' },
  previewBacktrack: { to: 'sceneStart' },
  correctGm: { op: 'add', text: 'La puerta estaba abierta.' },
  getImages: undefined,
  listIllustrations: undefined,
  listCampaignIllustrations: undefined,
  createIllustration: { description: 'La torre.' },
  updateIllustration: { caption: 'Mía' },
  uploadIllustration: { image: 'aGVsbG8=', caption: 'Mía' },
  retryIllustration: undefined,
  deleteIllustration: undefined,
  listPortraits: undefined,
  paintPortrait: { characterId: '00000000-0000-4000-8000-000000000001', description: 'Alta.' },
  uploadPortrait: { characterId: '00000000-0000-4000-8000-000000000001', image: 'aGVsbG8=' },
  updatePortrait: { description: 'Alta.' },
  deletePortrait: undefined,
  getCampaignVoices: undefined,
  listBooks: undefined,
  uploadBook: { file: {} },
  replaceBook: { file: {} },
  deleteBook: undefined,
  getBookPlay: undefined,
  getBookNotes: undefined,
  moveBook: { to: 'fonda' },
  openClue: {},
  rollBookTable: undefined,
  startBookCombat: {},
  startBookJourney: undefined,
  startBookCouncil: undefined,
  torCombatUnadjust: {},
  updateCampaignVoices: { cast: [{ name: 'x', voice: 'male' }] },
  getChronicle: undefined,
  updateChapter: { body: 'Mío.' },
  deleteChapter: undefined,
  getPush: undefined,
  savePushDevice: undefined,
  removePushDevice: undefined,
  updateNotices: undefined,
  testPush: undefined,
  setLiveView: { channel: '00000000-0000-4000-8000-000000000001', visible: true },
  getGmWeb: undefined,
  setGmWeb: { enabled: false },
  getGmWebChat: undefined,
  sendGmWebMessage: { text: 'Hola' },
  retryGmWeb: undefined,
} satisfies Record<EndpointName, unknown>;

const scoped = (Object.keys(endpoints) as EndpointName[]).filter((name) =>
  /:[A-Za-z]+/.test(endpoints[name].path),
);

describe('Un usuario ajeno no ve ni toca nada', () => {
  it.each(scoped)('%s → 404', async (name) => {
    const def = endpoints[name];
    const response = await intruder.client.request({
      method: def.method,
      url: buildPath(def.path, ids),
      ...(SAMPLE_BODIES[name] !== undefined && {
        payload: SAMPLE_BODIES[name],
      }),
    });
    expect(response.statusCode, response.body).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('su lista de campañas no incluye la ajena', async () => {
    const list = await intruder.client.json<{ campaigns: unknown[] }>(
      intruder.client.get(api('/campaigns')),
    );
    expect(list.campaigns).toEqual([]);
  });

  it('su biblioteca de aventuras no incluye la ajena', async () => {
    const list = await intruder.client.json<{ books: unknown[] }>(
      intruder.client.get(api('/library')),
    );
    expect(list.books).toEqual([]);
  });

  it('y la dueña sigue teniendo todo intacto', async () => {
    const campaign = await owner.client.json<{ title: string; characters: { name: string }[] }>(
      owner.client.get(api(`/campaigns/${ids['campaignId'] ?? ''}`)),
    );
    expect(campaign.title).toBe('Privada');
    expect(campaign.characters.map((c) => c.name)).toEqual(['Rook']);
    expect((await owner.client.get(api('/auth/session'))).statusCode).toBe(200);
  });
});

describe('Borrado de cuenta', () => {
  it('borra todo lo del usuario, registro incluido', async () => {
    const response = await owner.client.delete(api('/me'), { confirm: 'DELETE' });
    expect(response.statusCode).toBe(200);
    expect((await owner.client.get(api('/auth/session'))).statusCode).toBe(401);
    const { adventureBooks, campaigns, oracleEvents } = await import('@gme/db');
    expect(await t.handle.db.select().from(adventureBooks)).toEqual([]);
    expect(await t.handle.db.select().from(campaigns)).toEqual([]);
    expect(await t.handle.db.select().from(oracleEvents)).toEqual([]);
  });
});
