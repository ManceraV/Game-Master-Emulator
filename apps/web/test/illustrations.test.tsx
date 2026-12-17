import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { IllustrateDialog, type IllustrateDraft } from '../src/illustrations/illustrate-dialog.tsx';
import { IllustrationCard } from '../src/illustrations/illustration-card.tsx';
import type { Illustration, Portrait } from '../src/lib/types.ts';
import { PortraitButton } from '../src/portraits/portrait.tsx';
import { groupByScene } from '../src/routes/journal.tsx';
import { buildFeed, foldUndone, momentOf } from '../src/table/event-helpers.ts';
import { EventCard } from '../src/table/event-card.tsx';
import {
  ADVENTURE_ID,
  backtrackEvent,
  CAMPAIGN_ID,
  fateEvent,
  json,
  makeState,
  mockApi,
  mockFetch,
  NOW,
  requestOf,
  SCENE_ID,
  sentTo,
} from './fixtures.ts';

// jsdom no sabe abrir ni reducir imágenes.
const readImageFile = vi.hoisted(() => vi.fn<(file: Blob, maxSide: number) => Promise<string>>());
vi.mock('../src/lib/image-file.ts', async (original) => ({ ...(await original()), readImageFile }));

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
  portraitIds: [],
  portraitsSent: 0,
  createdAt: NOW,
  ...overrides,
});

