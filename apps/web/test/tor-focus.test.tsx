import { computeTorSheet, initialTorState, torConditions, type TorJourneyRoles } from '@gme/engine';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OracleEvent, TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { ToastProvider } from '../src/components/toast.tsx';
import { keys } from '../src/lib/queries.ts';
import { defaultBuild } from '../src/tor/build.ts';
import { EventCard } from '../src/table/event-card.tsx';
import { JourneyRolesSection } from '../src/table/tor/roles-panel.tsx';
import { ShadowDialog } from '../src/table/tor/shadow-panel.tsx';
import { TorDialogs, type TorRun } from '../src/table/tor/tor-tools.tsx';
import { fateEvent, json, mockFetch, requestOf } from './fixtures.ts';

const PIA = '11111111-1111-4111-8111-111111111111';
const BRUNO = '22222222-2222-4222-8222-222222222222';
const ROSA = '33333333-3333-4333-8333-333333333333';

function hero(id: string, name: string, state: Partial<TorHero['state']> = {}): TorHero {
  const build: TorHero['build'] = { ...defaultBuild('hobbits-of-the-shire'), name };
  const sheet = computeTorSheet(build, 'company');
  const full = { ...initialTorState(sheet), ...state };
  return {
    id,
    campaignId: 'campaign',
    name,
    playerName: '',
    sortOrder: 0,
    build,
    sheet,
    state: full,
    advancement: {
      skills: {},
      proficiencies: {},
      virtues: [],
      rewards: [],
      featureSwaps: [],
      heir: null,
      highDestiny: false,
    },
    conditions: torConditions(sheet, full),
    problems: [],
  };
}

/** Una Compañía de tres: Bruno tiene a Pía como Foco; Rosa se quedó sin Esperanza. */
function trio(): TorHero[] {
  return [
    hero(PIA, 'Pía'),
    hero(BRUNO, 'Bruno', { fellowshipFocus: PIA }),
    hero(ROSA, 'Rosa', { hope: 0 }),
  ];
}

