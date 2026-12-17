import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chapterAnchor, coverPicture, playedText } from '../src/chronicle/book.ts';
import { Chapter } from '../src/chronicle/chapter.tsx';
import { BOOK_PREFS_KEY, useBookPrefs } from '../src/chronicle/prefs.ts';
import { printBook } from '../src/chronicle/print.ts';
import { ToastProvider } from '../src/components/toast.tsx';
import type { Chronicle, ChronicleBlock, ChronicleChapter } from '../src/lib/types.ts';
import { ADVENTURE_ID, CAMPAIGN_ID, mockApi, NOW, SCENE_ID, sentTo } from './fixtures.ts';

const told = (eventId: string, text: string, speaker: string | null = null): ChronicleBlock => ({
  type: 'narration',
  eventId,
  lines: [{ speaker, text }],
  at: NOW,
});
const picture = (illustrationId: string, width = 1536, height = 1024): ChronicleBlock => ({
  type: 'illustration',
  illustrationId,
  caption: `Pie de ${illustrationId}`,
  width,
  height,
  at: NOW,
});
const moment: ChronicleBlock = {
  type: 'moment',
  eventId: 'm1',
  sign: 'rune',
  text: 'Dorin busca el camino: éxito',
  at: NOW,
};
const note: ChronicleBlock = {
  type: 'note',
  entryId: 'n1',
  text: 'Volver por la llave',
  authorName: 'Ana',
  at: NOW,
};

const chapter = (overrides: Partial<ChronicleChapter> = {}): ChronicleChapter => ({
  sceneId: SCENE_ID,
  number: 2,
  summary: 'Llegan a la torre.',
  startedAt: NOW,
  endedAt: NOW,
  blocks: [
    told('e1', 'Llueve.\nLa torre está a oscuras.'),
    moment,
    told('e2', '¿Quién anda ahí?', 'Lila'),
    picture('p1'),
    note,
  ],
  polished: null,
  version: 'played',
  ...overrides,
});
const polished = (overrides: Partial<NonNullable<ChronicleChapter['polished']>> = {}) => ({
  title: 'La torre a oscuras',
  body: 'Llovía.\n\n[ilustración 1]\n\n* * *\n\nNadie respondió.',
  source: 'mcpClient' as const,
  authorName: 'Ana',
  writtenAt: NOW,
  stale: false,
  ...overrides,
});

