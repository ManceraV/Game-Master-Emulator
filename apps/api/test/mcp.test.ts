/**
 * MCP de punta a punta (docs/06-mcp.md): registro dinámico, consentimiento, PKCE, tokens con
 * rotación, `/mcp` con Bearer y tools que escriben en el registro firmado como `mcpClient`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, ORIGIN, type TestApp } from './helpers.ts';
import {
  authorizeParams,
  connectMcp,
  form,
  mcp,
  pkce,
  REDIRECT_URI,
  RESOURCE,
  registerMcpClient,
  toolText,
} from './mcp-helpers.ts';

let t: TestApp;
let client: Client;
let adventureId: string;

beforeAll(async () => {
  t = await createTestApp();
  client = new Client(t.app);
  await client.devLogin('Narradora');
  const created = await client.json<{ adventureId: string }>(
    client.post(api('/campaigns'), {
      kind: 'adventure',
      title: 'La Torre Hundida',
      rpgSystem: 'The One Ring',
      firstAdventure: { threads: ['Encontrar el mapa'], characters: ['Hethlin'] },
    }),
  );
  adventureId = created.adventureId;
});
afterAll(() => t.close());

const token = (payload: Record<string, string>) =>
  t.app.inject({
    method: 'POST',
    url: '/oauth/token',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: form(payload),
  });

describe('Metadatos OAuth', () => {
  it('publica el recurso protegido y el servidor de autorización', async () => {
    const resource = await t.app.inject({ url: '/.well-known/oauth-protected-resource/mcp' });
    expect(resource.json()).toMatchObject({ resource: RESOURCE, authorization_servers: [ORIGIN] });
    const server = await t.app.inject({ url: '/.well-known/oauth-authorization-server' });
    expect(server.json()).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`,
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
    });
  });

  it('/mcp sin token responde 401 con la pista del recurso', async () => {
    const response = await mcp(t.app, null, 'tools/list');
    expect(response.statusCode).toBe(401);
    expect(response.headers['www-authenticate']).toContain(
      `resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`,
    );
    const bad = await mcp(t.app, 'inventado', 'tools/list');
    expect(bad.statusCode).toBe(401);
    expect(bad.headers['www-authenticate']).toContain('error="invalid_token"');
  });
});

describe('Registro y autorización', () => {
  it('rechaza redirect URIs que no son https ni loopback', async () => {
    const response = await t.app.inject({
      method: 'POST',
      url: '/oauth/register',
      payload: { redirect_uris: ['http://evil.example/cb'] },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: 'invalid_redirect_uri' });
  });

  it('/oauth/authorize manda a la página de consentimiento o devuelve el error al cliente', async () => {
    const clientId = await registerMcpClient(t.app);
    const { challenge } = pkce();
    const good = new URLSearchParams(authorizeParams(clientId, challenge)).toString();
    const ok = await t.app.inject({ url: `/oauth/authorize?${good}` });
    expect(ok.statusCode).toBe(302);
    expect(ok.headers.location).toMatch(/^\/oauth\/consent\?/);

    const noPkce = new URLSearchParams({
      ...authorizeParams(clientId, challenge),
      code_challenge_method: 'plain',
    }).toString();
    const refused = await t.app.inject({ url: `/oauth/authorize?${noPkce}` });
    expect(refused.statusCode).toBe(302);
    const location = new URL(String(refused.headers.location));
    expect(location.origin + location.pathname).toBe(REDIRECT_URI);
    expect(location.searchParams.get('error')).toBe('invalid_request');
    expect(location.searchParams.get('state')).toBe('st4te');

    const unknownRedirect = new URLSearchParams({
      ...authorizeParams(clientId, challenge),
      redirect_uri: 'https://otro.example/cb',
    }).toString();
    expect((await t.app.inject({ url: `/oauth/authorize?${unknownRedirect}` })).statusCode).toBe(
      400,
    );
  });

  it('el consentimiento exige sesión y muestra el cliente', async () => {
    const clientId = await registerMcpClient(t.app, 'Claude');
    const { challenge } = pkce();
    const query = new URLSearchParams(authorizeParams(clientId, challenge)).toString();
    const anonymous = new Client(t.app);
    expect((await anonymous.get(api(`/oauth/consent?${query}`))).statusCode).toBe(401);
    const info = await client.json(client.get(api(`/oauth/consent?${query}`)));
    expect(info).toMatchObject({ clientName: 'Claude', redirectHost: 'localhost:33418' });
  });

  it('denegar vuelve al cliente con access_denied', async () => {
    const clientId = await registerMcpClient(t.app);
    const { challenge } = pkce();
    const response = await client.json<{ redirectTo: string }>(
      client.post(api('/oauth/consent'), {
        ...authorizeParams(clientId, challenge),
        decision: 'deny',
      }),
    );
    const url = new URL(response.redirectTo);
    expect(url.searchParams.get('error')).toBe('access_denied');
    expect(url.searchParams.get('code')).toBeNull();
  });

  it('PKCE incorrecto, código reutilizado y redirect distinta fallan', async () => {
    const clientId = await registerMcpClient(t.app);
    const { verifier, challenge } = pkce();
    const approve = async () => {
      const r = await client.json<{ redirectTo: string }>(
        client.post(api('/oauth/consent'), {
          ...authorizeParams(clientId, challenge),
          decision: 'approve',
        }),
      );
      const url = new URL(r.redirectTo);
      expect(url.searchParams.get('state')).toBe('st4te');
      expect(url.searchParams.get('iss')).toBe(ORIGIN);
      return url.searchParams.get('code') ?? '';
    };
    const base = {
      grant_type: 'authorization_code',
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
    };

    const wrongVerifier = await token({
      ...base,
      code: await approve(),
      code_verifier: pkce().verifier,
    });
    expect(wrongVerifier.json()).toMatchObject({ error: 'invalid_grant' });

    const wrongRedirect = await token({
      ...base,
      code: await approve(),
      code_verifier: verifier,
      redirect_uri: 'http://localhost:1/other',
    });
    expect(wrongRedirect.json()).toMatchObject({ error: 'invalid_grant' });

    const code = await approve();
    const first = await token({ ...base, code, code_verifier: verifier });
    expect(first.statusCode).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    const again = await token({ ...base, code, code_verifier: verifier });
    expect(again.statusCode).toBe(400);
    expect(again.json()).toMatchObject({ error: 'invalid_grant' });
  });
});

describe('Claude juega por MCP', () => {
  let access: string;

  beforeAll(async () => {
    ({ accessToken: access } = await connectMcp(t.app, client));
  });

  it('initialize → tools/list → tools/call', async () => {
    const init = await mcp(t.app, access, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    });
    expect(init.statusCode).toBe(200);
    const initBody = init.json<{
      result: { serverInfo: { name: string }; instructions: string };
    }>();
    expect(initBody.result.serverInfo.name).toBe('game-master-emulator');
    expect(initBody.result.instructions).toContain('Spanish');

    const list = await mcp(t.app, access, 'tools/list');
    const names = list
      .json<{ result: { tools: { name: string }[] } }>()
      .result.tools.map((x) => x.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'how_to_gm',
        'list_campaigns',
        'get_adventure_state',
        'mythic_ask_fate_question',
        'mythic_random_event',
        'mythic_meaning',
        'mythic_start_first_scene',
        'mythic_test_scene',
        'mythic_end_scene',
        'add_journal_note',
        'roll_dice',
      ]),
    );

    const campaigns = toolText(
      await mcp(t.app, access, 'tools/call', { name: 'list_campaigns', arguments: {} }),
    );
    expect(campaigns).toContain('La Torre Hundida');
    expect(campaigns).toContain(adventureId);
  });

  it('las jugadas quedan en el registro firmado como mcpClient y la web las ve', async () => {
    const call = (name: string, args: Record<string, unknown>) =>
      mcp(t.app, access, 'tools/call', { name, arguments: { adventureId, ...args } });

    const state = toolText(await call('get_adventure_state', {}));
    expect(state).toContain('needsFirstScene');
    expect(state).toContain('Encontrar el mapa');

    const first = toolText(
      await call('mythic_start_first_scene', {
        strategy: 'idea',
        idea: 'Llegamos a la torre al anochecer.',
      }),
    );
    expect(first).toContain('"kind":"firstScene"');

    const fate = toolText(
      await call('mythic_ask_fate_question', {
        question: '¿Está la puerta abierta?',
        odds: 'likely',
      }),
    );
    expect(fate).toContain('"kind":"fateQuestion"');
    expect(fate).toMatch(/Yes|No/);
    // Una consulta no repite lo que Claude ya sabe; el estado entero, con get_adventure_state.
    expect(fate).toContain('"chaosFactor"');
    expect(fate).not.toContain('"playerCharacters"');
    expect(fate).not.toContain('"threads"');

    const meaning = toolText(await call('mythic_meaning', { table: 'actions' }));
    expect(meaning).toContain('Inspiration words');

    const dice = toolText(await call('roll_dice', { expression: '2d6+1', label: 'Daño' }));
    expect(dice).toContain('Total:');

    const end = toolText(
      await call('mythic_end_scene', {
        summary: 'Entramos en la torre.',
        pcInControl: true,
        listUpdates: [{ op: 'create', list: 'characters', name: 'El Guardián' }],
      }),
    );
    expect(end).toContain('"kind":"sceneEnd"');
    expect(end).toContain('"name":"El Guardián"');

    const note = toolText(await call('add_journal_note', { text: 'El mapa está en la cripta.' }));
    expect(note).toContain('Note saved');

    const events = await client.json<{ events: { kind: string; actorType: string }[] }>(
      client.get(api(`/adventures/${adventureId}/events`)),
    );
    expect(events.events.length).toBeGreaterThanOrEqual(5);
    expect(events.events.every((e) => e.actorType === 'mcpClient')).toBe(true);
    const journal = await client.json<{ entries: { body: string }[] }>(
      client.get(api(`/adventures/${adventureId}/journal`)),
    );
    expect(journal.entries.map((e) => e.body)).toContain('El mapa está en la cripta.');
  });

  it('los errores de reglas vuelven como resultado isError, no como excepción', async () => {
    const response = await mcp(t.app, access, 'tools/call', {
      name: 'mythic_start_first_scene',
      arguments: { adventureId, strategy: 'randomEvent' },
    });
    const body = response.json<{ result: { isError: boolean; content: { text: string }[] } }>();
    expect(body.result.isError).toBe(true);
  });

  it('otra usuaria no alcanza la aventura con su token', async () => {
    const other = new Client(t.app);
    await other.devLogin('Ajena');
    const { accessToken } = await connectMcp(t.app, other);
    const response = await mcp(t.app, accessToken, 'tools/call', {
      name: 'get_adventure_state',
      arguments: { adventureId },
    });
    const body = response.json<{ result: { isError: boolean; content: { text: string }[] } }>();
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]?.text).toContain('NOT_FOUND');
  });
});

describe('Rotación y revocación', () => {
  it('el refresh rota; reutilizar uno viejo revoca el grant entero', async () => {
    const { clientId, refreshToken } = await connectMcp(t.app, client);
    const rotated = await token({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    });
    expect(rotated.statusCode).toBe(200);
    const fresh = rotated.json<{ access_token: string; refresh_token: string }>();
    expect((await mcp(t.app, fresh.access_token, 'tools/list')).statusCode).toBe(200);

    const replay = await token({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    });
    expect(replay.json()).toMatchObject({ error: 'invalid_grant' });
    expect((await mcp(t.app, fresh.access_token, 'tools/list')).statusCode).toBe(401);
  });

  it('Ajustes lista las apps conectadas y las revoca', async () => {
    const { accessToken } = await connectMcp(t.app, client);
    const { apps } = await client.json<{ apps: { id: string; clientName: string }[] }>(
      client.get(api('/me/connected-apps')),
    );
    expect(apps.length).toBeGreaterThanOrEqual(1);
    expect(apps[0]?.clientName).toBe('Claude Code');
    for (const app of apps) {
      expect((await client.delete(api(`/me/connected-apps/${app.id}`))).statusCode).toBe(200);
    }
    expect((await mcp(t.app, accessToken, 'tools/list')).statusCode).toBe(401);
    const after = await client.json<{ apps: unknown[] }>(client.get(api('/me/connected-apps')));
    expect(after.apps).toEqual([]);
  });
});
