/**
 * El service worker (public/sw.js, D34), tal cual se sirve, en un `self` de mentira: qué atiende,
 * la página sin conexión, cómo muestra los avisos y adónde lleva al tocarlos.
 */
import SOURCE from '../public/sw.js?raw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://gme.example';

interface Shown {
  title: string;
  options: Omit<NotificationOptions, 'data'> & {
    renotify?: boolean;
    data?: { url: string; at: number };
  };
}
interface FakeWindow {
  url: string;
  focus: ReturnType<typeof vi.fn>;
}

function boot({ language = 'es-MX', windows = [] as FakeWindow[] } = {}) {
  const handlers = new Map<string, (event: unknown) => void>();
  const shown: Shown[] = [];
  const self = {
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers.set(type, handler);
    },
    skipWaiting: vi.fn(() => Promise.resolve()),
    navigator: { language },
    location: { origin: ORIGIN },
    clients: {
      claim: vi.fn(() => Promise.resolve()),
      matchAll: vi.fn(() => Promise.resolve(windows)),
      openWindow: vi.fn(() => Promise.resolve(null)),
    },
    registration: {
      getNotifications: vi.fn(({ tag }: { tag: string }) =>
        Promise.resolve(
          shown
            .filter((n) => n.options.tag === tag)
            .slice(-1)
            .map((n) => ({ data: n.options.data })),
        ),
      ),
      showNotification: vi.fn((title: string, options: Shown['options']) => {
        shown.push({ title, options });
        return Promise.resolve();
      }),
      pushManager: { subscribe: vi.fn() },
    },
  };
  // Como lo carga el navegador: un script suelto donde `self` es el propio worker.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- es justo lo que se prueba
  const run = new Function('self', SOURCE) as (worker: unknown) => void;
  run(self);

  /** Lanza un evento y devuelve lo que se dio a `respondWith` y lo que se esperó. */
  async function dispatch(type: string, fields: object) {
    let responded: Promise<Response> | undefined;
    const waited: Promise<unknown>[] = [];
    handlers.get(type)?.({
      ...fields,
      respondWith: (response: Promise<Response>) => {
        responded = response;
      },
      waitUntil: (promise: Promise<unknown>) => {
        waited.push(promise);
      },
    });
    await Promise.all(waited);
    return { responded: await responded };
  }
  return { self, shown, dispatch };
}

const navigation = (path: string, method = 'GET') => ({
  request: { url: ORIGIN + path, mode: 'navigate', method },
});
const pushOf = (notice: unknown) => ({ data: { json: () => notice } });
const notice = {
  title: 'La cripta',
  body: 'El GM: La puerta cruje.',
  tag: 'adventure:a1',
  url: '/adventures/a1',
  lang: 'es',
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Lo que atiende', () => {
  it('solo las páginas de la app: ni la API, ni el login con Google, ni lo demás', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response('ok')));
    vi.stubGlobal('fetch', fetch);
    const { dispatch } = boot();
    for (const path of [
      '/api/v1/auth/google/callback?code=x',
      '/oauth/authorize?client_id=x',
      '/mcp',
      '/.well-known/oauth-authorization-server',
    ]) {
      expect((await dispatch('fetch', navigation(path))).responded, path).toBeUndefined();
    }
    expect((await dispatch('fetch', navigation('/', 'POST'))).responded).toBeUndefined();
    const script = { request: { url: `${ORIGIN}/assets/app.js`, mode: 'no-cors', method: 'GET' } };
    expect((await dispatch('fetch', script)).responded).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();

    const page = await dispatch('fetch', navigation('/adventures/a1'));
    expect(await page.responded?.text()).toBe('ok');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('nada en caché: ni la usa ni la llena', () => {
    expect(SOURCE).not.toMatch(/caches\.|\bcache\.put|navigationPreload/);
  });

  it('se pone al día sin esperar a que se cierren las pestañas', async () => {
    const { self, dispatch } = boot();
    await dispatch('install', {});
    await dispatch('activate', {});
    expect(self.skipWaiting).toHaveBeenCalled();
    expect(self.clients.claim).toHaveBeenCalled();
  });
});

