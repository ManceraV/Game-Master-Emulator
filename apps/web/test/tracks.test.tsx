import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdventureState, EndSceneBody, Track } from '../src/lib/types.ts';
import { elementNameLookup } from '../src/table/event-helpers.ts';
import { buildEndSceneBody, previewTrack, SceneClosePanel } from '../src/table/scene-close.tsx';
import { type ListActions, StatePanel } from '../src/table/side-panels.tsx';
import type { TrackActions } from '../src/table/tracks-panel.tsx';
import { makeState, THREAD_A, THREAD_B } from './fixtures.ts';

const TRACK_ID = '77777777-7777-4777-8777-777777777777';

const track = (overrides: Partial<Track> = {}): Track => ({
  id: TRACK_ID,
  threadId: THREAD_A,
  length: 10,
  points: 3,
  flashpointInPhase: [false],
  discoveryBlockedThisScene: false,
  status: 'active',
  pendingFlashpoints: [],
  pendingConclusion: false,
  ...overrides,
});

const listActions = (): ListActions => ({
  onAdd: vi.fn(),
  onReinforce: vi.fn(),
  onRemove: vi.fn(),
  onRoll: vi.fn(),
});

const trackActions = () => ({
  onCreate: vi.fn<TrackActions['onCreate']>(() => Promise.resolve()),
  onProgress: vi.fn<TrackActions['onProgress']>(),
  onDiscover: vi.fn<TrackActions['onDiscover']>(() => Promise.resolve()),
  onRemove: vi.fn<TrackActions['onRemove']>(),
});

