import { torName } from '@gme/content';
import { computeTorSheet, initialTorState, torConditions } from '@gme/engine';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type {
  OracleEvent,
  SystemRollEventT,
  TorCompany,
  TorHero,
  TorPlayResponse,
} from '../src/lib/types.ts';
import { ToastProvider } from '../src/components/toast.tsx';
import { defaultBuild } from '../src/tor/build.ts';
import { EventCard } from '../src/table/event-card.tsx';
import { FellowshipDialog } from '../src/table/tor/fellowship-panel.tsx';
import { suggestedMilestone } from '../src/table/tor/tor-card.tsx';
import type { TorRun } from '../src/table/tor/tor-tools.tsx';
import { fateEvent } from './fixtures.ts';

const PIA = '11111111-1111-4111-8111-111111111111';

function hero(points: { skillPoints?: number; adventurePoints?: number } = {}): TorHero {
  const build: TorHero['build'] = {
    ...defaultBuild('hobbits-of-the-shire'),
    name: 'Pía',
    calling: 'treasure-hunter',
  };
  const sheet = computeTorSheet(build, 'solo');
  const state = { ...initialTorState(sheet), ...points };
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

function company(
  phase: TorCompany['fellowshipPhase'],
  heroes: TorHero[] = [hero({ skillPoints: 30, adventurePoints: 30 })],
): TorCompany {
  return {
    campaignId: 'campaign',
    mode: 'solo',
    name: 'La Compañía',
    patron: null,
    safeHaven: 'Bree',
    region: 'border',
    huntModifiers: [],
    phase: phase ? 'fellowship' : 'adventuring',
    journey: null,
    useFortuneTables: true,
    notes: '',
    combat: null,
    fellowshipPhase: phase,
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
    heroes,
  };
}

const PHASE = { yule: false, days: 7, shadowDone: false, raised: {}, undertakings: [] };

function fakeRun() {
  const calls = vi.fn();
  const run: TorRun = (name, args) => {
    calls(name, args);
    return Promise.resolve({ events: [], state: {}, company: {} } as unknown as TorPlayResponse);
  };
  return { run, calls };
}

function wrap(node: ReactNode) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>{node}</ToastProvider>
    </QueryClientProvider>,
  );
}

/** Evento `systemRoll` sobre la base de un evento cualquiera del registro. */
function systemRoll(value: object, input: object = { action: 'revelation' }): SystemRollEventT {
  return {
    ...fateEvent(),
    kind: 'systemRoll',
    input,
    value,
    trace: [],
    rolls: [],
  } as unknown as SystemRollEventT;
}

describe('Fase de Comunidad: hitos sugeridos', () => {
  it('cada tarjeta sugiere el hito que le corresponde', () => {
    expect(
      suggestedMilestone(systemRoll({ action: 'revelation', face: 3, entry: 3, eyeAfter: 2 })),
    ).toBe('face-revelation-episode');
    expect(suggestedMilestone(systemRoll({ action: 'journeyEvent', skill: null }))).toBe(
      'noteworthy-encounter',
    );
    expect(suggestedMilestone(systemRoll({ action: 'journeyEvent', skill: 'scan' }))).toBeNull();
    expect(suggestedMilestone(systemRoll({ action: 'roll', march: { finished: true } }))).toBe(
      'complete-meaningful-journey',
    );
    expect(suggestedMilestone(systemRoll({ action: 'roll', march: null }))).toBeNull();
    expect(suggestedMilestone(systemRoll({ action: 'combatEnd' }))).toBe(
      'survive-dangerous-combat',
    );
    expect(suggestedMilestone(systemRoll({ action: 'councilEnd' }))).toBe('participate-in-council');
  });

  it('la tarjeta ofrece el hito y, una vez dado, lo dice', async () => {
    const user = userEvent.setup();
    const event = systemRoll({ action: 'revelation', face: 3, entry: 3, eyeAfter: 2 });
    const award = vi.fn();
    const handle = { awarded: new Set<string>(), scenes: new Set<string>(), pending: false, award };
    const { unmount } = render(
      <EventCard
        event={event as OracleEvent}
        elementName={() => undefined}
        torMilestones={handle}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Dar el hito' }));
    expect(award).toHaveBeenCalledWith(event, 'face-revelation-episode');
    unmount();
    render(
      <EventCard
        event={event as OracleEvent}
        elementName={() => undefined}
        torMilestones={{ ...handle, awarded: new Set([event.id]) }}
      />,
    );
    expect(screen.getByText('Hito concedido.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dar el hito' })).toBeNull();
  });
});

describe('Fase de Comunidad: panel', () => {
  it('sin Fase en curso, deja empezar una de Yule', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    wrap(
      <FellowshipDialog
        open
        onClose={() => undefined}
        company={company(null)}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Empezar una Fase de Comunidad' });
    await user.click(within(dialog).getByRole('radio', { name: /Yule/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Empezar la Fase de Comunidad' }));
    expect(calls).toHaveBeenCalledWith('torFellowshipStart', {
      params: { adventureId: 'adv' },
      body: { yule: true, days: 90, haven: 'Bree' },
    });
  });

  it('durante la Fase: Sombra, una mejora, una empresa y volver a la aventura', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    wrap(
      <FellowshipDialog
        open
        onClose={() => undefined}
        company={company(PHASE)}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Fase de Comunidad' });

    await user.click(within(dialog).getByRole('radio', { name: /Le hicieron daño/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Quitar Sombra' }));
    expect(calls).toHaveBeenCalledWith('torFellowshipShadow', {
      params: { adventureId: 'adv' },
      body: { amount: 2 },
    });

    await user.click(within(dialog).getByText(/Habilidades \(0 elegidas\)/));
    await user.click(
      within(dialog).getByRole('checkbox', { name: torName('skills', 'riddle', 'es') }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Mejorar' }));
    expect(calls).toHaveBeenCalledWith('torAdvance', {
      params: { adventureId: 'adv' },
      body: { heroId: PIA, skills: ['riddle'], proficiencies: [] },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Elegir la empresa' }));
    expect(calls).toHaveBeenCalledWith('torUndertaking', {
      params: { adventureId: 'adv' },
      body: { undertaking: 'gather-rumours', free: false },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Volver a la aventura' }));
    expect(within(dialog).getByText('¿Terminar la Fase de Comunidad?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Volver a la aventura' }));
    expect(calls).toHaveBeenCalledWith('torFellowshipEnd', {
      params: { adventureId: 'adv' },
      body: {},
    });
  });

  it('sin puntos suficientes no deja mejorar', async () => {
    const user = userEvent.setup();
    const { run } = fakeRun();
    wrap(
      <FellowshipDialog
        open
        onClose={() => undefined}
        company={company(PHASE, [hero()])}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Fase de Comunidad' });
    await user.click(within(dialog).getByText(/Habilidades \(0 elegidas\)/));
    await user.click(
      within(dialog).getByRole('checkbox', { name: torName('skills', 'riddle', 'es') }),
    );
    expect(within(dialog).getByText('No le alcanzan los puntos.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Mejorar' })).toBeDisabled();
  });

  it('una empresa ya elegida no se repite en la misma Fase', () => {
    const { run } = fakeRun();
    wrap(
      <FellowshipDialog
        open
        onClose={() => undefined}
        company={company({
          ...PHASE,
          undertakings: [{ undertaking: 'ponder-maps', heroId: null, free: false }],
        })}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Fase de Comunidad' });
    expect(within(dialog).getByText(/Ya elegidas:/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Elegir la empresa' })).toBeDisabled();
  });
});
