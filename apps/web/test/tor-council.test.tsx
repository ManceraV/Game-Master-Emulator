import { computeTorSheet, initialTorState, torConditions } from '@gme/engine';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { ToastProvider } from '../src/components/toast.tsx';
import { defaultBuild } from '../src/tor/build.ts';
import { CouncilBanner, CouncilDialog } from '../src/table/tor/council-panel.tsx';
import type { TorRun } from '../src/table/tor/tor-tools.tsx';

const PIA = '11111111-1111-4111-8111-111111111111';

function hero(): TorHero {
  const build: TorHero['build'] = { ...defaultBuild('hobbits-of-the-shire'), name: 'Pía' };
  const sheet = computeTorSheet(build, 'solo');
  const state = initialTorState(sheet);
  return {
    id: PIA,
    campaignId: 'campaign',
    name: 'Pía',
    playerName: '',
    sortOrder: 0,
    build,
    sheet,
    state,
    advancement: {
      skills: {},
      proficiencies: {},
      virtues: [],
      rewards: [],
      featureSwaps: [],
      heir: null,
      highDestiny: false,
    },
    conditions: torConditions(sheet, state),
    problems: [],
  };
}

type Council = NonNullable<TorCompany['council']>;

function company(council: Partial<Council> | null): TorCompany {
  return {
    campaignId: 'campaign',
    mode: 'solo',
    name: 'La Compañía',
    patron: null,
    safeHaven: 'Bree',
    region: 'border',
    huntModifiers: [],
    phase: 'adventuring',
    journey: null,
    useFortuneTables: true,
    notes: '',
    combat: null,
    fellowshipPhase: null,
    council: council && {
      goal: 'Cruzar el puente',
      audience: 'El alcalde',
      resistance: 3,
      attitude: 'open',
      timeLimit: null,
      attempts: 0,
      successes: 0,
      introductionFailed: false,
      spokespersonId: null,
      ...council,
    },
    quest: null,
    questsDone: [],
    journeyRoles: null,
    strengthened: false,
    ponderedMaps: false,
    songs: [],
    ownFoes: [],
    fellowship: { current: 3, max: 3 },
    eye: { current: 0, starting: 0, threshold: 18 },
    experienceBudget: 15,
    heroes: [hero()],
  };
}

function fakeRun() {
  const calls = vi.fn();
  const run: TorRun = (name, args) => {
    calls(name, args);
    return Promise.resolve({
      events: [],
      state: {},
      company: { council: null },
    } as unknown as TorPlayResponse);
  };
  return { run, calls };
}

function wrap(node: ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>{node}</ToastProvider>
    </QueryClientProvider>,
  );
}

const dialogFor = (c: TorCompany, run: TorRun, onClose = () => undefined) =>
  wrap(
    <CouncilDialog
      open
      onClose={onClose}
      company={c}
      adventureId="adv"
      run={run}
      pending={false}
    />,
  );

