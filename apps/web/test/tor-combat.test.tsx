import {
  computeTorSheet,
  initialTorState,
  startCombat,
  type TorCombatStartInput,
  torCombatHero,
  torConditions,
  type TorWeapon,
} from '@gme/engine';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { OracleEvent, TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { CombatDialog } from '../src/table/tor/combat-panel.tsx';
import { CombatStage } from '../src/table/tor/combat-stage.tsx';
import {
  attackWeapons,
  combatStageState,
  combatStep,
  foeSpecs,
  roundProgress,
  stanceChangeProblem,
  stanceProblem,
  stanceTasks,
  suggestedOutcome,
  totalFoes,
} from '../src/table/tor/combat-state.ts';
import type { TorRun } from '../src/table/tor/tor-tools.tsx';
import { defaultBuild } from '../src/tor/build.ts';
import { fateEvent } from './fixtures.ts';

const BAIN = '11111111-1111-4111-8111-111111111111';
const LINDIR = '22222222-2222-4222-8222-222222222222';

function hero(id: string, name: string, weapons: TorWeapon[] = ['sword', 'bow']): TorHero {
  const build: TorHero['build'] = { ...defaultBuild('bardings'), name, weapons };
  const sheet = computeTorSheet(build, 'pair');
  const state = initialTorState(sheet);
  return {
    id,
    campaignId: 'campaign',
    name,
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

function company(heroes: TorHero[], start: Partial<TorCombatStartInput> | null = {}): TorCompany {
  const combat =
    start === null
      ? null
      : startCombat(
          heroes.map((h) => torCombatHero(h.id, h.build, h.sheet, h.state)),
          { foes: [{ adversary: 'orc-soldier', count: 2 }], ...start },
        ).combat;
  return {
    campaignId: 'campaign',
    mode: heroes.length > 2 ? 'company' : heroes.length === 2 ? 'pair' : 'solo',
    name: 'La Compañía',
    patron: null,
    safeHaven: '',
    region: 'border',
    huntModifiers: [],
    phase: 'adventuring',
    journey: null,
    useFortuneTables: true,
    notes: '',
    combat,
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
    heroes,
  };
}

/** Evento `systemRoll` de combate con solo lo que lee la web. */
function combatEvent(value: object, seq = 1): OracleEvent {
  return {
    ...fateEvent(),
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    seq,
    kind: 'systemRoll',
    input: { action: (value as { action: string }).action },
    value,
    trace: [],
    rolls: [],
  } as unknown as OracleEvent;
}

const attackValue = (heroId: string) => ({
  action: 'combatAttack',
  heroId,
  heroName: 'Bain',
  foe: { id: 'f1', adversary: 'orc-soldier', name: '', ordinal: 1 },
  weapon: 'sword',
  stance: 'open',
  escape: false,
  escaped: false,
  roll: { success: false, total: 7, tn: 14, icons: 0 },
  hopeSpent: 0,
  snakeSpeed: false,
  specials: [],
  piercing: false,
  damage: 0,
  toughness: false,
  protection: null,
  change: null,
});

/** Simula `runTor`: guarda las llamadas y responde con estos eventos. */
function fakeRun(events: OracleEvent[] = []) {
  const calls = vi.fn();
  const run: TorRun = (name, args) => {
    calls(name, args);
    return Promise.resolve({ events, state: {}, company: {} } as unknown as TorPlayResponse);
  };
  return { run, calls };
}

describe('combate de The One Ring: estado derivado', () => {
  it('el escenario ordena a los héroes por postura y nombra a cada enemigo', () => {
    const c = company([hero(BAIN, 'Bain'), hero(LINDIR, 'Lindir')], {
      stances: { [LINDIR]: 'forward' },
    });
    const stage = combatStageState(c, 'es');
    expect(stage?.heroes.map((h) => [h.name, h.stance])).toEqual([
      ['Lindir', 'forward'],
      ['Bain', 'open'],
    ]);
    expect(stage?.foes.map((f) => f.name)).toEqual(['Soldado orco 1', 'Soldado orco 2']);
    expect(stage?.foes.every((f) => f.engagedWith !== null && f.poolKind === 'hate')).toBe(true);
    expect(combatStageState(company([hero(BAIN, 'Bain')], null), 'es')).toBeNull();
  });

  it('el registro dice quién ya actuó en la ronda en curso', () => {
    const events = [
      combatEvent({ action: 'combatStart', round: 1, description: '', foes: [] }, 1),
      combatEvent(attackValue(LINDIR), 2),
      combatEvent({ action: 'combatRound', round: 2, changes: [], morale: [] }, 3),
      combatEvent(attackValue(BAIN), 4),
    ];
    const progress = roundProgress(events);
    expect([...progress.acted]).toEqual([BAIN]);
    expect(progress.foesActed).toBe(false);
    const foe = combatEvent({ action: 'combatFell', foe: {}, ability: 'craven' }, 5);
    expect(roundProgress([...events, foe]).foesActed).toBe(true);
  });

  it('guía la ronda: héroes por orden, luego enemigos, luego ronda siguiente', () => {
    const c = company([hero(BAIN, 'Bain'), hero(LINDIR, 'Lindir')], {
      stances: { [LINDIR]: 'forward' },
    });
    const none = { acted: new Set<string>(), foesActed: false };
    expect(combatStep(c, none)).toEqual({ step: 'hero', heroId: LINDIR, first: true });
    expect(combatStep(c, { ...none, acted: new Set([LINDIR]) })).toEqual({
      step: 'hero',
      heroId: BAIN,
      first: false,
    });
    expect(combatStep(c, { ...none, acted: new Set([LINDIR, BAIN]) })).toEqual({ step: 'foes' });
    expect(combatStep(c, { acted: new Set(), foesActed: true })).toEqual({ step: 'round' });

    const won = structuredClone(c);
    for (const foe of won.combat?.foes ?? []) foe.status = 'slain';
    expect(combatStep(won, none)).toEqual({ step: 'victory' });
    expect(suggestedOutcome(won)).toBe('victory');
    expect(suggestedOutcome(c)).toBeNull();
  });

  it('explica por qué no vale una postura, como el motor', () => {
    expect(stanceProblem({ strider: true, stances: ['rearward'], activeFoes: 1 })).toBe(
      'rearwardCover',
    );
    expect(
      stanceProblem({ strider: true, stances: ['rearward'], activeFoes: 1, force: true }),
    ).toBeNull();
    expect(
      stanceProblem({ strider: true, stances: ['open', 'open', 'rearward'], activeFoes: 7 }),
    ).toBe('rearwardOutnumbered');
    expect(
      stanceProblem({ strider: true, stances: ['open', 'forward', 'rearward'], activeFoes: 4 }),
    ).toBeNull();
    expect(stanceProblem({ strider: false, stances: ['skirmish'], activeFoes: 1 })).toBe(
      'skirmishStriderOnly',
    );
    const c = company([hero(BAIN, 'Bain')]);
    expect(stanceChangeProblem(c, BAIN, 'rearward')).toBe('rearwardCover');
    expect(stanceChangeProblem(c, BAIN, 'skirmish')).toBeNull();
  });

  it('ofrece solo las armas y tareas que sirven en cada postura', () => {
    const bain = hero(BAIN, 'Bain', ['sword', 'bow', 'dagger']);
    expect(attackWeapons(bain, 'forward')).toEqual(['sword', 'dagger', 'unarmed']);
    expect(attackWeapons(bain, 'rearward')).toEqual(['bow']);
    expect(attackWeapons(bain, 'open', { volley: true })).toEqual(['bow']);
    expect(attackWeapons(bain, 'forward', { seized: true })).toEqual(['dagger', 'unarmed']);

    const orcs = company([bain]).combat;
    const troll = company([bain], { foes: [{ adversary: 'stone-troll-robber' }] }).combat;
    if (!orcs || !troll) throw new Error('sin combate');
    expect(stanceTasks('forward', orcs)).toEqual(['intimidate-foe']);
    expect(stanceTasks('forward', troll)).toEqual(['intimidate-foe', 'dull-witted']);
    expect(stanceTasks('defensive', orcs)).toEqual(['protect-companion']);
  });

  it('arma los grupos de enemigos para empezar', () => {
    const counts = { 'wild-wolf': 3, 'orc-soldier': 0, footpad: 1 } as const;
    expect(foeSpecs(counts)).toEqual([
      { adversary: 'footpad', count: 1 },
      { adversary: 'wild-wolf', count: 3 },
    ]);
    expect(totalFoes(counts)).toBe(4);
  });
});

describe('combate de The One Ring: escenario 2D', () => {
  it('pinta cada postura con su héroe y los enemigos que pelean con él', () => {
    const c = company([hero(BAIN, 'Bain'), hero(LINDIR, 'Lindir')], {
      foes: [
        { adversary: 'orc-soldier', count: 1 },
        { adversary: 'goblin-archer', count: 1 },
      ],
      stances: { [LINDIR]: 'forward' },
      darkness: true,
    });
    const stage = combatStageState(c, 'es');
    if (!stage) throw new Error('sin combate');
    stage.foes[0] = { ...stage.foes[0], status: 'slain' } as (typeof stage.foes)[number];
    render(<CombatStage state={stage} />);
    const field = screen.getByRole('figure', { name: 'Campo de batalla' });
    expect(within(field).getByText('Oscuridad')).toBeInTheDocument();
    expect(within(field).getByRole('group', { name: 'Adelantada' })).toHaveTextContent('Lindir');
    expect(within(field).getByRole('group', { name: 'Abierta' })).toHaveTextContent('Bain');
    expect(within(field).getByRole('group', { name: 'Enemigos sin trabar' })).toHaveTextContent(
      'Arquero trasgo',
    );
    const out = within(field).getByRole('group', { name: 'Fuera del combate' });
    expect(out).toHaveTextContent('Soldado orco');
    expect(out).toHaveTextContent('Muerto');
  });
});

describe('combate de The One Ring: panel', () => {
  it('sin combate, deja elegir enemigos y empezar', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    const c = company([hero(BAIN, 'Bain')], null);
    render(
      <CombatDialog
        open
        onClose={() => undefined}
        company={c}
        events={[]}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Combate' });
    const start = within(dialog).getByRole('button', { name: 'Empezar el combate' });
    expect(start).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Agregar: Soldado orco' }));
    await user.click(within(dialog).getByRole('button', { name: 'Agregar: Soldado orco' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Pleno sol' }));
    expect(within(dialog).getByText('2 enemigos: Soldado orco ×2')).toBeInTheDocument();
    await user.click(start);
    expect(calls).toHaveBeenCalledWith('torCombatStart', {
      params: { adventureId: 'adv' },
      body: {
        foes: [{ adversary: 'orc-soldier', count: 2 }],
        darkness: false,
        sunlight: true,
        fire: false,
        cramped: false,
        stances: { [BAIN]: 'open' },
      },
    });
  });

  it('un héroe ataca y el resultado queda a la vista', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun([combatEvent(attackValue(BAIN))]);
    render(
      <CombatDialog
        open
        onClose={() => undefined}
        company={company([hero(BAIN, 'Bain')])}
        events={[]}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Combate · ronda 1' });
    expect(within(dialog).getByText(/Ronda 1\. Primero elijan la postura/)).toBeInTheDocument();
    const card = within(dialog).getByRole('region', { name: 'Bain' });
    await user.click(within(card).getByRole('button', { name: 'Atacar' }));
    expect(within(card).getByText(/Necesita \d+ o más/)).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Tirar el ataque' }));
    expect(calls).toHaveBeenCalledWith('torCombatAttack', {
      params: { adventureId: 'adv' },
      body: { heroId: BAIN, foeId: 'f1', spendHope: false, volley: false },
    });
    const last = within(dialog).getByRole('region', { name: 'Lo último que pasó' });
    expect(await within(last).findByText(/Bain ataca a Soldado orco 1/)).toBeInTheDocument();
  });

  it('cambia la postura y, si el terreno lo permite, fuerza Retaguardia', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    render(
      <CombatDialog
        open
        onClose={() => undefined}
        company={company([hero(BAIN, 'Bain')])}
        events={[]}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    const card = screen.getByRole('region', { name: 'Bain' });
    await user.click(within(card).getByRole('button', { name: 'Cambiar postura' }));
    const picker = within(card).getByRole('radiogroup', { name: 'Postura de Bain' });
    await user.click(within(picker).getByRole('radio', { name: /^Adelantada/ }));
    expect(calls).toHaveBeenLastCalledWith('torCombatStance', {
      params: { adventureId: 'adv' },
      body: { stances: { [BAIN]: 'forward' }, force: false },
    });

    await user.click(within(card).getByRole('button', { name: 'Cambiar postura' }));
    await user.click(within(card).getByRole('radio', { name: /^Retaguardia/ }));
    expect(within(card).getByRole('alert')).toHaveTextContent(/dos compañeros/);
    await user.click(within(card).getByRole('button', { name: /terreno lo permite/ }));
    expect(calls).toHaveBeenLastCalledWith('torCombatStance', {
      params: { adventureId: 'adv' },
      body: { stances: { [BAIN]: 'rearward' }, force: true },
    });
  });

  it('turno de los enemigos y fin del combate', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    const onClose = vi.fn();
    const bain = hero(BAIN, 'Bain');
    render(
      <CombatDialog
        open
        onClose={onClose}
        company={company([bain])}
        events={[combatEvent(attackValue(BAIN))]}
        adventureId="adv"
        run={run}
        pending={false}
      />,
    );
    // Bain ya actuó: ahora tocan los enemigos.
    expect(screen.getByRole('region', { name: 'Bain' })).toHaveTextContent('Ya actuó');
    expect(screen.getByText(/ahora es el turno de los enemigos/)).toBeInTheDocument();
    const foes = screen.getByRole('region', { name: 'Enemigos' });
    await user.click(within(foes).getByText('Cómo se defienden los héroes'));
    await user.click(within(foes).getByRole('checkbox', { name: 'Retroceder si le dan' }));
    await user.click(within(foes).getByRole('button', { name: 'Turno de los enemigos' }));
    expect(calls).toHaveBeenLastCalledWith('torCombatFoes', {
      params: { adventureId: 'adv' },
      body: { knockback: [BAIN], protectionHope: [] },
    });

    const orc = screen.getByRole('region', { name: 'Soldado orco 2' });
    await user.click(within(orc).getByRole('button', { name: 'Que ataque este' }));
    await user.click(within(orc).getByRole('button', { name: 'Resolver su ataque' }));
    expect(calls).toHaveBeenLastCalledWith('torCombatFoes', {
      params: { adventureId: 'adv' },
      body: { foeId: 'f2', knockback: [], protectionHope: [] },
    });

    const end = screen.getByRole('region', { name: 'Ronda y final' });
    await user.selectOptions(within(end).getByRole('combobox', { name: 'Cómo termina' }), 'escape');
    await user.click(within(end).getByRole('button', { name: 'Terminar el combate' }));
    expect(calls).toHaveBeenLastCalledWith('torCombatEnd', {
      params: { adventureId: 'adv' },
      body: { outcome: 'escape' },
    });
    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });
});
