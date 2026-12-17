import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, Client, createTestApp, ORIGIN, type TestApp } from './helpers.ts';

let t: TestApp;

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());

/** Recorre el login OAuth con el proveedor falso y devuelve el cliente con sesión. */
async function oauthLogin(client: Client, provider: 'google' | 'discord', code: string) {
  const start = await client.get(api(`/auth/${provider}/start`));
  expect(start.statusCode).toBe(302);
  const location = new URL(start.headers.location as string);
  const state = location.searchParams.get('state') ?? '';
  const oauthCookie = start.cookies.find((c) => c.name === 'gme_oauth');
  expect(oauthCookie?.httpOnly).toBe(true);
  expect(oauthCookie?.sameSite).toBe('Lax');
  const cookie = [client.cookie, `gme_oauth=${encodeURIComponent(oauthCookie?.value ?? '')}`]
    .filter(Boolean)
    .join('; ');
  const callback = await t.app.inject({
    method: 'GET',
    url: api(`/auth/${provider}/callback?code=${code}&state=${state}`),
    headers: { cookie },
  });
  const session = callback.cookies.find((c) => c.name === 'gme_session');
  if (session) client.cookie = `gme_session=${session.value}`;
  return callback;
}

describe('Login con Google y Discord (OAuth con state y PKCE)', () => {
  it('anuncia los proveedores configurados y el modo desarrollo', async () => {
    const response = await t.app.inject({ method: 'GET', url: api('/auth/config') });
    expect(response.json()).toEqual({
      providers: ['google', 'discord'],
      devLogin: true,
      accessCode: false,
    });
  });

  it('crea el usuario, abre sesión y la reutiliza en el siguiente login', async () => {
    const client = new Client(t.app);
    const callback = await oauthLogin(client, 'google', 'g-123');
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe('/');
    const session = callback.cookies.find((c) => c.name === 'gme_session');
    expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });

    const me = await client.json<{ user: { displayName: string; providers: string[] } }>(
      client.get(api('/auth/session')),
    );
    expect(me.user).toMatchObject({ displayName: 'Usuario g-123', providers: ['google'] });

    const again = new Client(t.app);
    await oauthLogin(again, 'google', 'g-123');
    const second = await again.json<{ user: { id: string } }>(again.get(api('/auth/session')));
    const first = await client.json<{ user: { id: string } }>(client.get(api('/auth/session')));
    expect(second.user.id).toBe(first.user.id);
  });

  it('vincula Discord a la cuenta con sesión abierta', async () => {
    const client = new Client(t.app);
    await oauthLogin(client, 'google', 'g-link');
    const link = await oauthLogin(client, 'discord', 'd-link');
    expect(link.headers.location).toBe('/settings?linked=discord');
    const me = await client.json<{ user: { providers: string[] } }>(
      client.get(api('/auth/session')),
    );
    expect(me.user.providers.sort()).toEqual(['discord', 'google']);

    // Esa cuenta de Discord ya no puede vincularse a otro usuario.
    const other = new Client(t.app);
    await oauthLogin(other, 'google', 'g-other');
    expect((await oauthLogin(other, 'discord', 'd-link')).headers.location).toBe(
      '/settings?error=accountInUse',
    );
  });

  it('rechaza un state distinto, una cookie ausente y un fallo del proveedor', async () => {
    const client = new Client(t.app);
    const start = await client.get(api('/auth/google/start'));
    const cookieValue = start.cookies.find((c) => c.name === 'gme_oauth')?.value ?? '';
    const cookie = `gme_oauth=${encodeURIComponent(cookieValue)}`;
    const wrongState = await t.app.inject({
      method: 'GET',
      url: api('/auth/google/callback?code=x&state=otro-state-cualquiera'),
      headers: { cookie },
    });
    expect(wrongState.headers.location).toBe('/login?error=state');

    const noCookie = await t.app.inject({
      method: 'GET',
      url: api('/auth/google/callback?code=x&state=abc'),
    });
    expect(noCookie.headers.location).toBe('/login?error=expired');

    const denied = await t.app.inject({
      method: 'GET',
      url: api('/auth/google/callback?error=access_denied'),
      headers: { cookie },
    });
    expect(denied.headers.location).toBe('/login?error=denied');

    expect((await oauthLogin(new Client(t.app), 'google', 'fail')).headers.location).toBe(
      '/login?error=provider',
    );
  });

  it('vuelve a `next` tras el login solo si es una ruta del mismo origen', async () => {
    const loginWithNext = async (next: string) => {
      const client = new Client(t.app);
      const start = await client.get(api(`/auth/google/start?next=${encodeURIComponent(next)}`));
      const state = new URL(start.headers.location as string).searchParams.get('state') ?? '';
      const cookieValue = start.cookies.find((c) => c.name === 'gme_oauth')?.value ?? '';
      const callback = await t.app.inject({
        method: 'GET',
        url: api(`/auth/google/callback?code=g-next&state=${state}`),
        headers: { cookie: `gme_oauth=${encodeURIComponent(cookieValue)}` },
      });
      return callback.headers.location;
    };
    expect(await loginWithNext('/oauth/consent?client=abc')).toBe('/oauth/consent?client=abc');
    expect(await loginWithNext('//evil.example/x')).toBe('/');
    expect(await loginWithNext('https://evil.example/')).toBe('/');
    expect(await loginWithNext('/\\evil.example')).toBe('/');
  });
});

