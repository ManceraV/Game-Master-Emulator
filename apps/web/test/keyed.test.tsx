import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdventureState, EndSceneBody, KeyedScene } from '../src/lib/types.ts';
import { elementNameLookup } from '../src/table/event-helpers.ts';
import type { KeyedActions } from '../src/table/keyed-panel.tsx';
import {
  buildEndSceneBody,
  checkableKeyed,
  previewKeyed,
  SceneClosePanel,
} from '../src/table/scene-close.tsx';
import { type ListActions, StatePanel } from '../src/table/side-panels.tsx';
import { makeState } from './fixtures.ts';

const ZOMBIES = '71717171-7171-4171-8171-717171717171';
const MONSTER = '72727272-7272-4272-8272-727272727272';
const RELIC = '73737373-7373-4373-8373-737373737373';

const keyed = (overrides: Partial<KeyedScene> = {}): KeyedScene => ({
  id: ZOMBIES,
  event: 'Un ataque de zombis',
  trigger: 'Dos escenas sin pelea',
  counter: { value: 1, threshold: 2 },
  everyScene: false,
  diceCheck: null,
  repeatable: true,
  randomEvent: true,
  status: 'armed',
  ...overrides,
});

const monster = keyed({
  id: MONSTER,
  event: 'Un monstruo errante',
  trigger: 'Cada escena',
  counter: null,
  diceCheck: { sides: 10, atMost: 3 },
  repeatable: false,
});
const relic = keyed({
  id: RELIC,
  event: 'Una reliquia extraña',
  trigger: 'Cuando lo decida',
  counter: null,
  repeatable: false,
  randomEvent: false,
});

const listActions = (): ListActions => ({
  onAdd: vi.fn(),
  onReinforce: vi.fn(),
  onRemove: vi.fn(),
  onRoll: vi.fn(),
});

const keyedActions = () => ({
  onCreate: vi.fn<KeyedActions['onCreate']>(() => Promise.resolve()),
  onTrigger: vi.fn<KeyedActions['onTrigger']>(),
  onDone: vi.fn<KeyedActions['onDone']>(),
  onRemove: vi.fn<KeyedActions['onRemove']>(),
});

