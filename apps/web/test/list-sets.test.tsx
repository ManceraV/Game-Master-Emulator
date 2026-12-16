import { createList } from '@gme/engine';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AdventureState } from '../src/lib/types.ts';
import { elementNameLookup } from '../src/table/event-helpers.ts';
import { idsToUse, type NamedList } from '../src/table/list-sets.ts';
import { type ListSetRunner, ListSetsDialog } from '../src/table/list-sets-ui.tsx';
import { NextScenePanel } from '../src/table/scene-panels.tsx';
import { type ListActions, StatePanel } from '../src/table/side-panels.tsx';
import { LIST_IDS, makeState, THREAD_A } from './fixtures.ts';

const DUNGEON = {
  threads: '88888888-8888-4888-8888-888888888881',
  characters: '88888888-8888-4888-8888-888888888882',
} as const;

const dungeon = (kind: 'threads' | 'characters', entries: string[] = []): NamedList => ({
  ...createList(kind, entries),
  slots: createList(kind, entries).slots.map((s) => ({ ...s })),
  id: DUNGEON[kind],
  label: 'Mazmorra',
  main: false,
  inUse: false,
});

/** Hilos y Personajes tienen, además de la principal, una lista «Mazmorra». */
function severalLists(): AdventureState {
  const state = makeState();
  return {
    ...state,
    allLists: [...state.allLists, dungeon('threads', [THREAD_A]), dungeon('characters')],
  };
}

const listActions = () => ({
  onAdd: vi.fn<ListActions['onAdd']>(),
  onReinforce: vi.fn<ListActions['onReinforce']>(),
  onRemove: vi.fn<ListActions['onRemove']>(),
  onRoll: vi.fn<ListActions['onRoll']>(),
  onUseLists: vi.fn<NonNullable<ListActions['onUseLists']>>(),
  onManageLists: vi.fn<NonNullable<ListActions['onManageLists']>>(),
});

function renderPanel(state: AdventureState) {
  const actions = listActions();
  render(
    <StatePanel
      state={state}
      elementName={elementNameLookup(state)}
      actions={actions}
      onOverrideChaos={() => Promise.resolve()}
    />,
  );
  return { actions, user: userEvent.setup() };
}

function renderDialog(state: AdventureState) {
  const run = vi.fn<ListSetRunner>(() => Promise.resolve());
  render(
    <ListSetsDialog
      open
      onClose={vi.fn()}
      state={state}
      elementName={elementNameLookup(state)}
      run={run}
      pending={false}
    />,
  );
  return { run, user: userEvent.setup() };
}