function company(patch: Partial<TorCompany> = {}): TorCompany {
  return {
    campaignId: 'campaign',
    mode: 'company',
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
    heroes: trio(),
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

function wrap(node: ReactNode, client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>{node}</ToastProvider>
    </QueryClientProvider>,
  );
}

function systemRoll(input: object, value: object): OracleEvent {
  return {
    ...fateEvent(),
    kind: 'systemRoll',
    input,
    value,
    trace: [],
    rolls: [],
  } as unknown as OracleEvent;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Papeles de viaje', () => {
  it('si el reparto no vale lo dice; la propuesta lo arregla y se guarda', async () => {
    const user = userEvent.setup();
    const broken = { guide: [PIA], hunter: [BRUNO], lookout: [ROSA], scout: [] };
    const c = company({ journeyRoles: broken });
    const fetch = mockFetch(() => json(200, { ...c, journeyRoles: broken }));
    wrap(<JourneyRolesSection company={c} />);
    expect(screen.getByRole('status')).toHaveTextContent('Cada papel necesita al menos un héroe.');
    const save = screen.getByRole('button', { name: 'Guardar los papeles' });
    expect(save).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Proponer según sus habilidades' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(save).toBeEnabled();
    const guides = within(screen.getByRole('radiogroup', { name: 'Guía' })).getAllByRole('radio');
    expect(guides.filter((r) => r.getAttribute('aria-checked') === 'true')).toHaveLength(1);

    await user.click(save);
    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    const request = requestOf(fetch);
    expect(request.method).toBe('PATCH');
    const { journeyRoles } = request.body as { journeyRoles: TorJourneyRoles };
    expect(journeyRoles.guide).toHaveLength(1);
    for (const role of ['hunter', 'lookout', 'scout'] as const) {
      expect(journeyRoles[role].length).toBeGreaterThan(0);
    }
    const holders = new Set(Object.values(journeyRoles).flat());
    expect(holders).toEqual(new Set([PIA, BRUNO, ROSA]));
  });

  it('el Guía es uno solo: elegir otro le quita el papel al anterior', async () => {
    const user = userEvent.setup();
    const roles = { guide: [PIA], hunter: [BRUNO], lookout: [ROSA], scout: [PIA] };
    wrap(<JourneyRolesSection company={company({ journeyRoles: roles })} />);
    await user.click(screen.getByRole('button', { name: 'Cambiar los papeles' }));
    const group = screen.getByRole('radiogroup', { name: 'Guía' });
    await user.click(within(group).getByRole('radio', { name: /^Bruno/ }));
    expect(within(group).getByRole('radio', { name: /^Bruno/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(within(group).getByRole('radio', { name: /^Pía/ })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('con papeles válidos muestra el resumen', () => {
    const roles = { guide: [PIA], hunter: [BRUNO], lookout: [ROSA], scout: [PIA, ROSA] };
    wrap(<JourneyRolesSection company={company({ journeyRoles: roles })} />);
    expect(screen.getByText('Guía').closest('li')).toHaveTextContent('Guía: Pía');
    expect(screen.getByText('Explorador').closest('li')).toHaveTextContent('Explorador: Pía, Rosa');
    expect(screen.getByRole('button', { name: 'Cambiar los papeles' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar los papeles' })).toBeNull();
  });
});

describe('Apoyo en la tirada', () => {
  it('quien tiene a quien tira como Foco da dos dados; sin Esperanza no se puede', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    wrap(
      <TorDialogs
        open="skill"
        onClose={() => undefined}
        company={company()}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog');
    const select = within(dialog).getByLabelText('Apoyo de otro héroe');
    expect(within(select).getByRole('option', { name: 'Rosa (sin Esperanza)' })).toBeDisabled();
    await user.selectOptions(select, BRUNO);
    expect(
      within(dialog).getByText('Pía es el Foco de Bruno: por 1 de Esperanza, dos dados más.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Tirar' }));
    const [name, args] = calls.mock.lastCall as [string, { body: { supportBy?: string } }];
    expect(name).toBe('torRoll');
    expect(args.body.supportBy).toBe(BRUNO);
  });

  it('sin apoyo no manda nada', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    wrap(
      <TorDialogs
        open="skill"
        onClose={() => undefined}
        company={company()}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tirar' }));
    const [, args] = calls.mock.lastCall as [string, { body: object }];
    expect(args.body).not.toHaveProperty('supportBy');
  });
});

describe('Daño serio al Foco', () => {
  const shadowOf = (c: TorCompany, heroId: string, run: TorRun) =>
    wrap(
      <ShadowDialog
        open
        onClose={() => undefined}
        heroId={heroId}
        onHero={() => undefined}
        events={[]}
        company={c}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );

  it('el panel de Sombra del Foco ofrece el botón y lo manda', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    shadowOf(company(), PIA, run);
    const dialog = screen.getByRole('dialog', { name: 'Sombra' });
    expect(within(dialog).getByText(/Tienen a Pía como Foco: Bruno\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Pía sufrió un daño serio' }));
    expect(calls).toHaveBeenCalledWith('torFocusHarm', {
      params: { adventureId: 'adv' },
      body: { heroId: PIA },
    });
  });

  it('si nadie lo tiene como Foco, no hay botón', () => {
    const { run } = fakeRun();
    shadowOf(company(), BRUNO, run);
    expect(screen.queryByRole('button', { name: /sufrió un daño serio/ })).toBeNull();
  });
});

describe('Tarjetas', () => {
  it('la Sombra por el Foco dice quién la gana', () => {
    const event = systemRoll(
      { action: 'focusShadow', heroId: PIA, reason: 'harm', automatic: false },
      {
        action: 'focusShadow',
        heroId: PIA,
        heroName: 'Pía',
        reason: 'harm',
        heroes: [{ heroId: BRUNO, heroName: 'Bruno', shadow: { from: 0, to: 1 } }],
        eye: { from: 2, to: 3, threshold: 18 },
      },
    );
    render(<EventCard event={event} elementName={() => undefined} />);
    const card = screen.getByRole('article');
    expect(within(card).getAllByText('Sombra por el Foco').length).toBeGreaterThan(0);
    expect(within(card).getByText('Bruno: Sombra 0 → 1')).toBeInTheDocument();
  });

  it('la tirada con apoyo lo apunta', () => {
    const event = systemRoll(
      { action: 'roll', heroId: PIA, kind: 'skill', skill: 'stealth', supportBy: BRUNO },
      {
        action: 'roll',
        heroId: PIA,
        heroName: 'Pía',
        kind: 'skill',
        feat: { mode: 'normal', rolled: [8], kept: 8 },
        dice: 4,
        successDice: [6, 4, 5, 3],
        counted: [6, 4, 5, 3],
        icons: 0,
        total: 26,
        tn: 14,
        success: true,
        automatic: null,
        degree: 'success',
        hopeSpent: 0,
        virtues: [],
        virtueShadow: 0,
        support: { heroId: BRUNO, heroName: 'Bruno', dice: 2, focus: true },
      },
    );
    wrap(<EventCard event={event} elementName={() => undefined} />);
    expect(screen.getByText(/Apoyo de Bruno a su Foco: \+2d\./)).toBeInTheDocument();
  });

  it('el suceso en grupo dice a qué papel le toca y aplica la Fatiga a todos', async () => {
    const user = userEvent.setup();
    const roles = { guide: [PIA], hunter: [BRUNO], lookout: [ROSA], scout: [PIA] };
    const c = company({ journeyRoles: roles });
    const client = new QueryClient();
    client.setQueryData(keys.torCompany('campaign'), c);
    const fetch = mockFetch(() => json(200, c));
    const event = systemRoll(
      { action: 'journeyEvent' },
      {
        action: 'journeyEvent',
        region: 'wild',
        terrain: null,
        face: 4,
        event: 'mishap',
        row: 4,
        skill: 'hunting',
        noteworthyEncounter: false,
        fatigue: 2,
        skillDiceModifier: 0,
        heroId: BRUNO,
        hex: null,
        featBonus: 0,
        group: true,
        role: 'hunter',
        targetDie: 5,
        targets: [BRUNO],
      },
    );
    wrap(<EventCard event={event} elementName={() => undefined} />, client);
    expect(screen.getByText('Dado de Éxito 5: le toca al Cazador (Bruno).')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Aplicar 2 de Fatiga a toda la Compañía' }),
    );
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(3);
    });
    expect(requestOf(fetch, 0).body).toEqual({ state: { fatigue: 2 } });
  });
});
