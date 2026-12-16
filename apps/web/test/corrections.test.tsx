import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { createQueryClient } from '../src/lib/query-client.ts';
import type { AdventureState, OracleEvent } from '../src/lib/types.ts';
import {
  type BacktrackTo,
  type CorrectionDraft,
  CorrectionDialog,
  CorrectionsBanner,
} from '../src/table/corrections.tsx';
import { EventCard } from '../src/table/event-card.tsx';
import { buildFeed, foldUndone } from '../src/table/event-helpers.ts';
import { backtrackEvent, fateEvent, makeState } from './fixtures.ts';

const PREVIEW = {
  fromSeq: 4,
  undone: 3,
  scene: { number: 1, open: true },
  chaos: { before: 6, after: 5 },
  restores: true,
};

function stubPreview(status = 200, body: unknown = PREVIEW) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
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

function renderDialog(draft: CorrectionDraft, state: AdventureState = makeState()) {
  const onNote = vi.fn<(text: string, id?: string) => Promise<unknown>>(() => Promise.resolve());
  const onBack = vi.fn<(target: BacktrackTo, reason: string) => Promise<unknown>>(() =>
    Promise.resolve(),
  );
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ToastProvider>
        <CorrectionDialog
          draft={draft}
          onClose={onClose}
          state={state}
          titleOf={() => '¿Está abierta la puerta?'}
          pending={false}
          onNote={onNote}
          onBack={onBack}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { onNote, onBack, onClose, user: userEvent.setup() };
}

const card = (event: OracleEvent, handlers: Partial<Parameters<typeof EventCard>[0]> = {}) => {
  render(<EventCard event={event} elementName={() => '—'} {...handlers} />);
  return userEvent.setup();
};

const menu = () =>
  within(screen.getByRole('article'))
    .getAllByRole('listitem')
    .map((x) => x.textContent);

describe('corregir al GM: diálogo', () => {
  it('le dice al GM qué cambiar, sobre la tarjeta elegida', async () => {
    const event = fateEvent();
    const { onNote, onClose, user } = renderDialog({ way: 'note', event });
    expect(screen.getByText('Sobre: «¿Está abierta la puerta?»')).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Enviar al GM' });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText(/¿Qué debe cambiar\?/), '  La puerta era de piedra ');
    await user.click(send);
    expect(onNote).toHaveBeenCalledWith('La puerta era de piedra', event.id);
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('antes de volver atrás dice qué se deshace y cómo queda', async () => {
    const fetch = stubPreview();
    const { onBack, user } = renderDialog({ way: 'back', event: fateEvent() });
    expect(await screen.findByText('Se deshacen 3 jugadas.')).toBeInTheDocument();
    expect(
      screen.getByText(/queda en la escena 1, abierta\. El Caos pasa de 6 a 5\./),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Al principio de la escena 1' }));
    await waitFor(() => {
      expect(fetch.mock.calls.at(-1)?.[1].body).toBe('{"to":"sceneStart"}');
    });
    await user.click(screen.getByRole('button', { name: 'Volver a este punto' }));
    expect(onBack).toHaveBeenCalledWith({ to: 'sceneStart' }, '');
  });

  it('si no se puede volver, lo dice y no deja hacerlo', async () => {
    stubPreview(409, { error: { code: 'CONFLICT', message: 'Demasiado atrás.' } });
    renderDialog({ way: 'back' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiado atrás.');
    expect(screen.getByRole('button', { name: 'Volver a este punto' })).toBeDisabled();
  });

  it('desde una vuelta atrás solo se recupera lo deshecho', async () => {
    stubPreview();
    const back = backtrackEvent({ seq: 7, fromSeq: 4 });
    const { onBack, user } = renderDialog({ way: 'back', event: back });
    expect(screen.queryByRole('radio', { name: /Decírselo al GM/ })).toBeNull();
    await screen.findByText('Se deshacen 3 jugadas.');
    await user.click(screen.getByRole('button', { name: 'Recuperarlo' }));
    expect(onBack).toHaveBeenCalledWith({ to: 'event', eventId: back.id }, '');
  });
});

describe('corregir al GM: Mesa', () => {
  it('lo pendiente se ve y se puede dar por resuelto', async () => {
    const onResolve = vi.fn();
    const pending = (id: string, kind: 'note' | 'backtrack', text: string) => ({
      id,
      kind,
      text,
      targetEventId: null,
      by: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const state = makeState({
      corrections: [pending('c1', 'note', 'Era de noche'), pending('c2', 'backtrack', '')],
    });
    render(<CorrectionsBanner state={state} pending={false} onResolve={onResolve} />);
    const items = within(
      screen.getByRole('list', { name: 'Correcciones pendientes para el GM' }),
    ).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Pendiente para el GM: Era de noche');
    expect(items[1]).toHaveTextContent('Claude se enterará de la vuelta atrás');
    const [first] = items;
    if (!first) throw new Error('No hay pendientes');
    await userEvent.setup().click(within(first).getByRole('button', { name: 'Ya está' }));
    expect(onResolve).toHaveBeenCalledWith('c1');
  });

  it('agrupa lo que deshizo cada vuelta atrás y deja fuera lo demás', () => {
    const at = (seq: number, by?: string): OracleEvent => ({
      ...fateEvent({ id: `e${seq}`, seq, createdAt: `2026-01-01T00:00:0${seq}.000Z` }),
      retconnedBy: by ? { eventId: by, reason: 'porque sí', backtrack: true } : null,
    });
    const feed = foldUndone(buildFeed([at(1), at(2, 'b1'), at(3, 'b1'), at(4), at(5, 'b2')], []));
    expect(
      feed.map((i) => (i.type === 'undone' ? [i.reason, i.items.map((x) => x.id)] : i.id)),
    ).toEqual(['e1', ['porque sí', ['e2', 'e3']], 'e4', ['porque sí', ['e5']]]);
  });

  it('la tarjeta ofrece corregir y volver; lo deshecho ya no ofrece nada', async () => {
    const onCorrect = vi.fn();
    const onRetcon = vi.fn();
    const user = card(fateEvent(), { onCorrect, onRetcon });
    await user.click(screen.getByRole('button', { name: 'Acciones de la tarjeta' }));
    expect(menu()).toEqual(['Corregir al GM…', 'Volver a antes de esto…', 'Retcon']);
    await user.click(screen.getByRole('button', { name: 'Volver a antes de esto…' }));
    expect(onCorrect).toHaveBeenCalledWith(expect.objectContaining({ seq: 7 }), 'back');
  });

  it('la tarjeta de la vuelta atrás cuenta dónde queda la historia y se puede deshacer', async () => {
    const onCorrect = vi.fn();
    const user = card(backtrackEvent({ seq: 7, fromSeq: 4, reason: 'No entré solo' }), {
      onCorrect,
      onRetcon: vi.fn(),
    });
    const article = screen.getByRole('article');
    expect(article).toHaveTextContent('La historia vuelve a un punto anterior de la escena 1');
    expect(article).toHaveTextContent('«No entré solo»');
    await user.click(screen.getByRole('button', { name: 'Acciones de la tarjeta' }));
    expect(menu()).toEqual(['Deshacer la vuelta atrás…']);
  });
});