function show(value: ChronicleChapter, props: Partial<Parameters<typeof Chapter>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <Chapter
          chapter={value}
          adventure={{ id: ADVENTURE_ID, title: 'La torre' }}
          prefs={{ dice: true, notes: true }}
          canWrite
          {...props}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('crónica: un capítulo', () => {
  it('cuenta lo jugado en orden, con quién habla y los dados al margen', () => {
    show(chapter());
    expect(screen.getByRole('heading', { name: 'Capítulo 2' })).toBeInTheDocument();
    const text = screen.getByRole('heading').closest('section')?.textContent ?? '';
    const order = ['Llegan a la torre.', 'Llueve.', 'La torre está', 'Dorin busca', 'Lila', 'Pie'];
    const places = order.map((x) => text.indexOf(x));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places).not.toContain(-1);
    expect(screen.getByText('Nota de Ana')).toBeInTheDocument();
    // Quien no ve el icono también se entera de qué fue.
    expect(screen.getByText('La runa de Gandalf:')).toHaveClass('sr-only');
  });

  it('se puede leer sin dados y sin notas', () => {
    show(chapter(), { prefs: { dice: false, notes: false } });
    expect(screen.queryByText(/Dorin busca/)).toBeNull();
    expect(screen.queryByText('Volver por la llave')).toBeNull();
    expect(screen.getByText('Llueve.')).toBeInTheDocument();
  });

  it('una escena sin narrar se lee por su resumen', () => {
    show(chapter({ blocks: [moment] }));
    expect(screen.getByText('Llegan a la torre.')).toBeInTheDocument();
    expect(screen.queryByText(/solo quedaron los dados/)).toBeNull();
  });

  it('la versión pulida lleva título, cortes e ilustraciones en su sitio', () => {
    show(chapter({ polished: polished({ stale: true }), version: 'polished' }));
    expect(
      screen.getByRole('heading', { name: 'Capítulo 2: La torre a oscuras' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Pie de p1')).toBeInTheDocument();
    expect(screen.queryByText('Llueve.')).toBeNull();
    expect(screen.getByText(/Después de escribir esta versión/)).toBeInTheDocument();
  });

  it('elige qué versión se lee', async () => {
    const fetch = mockApi({ 'PATCH /chronicle/': () => ({ ok: true }) });
    const user = show(chapter({ polished: polished(), version: 'polished' }));
    const versions = screen.getByRole('group', {
      name: 'Qué versión del capítulo 2 se lee',
    });
    await user.click(within(versions).getByRole('button', { name: 'Lo jugado' }));
    await waitFor(() => {
      expect(sentTo(fetch, 'PATCH', `/chronicle/${SCENE_ID}`)?.body).toEqual({ version: 'played' });
    });
  });

  it('pulir parte de lo jugado y da la frase para Claude', async () => {
    const fetch = mockApi({ 'PATCH /chronicle/': () => ({ ok: true }) });
    const user = show(chapter());
    await user.click(screen.getByRole('button', { name: 'Pulir el capítulo 2' }));
    const dialog = screen.getByRole('dialog', { name: 'Pulir el capítulo 2' });
    expect(dialog).toHaveTextContent(
      'Pule el capítulo 2 de la crónica de «La torre» como un capítulo de novela.',
    );
    const body = within(dialog).getByLabelText(/Texto/);
    expect(body).toHaveValue(
      'Llueve.\n\nLa torre está a oscuras.\n\n—¿Quién anda ahí?\n\n[ilustración 1]',
    );
    await user.clear(body);
    await user.type(body, 'Llovía.');
    await user.type(within(dialog).getByLabelText(/Título/), 'La torre');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(sentTo(fetch, 'PATCH', `/chronicle/${SCENE_ID}`)?.body).toEqual({
        title: 'La torre',
        body: 'Llovía.',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('ni el prólogo ni quien solo mira pueden pulir', () => {
    show(chapter({ sceneId: null, number: null }));
    expect(screen.getByRole('heading', { name: 'Prólogo' })).toBeInTheDocument();
    show(chapter(), { canWrite: false });
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('crónica: el libro', () => {
  const book = (chapters: ChronicleChapter[]): Chronicle => ({
    adventure: { id: ADVENTURE_ID, title: 'La torre', number: 1 },
    campaign: { id: CAMPAIGN_ID, title: 'Campaña' },
    heroes: [],
    startedAt: NOW,
    endedAt: null,
    chapters,
    loose: [],
  });

  it('la portada lleva la primera imagen apaisada', () => {
    const upright = chapter({ blocks: [picture('alta', 1024, 1536)] });
    const wide = chapter({ blocks: [picture('ancha')] });
    expect(coverPicture(book([upright, wide]))?.illustrationId).toBe('ancha');
    expect(coverPicture(book([upright]))).toBeUndefined();
  });

  it('lo jugado como texto: sin narrar, queda el resumen', () => {
    expect(playedText(chapter({ blocks: [moment, picture('p1')] }))).toBe(
      'Llegan a la torre.\n\n[ilustración 1]',
    );
  });

  it('cada capítulo tiene su sitio en la página', () => {
    expect([null, 3].map((number) => chapterAnchor(chapter({ number })))).toEqual([
      'capitulo-0',
      'capitulo-3',
    ]);
  });

  it('recuerda si se quieren los dados y las notas', async () => {
    function Prefs() {
      const [prefs, setPrefs] = useBookPrefs();
      return (
        <button
          onClick={() => {
            setPrefs({ dice: !prefs.dice });
          }}
        >
          {JSON.stringify(prefs)}
        </button>
      );
    }
    localStorage.setItem(BOOK_PREFS_KEY, '{roto');
    render(<Prefs />);
    await userEvent.setup().click(screen.getByText('{"dice":true,"notes":true}'));
    expect(localStorage.getItem(BOOK_PREFS_KEY)).toBe('{"dice":false,"notes":true}');
  });

  it('para imprimir carga todas las imágenes y propone el nombre del archivo', async () => {
    const root = document.createElement('div');
    const img = document.createElement('img');
    img.loading = 'lazy';
    // Una imagen rota no deja el libro sin imprimir.
    img.decode = vi.fn(() => Promise.reject(new Error('rota')));
    root.append(img);
    document.title = 'App';
    let printed = '';
    vi.stubGlobal('print', () => {
      printed = document.title;
    });
    await printBook(root, 'La torre · Crónica');
    expect(img.loading).toBe('eager');
    expect(printed).toBe('La torre · Crónica');
    window.dispatchEvent(new Event('afterprint'));
    expect(document.title).toBe('App');
  });
});
