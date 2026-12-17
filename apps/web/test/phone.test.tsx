/**
 * La app en el celular (D34): Ajustes «En el celular» en cada estado, la suscripción de este
 * navegador, la invitación de la Mesa, decir si la Mesa se ve y volver al login si la sesión caduca.
 * El navegador (permiso, service worker, suscripción) es de mentira.
 */
import { LIVE_READY_EVENT, type PushStatus } from '@gme/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { ApiClientError } from '../src/lib/api.ts';
import { openLive } from '../src/lib/live.ts';
import { keys } from '../src/lib/queries.ts';
import { watchSessionLoss } from '../src/lib/session-lost.ts';
import { forgetHere, syncDevice } from '../src/push/device.ts';
import { install, resetInstallForTests, useInstall, watchInstall } from '../src/push/install.ts';
import { PhoneInvite } from '../src/push/phone-invite.tsx';
import { PhoneSettings } from '../src/push/phone-settings.tsx';
import { mockApi, NOW, sentTo } from './fixtures.ts';

const USER = {
  id: '88888888-8888-4888-8888-888888888888',
  displayName: 'Ana',
  email: null,
  avatarUrl: null,
  locale: 'es',
  providers: [],
  createdAt: NOW,
} as const;
const KEY =
  'BPzgdG_6uEKyGN_RvVjUCQAu573NfwGywwtXaV_K4lQ1ZqR1SqTTMtOWlwDWstXWAs6XjdGXhB_L30S71PJM5js';
const OTHER_KEY = `${KEY.slice(0, -4)}AAAA`;

const status = (over: Partial<PushStatus> = {}): PushStatus => ({
  publicKey: KEY,
  thisDevice: false,
  devices: 0,
  notices: { narration: true, play: true, illustration: true },
  ...over,
});

const bytes = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer;

// ── Navegador de mentira ────────────────────────────────────────────────────

interface BrowserOptions {
  permission?: NotificationPermission;
  answer?: NotificationPermission;
  subscribedWith?: string | null;
  ios?: boolean;
  standalone?: boolean;
  push?: boolean;
}

function fakeBrowser({
  permission = 'default',
  answer = 'granted',
  subscribedWith = null,
  ios = false,
  standalone = false,
  push = true,
}: BrowserOptions = {}) {
  const subscription = (key: string) => {
    const sub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      options: { applicationServerKey: bytes(key) },
      toJSON: () => ({
        endpoint: sub.endpoint,
        keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
      }),
      unsubscribe: vi.fn(() => {
        browser.current = null;
        return Promise.resolve(true);
      }),
    };
    return sub;
  };
  const browser = {
    current: subscribedWith ? subscription(subscribedWith) : null,
    notification: {
      permission,
      requestPermission: vi.fn(() => {
        browser.notification.permission = answer;
        return Promise.resolve(answer);
      }),
    },
    pushManager: {
      getSubscription: vi.fn(() => Promise.resolve(browser.current)),
      subscribe: vi.fn(({ applicationServerKey }: { applicationServerKey: string }) => {
        browser.current = subscription(applicationServerKey);
        return Promise.resolve(browser.current);
      }),
    },
    register: vi.fn(() => Promise.resolve(registration)),
  };
  const registration = { pushManager: browser.pushManager };
  if (push) {
    vi.stubGlobal('Notification', browser.notification);
    vi.stubGlobal('PushManager', function PushManager() {
      return undefined;
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register: browser.register,
        ready: Promise.resolve(registration),
        getRegistration: () => Promise.resolve(registration),
      },
    });
  }
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
    ios
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'
      : 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('standalone') ? standalone : query.includes('coarse'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
  return browser;
}

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  resetInstallForTests();
});

