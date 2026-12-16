import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { IllustrateDialog, type IllustrateDraft } from '../src/illustrations/illustrate-dialog.tsx';
import { IllustrationCard } from '../src/illustrations/illustration-card.tsx';
import type { Illustration } from '../src/lib/types.ts';
import { groupByScene } from '../src/routes/journal.tsx';
import { buildFeed, foldUndone, momentOf } from '../src/table/event-helpers.ts';
import { EventCard } from '../src/table/event-card.tsx';
import {
  ADVENTURE_ID,
  backtrackEvent,
  fateEvent,
  json,
  makeState,
  mockFetch,
  NOW,
  requestOf,
  SCENE_ID,
} from './fixtures.ts';

const picture = (overrides: Partial<Illustration> = {}): Illustration => ({
  id: '99999999-9999-4999-8999-999999999991',
  adventureId: ADVENTURE_ID,
  sceneId: SCENE_ID,
  eventId: null,
  caption: 'La torre en llamas',
  description: 'Una torre arde de noche.',
  style: 'ink',
  shape: 'landscape',
  status: 'ready',
  error: null,
  service: 'openai',
  model: 'gpt-image-2.6-flare',
  width: 1536,
  height: 1024,
  source: 'user',
  authorId: 'user-1',
  authorName: 'Ana',
  createdAt: NOW,
  ...overrides,
});