describe('Sesiones', () => {
  it('sin sesión: 401 con ApiError', async () => {
    const response = await t.app.inject({ method: 'GET', url: api('/campaigns') });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
  });

  it('lista, revoca y cierra sesiones', async () => {
    const laptop = new Client(t.app);
    const phone = new Client(t.app);
    await laptop.devLogin('Ana');
    await phone.devLogin('Ana');
    const list = await laptop.json<{ sessions: { id: string; current: boolean }[] }>(
      laptop.get(api('/auth/sessions')),
    );
    expect(list.sessions).toHaveLength(2);
    const other = list.sessions.find((s) => !s.current);
    expect((await laptop.delete(api(`/auth/sessions/${other?.id ?? ''}`))).statusCode).toBe(200);
    expect((await phone.get(api('/auth/session'))).statusCode).toBe(401);

    expect((await laptop.post(api('/auth/logout'))).statusCode).toBe(200);
    expect((await laptop.get(api('/auth/session'))).statusCode).toBe(401);
  });

  it('cambia nombre e idioma', async () => {
    const client = new Client(t.app);
    await client.devLogin('Bea');
    const response = await client.json<{ user: { displayName: string; locale: string } }>(
      client.patch(api('/me'), { displayName: 'Beatriz', locale: 'en' }),
    );
    expect(response.user).toMatchObject({ displayName: 'Beatriz', locale: 'en' });
  });
});

describe('Defensas HTTP', () => {
  it('CSRF: las mutaciones exigen nuestro Origin', async () => {
    const client = new Client(t.app);
    await client.devLogin('Csrf');
    const noOrigin = await t.app.inject({
      method: 'POST',
      url: api('/auth/logout'),
      headers: { cookie: client.cookie ?? '' },
    });
    expect(noOrigin.statusCode).toBe(403);
    const evil = await client.request({
      method: 'POST',
      url: api('/auth/logout'),
      headers: { origin: 'https://evil.example' },
    });
    expect(evil.statusCode).toBe(403);
    expect((await client.get(api('/auth/session'))).statusCode).toBe(200);
  });

  it('cabeceras de seguridad y CSP estricta', async () => {
    const response = await t.app.inject({ method: 'GET', url: api('/health') });
    expect(response.json()).toMatchObject({ status: 'ok', commit: null, build: null });
    const csp = response.headers['content-security-policy'] as string;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['cross-origin-opener-policy']).toBe('same-origin');
  });

  it('valida el cuerpo con el contrato y responde 400', async () => {
    const client = new Client(t.app);
    await client.devLogin('Val');
    const response = await client.post(api('/campaigns'), { kind: 'saga', title: '' });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: 'BAD_REQUEST' } });
  });

  it('rutas desconocidas de la API: 404 JSON', async () => {
    const response = await t.app.inject({ method: 'GET', url: api('/nada') });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('el OpenAPI se genera desde los contratos', async () => {
    const response = await t.app.inject({ method: 'GET', url: api('/openapi.json') });
    const spec = response.json<{ paths: Record<string, unknown> }>();
    expect(Object.keys(spec.paths)).toContain('/api/v1/adventures/{adventureId}/fate-questions');
  });
});

describe('Modo desarrollo', () => {
  it('sin DEV_LOGIN, la ruta no existe', async () => {
    const prod = await createTestApp({ DEV_LOGIN: 'false' });
    const response = await prod.app.inject({
      method: 'POST',
      url: api('/auth/dev-login'),
      headers: { origin: ORIGIN },
      payload: { name: 'x' },
    });
    expect(response.statusCode).toBe(404);
    await prod.close();
  });
});
