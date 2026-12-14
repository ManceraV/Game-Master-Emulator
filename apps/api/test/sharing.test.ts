/**
 * Mesa compartida (D14): invitar, unirse, jugar juntos y los límites de cada papel.
 */
import { type LedgerBody, ledgerBodyOf, verifyChain } from '@gme/contracts';
import { campaignInvites, campaignMembers } from '@gme/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, type TestApp } from './helpers.ts';
import { hobbitBuild } from './tor-fixtures.ts';

let t: TestApp;
let ana: Client;
let beto: Client;
let carla: Client;
let betoId = '';
let campaignId = '';
let adventureId = '';

interface Invite {
  id: string;
  token: string;
  uses: number;
  maxUses: number;
  expiresAt: string;
}
interface Event {
  kind: string;
  actorId: string;
  actorName?: string | null;
}

const invite = async (by: Client = ana) =>
  by.json<Invite>(by.post(api(`/campaigns/${campaignId}/invites`)));
const accept = (client: Client, token: string) => client.post(api('/invites/accept'), { token });

beforeAll(async () => {
  t = await createTestApp();
  ana = new Client(t.app);
  beto = new Client(t.app);
  carla = new Client(t.app);
  await ana.devLogin('Ana');
  betoId = (await beto.devLogin('Beto')).id;
  await carla.devLogin('Carla');
  const created = await ana.json<{ campaign: { id: string }; adventureId: string }>(
    ana.post(api('/campaigns'), {
      kind: 'campaign',
      title: 'La cripta',
      rpgSystem: 'The One Ring',
      firstAdventure: { threads: ['Encontrar la salida'] },
    }),
  );
  campaignId = created.campaign.id;
  adventureId = created.adventureId;
  await ana.post(api(`/adventures/${adventureId}/scenes/first`), { strategy: 'idea' });
});
afterAll(() => t.close());