function renderState(state: AdventureState) {
  const actions = keyedActions();
  render(
    <StatePanel
      state={state}
      elementName={elementNameLookup(state)}
      actions={listActions()}
      keyedActions={actions}
      onOverrideChaos={() => Promise.resolve()}
    />,
  );
  return { actions, user: userEvent.setup() };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Panel de escenas programadas', () => {
  it('sin escenas invita a programar una, con contador y tirada', async () => {
    const { actions, user } = renderState(makeState());
    expect(screen.getByText(/Si quieres asegurarte de que algo pase/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '+ Programar una escena' }));
    const dialog = screen.getByRole('dialog', { name: 'Programar una escena' });
    expect(within(dialog).getByText(/solo ocurre cuando la dispares/)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Qué ocurre'), 'Un ataque de zombis');
    await user.type(within(dialog).getByLabelText('Cuándo ocurre'), 'Dos escenas sin pelea');
    await user.click(within(dialog).getByLabelText('Con un contador'));
    const threshold = within(dialog).getByLabelText('Ocurre al llegar a');
    await user.clear(threshold);
    await user.type(threshold, '2');
    await user.click(within(dialog).getByLabelText('Con una tirada al cerrar cada escena'));
    await user.selectOptions(within(dialog).getByLabelText('Dado'), '6');
    await user.click(within(dialog).getByLabelText('Se repite'));
    await user.click(within(dialog).getByRole('button', { name: 'Programar' }));
    expect(actions.onCreate).toHaveBeenCalledWith({
      event: 'Un ataque de zombis',
      trigger: 'Dos escenas sin pelea',
      threshold: 2,
      everyScene: false,
      diceCheck: { sides: 6, atMost: 3 },
      repeatable: true,
      randomEvent: true,
    });
  });

  it('no deja crear una tirada que no puede fallar', async () => {
    const { actions, user } = renderState(makeState());
    await user.click(screen.getByRole('button', { name: '+ Programar una escena' }));
    const dialog = screen.getByRole('dialog', { name: 'Programar una escena' });
    await user.type(within(dialog).getByLabelText('Qué ocurre'), 'Siempre');
    await user.type(within(dialog).getByLabelText('Cuándo ocurre'), 'Cada escena');
    await user.click(within(dialog).getByLabelText('Con una tirada al cerrar cada escena'));
    await user.selectOptions(within(dialog).getByLabelText('Dado'), '4');
    const atMost = within(dialog).getByLabelText('Ocurre con este número o menos');
    await user.clear(atMost);
    await user.type(atMost, '4');
    await user.click(within(dialog).getByRole('button', { name: 'Programar' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('La tirada tiene que poder fallar');
    expect(actions.onCreate).not.toHaveBeenCalled();
  });

  it('muestra cada escena con su contador, tirada y acciones', async () => {
    const { actions, user } = renderState(
      makeState({
        keyedScenes: [
          keyed(),
          monster,
          relic,
          keyed({
            id: 'gastada',
            event: 'Un jefe final',
            counter: null,
            status: 'spent',
            repeatable: false,
          }),
        ],
      }),
    );
    expect(screen.getByTitle('Contador de «Un ataque de zombis»: 1 de 2')).toHaveTextContent('1/2');
    expect(screen.getByText('3 o menos en 1d10')).toBeInTheDocument();
    expect(screen.getByText('A mano')).toBeInTheDocument();
    expect(screen.getByText('Ya ocurrió', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disparar: Un jefe final' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Disparar: Una reliquia extraña' }));
    expect(actions.onTrigger).toHaveBeenCalledWith(RELIC);
    await user.click(screen.getByRole('button', { name: 'Ya ocurrió: Un monstruo errante' }));
    expect(actions.onDone).toHaveBeenCalledWith(MONSTER);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(
      screen.getByRole('button', { name: 'Quitar la escena programada: Un ataque de zombis' }),
    );
    expect(actions.onRemove).toHaveBeenCalledWith(ZOMBIES);
  });
});

describe('Escenas programadas en el cierre de escena', () => {
  it('sube el contador y avisa de lo que pasará', async () => {
    const state = makeState({ keyedScenes: [keyed(), monster, relic] });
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
    expect(screen.getByRole('heading', { name: /Escenas programadas/ })).toHaveTextContent('3');
    expect(screen.getByRole('heading', { name: /Caos/ })).toHaveTextContent('4');
    // La reliquia (a mano) no se comprueba al cerrar.
    expect(screen.queryByText('Una reliquia extraña')).toBeNull();
    expect(screen.getByText('Al cerrar se tira 3 o menos en 1d10.')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Subir el contador de «Un ataque de zombis»' }),
    );
    expect(screen.getByText(/Contador: 1 → 2 de 2\./)).toHaveTextContent(
      'Llega: ocurrirá al empezar la escena siguiente.',
    );

    await user.click(screen.getByRole('radio', { name: 'Sí, tuvo el control' }));
    await user.click(screen.getByRole('button', { name: 'Cerrar escena' }));
    expect(onSubmit.mock.calls[0]?.[0].keyedCounters).toEqual([{ keyedId: ZOMBIES, delta: 1 }]);
  });

  it('el cuerpo omite los contadores sin cambios y las escenas que ya no esperan', () => {
    const state = makeState({
      keyedScenes: [keyed(), keyed({ id: 'x', status: 'triggered' })],
    });
    const body = buildEndSceneBody(state, {
      summary: '',
      choices: {},
      newThreads: '',
      newCharacters: '',
      pcInControl: true,
      keyed: { [ZOMBIES]: 0, x: 2 },
    });
    expect(body).not.toHaveProperty('keyedCounters');
    expect(checkableKeyed(state).map((k) => k.id)).toEqual([ZOMBIES]);
  });

  it('las que cuentan cada escena suman 1 solas', () => {
    expect(
      previewKeyed(keyed({ everyScene: true, counter: { value: 4, threshold: 5 } }), 0),
    ).toEqual({ before: 4, after: 5, threshold: 5, reached: true });
    expect(previewKeyed(keyed(), -3)).toMatchObject({ after: 0, reached: false });
  });
});
