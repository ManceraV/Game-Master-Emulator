/** Chat con el GM de la app en la Mesa (D37). */
import type { GmWebChat } from '@gme/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { activityOf, GmWebChatPanel } from '../src/table/gm-web-chat.tsx';

const ADVENTURE = '00000000-0000-4000-8000-000000000001';
const at = '2026-12-18T10:00:00.000Z';

function chat(overrides: Partial<GmWebChat> = {}): GmWebChat {
  return {
    enabled: true,
    canWrite: true,
    messages: [
      {
        id: '00000000-0000-4000-8000-0000000000a1',
        kind: 'player',
        authorName: 'Ana',
        mine: true,
        text: 'Abro la puerta.',
        state: 'sent',
        createdAt: at,
      },
      {
        id: '00000000-0000-4000-8000-0000000000a2',
        kind: 'player',
        authorName: 'Beto',
        mine: false,
        text: 'Yo vigilo el pasillo.',
        state: 'pending',
        createdAt: at,
      },
      {
        id: '00000000-0000-4000-8000-0000000000a3',
        kind: 'gm',
        authorName: null,
        mine: false,
        text: 'La puerta cruje. ¿Qué hacen?',
        state: 'sent',
        createdAt: at,
      },
    ],
    turn: null,
    ...overrides,
  };
}

function renderPanel(value: GmWebChat) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <GmWebChatPanel adventureId={ADVENTURE} chat={value} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

function stubFetch(body: unknown) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Chat con el GM de la app', () => {
  it('muestra quién escribió, lo que espera turno y la respuesta del GM', () => {
    renderPanel(chat());
    expect(screen.getByRole('heading', { name: /GM de la app/ })).toBeInTheDocument();
    expect(screen.getByText('Tú')).toBeInTheDocument();
    expect(screen.getByText('Beto')).toBeInTheDocument();
    expect(screen.getByText('Esperando al GM…')).toBeInTheDocument();
    expect(screen.getByText('La puerta cruje. ¿Qué hacen?')).toBeInTheDocument();
  });

  it('dice qué está haciendo mientras piensa', () => {
    renderPanel(
      chat({
        turn: {
          id: '00000000-0000-4000-8000-0000000000b1',
          status: 'running',
          activity: 'mythic_ask_fate_question',
          error: null,
          startedAt: at,
          endedAt: null,
        },
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('El GM está consultando el oráculo…');
  });

  it('manda el mensaje y deja la caja vacía', async () => {
    const fetch = stubFetch(chat());
    const user = renderPanel(chat());
    await user.type(screen.getByRole('textbox', { name: 'Mensaje para el GM' }), 'Entro.');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    const [url, init] = fetch.mock.calls[0] ?? ['', {}];
    expect(url).toBe(`/api/v1/adventures/${ADVENTURE}/gm-web/messages`);
    expect(init.body).toBe('{"text":"Entro."}');
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Mensaje para el GM' })).toHaveValue('');
    });
  });

  it('si falló, explica por qué y deja reintentar cuando tiene sentido', async () => {
    const failed = (error: NonNullable<GmWebChat['turn']>['error']) =>
      chat({
        turn: {
          id: '00000000-0000-4000-8000-0000000000b2',
          status: 'failed',
          activity: null,
          error,
          startedAt: at,
          endedAt: at,
        },
      });
    const fetch = stubFetch(chat());
    const user = renderPanel(failed('busy'));
    expect(screen.getByRole('alert')).toHaveTextContent('Claude está saturado');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(fetch.mock.calls[0]?.[0]).toBe(`/api/v1/adventures/${ADVENTURE}/gm-web/retry`);
    });
  });

  it('sin saldo no ofrece reintentar, y quien mira no puede escribir', () => {
    renderPanel(
      chat({
        canWrite: false,
        turn: {
          id: '00000000-0000-4000-8000-0000000000b3',
          status: 'failed',
          activity: null,
          error: 'budget',
          startedAt: at,
          endedAt: at,
        },
      }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Se acabó lo que el GM puede gastar');
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText(/solo quienes juegan le escriben al GM/)).toBeInTheDocument();
  });

  it('cada herramienta se dice con palabras de la mesa', () => {
    expect(activityOf(null)).toBe('thinking');
    expect(activityOf('gm_narrate')).toBe('narrate');
    expect(activityOf('tor_roll')).toBe('dice');
    expect(activityOf('tor_combat_round')).toBe('combat');
    expect(activityOf('mythic_test_scene')).toBe('scene');
    expect(activityOf('get_adventure_state')).toBe('read');
    expect(activityOf('add_journal_note')).toBe('notes');
    expect(activityOf('spire_something_new')).toBe('working');
  });
});