function renderWith(children: ReactNode, queryClient = new QueryClient()) {
  queryClient.setQueryData(keys.session, USER);
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

const noticesState = () => screen.getByTestId('phone-notices').dataset['state'];

// ── Ajustes ─────────────────────────────────────────────────────────────────

describe('Ajustes «En el celular»', () => {
  it('sin la clave del servidor lo explica y no ofrece activar nada', async () => {
    fakeBrowser();
    mockApi({ 'GET /push': () => status({ publicKey: null }) });
    renderWith(<PhoneSettings />);
    await waitFor(() => {
      expect(noticesState()).toBe('noServer');
    });
    expect(screen.getByTestId('phone-notices')).toHaveTextContent('VAPID_PRIVATE_KEY');
    expect(screen.queryByRole('button', { name: 'Activar avisos aquí' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('un navegador sin avisos lo dice, pero los interruptores de la cuenta siguen ahí', async () => {
    fakeBrowser({ push: false });
    mockApi({ 'GET /push': () => status() });
    renderWith(<PhoneSettings />);
    await waitFor(() => {
      expect(noticesState()).toBe('unsupported');
    });
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('en el Safari de un iPhone, los pasos para agregarla a inicio', async () => {
    fakeBrowser({ push: false, ios: true });
    mockApi({ 'GET /push': () => status() });
    renderWith(<PhoneSettings />);
    await waitFor(() => {
      expect(noticesState()).toBe('install');
    });
    expect(screen.getByText('Elige «Agregar a inicio» y confirma.')).toBeInTheDocument();
    expect(screen.getByTestId('phone-notices')).toHaveTextContent('agregada a inicio');
  });

  it('ya instalada lo dice; con el permiso bloqueado, cómo desbloquearlo', async () => {
    fakeBrowser({ permission: 'denied', standalone: true });
    mockApi({ 'GET /push': () => status() });
    renderWith(<PhoneSettings />);
    await waitFor(() => {
      expect(noticesState()).toBe('blocked');
    });
    expect(screen.getByText('Ya la estás usando instalada.')).toBeInTheDocument();
    expect(screen.getByTestId('phone-notices')).toHaveTextContent('bloqueados');
  });

  it('el permiso se pide solo al tocar; luego se suscribe y el servidor lo guarda', async () => {
    const browser = fakeBrowser();
    let saved = false;
    const fetch = mockApi({
      'POST /push/device': () => {
        saved = true;
        return status({ thisDevice: true, devices: 2 });
      },
      'GET /push': () => status({ thisDevice: saved, devices: saved ? 2 : 0 }),
    });
    renderWith(<PhoneSettings />);
    await waitFor(() => {
      expect(noticesState()).toBe('off');
    });
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Activar avisos aquí' }));
    await waitFor(() => {
      expect(noticesState()).toBe('on');
    });
    expect(browser.notification.requestPermission).toHaveBeenCalledTimes(1);
    expect(browser.pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: KEY,
    });
    expect(sentTo(fetch, 'POST', '/push/device')?.body).toEqual({
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
    });
    expect(screen.getByTestId('phone-notices')).toHaveTextContent('Los recibes en 2 dispositivos.');
    expect(localStorage.getItem('gme-push-owner')).toBe(USER.id);
  });

  it('si la persona dice que no, no se suscribe y lo explica', async () => {
    const browser = fakeBrowser({ answer: 'denied' });
    mockApi({ 'GET /push': () => status() });
    renderWith(<PhoneSettings />);
    await userEvent.click(await screen.findByRole('button', { name: 'Activar avisos aquí' }));
    expect(await screen.findByText(/Sin permiso no llegan los avisos/)).toBeInTheDocument();
    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(noticesState()).toBe('blocked');
    });
  });

  it('activo: prueba, interruptores y quitarlo de este dispositivo', async () => {
    const browser = fakeBrowser({ permission: 'granted', subscribedWith: KEY });
    let removed = false;
    const fetch = mockApi({
      'POST /push/test': () => ({ result: 'sent' }),
      'PATCH /push/notices': () =>
        status({ thisDevice: true, notices: { narration: true, play: false, illustration: true } }),
      'DELETE /push/device': () => {
        removed = true;
        return status();
      },
      'GET /push': () => status({ thisDevice: !removed, devices: removed ? 0 : 1 }),
    });
    renderWith(<PhoneSettings />);
    await waitFor(() => {
      expect(noticesState()).toBe('on');
    });

    await userEvent.click(screen.getByRole('button', { name: 'Mandar un aviso de prueba' }));
    expect(await screen.findByText(/debería llegar en unos segundos/)).toBeInTheDocument();

    const play = screen.getByRole('checkbox', { name: 'Alguien jugó en la web' });
    expect(play).toBeChecked();
    await userEvent.click(play);
    expect(sentTo(fetch, 'PATCH', '/push/notices')?.body).toEqual({ play: false });
    await waitFor(() => {
      expect(play).not.toBeChecked();
    });

    await userEvent.click(screen.getByRole('button', { name: 'Quitar de este dispositivo' }));
    await waitFor(() => {
      expect(noticesState()).toBe('off');
    });
    expect(browser.current).toBeNull();
    expect(localStorage.getItem('gme-push-owner')).toBeNull();
  });

  it('si la prueba dice que este dispositivo ya no está suscrito, vuelve a ofrecer activarlo', async () => {
    fakeBrowser({ permission: 'granted', subscribedWith: KEY });
    let gone = false;
    mockApi({
      'POST /push/test': () => {
        gone = true;
        return { result: 'gone' };
      },
      'GET /push': () => status({ thisDevice: !gone }),
    });
    renderWith(<PhoneSettings />);
    await userEvent.click(await screen.findByRole('button', { name: 'Mandar un aviso de prueba' }));
    expect(await screen.findByText(/ya no estaba suscrito/)).toBeInTheDocument();
    await waitFor(() => {
      expect(noticesState()).toBe('off');
    });
  });
});

describe('Instalar', () => {
  it('guarda el botón del navegador y lo usa al tocar «Instalar la app»', async () => {
    fakeBrowser();
    mockApi({ 'GET /push': () => status() });
    watchInstall();
    renderWith(<PhoneSettings />);
    expect(screen.getByTestId('phone-install')).toHaveTextContent('Abre el menú del navegador');
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn(() => Promise.resolve()),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    act(() => {
      window.dispatchEvent(offer);
    });
    // Sin la barra que Chrome pondría por su cuenta.
    expect(offer.defaultPrevented).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Instalar la app' }));
    expect(offer.prompt).toHaveBeenCalled();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.getByTestId('phone-install')).toHaveTextContent('Ya la estás usando instalada.');
    expect(await install()).toBe(false);
  });

  it('el estado se lee igual desde cualquier componente', () => {
    fakeBrowser({ ios: true });
    let seen = '';
    function Probe() {
      seen = useInstall();
      return null;
    }
    renderWith(<Probe />);
    expect(seen).toBe('ios');
  });
});

// ── Este navegador ──────────────────────────────────────────────────────────

describe('Al abrir la app', () => {
  it('si los activó esta persona, se vuelven a mandar al servidor', async () => {
    fakeBrowser({ permission: 'granted', subscribedWith: KEY });
    localStorage.setItem('gme-push-owner', USER.id);
    const fetch = mockApi({ 'POST /push/device': () => status({ thisDevice: true }) });
    const synced = await syncDevice(USER.id, () => Promise.resolve(status()));
    expect(synced?.thisDevice).toBe(true);
    expect(sentTo(fetch, 'POST', '/push/device')).not.toBeNull();
  });

  it('si el servidor cambió de clave, se suscribe de nuevo con la nueva', async () => {
    const browser = fakeBrowser({ permission: 'granted', subscribedWith: OTHER_KEY });
    const old = browser.current;
    localStorage.setItem('gme-push-owner', USER.id);
    mockApi({ 'POST /push/device': () => status({ thisDevice: true }) });
    await syncDevice(USER.id, () => Promise.resolve(status()));
    expect(old?.unsubscribe).toHaveBeenCalled();
    expect(browser.pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ applicationServerKey: KEY }),
    );
  });

  it('si entró otra persona en este navegador, los avisos de la anterior dejan de llegar', async () => {
    const browser = fakeBrowser({ permission: 'granted', subscribedWith: KEY });
    localStorage.setItem('gme-push-owner', 'otra-persona');
    const fetch = mockApi({});
    expect(await syncDevice(USER.id, () => Promise.resolve(status()))).toBeNull();
    expect(browser.current).toBeNull();
    expect(localStorage.getItem('gme-push-owner')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('si nunca se activaron aquí, no pregunta nada', async () => {
    fakeBrowser({ permission: 'granted' });
    const getStatus = vi.fn(() => Promise.resolve(status()));
    expect(await syncDevice(USER.id, getStatus)).toBeNull();
    expect(getStatus).not.toHaveBeenCalled();
  });

  it('al salir se olvidan aquí', async () => {
    const browser = fakeBrowser({ permission: 'granted', subscribedWith: KEY });
    localStorage.setItem('gme-push-owner', USER.id);
    await forgetHere();
    expect(browser.current).toBeNull();
    expect(localStorage.getItem('gme-push-owner')).toBeNull();
  });
});

describe('Invitación en la Mesa', () => {
  function renderInvite(worthIt: boolean) {
    const rootRoute = createRootRoute({ component: () => <PhoneInvite worthIt={worthIt} /> });
    const settings = createRoute({ getParentRoute: () => rootRoute, path: '/settings' });
    const router = createRouter({
      routeTree: rootRoute.addChildren([settings]),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    renderWith(<RouterProvider router={router} />);
    return router;
  }

  it('en una pantalla táctil, con alguien más jugando, invita una vez; cerrarla es para siempre', async () => {
    fakeBrowser();
    mockApi({ 'GET /push': () => status() });
    renderInvite(true);
    const invite = await screen.findByTestId('phone-invite');
    expect(invite.querySelector('a')).toHaveAttribute('href', '/settings#celular');
    await userEvent.click(screen.getByRole('button', { name: 'No volver a mostrar' }));
    expect(screen.queryByTestId('phone-invite')).toBeNull();
    expect(localStorage.getItem('gme-phone-invite')).not.toBeNull();
  });

  it('no sale jugando a solas, ni con los avisos ya activos, ni sin la clave del servidor', async () => {
    fakeBrowser();
    const fetch = mockApi({ 'GET /push': () => status() });
    renderInvite(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByTestId('phone-invite')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('tampoco sin la clave del servidor', async () => {
    fakeBrowser();
    const fetch = mockApi({ 'GET /push': () => status({ publicKey: null }) });
    renderInvite(true);
    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByTestId('phone-invite')).toBeNull();
  });
});

// ── La Mesa a la vista ──────────────────────────────────────────────────────

describe('¿Se ve la Mesa?', () => {
  class FakeSource extends EventTarget {
    static last: FakeSource | null = null;
    static readonly CLOSED = 2;
    readyState = 0;
    onmessage = null;
    onerror = null;
    constructor() {
      super();
      FakeSource.last = this;
    }
    close() {
      this.readyState = FakeSource.CLOSED;
    }
  }
  let hidden = false;
  beforeEach(() => {
    hidden = false;
    vi.stubGlobal('EventSource', FakeSource);
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
      hidden ? 'hidden' : 'visible',
    );
  });
  const greet = (channel: string) => {
    FakeSource.last?.dispatchEvent(new MessageEvent(LIVE_READY_EVENT, { lastEventId: channel }));
  };
  const setHidden = (value: boolean) => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const CHANNEL = '77777777-7777-4777-8777-777777777777';

  it('dice al servidor cuando la pantalla deja de verse y cuando vuelve', async () => {
    const fetch = mockApi({ 'POST /live/view': () => ({ ok: true }) });
    const close = openLive('camp-1', { onChange: vi.fn(), onStatus: vi.fn() });
    greet(CHANNEL);
    // Recién abierta se da por vista: no hace falta decir nada.
    expect(fetch).not.toHaveBeenCalled();
    setHidden(true);
    setHidden(false);
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });
    const bodies = fetch.mock.calls.map(
      ([, init]) => JSON.parse(typeof init?.body === 'string' ? init.body : '') as unknown,
    );
    expect(bodies).toEqual([
      { channel: CHANNEL, visible: false },
      { channel: CHANNEL, visible: true },
    ]);
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/v1/campaigns/camp-1/live/view');
    expect(fetch.mock.calls[0]?.[1]?.keepalive).toBe(true);

    close();
    setHidden(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('si al conectar ya está detrás (otra pestaña, celular bloqueado), lo dice enseguida', async () => {
    const fetch = mockApi({ 'POST /live/view': () => ({ ok: true }) });
    hidden = true;
    const close = openLive('camp-1', { onChange: vi.fn(), onStatus: vi.fn() });
    greet(CHANNEL);
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(1);
    });
    close();
  });
});

describe('Sesión caducada con la app abierta', () => {
  it('el primer 401 lleva al login; sin sesión (un código mal escrito), no', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onLost = vi.fn();
    watchSessionLoss(queryClient, onLost);
    const expired = () => Promise.reject(new ApiClientError(401, 'UNAUTHENTICATED', 'caducada'));

    await queryClient.query({ queryKey: ['x'], queryFn: expired }).catch(() => undefined);
    expect(onLost).not.toHaveBeenCalled();

    queryClient.setQueryData(keys.session, USER);
    await queryClient.query({ queryKey: ['y'], queryFn: expired }).catch(() => undefined);
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(keys.session)).toBeNull();

    // Otros errores no cuentan.
    queryClient.setQueryData(keys.session, USER);
    const missing = () => Promise.reject(new ApiClientError(404, 'NOT_FOUND', 'no'));
    await queryClient.query({ queryKey: ['z'], queryFn: missing }).catch(() => undefined);
    expect(onLost).toHaveBeenCalledTimes(1);
  });
});