describe('Invitar y unirse', () => {
  let token = '';

  it('el dueño crea un enlace: caduca en 7 días y solo se guarda su hash', async () => {
    const created = await invite();
    token = created.token;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.maxUses).toBe(8);
    const days = (Date.parse(created.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
    const [row] = await t.handle.db
      .select()
      .from(campaignInvites)
      .where(eq(campaignInvites.id, created.id));
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('quien recibe el enlace ve quién le invita y a qué', async () => {
    const preview = await beto.json(beto.post(api('/invites/preview'), { token }));
    expect(preview).toMatchObject({
      campaignId,
      campaignTitle: 'La cripta',
      invitedBy: 'Ana',
      role: 'player',
      alreadyMember: false,
    });
  });

  it('sin sesión no se puede ni mirar', async () => {
    const anon = new Client(t.app);
    expect((await anon.post(api('/invites/preview'), { token })).statusCode).toBe(401);
  });

  it('al aceptar entra como jugador y la campaña aparece en su inicio', async () => {
    const response = await accept(beto, token);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ campaignId, role: 'player' });
    const list = await beto.json<{ campaigns: Record<string, unknown>[] }>(
      beto.get(api('/campaigns')),
    );
    expect(list.campaigns).toHaveLength(1);
    expect(list.campaigns[0]).toMatchObject({
      id: campaignId,
      role: 'player',
      memberCount: 2,
      ownerName: 'Ana',
      playMode: 'group',
    });
  });

  it('volver a abrir el enlace no gasta otra unión', async () => {
    expect((await accept(beto, token)).statusCode).toBe(200);
    const members = await ana.json<{ invites: Record<string, unknown>[] }>(
      ana.get(api(`/campaigns/${campaignId}/members`)),
    );
    expect(members.invites).toHaveLength(1);
    expect(members.invites[0]?.['uses']).toBe(1);
    // El token en claro no vuelve a salir nunca.
    expect(members.invites[0]).not.toHaveProperty('token');
  });

  it('el dueño ve a los miembros y sus enlaces; el jugador, solo a los miembros', async () => {
    const forAna = await ana.json<{
      yourRole: string;
      members: { displayName: string; role: string; you: boolean }[];
      invites: unknown[];
    }>(ana.get(api(`/campaigns/${campaignId}/members`)));
    expect(forAna.yourRole).toBe('owner');
    expect(forAna.members.map((m) => [m.displayName, m.role, m.you])).toEqual([
      ['Ana', 'owner', true],
      ['Beto', 'player', false],
    ]);
    expect(forAna.invites).toHaveLength(1);
    const forBeto = await beto.json<{ yourRole: string; invites: unknown[] }>(
      beto.get(api(`/campaigns/${campaignId}/members`)),
    );
    expect(forBeto.yourRole).toBe('player');
    expect(forBeto.invites).toEqual([]);
  });

  it('un token inventado no sirve', async () => {
    const fake = 'A'.repeat(43);
    expect((await accept(carla, fake)).statusCode).toBe(404);
    expect((await carla.post(api('/invites/preview'), { token: 'corto' })).statusCode).toBe(400);
  });
});

describe('Jugar juntos', () => {
  it('el jugador pregunta al oráculo y el dueño lo ve con su nombre', async () => {
    const response = await beto.post(api(`/adventures/${adventureId}/fate-questions`), {
      question: '¿Hay una salida?',
      odds: 'likely',
    });
    expect(response.statusCode, response.body).toBe(200);
    const { events } = await ana.json<{ events: Event[] }>(
      ana.get(api(`/adventures/${adventureId}/events`)),
    );
    const asked = events.filter((e) => e.kind === 'fateQuestion');
    expect(asked.at(-1)).toMatchObject({ actorId: betoId, actorName: 'Beto' });
    expect(events[0]?.actorName).toBe('Ana');
  });

  it('el nombre no entra en el registro firmado: la cadena sigue verificando', async () => {
    const log = await ana.json<{
      publicKey: { spki: string };
      events: (LedgerBody & { prevHash: string | null; hash: string; signature: string })[];
    }>(ana.get(api(`/adventures/${adventureId}/log`)));
    const records = log.events.map((e) => ({
      body: ledgerBodyOf(e),
      prevHash: e.prevHash,
      hash: e.hash,
      signature: e.signature,
    }));
    const verification = await verifyChain(records, log.publicKey.spki);
    expect(verification.problems).toEqual([]);
    expect(log.events.some((e) => 'actorName' in e)).toBe(true);
  });

  it('las notas del diario llevan autor; cada cual edita las suyas', async () => {
    const note = await ana.json<{ id: string; authorName: string }>(
      ana.post(api(`/adventures/${adventureId}/journal`), { body: 'Nota de Ana' }),
    );
    expect(note.authorName).toBe('Ana');
    const mine = await beto.json<{ id: string; authorName: string }>(
      beto.post(api(`/adventures/${adventureId}/journal`), { body: 'Nota de Beto' }),
    );
    expect(mine.authorName).toBe('Beto');
    expect((await beto.patch(api(`/journal/${note.id}`), { body: 'x' })).statusCode).toBe(403);
    expect((await beto.patch(api(`/journal/${mine.id}`), { body: 'Corregida' })).statusCode).toBe(
      200,
    );
    // El dueño puede ordenar el diario entero.
    expect((await ana.delete(api(`/journal/${mine.id}`))).statusCode).toBe(200);
  });

  it('el jugador puede crear hilos, personajes y renombrar la aventura', async () => {
    expect(
      (await beto.post(api(`/campaigns/${campaignId}/elements`), { kind: 'thread', name: 'Huir' }))
        .statusCode,
    ).toBe(201);
    expect(
      (await beto.post(api(`/campaigns/${campaignId}/characters`), { name: 'Bilbo' })).statusCode,
    ).toBe(201);
    expect(
      (await beto.patch(api(`/adventures/${adventureId}`), { title: 'Otra' })).statusCode,
    ).toBe(200);
  });

  it('pero no borra, ni cambia ajustes, ni gestiona miembros (403)', async () => {
    const forbidden = [
      await beto.delete(api(`/campaigns/${campaignId}`)),
      await beto.patch(api(`/campaigns/${campaignId}`), { title: 'Mía' }),
      await beto.post(api(`/campaigns/${campaignId}/invites`)),
      await beto.delete(api(`/campaigns/${campaignId}/members/${betoId}`)),
    ];
    for (const response of forbidden) {
      expect(response.statusCode, response.body).toBe(403);
      expect(response.json()).toMatchObject({ error: { code: 'FORBIDDEN' } });
    }
  });
});

describe('Enlaces anulados, caducados y agotados', () => {
  it('un enlace anulado deja de servir', async () => {
    const created = await invite();
    const revoke = await ana.delete(api(`/campaigns/${campaignId}/invites/${created.id}`));
    expect(revoke.statusCode).toBe(200);
    expect((await carla.post(api('/invites/preview'), { token: created.token })).statusCode).toBe(
      404,
    );
    expect((await accept(carla, created.token)).statusCode).toBe(404);
  });

  it('un enlace caducado deja de servir', async () => {
    const created = await invite();
    await t.handle.db
      .update(campaignInvites)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(campaignInvites.id, created.id));
    expect((await accept(carla, created.token)).statusCode).toBe(404);
  });

  it('un enlace agotado deja de servir', async () => {
    const created = await invite();
    await t.handle.db
      .update(campaignInvites)
      .set({ uses: created.maxUses })
      .where(eq(campaignInvites.id, created.id));
    expect((await accept(carla, created.token)).statusCode).toBe(404);
  });

  it('nadie ajeno entra por casualidad', async () => {
    expect((await carla.get(api(`/campaigns/${campaignId}`))).statusCode).toBe(404);
  });
});