function renderState(state: AdventureState) {
  const tracks = trackActions();
  render(
    <StatePanel
      state={state}
      elementName={elementNameLookup(state)}
      actions={listActions()}
      trackActions={tracks}
      onOverrideChaos={() => Promise.resolve()}
    />,
  );
  return { tracks, user: userEvent.setup() };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Panel de marcadores', () => {
  it('sin marcadores invita a crear uno sobre un hilo de la lista', async () => {
    const { tracks, user } = renderState(makeState());
    expect(screen.getByText(/lleva un hilo importante hasta su desenlace/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Marcador' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo marcador de progreso' });
    await user.selectOptions(within(dialog).getByLabelText('Hilo'), 'Salir de la ciudad');
    await user.click(within(dialog).getByRole('radio', { name: /^20\/20/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Crear marcador' }));
    expect(tracks.onCreate).toHaveBeenCalledWith(THREAD_B, 20);
  });

  it('muestra la barra, las fases y las acciones del marcador', async () => {
    const { tracks, user } = renderState(makeState({ tracks: [track()] }));
    expect(
      screen.getByRole('meter', { name: 'Encontrar al traidor: 3 de 10 puntos' }),
    ).toHaveAttribute('aria-valuenow', '3');
    expect(screen.getByText('Fase 1: sin Punto crítico todavía')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+2 Avance: Encontrar al traidor' }));
    expect(tracks.onProgress).toHaveBeenCalledWith(TRACK_ID, 'progress');
    await user.click(screen.getByRole('button', { name: 'Punto crítico: Encontrar al traidor' }));
    expect(tracks.onProgress).toHaveBeenCalledWith(TRACK_ID, 'flashpoint');

    await user.click(screen.getByRole('button', { name: 'Descubrir: Encontrar al traidor' }));
    const dialog = screen.getByRole('dialog', { name: 'Descubrir: Encontrar al traidor' });
    const odds = within(dialog).getByLabelText('Probabilidad');
    // Nunca menos de 50/50.
    expect(within(odds).getAllByRole('option')).toHaveLength(5);
    await user.selectOptions(odds, 'likely');
    await user.click(within(dialog).getByRole('button', { name: '¿Se descubre algo?' }));
    expect(tracks.onDiscover).toHaveBeenCalledWith(TRACK_ID, 'likely');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(
      screen.getByRole('button', { name: 'Quitar el marcador: Encontrar al traidor' }),
    );
    expect(tracks.onRemove).toHaveBeenCalledWith(TRACK_ID);
  });

  it('protege el hilo: no se tacha de la lista mientras el marcador siga abierto', () => {
    renderState(makeState({ tracks: [track()] }));
    expect(
      screen.getByRole('button', { name: 'Ya no es relevante: Encontrar al traidor' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Ya no es relevante: Salir de la ciudad' }),
    ).toBeEnabled();
  });

  it('un marcador concluido o bloqueado no ofrece buscar', () => {
    renderState(
      makeState({
        tracks: [
          track({ discoveryBlockedThisScene: true }),
          track({
            id: '88888888-8888-4888-8888-888888888888',
            threadId: THREAD_B,
            points: 15,
            length: 15,
            status: 'concluded',
            flashpointInPhase: [true, true],
          }),
        ],
      }),
    );
    expect(screen.getByRole('button', { name: 'Descubrir: Encontrar al traidor' })).toBeDisabled();
    expect(screen.getByText('Sin más búsquedas en esta escena')).toBeInTheDocument();
    expect(screen.getByText('Concluido')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descubrir: Salir de la ciudad' })).toBeNull();
  });
});

describe('Marcadores en el cierre de escena', () => {
  it('anota avances y Punto crítico, con la vista previa de lo que provocan', async () => {
    const state = makeState({ tracks: [track()] });
    const onSubmit = vi.fn<(body: EndSceneBody) => void>();
    render(
      <SceneClosePanel
        state={state}
        events={[]}
        elementName={elementNameLookup(state)}
        onSubmit={onSubmit}
        pending={false}
      />,
    );
    const user = userEvent.setup();
    expect(screen.getByRole('heading', { name: /Marcadores/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Un avance más en Encontrar al traidor' }));
    expect(screen.getByText(/Quedará en 5 de 10\./)).toHaveTextContent(
      'El marcador provocará un Punto crítico en la escena siguiente.',
    );
    await user.click(screen.getByRole('checkbox', { name: /Hubo un Punto crítico \(fase 1\)/ }));
    expect(screen.getByText(/Quedará en 7 de 10\./)).not.toHaveTextContent('provocará');

    // El hilo protegido no se puede dar por irrelevante.
    await user.click(screen.getByText('Resto de las listas'));
    const threadA = screen.getByRole('radiogroup', { name: 'Cambio para Encontrar al traidor' });
    expect(
      within(threadA).getByRole('radio', { name: 'Protegido por su marcador' }),
    ).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: 'Sí, tuvo el control' }));
    await user.click(screen.getByRole('button', { name: 'Cerrar escena' }));
    expect(onSubmit.mock.calls[0]?.[0].trackProgress).toEqual([
      { trackId: TRACK_ID, kind: 'flashpoint', points: 2 },
      { trackId: TRACK_ID, kind: 'progress', points: 2 },
    ]);
  });

  it('el cuerpo omite los marcadores sin cambios y los concluidos', () => {
    const state = makeState({ tracks: [track(), track({ id: 'x', status: 'concluded' })] });
    const body = buildEndSceneBody(state, {
      summary: '',
      choices: {},
      newThreads: '',
      newCharacters: '',
      pcInControl: true,
      tracks: {
        [TRACK_ID]: { progress: 0, flashpoint: false },
        x: { progress: 2, flashpoint: false },
      },
    });
    expect(body).not.toHaveProperty('trackProgress');
  });

  it('la vista previa avisa de la Conclusión', () => {
    expect(
      previewTrack(track({ points: 8, flashpointInPhase: [true] }), {
        progress: 1,
        flashpoint: false,
      }),
    ).toMatchObject({ points: 10, flashpoints: 0, concluded: true });
  });

  it('no envía los avances que sobran cuando el marcador ya se llenó', () => {
    const state = makeState({ tracks: [track({ points: 8, flashpointInPhase: [true] })] });
    const body = buildEndSceneBody(state, {
      summary: '',
      choices: {},
      newThreads: '',
      newCharacters: '',
      pcInControl: true,
      tracks: { [TRACK_ID]: { progress: 3, flashpoint: false } },
    });
    expect(body.trackProgress).toEqual([{ trackId: TRACK_ID, kind: 'progress', points: 2 }]);
  });
});