describe('Consejo: panel', () => {
  it('empieza un consejo; si la mesa duda, la Tabla elige entre dos Resistencias', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(company(null), run);
    const dialog = screen.getByRole('dialog', { name: 'Empezar un consejo' });
    const start = within(dialog).getByRole('button', { name: 'Empezar el consejo' });
    expect(start).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Qué piden'), 'Cruzar el puente');
    await user.type(within(dialog).getByLabelText('A quién (opcional)'), 'El alcalde');
    await user.click(within(dialog).getByRole('radio', { name: /Petición audaz/ }));
    const [unsureResistance] = within(dialog).getAllByRole('checkbox', {
      name: /No estamos seguros/,
    });
    if (!unsureResistance) throw new Error('sin casilla');
    await user.click(unsureResistance);
    const other = within(dialog).getByRole('radiogroup', { name: /Resistencia.*Si no/ });
    await user.click(within(other).getByRole('radio', { name: /Petición descabellada/ }));
    await user.click(within(dialog).getByRole('radio', { name: /Amistosa/ }));
    await user.click(start);
    expect(calls).toHaveBeenCalledWith('torCouncilStart', {
      params: { adventureId: 'adv' },
      body: {
        goal: 'Cruzar el puente',
        audience: 'El alcalde',
        resistance: { likely: 6, other: 9 },
        attitude: 'friendly',
      },
    });
  });

  it('la Presentación la hace el portavoz con una habilidad sugerida', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(company({}), run);
    const dialog = screen.getByRole('dialog', { name: 'Consejo' });
    expect(within(dialog).getByText('El tiempo se fija con la Presentación')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Hacer la Presentación' }));
    expect(calls).toHaveBeenCalledWith('torRoll', {
      params: { adventureId: 'adv' },
      body: {
        heroId: PIA,
        kind: 'skill',
        skill: 'awe',
        council: true,
        modifierDice: 0,
        spendHope: false,
      },
    });
  });

  it('en la Interacción, la audiencia amistosa y un buen discurso suman dados', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    const onClose = vi.fn();
    dialogFor(
      company({
        timeLimit: 4,
        attempts: 1,
        successes: 2,
        attitude: 'friendly',
        spokespersonId: PIA,
      }),
      run,
      onClose,
    );
    const dialog = screen.getByRole('dialog', { name: 'Consejo' });
    expect(within(dialog).getByRole('meter', { name: 'Éxitos del consejo' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
    expect(within(dialog).getByText('1 de 4 tiradas')).toBeInTheDocument();
    expect(within(dialog).getByText('La audiencia amistosa pone 1 dado más.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: '+2 dados' }));
    await user.type(within(dialog).getByLabelText('Qué dice (opcional)'), 'La deuda');
    await user.click(within(dialog).getByRole('button', { name: 'Tirar' }));
    expect(calls).toHaveBeenCalledWith('torRoll', {
      params: { adventureId: 'adv' },
      body: {
        heroId: PIA,
        kind: 'skill',
        skill: 'enhearten',
        council: true,
        modifierDice: 2,
        spendHope: false,
        intent: 'La deuda',
      },
    });
    // El consejo terminó (la respuesta ya no lo trae): el panel se cierra y el final queda en el registro.
    expect(onClose).toHaveBeenCalled();
  });

  it('se acabó el tiempo: la mesa elige fracaso o éxito con pesar', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(company({ timeLimit: 3, attempts: 3, successes: 1 }), run);
    const dialog = screen.getByRole('dialog', { name: 'Consejo' });
    expect(within(dialog).queryByRole('button', { name: 'Tirar' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Retirarse' })).toBeNull();
    await user.click(within(dialog).getByRole('radio', { name: /Éxito con pesar/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Terminar así' }));
    expect(calls).toHaveBeenCalledWith('torCouncilEnd', {
      params: { adventureId: 'adv' },
      body: { choice: 'woe' },
    });
  });

  it('retirarse pide confirmación', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(company({ timeLimit: 3, attempts: 1 }), run);
    const dialog = screen.getByRole('dialog', { name: 'Consejo' });
    await user.click(within(dialog).getByRole('button', { name: 'Retirarse' }));
    expect(calls).not.toHaveBeenCalled();
    expect(within(dialog).getByText('¿Se retiran? El consejo termina en fracaso.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Retirarse' }));
    expect(calls).toHaveBeenCalledWith('torCouncilEnd', {
      params: { adventureId: 'adv' },
      body: {},
    });
  });

  it('el aviso de la Mesa dice cómo va', () => {
    const { rerender } = render(<CouncilBanner company={company(null)} onOpen={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Seguir el consejo' })).toBeNull();
    rerender(
      <CouncilBanner
        company={company({ timeLimit: 3, attempts: 1, successes: 2 })}
        onOpen={() => undefined}
      />,
    );
    expect(screen.getByText('Consejo: Cruzar el puente (2 de 3 éxitos)')).toBeInTheDocument();
    rerender(
      <CouncilBanner
        company={company({ timeLimit: 3, attempts: 3, successes: 1 })}
        onOpen={() => undefined}
      />,
    );
    expect(screen.getByText(/se acabó el tiempo, elijan cómo termina/)).toBeInTheDocument();
  });
});
