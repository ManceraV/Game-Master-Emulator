import { computeTorSheet, initialTorState, torConditions } from '@gme/engine';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { OracleEvent, TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { ToastProvider } from '../src/components/toast.tsx';
import { defaultBuild } from '../src/tor/build.ts';
import { MadnessBanner, ShadowDialog } from '../src/table/tor/shadow-panel.tsx';
import { TorDialogs, type TorRun } from '../src/table/tor/tor-tools.tsx';

const PIA = '11111111-1111-4111-8111-111111111111';

/** Una capitana (Sendero «Tentación del poder») con la Sombra y los Defectos que pida la prueba. */
function hero(state: Partial<TorHero['state']> = {}): TorHero {
  const build: TorHero['build'] = { ...defaultBuild('hobbits-of-the-shire'), name: 'Pía' };
  const sheet = computeTorSheet(build, 'solo');
  const full = { ...initialTorState(sheet), ...state };
  return {
    id: PIA,
    campaignId: 'campaign',
    name: 'Pía',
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

function company(h: TorHero, fellowship = false): TorCompany {
  return {
    campaignId: 'campaign',
    mode: 'solo',
    name: 'La Compañía',
    patron: null,
    safeHaven: 'Bree',
    region: 'border',
    huntModifiers: [],
    phase: fellowship ? 'fellowship' : 'adventuring',
    journey: null,
    useFortuneTables: true,
    notes: '',
    combat: null,
    fellowshipPhase: fellowship
      ? { yule: false, days: 7, shadowDone: false, raised: {}, undertakings: [] }
      : null,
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
    heroes: [h],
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

const shadowFor = (c: TorCompany, run: TorRun, events: OracleEvent[] = []) =>
  wrap(
    <ShadowDialog
      open
      onClose={() => undefined}
      heroId={PIA}
      onHero={() => undefined}
      events={events}
      company={c}
      adventureId="adv"
      run={run}
      pending={false}
    />,
  );

const max = (h: TorHero) => h.sheet.maxHope;

describe('Sombra: aviso y panel', () => {
  it('avisa en la Mesa de quien está al borde de la locura y abre su panel', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const base = hero();
    const edge = hero({ shadow: max(base) });
    const { rerender } = wrap(<MadnessBanner company={company(base)} onOpen={onOpen} />);
    expect(screen.queryByText(/al borde de la locura/)).toBeNull();
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <MadnessBanner company={company(edge)} onOpen={onOpen} />
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText(/Pía está al borde de la locura/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ataque de locura' }));
    expect(onOpen).toHaveBeenCalledWith(PIA);
  });

  it('endurecer la voluntad pide confirmación y cambia la Sombra por una cicatriz', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    shadowFor(company(hero({ shadow: 2 })), run);
    const dialog = screen.getByRole('dialog', { name: 'Sombra' });
    expect(
      within(dialog).getByText('Sendero de la Sombra: Tentación del poder'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('meter', { name: 'Sombra' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Endurecer la voluntad' }));
    expect(calls).not.toHaveBeenCalled();
    await user.click(
      within(dialog).getByRole('button', { name: 'Quitar 2 de Sombra por 1 cicatriz' }),
    );
    expect(calls).toHaveBeenCalledWith('torHardenWill', {
      params: { adventureId: 'adv' },
      body: { heroId: PIA },
    });
  });

  it('al borde: toma el origen de la última tirada de Sombra, da ideas y confirma el ataque', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    const base = hero();
    const shadowRoll = {
      kind: 'systemRoll',
      input: { action: 'roll', heroId: PIA, kind: 'shadow', shadowSource: 'greed' },
    } as unknown as OracleEvent;
    shadowFor(company(hero({ shadow: max(base) })), run, [shadowRoll]);
    const dialog = screen.getByRole('dialog', { name: 'Sombra' });
    expect(within(dialog).getByRole('radio', { name: 'Codicia' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(
      within(dialog).getByText('Según su última tirada de Sombra: Codicia.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Defecto nuevo: Resentido (paso 1 de 4).')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Pavor' }));
    expect(within(dialog).getByText('Idea: Miedo.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Qué hace (opcional)'), 'Huye y los deja solos');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar el ataque de locura' }));
    expect(calls).toHaveBeenCalledWith('torMadness', {
      params: { adventureId: 'adv' },
      body: { heroId: PIA, source: 'dread', description: 'Huye y los deja solos' },
    });
  });

  it('con el Sendero completo cae ante la Sombra: ofrece retirarlo, sin borrar nada solo', async () => {
    const base = hero();
    const fallen = hero({
      shadow: max(base),
      flaws: ['resentful', 'arrogant', 'overconfident', 'tyrannical'],
    });
    const { run, calls } = fakeRun();
    shadowFor(company(fallen), run);
    const dialog = screen.getByRole('dialog', { name: 'Sombra' });
    expect(within(dialog).getByText('Pía cae ante la Sombra')).toBeInTheDocument();
    expect(within(dialog).getByText(/se pierden en la locura/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Confirmar el ataque/ })).toBeNull();
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('button', { name: 'Retirar a Pía' }));
    expect(
      within(dialog).getByRole('button', { name: 'Sí, retirar a Pía (no se puede deshacer)' }),
    ).toBeInTheDocument();
    expect(calls).not.toHaveBeenCalled();
  });

  it('en la Fase de Comunidad, quien sigue al borde deja la Compañía', () => {
    const base = hero();
    const edge = hero({ shadow: max(base) });
    wrap(<MadnessBanner company={company(edge, true)} onOpen={() => undefined} />);
    expect(
      screen.getByText(/Pía terminó la Fase de Aventuras al borde de la locura: deja la Compañía/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Decidir su destino' })).toBeInTheDocument();
  });
});

describe('Sombra: Defectos en la tirada', () => {
  it('si un Defecto empeora lo que intenta, la tirada lo lleva', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    wrap(
      <TorDialogs
        open="skill"
        onClose={() => undefined}
        company={company(hero({ flaws: ['arrogant'] }))}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Le afecta un Defecto'), 'arrogant');
    await user.click(within(dialog).getByRole('button', { name: 'Tirar' }));
    const [name, args] = calls.mock.lastCall as [string, { body: { flaw?: string } }];
    expect(name).toBe('torRoll');
    expect(args.body.flaw).toBe('arrogant');
  });

  it('sin Defectos no hay casilla', () => {
    const { run } = fakeRun();
    wrap(
      <TorDialogs
        open="skill"
        onClose={() => undefined}
        company={company(hero())}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    expect(screen.queryByLabelText('Le afecta un Defecto')).toBeNull();
  });
});