const portrait = (overrides: Partial<Portrait> = {}): Portrait => ({
  id: '99999999-9999-4999-8999-999999999981',
  campaignId: CAMPAIGN_ID,
  characterId: 'berit',
  characterKind: 'player',
  characterName: 'Berit',
  description: 'Barba roja.',
  style: 'ink',
  status: 'ready',
  error: null,
  service: 'openai',
  model: 'a',
  width: 1024,
  height: 1024,
  imageAt: NOW,
  source: 'user',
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

const status = (services: { id: string; references?: boolean }[], used = 3) => ({
  services: services.map((s) => ({ model: 'a', references: true, ...s })),
  used,
  limit: 60,
  available: services.length > 0 && used < 60,
});

const dialog = (draft: IllustrateDraft, onClose = vi.fn()) => (
  <IllustrateDialog
    draft={draft}
    campaignId={CAMPAIGN_ID}
    adventureId={ADVENTURE_ID}
    onClose={onClose}
  />
);
const card = (illustration: Illustration, canEdit = true) => (
  <IllustrationCard campaignId={CAMPAIGN_ID} illustration={illustration} canEdit={canEdit} />
);

describe('pedir una ilustración', () => {
  it('manda lo que se ve, atado a la tarjeta, y cierra', async () => {
    const fetched = mockApi({
      'GET /images': () => status([{ id: 'openai' }, { id: 'gemini' }]),
      'GET /portraits': () => ({ portraits: [] }),
      'POST /illustrations': () => picture({ status: 'pending' }),
    });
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
    const sent = sentTo(fetched, 'POST', `/adventures/${ADVENTURE_ID}/illustrations`);
    expect(sent?.body).toEqual({
      description: 'La torre arde.',
      shape: 'portrait',
      style: 'ink',
      service: 'gemini',
      eventId,
    });
  });

  it('sin ninguna clave explica cómo se activa; subir una imagen sí se puede', async () => {
    readImageFile.mockResolvedValue('data:image/webp;base64,QUJD');
    const fetched = mockApi({
      'GET /images': () => status([]),
      'POST /illustrations/upload': () => picture({ service: null, style: null, model: null }),
    });
    const onClose = vi.fn();
    const user = show(dialog({ description: 'x', sceneId: SCENE_ID }, onClose));
    expect(await screen.findByText(/ningún servicio de imágenes conectado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pintar' })).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Subir una imagen' }));
    expect(screen.getByRole('button', { name: 'Añadir' })).toBeDisabled();
    await user.upload(
      screen.getByLabelText('Elegir imagen…', { selector: 'input' }),
      new File(['x'], 'mapa.png', { type: 'image/png' }),
    );
    expect(await screen.findByRole('img', { name: 'La imagen elegida' })).toHaveAttribute(
      'src',
      'data:image/webp;base64,QUJD',
    );
    await user.type(screen.getByLabelText('Pie de la imagen'), 'Nuestro mapa');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(sentTo(fetched, 'POST', '/illustrations/upload')?.body).toEqual({
      image: 'QUJD',
      caption: 'Nuestro mapa',
      sceneId: SCENE_ID,
    });
  });

  it('marca a quien se nombra, y se puede quitar o añadir a mano', async () => {
    const osric = portrait({ id: 'p-osric', characterId: 'osric', characterName: 'Osric el Gris' });
    const fetched = mockApi({
      'GET /images': () => status([{ id: 'openai' }, { id: 'ideogram', references: false }]),
      'GET /portraits': () => ({ portraits: [portrait(), osric] }),
      'POST /illustrations': () => picture({ status: 'pending' }),
    });
    const user = show(dialog({ description: 'Berit abre la puerta.' }));
    const berit = await screen.findByRole('checkbox', { name: 'Berit' });
    const gris = screen.getByRole('checkbox', { name: 'Osric el Gris' });
    expect(berit).toBeChecked();
    expect(gris).not.toBeChecked();

    await user.type(screen.getByLabelText(/¿Qué se ve\?/), ' Osric la sigue.');
    expect(gris).toBeChecked();
    await user.click(berit);
    expect(berit).not.toBeChecked();

    await user.selectOptions(screen.getByLabelText('Servicio'), 'ideogram');
    expect(screen.getByText(/Este servicio no acepta retratos/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pintar' }));
    await waitFor(() => {
      expect(sentTo(fetched, 'POST', '/illustrations')?.body).toMatchObject({
        portraits: ['p-osric'],
      });
    });
  });

  it('al acabarse las del mes no deja pedir más', async () => {
    mockApi({ 'GET /images': () => status([{ id: 'openai' }], 60) });
    show(dialog({ description: 'x' }));
    expect(await screen.findByText(/Ya se usaron las 60/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pintar' })).toBeDisabled();
  });
});

describe('la ilustración', () => {
  it('lista: se ve grande, con lo que se pidió', async () => {
    const user = show(card(picture()));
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
    const user = show(card(picture(), false));
    await user.click(screen.getByRole('button', { name: /^Ver en grande/ }));
    expect(screen.queryByLabelText('Pie de la imagen')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Descargar' })).toBeInTheDocument();
  });

  it('la que eligió Claude lo dice; mientras se pinta no hay nada que ampliar', () => {
    show(card(picture({ status: 'pending', source: 'mcpClient' })));
    expect(screen.getByRole('figure')).toHaveTextContent('Elegida por Claude');
    expect(screen.getByRole('figure')).toHaveTextContent('Pintando…');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('si falló dice por qué y se reintenta', async () => {
    const fetched = mockFetch(() => json(200, picture({ status: 'pending' })));
    const user = show(card(picture({ status: 'failed', error: 'credits' })));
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
    // Pedir la nueva, volver a contar las del mes y borrar la rechazada.
    const fetched = mockApi({
      'GET /images': () => status([{ id: 'openai' }]),
      'GET /portraits': () => ({ portraits: [] }),
      'POST /illustrations': () => picture({ id: 'nueva', status: 'pending' }),
      'DELETE /illustrations': () => ({ ok: true }),
    });
    const user = show(card(refused));
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Describirla de otra forma…' }));
    const description = await screen.findByLabelText(/¿Qué se ve\?/);
    expect(description).toHaveValue(refused.description);
    await user.clear(description);
    await user.type(description, 'Una torre al alba.');
    await user.click(screen.getByRole('button', { name: 'Pintar' }));
    await waitFor(() => {
      expect(sentTo(fetched, 'POST', '/illustrations')?.body).toMatchObject({
        description: 'Una torre al alba.',
        sceneId: SCENE_ID,
        style: 'ink',
      });
      expect(sentTo(fetched, 'DELETE', refused.id)).not.toBeNull();
    });
  });
});

describe('los retratos con los que se pintó', () => {
  it.each([
    [1, 'Con el retrato de Berit.'],
    [0, 'Con la descripción de Berit, sin su retrato.'],
  ])('%i aceptados', async (portraitsSent, text) => {
    mockApi({ 'GET /portraits': () => ({ portraits: [portrait()] }) });
    const user = show(card(picture({ portraitIds: [portrait().id], portraitsSent })));
    await user.click(screen.getByRole('button', { name: /^Ver en grande/ }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('la que Claude hizo con otro conector cuenta de dónde salió', async () => {
    const made = picture({ style: null, service: null, model: null, source: 'mcpClient' });
    const user = show(card(made));
    await user.click(screen.getByRole('button', { name: /^Ver en grande/ }));
    expect(screen.getByText(made.description)).toBeInTheDocument();
    expect(screen.getByText(/otro conector/)).toBeInTheDocument();
  });

  it('una imagen subida no tiene nada que contar', async () => {
    const user = show(card(picture({ style: null, service: null, model: null, description: '' })));
    await user.click(screen.getByRole('button', { name: /^Ver en grande/ }));
    expect(screen.queryByText('Qué se pidió')).toBeNull();
  });
});

describe('el retrato de un personaje', () => {
  const button = (hint?: string) => (
    <PortraitButton campaignId={CAMPAIGN_ID} character={{ id: 'berit', name: 'Berit', hint }} />
  );

  it('sin retrato enseña la inicial; al pintarlo propone lo que ya se sabe', async () => {
    const fetched = mockApi({
      'GET /images': () => status([{ id: 'openai' }]),
      'GET /portraits': () => ({ portraits: [] }),
      'POST /portraits': () => portrait({ status: 'pending', imageAt: null }),
    });
    const user = show(button('enana guerrera'));
    const open = screen.getByRole('button', { name: 'Ponerle retrato a Berit' });
    expect(open).toHaveTextContent('B');
    await user.click(open);
    expect(screen.getByLabelText('Cómo es')).toHaveValue('enana guerrera');
    await user.type(screen.getByLabelText('Cómo es'), ', barba roja');
    await user.click(await screen.findByRole('button', { name: 'Pintar retrato' }));
    expect(await screen.findByText('Pintando…')).toBeInTheDocument();
    expect(sentTo(fetched, 'POST', `/campaigns/${CAMPAIGN_ID}/portraits`)?.body).toEqual({
      characterId: 'berit',
      description: 'enana guerrera, barba roja',
    });
  });

  it('con retrato: se ve, se corrige cómo es y, si falló, dice por qué', async () => {
    const fetched = mockApi({
      'GET /images': () => status([{ id: 'openai' }]),
      'GET /portraits': () => ({ portraits: [portrait({ status: 'failed', error: 'refused' })] }),
      'PATCH /portraits': () => portrait({ description: 'Sin barba.' }),
    });
    const user = show(button('no se usa'));
    await user.click(await screen.findByRole('button', { name: 'Retrato de Berit' }));
    const image = screen.getByRole('img', { name: 'Retrato de Berit' });
    expect(image.getAttribute('src')).toMatch(/\/portraits\/.+\/image\?v=\d+$/);
    expect(screen.getByRole('alert')).toHaveTextContent('no quiso pintar');
    const looks = screen.getByLabelText('Cómo es');
    expect(looks).toHaveValue('Barba roja.');
    expect(screen.queryByRole('button', { name: 'Guardar la descripción' })).toBeNull();
    await user.clear(looks);
    await user.type(looks, 'Sin barba.');
    await user.click(screen.getByRole('button', { name: 'Guardar la descripción' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Guardar la descripción' })).toBeNull();
    });
    expect(sentTo(fetched, 'PATCH', '/portraits')?.body).toEqual({ description: 'Sin barba.' });
  });

  it('sin servicio se sube; un archivo que no es una imagen lo dice', async () => {
    const fetched = mockApi({
      'GET /images': () => status([]),
      'GET /portraits': () => ({ portraits: [] }),
      'POST /portraits/upload': () => portrait({ service: null, style: null, model: null }),
    });
    const user = show(button());
    await user.click(screen.getByRole('button', { name: 'Ponerle retrato a Berit' }));
    expect(await screen.findByText(/Todavía no hay ningún servicio que lo pinte/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pintar retrato' })).toBeNull();
    const input = screen.getByLabelText('Subir una imagen…', { selector: 'input' });
    const file = new File(['x'], 'berit.png', { type: 'image/png' });

    readImageFile.mockRejectedValueOnce(new Error('no es una imagen'));
    await user.upload(input, file);
    expect(await screen.findByText(/No se pudo abrir esa imagen/)).toBeInTheDocument();
    expect(sentTo(fetched, 'POST', '/portraits/upload')).toBeNull();

    readImageFile.mockResolvedValueOnce('data:image/webp;base64,QUJD');
    await user.upload(input, file);
    expect(await screen.findByRole('img', { name: 'Retrato de Berit' })).toBeInTheDocument();
    expect(sentTo(fetched, 'POST', '/portraits/upload')?.body).toEqual({
      characterId: 'berit',
      image: 'QUJD',
      description: '',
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
