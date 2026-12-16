import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AdventureState } from '../src/lib/types.ts';
import { elementNameLookup } from '../src/table/event-helpers.ts';
import type { PerilActions } from '../src/table/peril-panel.tsx';
import { type ListActions, StatePanel } from '../src/table/side-panels.tsx';
import { makeState } from './fixtures.ts';

const listActions = (): ListActions => ({
  onAdd: vi.fn(),
  onReinforce: vi.fn(),
  onRemove: vi.fn(),
  onRoll: vi.fn(),
});

function renderState(state: AdventureState) {
  const actions = {
    onSpend: vi.fn<PerilActions['onSpend']>(() => Promise.resolve()),
    onSession: vi.fn<PerilActions['onSession']>(),
  };
  render(
    <StatePanel
      state={state}
      elementName={elementNameLookup(state)}
      actions={listActions()}
      perilActions={actions}
      onOverrideChaos={() => Promise.resolve()}
    />,
  );
  return { actions, user: userEvent.setup() };
}

const withPeril = (remaining: number, replenishEachSession = false) =>
  makeState({ perilPoints: { quantity: 2, remaining, replenishEachSession } });

describe('Puntos de Peligro', () => {
  it('apagados en los ajustes no se muestran', () => {
    renderState(makeState());
    expect(screen.queryByRole('region', { name: 'Puntos de Peligro' })).toBeNull();
  });

  it('muestra los que quedan y gasta uno con una nota', async () => {
    const { actions, user } = renderState(withPeril(2));
    expect(screen.getByRole('meter', { name: 'Te quedan 2 de 2 Puntos de Peligro' })).toBeVisible();
    expect(screen.getByText(/Los que gastes no vuelven\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gastar uno' }));
    const dialog = screen.getByRole('dialog', { name: 'Gastar un Punto de Peligro' });
    await user.type(within(dialog).getByLabelText('Qué cambia'), 'El puente cede');
    await user.click(within(dialog).getByRole('button', { name: 'Gastar (quedará 1)' }));
    expect(actions.onSpend).toHaveBeenCalledWith('El puente cede');
  });

  it('sin puntos no deja gastar', () => {
    renderState(withPeril(0, true));
    expect(screen.getByRole('button', { name: 'Gastar uno' })).toBeDisabled();
    expect(screen.getByText(/Ya no te quedan/)).toHaveTextContent(
      'Se reponen al empezar cada sesión.',
    );
  });

  it('con la aventura terminada solo deja cerrar la sesión', () => {
    renderState(
      makeState({
        phase: 'completed',
        perilPoints: { quantity: 2, remaining: 1, replenishEachSession: true },
        session: { number: 3, active: true, startedAt: '2026-08-03T18:00:00.000Z', endedAt: null },
      }),
    );
    expect(screen.queryByRole('button', { name: 'Gastar uno' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Terminar sesión' })).toBeEnabled();
  });

  it('empieza y termina la sesión de juego', async () => {
    const { actions, user } = renderState(withPeril(1, true));
    expect(screen.getByText('Sin sesión abierta')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Empezar sesión' }));
    expect(actions.onSession).toHaveBeenCalledWith('start');
  });

  it('con la sesión abierta ofrece terminarla', async () => {
    const { actions, user } = renderState(
      makeState({
        perilPoints: { quantity: 2, remaining: 1, replenishEachSession: true },
        session: {
          number: 3,
          active: true,
          startedAt: '2026-12-16T00:00:00.000Z',
          endedAt: null,
        },
      }),
    );
    expect(screen.getByText('Sesión 3 en curso')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Terminar sesión' }));
    expect(actions.onSession).toHaveBeenCalledWith('end');
  });
});