function show(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const status = (services: { id: string; model: string }[], used = 3) =>
  json(200, { services, used, limit: 60, available: services.length > 0 && used < 60 });

const dialog = (draft: IllustrateDraft, onClose = vi.fn()) => (
  <IllustrateDialog draft={draft} adventureId={ADVENTURE_ID} onClose={onClose} />
);

describe('pedir una ilustración', () => {
  it('manda lo que se ve, atado a la tarjeta, y cierra', async () => {
    const both = () =>
      status([
        { id: 'openai', model: 'a' },
        { id: 'gemini', model: 'b' },
      ]);
    const fetched = mockFetch(
      both,
      () => json(201, picture({ status: 'pending' })),
      // Al crearla se vuelve a preguntar cuántas quedan.
      both,
    );
    const onClose = vi.fn();
    const eventId = fateEvent().id;
    const user = show(dialog({ description: 'La torre arde.', eventId, style: 'ink' }, onClose));
    const description = await screen.findByLabelText(/¿Qué se ve\?/);
    expect(description).toHaveValue('La torre arde.');
    expect(screen.getByText(/La pinta ChatGPT \(OpenAI\)\. Este mes: 3 de 60/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Servicio'), 'gemini');
    await user.selectOptions(screen.getByLabelText('Forma'), 'portrait');
    await user.click(screen.getByRole('button', { name: 'Pintar' }));
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    const sent = requestOf(fetched, 1);
    expect(sent.method).toBe('POST');
    expect(sent.url).toContain(`/adventures/${ADVENTURE_ID}/illustrations`);
    expect(sent.body).toEqual({
      description: 'La torre arde.',
      shape: 'portrait',
      style: 'ink',
      service: 'gemini',
      eventId,
    });
  });

  it('sin ninguna clave explica cómo se activa', async () => {
    mockFetch(() => status([]));
    show(dialog({ description: 'x' }));
    expect(await screen.findByText(/ningún servicio de imágenes conectado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pintar' })).toBeNull();
  });

  it('al acabarse las del mes no deja pedir más', async () => {
    mockFetch(() => status([{ id: 'openai', model: 'a' }], 60));
    show(dialog({ description: 'x' }));
    expect(await screen.findByText(/Ya se usaron las 60/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pintar' })).toBeDisabled();
  });
});

describe('la ilustración', () => {
  it('lista: se ve grande, con lo que se pidió', async () => {
    const user = show(<IllustrationCard illustration={picture()} canEdit />);
    expect(screen.getByRole('figure')).toHaveTextContent('Ana');
    await user.click(screen.getByRole('button', { name: 'Ver en grande: La torre en llamas' }));
    expect(screen.getByRole('img', { name: 'La torre en llamas' })).toHaveAttribute(
      'src',
      `/api/v1/illustrations/${picture().id}/image`,
    );
    expect(screen.getByText('Una torre arde de noche.')).toBeInTheDocument();
    expect(screen.getByLabelText('Pie de la imagen')).toHaveValue('La torre en llamas');
  });

  it('de otra persona: se mira, pero no se cambia', async () => {
    const user = show(<IllustrationCard illustration={picture()} canEdit={false} />);
    await user.click(screen.getByRole('button', { name: /^Ver en grande/ }));
    expect(screen.queryByLabelText('Pie de la imagen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Descargar' })).toBeInTheDocument();
  });

  it('la que eligió Claude lo dice; mientras se pinta no hay nada que ampliar', () => {
    show(
      <IllustrationCard
        illustration={picture({ status: 'pending', source: 'mcpClient' })}
        canEdit
      />,
    );
    expect(screen.getByRole('figure')).toHaveTextContent('Elegida por Claude');
    expect(screen.getByRole('figure')).toHaveTextContent('Pintando…');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('si falló dice por qué y se reintenta', async () => {
    const fetched = mockFetch(() => json(200, picture({ status: 'pending' })));
    const user = show(
      <IllustrationCard illustration={picture({ status: 'failed', error: 'credits' })} canEdit />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('no tiene saldo');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(requestOf(fetched).url).toContain(`/illustrations/${picture().id}/retry`);
    });
  });
});

describe('si el servicio no quiso pintarla', () => {
  it('se describe de otra forma y la nueva sustituye a la rechazada', async () => {
    const refused = picture({ status: 'failed', error: 'refused' });
    const both = () => status([{ id: 'openai', model: 'a' }]);
    const fetched = mockFetch(both);
    const user = show(<IllustrationCard illustration={refused} canEdit />);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Describirla de otra forma…' }));
    const description = await screen.findByLabelText(/¿Qué se ve\?/);
    expect(description).toHaveValue(refused.description);
    await user.clear(description);
    await user.type(description, 'Una torre al alba.');
    // Pedir la nueva, volver a contar las del mes y borrar la rechazada.
    fetched.mockImplementation((_input, init) => {
      if (init?.method === 'POST') {
        return Promise.resolve(json(201, picture({ id: 'nueva', status: 'pending' })));
      }
      if (init?.method === 'DELETE') return Promise.resolve(json(200, { ok: true }));
      return Promise.resolve(both());
    });
    await user.click(screen.getByRole('button', { name: 'Pintar' }));
    await waitFor(() => {
      const sent = fetched.mock.calls.map((_, i) => requestOf(fetched, i));
      expect(sent.find((s) => s.method === 'POST')?.body).toMatchObject({
        description: 'Una torre al alba.',
        sceneId: SCENE_ID,
        style: 'ink',
      });
      expect(sent.find((s) => s.method === 'DELETE')?.url).toContain(refused.id);
    });
  });
});

describe('dónde aparece', () => {
  const at = (n: number) => `2026-12-14T10:0${n}:00.000Z`;

  it('en la Mesa, en su momento; y se queda aunque se deshaga la jugada', () => {
    const asked = { ...fateEvent({ id: 'e1', seq: 1 }), createdAt: at(1) };
    const undone = { ...asked, retconnedBy: { eventId: 'back-2', reason: 'x' } };
    const back = { ...backtrackEvent({ seq: 2, fromSeq: 1 }), createdAt: at(3) };
    const painted = picture({ createdAt: at(2) });
    expect(buildFeed([asked, back], [], [painted]).map((i) => i.type)).toEqual([
      'event',
      'illustration',
      'event',
    ]);
    expect(foldUndone(buildFeed([undone, back], [], [painted]))).toContainEqual(
      expect.objectContaining({ type: 'illustration', id: painted.id }),
    );
  });

  it('en el diario, con su escena; lo suelto, al final', () => {
    const { scenes } = makeState();
    const groups = groupByScene([], [picture({ sceneId: null, id: 'suelta' }), picture()], scenes);
    expect(groups.map((g) => [g.scene?.id ?? null, g.illustrations.map((i) => i.id)])).toEqual([
      [SCENE_ID, [picture().id]],
      [null, ['suelta']],
    ]);
  });

  it('se pide desde el menú de una tarjeta, con lo que pasó ya escrito', async () => {
    const onIllustrate = vi.fn();
    const event = fateEvent();
    const user = show(
      <EventCard
        event={event}
        elementName={() => '…'}
        tableName={() => '…'}
        onIllustrate={onIllustrate}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Acciones de la tarjeta' }));
    await user.click(screen.getByRole('button', { name: 'Ilustrar este momento…' }));
    expect(onIllustrate).toHaveBeenCalledWith(event);
    expect(momentOf(event, i18next.t.bind(i18next), 'es', () => '…')).toBe(
      '¿Está abierta la puerta?',
    );
  });
});