describe('listas múltiples: panel de la Mesa', () => {
  it('con una lista por tipo no hay nada que elegir, solo la puerta para separarlas', async () => {
    const { actions, user } = renderPanel(makeState());
    expect(screen.queryByRole('group', { name: 'Lista en uso: Hilos' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Separar en varias listas…' }));
    expect(actions.onManageLists).toHaveBeenCalled();
  });

  it('al elegir una lista, las que se llaman igual cambian con ella', async () => {
    const { actions, user } = renderPanel(severalLists());
    const threads = screen.getByRole('group', { name: 'Lista en uso: Hilos' });
    expect(within(threads).getByRole('button', { name: 'Principal' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(threads).getByRole('button', { name: 'Mazmorra' }));
    expect(actions.onUseLists).toHaveBeenCalledWith([DUNGEON.threads, DUNGEON.characters]);
  });

  it('antes de quitar lo que está en dos listas, pregunta de dónde', async () => {
    const { actions, user } = renderPanel(severalLists());
    await user.click(
      screen.getByRole('button', { name: 'Ya no es relevante: Encontrar al traidor' }),
    );
    expect(actions.onRemove).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Quitar «Encontrar al traidor»' });
    await user.click(within(dialog).getByRole('button', { name: 'De todas las listas' }));
    expect(actions.onRemove).toHaveBeenCalledWith('threads', THREAD_A, true);
  });

  it('un nombre distinto no arrastra a las demás', () => {
    const state = severalLists();
    const renamed = state.allLists.map((l) =>
      l.id === DUNGEON.characters ? { ...l, label: 'Puerto' } : l,
    );
    const list = renamed.find((l) => l.id === DUNGEON.threads);
    if (!list) throw new Error('falta la lista');
    expect(idsToUse({ ...state, allLists: renamed }, list)).toEqual([DUNGEON.threads]);
  });
});

describe('listas múltiples: diálogo', () => {
  it('crea la lista nueva para los tipos marcados', async () => {
    const { run, user } = renderDialog(makeState());
    await user.type(screen.getByLabelText('Nombre de la lista nueva'), 'Mazmorra');
    expect(screen.queryByLabelText('Rasgos')).toBeNull();
    await user.click(screen.getByLabelText('Personajes'));
    await user.click(screen.getByRole('button', { name: 'Crear lista' }));
    expect(run).toHaveBeenCalledWith({ op: 'create', kinds: ['threads'], label: 'Mazmorra' });
  });

  it('mueve un hilo a otra lista y no ofrece copiarlo donde ya está', async () => {
    const { run, user } = renderDialog(severalLists());
    const main = within(screen.getByRole('region', { name: 'Hilos' })).getByRole('listitem', {
      name: 'Principal',
    });
    await user.click(
      within(main).getByRole('button', { name: 'Pasar a otra lista: Encontrar al traidor' }),
    );
    expect(within(main).queryByRole('button', { name: /Poner también/ })).toBeNull();
    await user.click(within(main).getByRole('button', { name: 'Mover a «Mazmorra»' }));
    expect(run).toHaveBeenCalledWith({
      op: 'move',
      elementId: THREAD_A,
      fromListId: LIST_IDS.threads,
      toListId: DUNGEON.threads,
    });
  });

  it('cambia el nombre de la principal, que no se puede quitar', async () => {
    const { run, user } = renderDialog(severalLists());
    const main = within(screen.getByRole('region', { name: 'Hilos' })).getByRole('listitem', {
      name: 'Principal',
    });
    await user.click(
      within(main).getByRole('button', { name: 'Acciones de la lista «Principal»' }),
    );
    expect(within(main).queryByRole('button', { name: 'Quitar la lista' })).toBeNull();
    await user.click(within(main).getByRole('button', { name: 'Cambiar nombre' }));
    await user.type(within(main).getByLabelText('Nombre'), 'Ciudad');
    await user.click(within(main).getByRole('button', { name: 'Guardar' }));
    expect(run).toHaveBeenCalledWith({ op: 'rename', listId: LIST_IDS.threads, label: 'Ciudad' });
  });

  it('quitar una lista avisa de lo que hay en ella', async () => {
    const { run, user } = renderDialog(severalLists());
    const card = within(screen.getByRole('region', { name: 'Hilos' })).getByRole('listitem', {
      name: 'Mazmorra',
    });
    await user.click(within(card).getByRole('button', { name: 'Acciones de la lista «Mazmorra»' }));
    await user.click(within(card).getByRole('button', { name: 'Quitar la lista' }));
    expect(within(card).getByRole('alert')).toHaveTextContent('1 elemento');
    expect(run).not.toHaveBeenCalled();
    await user.click(within(card).getByRole('button', { name: 'Quitar «Mazmorra»' }));
    expect(run).toHaveBeenCalledWith({ op: 'remove', listId: DUNGEON.threads });
  });
});

describe('listas múltiples: escena siguiente', () => {
  it('elige las listas de la escena; sin cambios no manda nada', async () => {
    const onStart = vi.fn(() => Promise.resolve());
    const user = userEvent.setup();
    render(<NextScenePanel state={severalLists()} onStart={onStart} pending={false} />);
    await user.type(screen.getByRole('textbox'), 'Bajo a la mazmorra');
    await user.selectOptions(screen.getByLabelText('Hilos'), 'Mazmorra');
    expect(screen.getByLabelText('Personajes')).toHaveDisplayValue('Mazmorra');
    await user.selectOptions(screen.getByLabelText('Personajes'), 'Principal');
    await user.click(screen.getByRole('button', { name: 'Probar la escena' }));
    expect(onStart).toHaveBeenCalledWith('Bajo a la mazmorra', [DUNGEON.threads]);
  });

  it('con una lista por tipo no aparece', () => {
    render(<NextScenePanel state={makeState()} onStart={vi.fn()} pending={false} />);
    expect(screen.queryByText('Listas de esta escena')).toBeNull();
  });
});
