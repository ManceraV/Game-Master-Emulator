import { computeTorSheet, initialTorState, torConditions } from '@gme/engine';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { SystemRollEventT, TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { ToastProvider } from '../src/components/toast.tsx';
import { defaultBuild } from '../src/tor/build.ts';
import { EventCard } from '../src/table/event-card.tsx';
import { QuestBanner, QuestDialog } from '../src/table/tor/quest-panel.tsx';
import { suggestedMilestone } from '../src/table/tor/tor-card.tsx';
import type { TorRun } from '../src/table/tor/tor-tools.tsx';
import { fateEvent } from './fixtures.ts';

function hero(): TorHero {
  const build: TorHero['build'] = { ...defaultBuild('hobbits-of-the-shire'), name: 'Pía' };
  const sheet = computeTorSheet(build, 'solo');
  const state = initialTorState(sheet);
  return {
    id: '11111111-1111-4111-8111-111111111111',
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

function company(patch: Partial<TorCompany> = {}): TorCompany {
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
    council: null,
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
    ...patch,
  };
}

function fakeRun() {
  const calls = vi.fn();
  const run: TorRun = (name, args) => {
    calls(name, args);
    return Promise.resolve({ events: [], state: {}, company: {} } as unknown as TorPlayResponse);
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

const dialogFor = (c: TorCompany, run: TorRun) =>
  wrap(
    <QuestDialog
      open
      onClose={() => undefined}
      company={c}
      adventureId="adv"
      run={run}
      pending={false}
    />,
  );

describe('Misión: pedirla', () => {
  it('sin Mecenas: elige uno y una de sus misiones; el que la da pasa a serlo', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(company(), run);
    const dialog = screen.getByRole('dialog', { name: 'Pedir una misión' });
    expect(within(dialog).getByText(/aún no tiene Mecenas/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: /^Bilbo Bolsón/ }));
    const accept = within(dialog).getByRole('button', { name: 'Aceptar la elegida' });
    expect(accept).toBeDisabled();
    await user.click(within(dialog).getByRole('radio', { name: /^2\. Recorrer una comarca/ }));
    await user.click(accept);
    expect(calls).toHaveBeenCalledWith('torQuestStart', {
      params: { adventureId: 'adv' },
      body: { patron: 'bilbo', how: 'pick', number: 2 },
    });
  });

  it('con Mecenas: tirar el dado o la siguiente que no cumplieron', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(
      company({
        patron: 'gandalf',
        questsDone: [
          { patron: 'gandalf', number: 1 },
          { patron: 'gandalf', number: 2 },
        ],
      }),
      run,
    );
    const dialog = screen.getByRole('dialog', { name: 'Pedir una misión' });
    expect(within(dialog).getByRole('radio', { name: /^Gandalf el Gris/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(
      within(dialog).getByRole('radio', { name: /^1\. Llevar buenas noticias/ }),
    ).toHaveTextContent('cumplida');
    await user.click(within(dialog).getByRole('button', { name: 'La siguiente (la 3)' }));
    expect(calls).toHaveBeenLastCalledWith('torQuestStart', {
      params: { adventureId: 'adv' },
      body: { patron: 'gandalf', how: 'next' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Tirar el dado' }));
    expect(calls).toHaveBeenLastCalledWith('torQuestStart', {
      params: { adventureId: 'adv' },
      body: { patron: 'gandalf', how: 'roll' },
    });
  });
});

describe('Misión: en curso', () => {
  const active = company({ patron: 'gandalf', quest: { patron: 'gandalf', number: 2, notes: '' } });

  it('el aviso de la Mesa dice qué encargo tienen', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    wrap(<QuestBanner company={active} onOpen={onOpen} />);
    expect(screen.getByText('Misión de Gandalf el Gris:')).toBeInTheDocument();
    expect(
      screen.getByText('Avisar a un aliado de confianza de los movimientos del Enemigo.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver la misión' }));
    expect(onOpen).toHaveBeenCalled();
  });

  it('las preguntas se inspiran con la Tabla del Saber; cumplida o abandonada (con confirmación)', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    dialogFor(active, run);
    const dialog = screen.getByRole('dialog', { name: 'Misión' });
    expect(within(dialog).getByText('Gandalf el Gris · misión 2 de 6')).toBeInTheDocument();
    const question = within(dialog).getByText('¿Quién es ese aliado?').closest('li');
    if (!question) throw new Error('sin pregunta');
    await user.click(within(question).getByRole('button', { name: 'Tabla del Saber' }));
    expect(calls).toHaveBeenLastCalledWith('torLore', {
      params: { adventureId: 'adv' },
      body: { context: '¿Quién es ese aliado?' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Abandonarla' }));
    expect(within(dialog).getByText(/¿Abandonan la misión\?/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(dialog).getByRole('button', { name: 'Misión cumplida' }));
    expect(calls).toHaveBeenLastCalledWith('torQuestEnd', {
      params: { adventureId: 'adv' },
      body: { outcome: 'completed' },
    });
  });

  it('las tarjetas sugieren los hitos de aceptar y cumplir la misión', () => {
    const card = (value: object) => ({ value }) as unknown as SystemRollEventT;
    expect(
      suggestedMilestone(
        card({
          action: 'questStart',
          patron: 'gandalf',
          number: 2,
          how: 'roll',
          die: 2,
          adopted: false,
        }),
      ),
    ).toBe('accept-patron-mission');
    expect(
      suggestedMilestone(
        card({ action: 'questEnd', patron: 'gandalf', number: 2, outcome: 'completed' }),
      ),
    ).toBe('complete-patron-mission');
    expect(
      suggestedMilestone(
        card({ action: 'questEnd', patron: 'gandalf', number: 2, outcome: 'abandoned' }),
      ),
    ).toBeNull();
  });
});

describe('Misión: desde la visita al Mecenas', () => {
  it('la tarjeta de «Visitar a un Mecenas» ofrece pedirle una misión', async () => {
    const user = userEvent.setup();
    const onTorQuest = vi.fn();
    const event = {
      ...fateEvent(),
      kind: 'systemRoll',
      input: { action: 'undertaking', undertaking: 'meet-patron', patron: 'gandalf' },
      value: {
        action: 'undertaking',
        undertaking: 'meet-patron',
        free: false,
        heroId: null,
        heroName: null,
        patron: 'gandalf',
        heir: null,
        highDestiny: false,
        feature: null,
        song: null,
        shadowScars: null,
        adventurePoints: null,
        treasure: null,
      },
      trace: [],
      rolls: [],
    } as unknown as SystemRollEventT;
    render(<EventCard event={event} elementName={() => undefined} onTorQuest={onTorQuest} />);
    await user.click(screen.getByRole('button', { name: 'Pedir una misión' }));
    expect(onTorQuest).toHaveBeenCalled();
  });
});
