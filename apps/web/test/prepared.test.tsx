import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { buildCreateCampaign, initialDraft } from '../src/onboarding/wizard.tsx';
import type { AdventureState, PreparedAdventure } from '../src/lib/types.ts';
import { elementNameLookup } from '../src/table/event-helpers.ts';
import { PreparedDialog } from '../src/table/prepared-panel.tsx';
import { buildEndSceneBody, SceneClosePanel } from '../src/table/scene-close.tsx';
import { FirstScenePanel, NextScenePanel } from '../src/table/scene-panels.tsx';
import { StatePanel } from '../src/table/side-panels.tsx';
import { StoryContext } from '../src/table/story-context.tsx';
import { makeState } from './fixtures.ts';

const base = makeState();
const withPrepared = (preparedAdventure: PreparedAdventure): AdventureState =>
  makeState({ ruleSettings: { ...base.ruleSettings, preparedAdventure } });

function renderPanel(state: AdventureState) {
  const onEdit = vi.fn();
  const onAdd = vi.fn();
  render(
    <StatePanel
      state={state}
      elementName={elementNameLookup(state)}
      actions={{ onAdd, onReinforce: vi.fn(), onRemove: vi.fn(), onRoll: vi.fn() }}
      onEditPrepared={onEdit}
      onOverrideChaos={() => Promise.resolve()}
    />,
  );
  return { onEdit, onAdd, user: userEvent.setup() };
}

describe('aventura preparada en la Mesa', () => {
  it('en una aventura improvisada no aparece', () => {
    renderPanel(base);
    expect(screen.queryByRole('region', { name: 'Aventura preparada' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Rasgos' })).toBeNull();
  });

  it('muestra los Rasgos aunque la lista esté vacía y el Disminuidor con su calculadora', async () => {
    const { onEdit, onAdd, user } = renderPanel(withPrepared({ enabled: true, diminisher: '1/3' }));
    const panel = screen.getByRole('region', { name: 'Aventura preparada' });
    expect(within(panel).getByText('1/3')).toBeInTheDocument();
    expect(within(panel).getByRole('status')).toHaveTextContent('—');
    await user.type(within(panel).getByLabelText('En el libro'), '70');
    expect(within(panel).getByRole('status')).toHaveTextContent('23');
    await user.click(within(panel).getByRole('button', { name: 'Cambiar' }));
    expect(onEdit).toHaveBeenCalled();

    const features = screen.getByRole('region', { name: 'Rasgos' });
    expect(features).toHaveTextContent('Monstruo errante');
    await user.click(within(features).getByRole('button', { name: /Rasgos/ }));
    expect(onAdd).toHaveBeenCalledWith('features');
  });

  it('sin Disminuidor lo explica, y con uno que no es una cifra no calcula', () => {
    renderPanel(withPrepared({ enabled: true, diminisher: null }));
    expect(screen.getByText(/tal como están en el libro/)).toBeInTheDocument();
    expect(screen.queryByLabelText('En el libro')).toBeNull();
  });

  it('el diálogo la activa con la fracción elegida o una propia', async () => {
    const onSave = vi.fn();
    const user = userEvent.setup();
    render(
      <PreparedDialog
        value={{ enabled: false, diminisher: null }}
        onClose={vi.fn()}
        onSave={onSave}
        pending={false}
      />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Aventura preparada' }));
    await user.selectOptions(screen.getByLabelText('Disminuidor'), '1/4');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(onSave).toHaveBeenLastCalledWith({ enabled: true, diminisher: '1/4' });

    await user.selectOptions(screen.getByLabelText('Disminuidor'), 'Otro…');
    await user.type(screen.getByLabelText('Otro valor'), '3/2');
    expect(screen.getByRole('alert')).toHaveTextContent('menor que 1');
    await user.clear(screen.getByLabelText('Otro valor'));
    await user.type(screen.getByLabelText('Otro valor'), '2/3');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(onSave).toHaveBeenLastCalledWith({ enabled: true, diminisher: '2/3' });
  });
});

describe('lo que el GM tiene en cuenta', () => {
  it('cuenta los Rasgos solo en una aventura preparada', () => {
    const { rerender } = render(
      <StoryContext state={base} elementName={elementNameLookup(base)} />,
    );
    expect(screen.queryByText(/Rasgos: 0/)).toBeNull();
    const state = withPrepared({ enabled: true, diminisher: null });
    rerender(<StoryContext state={state} elementName={elementNameLookup(state)} />);
    expect(screen.getByText(/Rasgos: 0/)).toBeInTheDocument();
  });
});

describe('escenas de una aventura preparada', () => {
  it('la primera parte de lo que dice el libro y las demás no se alteran', () => {
    render(<FirstScenePanel prepared pending={false} tables={undefined} onStart={vi.fn()} />);
    expect(screen.getByRole('radio', { name: /^Tengo una idea/ })).toBeChecked();
    render(<NextScenePanel prepared pending={false} onStart={() => Promise.resolve()} />);
    expect(screen.getByText(/La escena pasará como esperas/)).toBeInTheDocument();
  });

  it('el cierre permite anotar Rasgos nuevos', async () => {
    const state = withPrepared({ enabled: true, diminisher: null });
    const onSubmit = vi.fn<(body: ReturnType<typeof buildEndSceneBody>) => void>();
    const user = userEvent.setup();
    render(
      <SceneClosePanel
        state={state}
        events={[]}
        elementName={elementNameLookup(state)}
        onSubmit={onSubmit}
        pending={false}
      />,
    );
    await user.type(
      screen.getByLabelText('Nuevo rasgo de la aventura'),
      'Monstruo errante{enter}El veneno avanza',
    );
    await user.click(screen.getByRole('radio', { name: 'Sí, tuvo el control' }));
    await user.click(screen.getByRole('button', { name: 'Cerrar escena' }));
    expect(onSubmit.mock.calls[0]?.[0].listUpdates).toEqual([
      { op: 'create', list: 'features', name: 'Monstruo errante' },
      { op: 'create', list: 'features', name: 'El veneno avanza' },
    ]);
  });
});

describe('el asistente con una aventura preparada', () => {
  const defaults = { title: 'T', system: 'S' };
  it('envía los Rasgos y el Disminuidor solo si sale de un libro', () => {
    const draft = { ...initialDraft(), seedFeatures: 'Monstruo errante\n' };
    expect(buildCreateCampaign(draft, defaults).firstAdventure).toEqual({
      threads: [],
      characters: [],
    });
    expect(
      buildCreateCampaign({ ...draft, prepared: { enabled: true, diminisher: '1/3' } }, defaults)
        .firstAdventure,
    ).toEqual({
      threads: [],
      characters: [],
      features: ['Monstruo errante'],
      preparedAdventure: { enabled: true, diminisher: '1/3' },
    });
  });
});
