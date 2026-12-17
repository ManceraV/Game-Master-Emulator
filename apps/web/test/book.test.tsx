/**
 * Jugar una aventura de la biblioteca sin Claude (D35): la escena, las pistas, las salidas y lo que
 * sabe el GM, que solo se pide tras un toque explícito.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookBanner, BookPanel } from '../src/book/book-panel.tsx';
import { ToastProvider } from '../src/components/toast.tsx';
import type { BookPlay, BookReveal } from '../src/lib/types.ts';
import { buildFeed } from '../src/table/event-helpers.ts';
import { ADVENTURE_ID, CAMPAIGN_ID, mockApi, NOW, sentTo } from './fixtures.ts';

const reveal = (overrides: Partial<BookReveal> = {}): BookReveal => ({
  id: '66666666-6666-4666-8666-666666666666',
  adventureId: ADVENTURE_ID,
  kind: 'clue',
  key: 'fonda/huellas',
  title: 'Mirar el barro de la puerta',
  text: 'Botas grandes, de alguien que carga peso.',
  result: 'success',
  illustrationId: null,
  sceneId: null,
  source: 'user',
  createdAt: NOW,
  ...overrides,
});

function play(overrides: Partial<BookPlay> = {}, mine = false): BookPlay {
  return {
    book: { title: 'El molino que no duerme', credit: '', synopsis: 'Un molino.', mine },
    scene: {
      key: 'fonda',
      part: 'Primera parte',
      label: 'La fonda del cruce',
      read: ['Llueve sobre el camino.'],
      clues: [
        {
          key: 'huellas',
          label: 'Mirar el barro de la puerta',
          check: {
            kind: 'skill',
            skills: ['explore', 'scan'],
            dice: 0,
            each: false,
            text: '',
          },
          result: 'success',
        },
        {
          key: 'tabernera',
          label: 'Hablar con la tabernera',
          check: null,
          result: null,
        },
      ],
      exits: [{ to: 'molino', label: 'Subir al molino', visited: false }],
      combats: [
        {
          key: 'salteadores',
          label: 'Los de la puerta',
          joins: false,
          fit: { heroes: 1, table: 3, booked: 4, foes: 2 },
        },
      ],
      journeys: [],
      councils: [],
      tables: [],
    },
    visited: [{ key: 'fonda', label: 'La fonda del cruce' }],
    reveals: [reveal()],
    ...overrides,
  };
}

function renderPanel(value: BookPlay, onRoll = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BookPanel
          adventureId={ADVENTURE_ID}
          campaignId={CAMPAIGN_ID}
          play={value}
          readOnly={false}
          rollAs="hero-1"
          onRoll={onRoll}
          onStarted={vi.fn()}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onRoll };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BookPanel', () => {
  it('muestra la escena, lo descubierto y qué se tira, sin pedir lo que sabe el GM', () => {
    const fetchMock = mockApi({});
    renderPanel(play());
    expect(screen.getByRole('heading', { name: 'La fonda del cruce' })).toBeInTheDocument();
    expect(screen.getByText('Llueve sobre el camino.')).toBeInTheDocument();
    expect(screen.getByText('Botas grandes, de alguien que carga peso.')).toBeInTheDocument();
    expect(screen.getByText('EXPLORAR o ESCRUTAR')).toBeInTheDocument();
    expect(screen.getByText(/lucharán 2 de 4 enemigos/)).toBeInTheDocument();
    // Quien no subió la aventura no tiene botón para las notas del GM.
    expect(screen.queryByRole('button', { name: 'Ver lo que sabe el GM' })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('pide lo que sabe el GM solo al tocar el botón', async () => {
    const fetchMock = mockApi({
      'GET /book/notes': () => ({
        scene: 'La fonda (GM)',
        gm: 'La tabernera miente.',
        entries: [],
      }),
    });
    const { user } = renderPanel(play({}, true));
    expect(sentTo(fetchMock, 'GET', '/book/notes')).toBeNull();
    expect(screen.queryByText('La tabernera miente.')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ver lo que sabe el GM' }));
    expect(await screen.findByText('La tabernera miente.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ocultar lo que sabe el GM' }));
    expect(screen.queryByText('La tabernera miente.')).toBeNull();
  });

  it('marca cómo les fue en una pista y pasa a otra escena', async () => {
    const fetchMock = mockApi({
      'POST /book/clues/tabernera': () => play(),
      'POST /book/move': () => play(),
    });
    const { user } = renderPanel(play());
    // La pista ya conseguida solo se puede subir a gran éxito.
    expect(screen.getAllByRole('button', { name: 'Lo lograron' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Fallaron' }));
    await waitFor(() => {
      expect(sentTo(fetchMock, 'POST', '/book/clues/tabernera')?.body).toEqual({
        result: 'failure',
      });
    });
    await user.click(screen.getByRole('button', { name: 'Subir al molino' }));
    await waitFor(() => {
      expect(sentTo(fetchMock, 'POST', '/book/move')?.body).toEqual({ to: 'molino' });
    });
  });

  it('prepara la tirada con lo que pide la pista', async () => {
    mockApi({});
    const value = play();
    const scene = value.scene;
    if (!scene) throw new Error('sin escena');
    const withCheck = {
      ...value,
      scene: {
        ...scene,
        clues: [
          {
            key: 'puerta',
            label: 'Forzar la puerta',
            check: {
              kind: 'skill' as const,
              skills: ['athletics' as const],
              dice: 0,
              each: false,
              risk: 'hazardous' as const,
              text: '',
            },
            result: null,
          },
        ],
      },
    };
    const { user, onRoll } = renderPanel(withCheck);
    await user.click(screen.getByRole('button', { name: 'Tirar' }));
    expect(onRoll).toHaveBeenCalledWith({
      heroId: 'hero-1',
      intent: 'Forzar la puerta',
      kind: 'skill',
      skill: 'athletics',
      risk: 'hazardous',
    });
  });
});

describe('BookBanner', () => {
  it('dice la escena y cuánto queda por intentar', () => {
    render(<BookBanner play={play()} onOpen={vi.fn()} />);
    expect(screen.getByText('La fonda del cruce')).toBeInTheDocument();
    expect(screen.getByText(/1 cosa por intentar/)).toBeInTheDocument();
  });

  it('no aparece si la aventura ya no está en la biblioteca', () => {
    const { container } = render(<BookBanner play={play({ book: null })} onOpen={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('buildFeed', () => {
  it('pone lo descubierto en el feed', () => {
    expect(buildFeed([], [], [], [reveal()]).map((i) => i.type)).toEqual(['reveal']);
  });
});