describe('Sin conexión', () => {
  it('una página sencilla que lo dice, sin scripts, en el idioma del navegador', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    for (const [language, title] of [
      ['es-MX', 'Sin conexión'],
      ['en-US', 'You are offline'],
    ] as const) {
      const { dispatch } = boot({ language });
      const { responded } = await dispatch('fetch', navigation('/adventures/a1'));
      expect(responded?.status).toBe(503);
      expect(responded?.headers.get('content-security-policy')).toContain("default-src 'none'");
      expect(responded?.headers.get('cache-control')).toBe('no-store');
      const html = (await responded?.text()) ?? '';
      expect(html).toContain(`<title>${title}</title>`);
      expect(html).toContain('<a href="">');
      expect(html).not.toContain('<script');
    }
  });
});

describe('Avisos', () => {
  it('muestra cada aviso, con su icono, y al tocarlo lleva a la aventura', async () => {
    const { shown, dispatch } = boot();
    await dispatch('push', pushOf(notice));
    expect(shown).toEqual([
      {
        title: 'La cripta',
        options: expect.objectContaining({
          body: 'El GM: La puerta cruje.',
          tag: 'adventure:a1',
          lang: 'es',
          icon: '/icons/icon-192.png',
          badge: '/icons/badge-96.png',
          renotify: true,
          data: { url: '/adventures/a1', at: Date.now() },
        }) as unknown,
      },
    ]);
  });

  it('el nuevo de la misma aventura reemplaza al anterior y solo vuelve a sonar pasado un rato', async () => {
    const { shown, dispatch } = boot();
    const first = Date.now();
    await dispatch('push', pushOf(notice));
    vi.setSystemTime(first + 60_000);
    await dispatch('push', pushOf({ ...notice, body: 'El GM: Se abre.' }));
    expect(shown[1]?.options).toMatchObject({ renotify: false, data: { at: first } });
    vi.setSystemTime(first + 3 * 60_000);
    await dispatch('push', pushOf({ ...notice, body: 'El GM: Entra el viento.' }));
    expect(shown[2]?.options).toMatchObject({ renotify: true, data: { at: first + 3 * 60_000 } });
    // Los de otra aventura no esperan a nadie.
    await dispatch('push', pushOf({ ...notice, tag: 'adventure:b2' }));
    expect(shown[3]?.options.renotify).toBe(true);
  });

  it('aunque llegue algo raro, se ve un aviso: si no, el navegador quita el permiso', async () => {
    const { shown, dispatch } = boot();
    await dispatch('push', { data: { json: () => JSON.parse('no es json') as unknown } });
    await dispatch('push', { data: null });
    expect(shown.map((n) => n.title)).toEqual(['Game Master Emulator', 'Game Master Emulator']);
  });

  it('al tocarlo trae al frente la ventana que ya tiene esa Mesa', async () => {
    const mesa = { url: `${ORIGIN}/adventures/a1`, focus: vi.fn() };
    const other = { url: `${ORIGIN}/adventures/a1/journal`, focus: vi.fn() };
    const { self, dispatch } = boot({ windows: [other, mesa] });
    const close = vi.fn();
    await dispatch('notificationclick', {
      notification: { close, data: { url: '/adventures/a1' } },
    });
    expect(close).toHaveBeenCalled();
    expect(mesa.focus).toHaveBeenCalled();
    expect(other.focus).not.toHaveBeenCalled();
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('si no está abierta, la abre; y nunca lleva fuera de la app', async () => {
    const { self, dispatch } = boot({ windows: [{ url: `${ORIGIN}/settings`, focus: vi.fn() }] });
    await dispatch('notificationclick', {
      notification: { close: vi.fn(), data: { url: '/adventures/a1' } },
    });
    expect(self.clients.openWindow).toHaveBeenLastCalledWith(`${ORIGIN}/adventures/a1`);
    await dispatch('notificationclick', {
      notification: { close: vi.fn(), data: { url: 'https://evil.example/x' } },
    });
    expect(self.clients.openWindow).toHaveBeenLastCalledWith(`${ORIGIN}/`);
  });

  it('si el navegador renueva la suscripción, se la manda al servidor', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetch);
    const { dispatch } = boot();
    const renewed = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: {} }) };
    await dispatch('pushsubscriptionchange', { newSubscription: renewed });
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/push/device',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(renewed.toJSON()),
      }),
    );
  });
});
