import { oauthStartPath } from '@gme/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { routeTree } from '../src/router.tsx';
import { ADVENTURE_ID, fateEvent, json, makeState, NOW } from './fixtures.ts';

const USER = {
  id: '88888888-8888-4888-8888-888888888888',
  displayName: 'Dev',
  email: null,
  avatarUrl: null,
  locale: 'es',
  providers: [],
  createdAt: NOW,
} as const;

/** `fetch` simulado que responde según la ruta (sin la query). */
function routeFetch(routes: Record<string, () => Response>) {
  const fn = vi.fn<typeof fetch>((input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = url.split('?')[0] ?? url;
    const respond = routes[path];
    return Promise.resolve(
      respond ? respond() : json(404, { error: { code: 'NOT_FOUND', message: path } }),
    );
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

function renderApp(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('rutas', () => {
  it('sin sesión manda al login, con los proveedores y el modo desarrollo', async () => {
    routeFetch({
      '/api/v1/auth/session': () =>
        json(401, { error: { code: 'UNAUTHENTICATED', message: 'Inicia sesión.' } }),
      '/api/v1/auth/config': () => json(200, { providers: ['google'], devLogin: true }),
    });
    const router = renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(await screen.findByRole('link', { name: /Continuar con Google/ })).toHaveAttribute(
      'href',
      oauthStartPath('google'),
    );
    expect(screen.queryByRole('link', { name: /Discord/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar en modo desarrollo' })).toBeInTheDocument();
  });

  it('muestra el error de OAuth de la query', async () => {
    routeFetch({
      '/api/v1/auth/session': () =>
        json(401, { error: { code: 'UNAUTHENTICATED', message: 'Inicia sesión.' } }),
      '/api/v1/auth/config': () => json(200, { providers: [], devLogin: false, accessCode: false }),
    });
    renderApp('/login?error=denied');
    expect(await screen.findByText('Cancelaste el inicio de sesión.')).toBeInTheDocument();
  });

  it('el login de desarrollo entra en el inicio', async () => {
    let loggedIn = false;
    const fetch = routeFetch({
      '/api/v1/auth/session': () =>
        loggedIn
          ? json(200, { user: USER })
          : json(401, { error: { code: 'UNAUTHENTICATED', message: 'Inicia sesión.' } }),
      '/api/v1/auth/config': () => json(200, { providers: [], devLogin: true }),
      '/api/v1/auth/dev-login': () => {
        loggedIn = true;
        return json(200, { user: USER });
      },
      '/api/v1/campaigns': () => json(200, { campaigns: [] }),
    });
    const router = renderApp('/login');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Entrar en modo desarrollo' }));
    expect(await screen.findByText('Aún no hay campañas')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    const devLogin = fetch.mock.calls.find(([input]) => input === '/api/v1/auth/dev-login');
    expect(devLogin?.[1]?.method).toBe('POST');
  });

  it('con sesión, /login vuelve al inicio', async () => {
    routeFetch({
      '/api/v1/auth/session': () => json(200, { user: USER }),
      '/api/v1/campaigns': () => json(200, { campaigns: [] }),
    });
    const router = renderApp('/login');
    expect(await screen.findByText('Aún no hay campañas')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('la Mesa carga la escena y una pregunta añade su tarjeta', async () => {
    const state = makeState();
    const base = `/api/v1/adventures/${ADVENTURE_ID}`;
    const asked = fateEvent({
      id: '99999999-9999-4999-8999-999999999999',
      seq: 8,
      input: { question: '¿Hay guardias en la puerta?', odds: 'fiftyFifty' },
    });
    const fetch = routeFetch({
      '/api/v1/auth/session': () => json(200, { user: USER }),
      [base]: () => json(200, state),
      [`${base}/events`]: () => json(200, { events: [fateEvent()], nextBefore: null }),
      [`${base}/journal`]: () => json(200, { entries: [] }),
      '/api/v1/content/meaning-tables': () =>
        json(200, {
          tables: [],
          defaults: {
            actions: 'a',
            descriptions: 'd',
            fourW: { who: 'w', what: 'x', where: 'y', why: 'z' },
          },
        }),
      [`${base}/fate-questions`]: () => json(200, { events: [asked], state }),
    });
    renderApp(`/adventures/${ADVENTURE_ID}`);
    const user = userEvent.setup();

    expect(await screen.findByText('¿Está abierta la puerta?')).toBeInTheDocument();
    await user.type(
      screen.getByRole('textbox', { name: 'Pregunta al GM' }),
      '¿Hay guardias en la puerta?{Enter}',
    );

    expect((await screen.findAllByText('¿Hay guardias en la puerta?')).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('article', { hidden: true }).length).toBeGreaterThanOrEqual(2);
    const ask = fetch.mock.calls.find(([input]) => input === `${base}/fate-questions`);
    const sent = ask?.[1]?.body;
    expect(typeof sent).toBe('string');
    expect(JSON.parse(sent as string)).toEqual({
      question: '¿Hay guardias en la puerta?',
      odds: 'fiftyFifty',
    });
    expect(new Headers(ask?.[1]?.headers).get('idempotency-key')).toBeTruthy();
    // La pregunta se vacía al terminar.
    expect(screen.getByRole('textbox', { name: 'Pregunta al GM' })).toHaveValue('');
  });
});