describe('Salir y expulsar', () => {
  it('quien se va pierde el acceso; el dueño no puede irse', async () => {
    const created = await invite();
    expect((await accept(carla, created.token)).statusCode).toBe(200);
    expect((await carla.get(api(`/adventures/${adventureId}`))).statusCode).toBe(200);
    expect((await carla.post(api(`/campaigns/${campaignId}/leave`))).statusCode).toBe(200);
    expect((await carla.get(api(`/adventures/${adventureId}`))).statusCode).toBe(404);
    expect((await ana.post(api(`/campaigns/${campaignId}/leave`))).statusCode).toBe(409);
  });

  it('el dueño expulsa a un miembro y este deja de ver la campaña', async () => {
    expect((await ana.delete(api(`/campaigns/${campaignId}/members/${betoId}`))).statusCode).toBe(
      200,
    );
    expect((await beto.get(api(`/campaigns/${campaignId}`))).statusCode).toBe(404);
    expect((await beto.get(api(`/adventures/${adventureId}/events`))).statusCode).toBe(404);
    const list = await beto.json<{ campaigns: unknown[] }>(beto.get(api('/campaigns')));
    expect(list.campaigns).toEqual([]);
    // Sus jugadas siguen en el registro, con su nombre.
    const { events } = await ana.json<{ events: Event[] }>(
      ana.get(api(`/adventures/${adventureId}/events`)),
    );
    expect(events.some((e) => e.actorName === 'Beto')).toBe(true);
  });

  it('el dueño no puede expulsarse a sí mismo', async () => {
    const me = await ana.json<{ members: { userId: string; you: boolean }[] }>(
      ana.get(api(`/campaigns/${campaignId}/members`)),
    );
    const own = me.members.find((m) => m.you)?.userId ?? '';
    expect((await ana.delete(api(`/campaigns/${campaignId}/members/${own}`))).statusCode).toBe(400);
  });
});

describe('The One Ring compartido: una Compañía en la misma mesa', () => {
  let torCampaign = '';
  let torAdventure = '';
  let anaHero = '';
  let dani: Client;
  let daniId = '';

  interface Company {
    heroes: { id: string; name: string; state: { fatigue: number } }[];
  }
  const company = (client: Client) => client.get(api(`/campaigns/${torCampaign}/tor`));
  const heroPath = (heroId = '') =>
    api(`/campaigns/${torCampaign}/tor/heroes${heroId ? `/${heroId}` : ''}`);
  const roll = (client: Client) =>
    client.post(api(`/adventures/${torAdventure}/tor/roll`), {
      heroId: anaHero,
      kind: 'skill',
      skill: 'scan',
      intent: 'Otear el camino',
    });

  beforeAll(async () => {
    const created = await ana.json<{ campaign: { id: string }; adventureId: string }>(
      ana.post(api('/campaigns'), {
        kind: 'campaign',
        title: 'El Camino Verde',
        rpgSystem: 'The One Ring 2e',
        ruleset: 'tor-strider',
      }),
    );
    torCampaign = created.campaign.id;
    torAdventure = created.adventureId;
    const withHero = await ana.json<Company>(
      ana.post(heroPath(), { playerName: 'Ana', build: hobbitBuild() }),
    );
    anaHero = withHero.heroes[0]?.id ?? '';
    const link = await ana.json<Invite>(ana.post(api(`/campaigns/${torCampaign}/invites`)));
    expect((await accept(beto, link.token)).statusCode).toBe(200);
    dani = new Client(t.app);
    daniId = (await dani.devLogin('Dani')).id;
    expect((await accept(dani, link.token)).statusCode).toBe(200);
    // Aún no hay forma de nombrar espectadores desde la web: se ajusta el papel en la base.
    await t.handle.db
      .update(campaignMembers)
      .set({ role: 'viewer' })
      .where(and(eq(campaignMembers.campaignId, torCampaign), eq(campaignMembers.userId, daniId)));
  });

  it('el jugador ve la Compañía, crea su héroe y edita el de otra', async () => {
    expect((await company(beto)).statusCode).toBe(200);
    const created = await beto.post(heroPath(), {
      playerName: 'Beto',
      build: hobbitBuild('Tom Hojarasca'),
    });
    expect(created.statusCode, created.body).toBe(201);
    const edited = await beto.patch(heroPath(anaHero), { state: { fatigue: 1 } });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json<Company>().heroes.find((h) => h.id === anaHero)?.state.fatigue).toBe(1);
    const notes = await beto.patch(api(`/campaigns/${torCampaign}/tor`), {
      notes: 'Rumbo al este',
    });
    expect(notes.statusCode, notes.body).toBe(200);
  });

  it('el jugador tira por un héroe y la tirada queda a su nombre', async () => {
    const response = await roll(beto);
    expect(response.statusCode, response.body).toBe(200);
    const { events } = await ana.json<{ events: Event[] }>(
      ana.get(api(`/adventures/${torAdventure}/events`)),
    );
    expect(events.find((e) => e.kind === 'systemRoll')).toMatchObject({ actorName: 'Beto' });
  });

  it('el espectador mira pero no juega (403)', async () => {
    expect((await company(dani)).statusCode).toBe(200);
    expect((await dani.get(api(`/adventures/${torAdventure}/events`))).statusCode).toBe(200);
    const blocked = [
      await roll(dani),
      await dani.post(api(`/adventures/${torAdventure}/tor/lore`), {}),
      await dani.post(heroPath(), { build: hobbitBuild('Intruso') }),
      await dani.patch(heroPath(anaHero), { state: { fatigue: 2 } }),
      await dani.delete(heroPath(anaHero)),
      await dani.patch(api(`/campaigns/${torCampaign}/tor`), { notes: 'x' }),
    ];
    for (const response of blocked) {
      expect(response.statusCode, response.body).toBe(403);
    }
  });

  it('quien no es miembro no ve la Compañía (404)', async () => {
    expect((await company(carla)).statusCode).toBe(404);
    expect((await roll(carla)).statusCode).toBe(404);
  });
});
