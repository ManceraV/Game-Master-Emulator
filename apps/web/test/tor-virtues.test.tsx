/**
 * The One Ring en la Mesa: Virtudes que se eligen al tirar, riesgo que deciden los dados, pruebas de
 * Sombra, descansos, daño fuera de combate, marcha forzada y adversarios guardados.
 */
import { TorCompany as TorCompanySchema } from '@gme/contracts';
import {
  adversaryStats,
  computeTorSheet,
  initialTorState,
  startCombat,
  torCombatHero,
  torConditions,
  type TorStance,
  type TorVirtue,
} from '@gme/engine';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../src/components/toast.tsx';
import { keys } from '../src/lib/queries.ts';
import type { OracleEvent, TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { EventCard } from '../src/table/event-card.tsx';
import { CombatDialog } from '../src/table/tor/combat-panel.tsx';
import {
  roundProgress,
  stanceChangeProblem,
  stanceProblem,
} from '../src/table/tor/combat-state.ts';
import { ownFoeStats, savedFoeDraft } from '../src/table/tor/own-foe.ts';
import { HarmDialog, RestDialog } from '../src/table/tor/rest-panel.tsx';
import { TorDialogs, type TorRun } from '../src/table/tor/tor-tools.tsx';
import {
  hasVirtue,
  inspiringVirtue,
  isTravelling,
  secondaryVirtue,
  virtueChoices,
} from '../src/table/tor/virtue-state.ts';
import { defaultBuild } from '../src/tor/build.ts';
import { HeroSheet } from '../src/tor/hero-sheet.tsx';
import { fateEvent, json, mockFetch } from './fixtures.ts';

const PIA = '11111111-1111-4111-8111-111111111111';
const BRUNO = '22222222-2222-4222-8222-222222222222';

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

function hero(
  id: string,
  name: string,
  virtues: TorVirtue[] = [],
  state: Partial<TorHero['state']> = {},
): TorHero {
  const build: TorHero['build'] = {
    ...defaultBuild('bardings'),
    name,
    features: ['bold', 'fair'],
    callingFavoured: ['awe', 'song'],
    weapons: ['sword', 'bow'],
  };
  const sheet = computeTorSheet(build, 'pair');
  const full = { ...initialTorState(sheet), extraVirtues: virtues, ...state };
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

function company(heroes: TorHero[], patch: Partial<TorCompany> = {}): TorCompany {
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
    heroes,
    ...patch,
  };
}

const journey = {
  from: 'Bree',
  to: 'Rivendel',
  hexes: 10,
  progress: 2,
  pending: null,
} as unknown as NonNullable<TorCompany['journey']>;

/** El combate lo arma el motor, con las posturas que se pidan. */
function fight(heroes: TorHero[], stances: Record<string, TorStance> = {}): TorCompany {
  const { combat } = startCombat(
    heroes.map((h) => torCombatHero(h.id, h.build, h.sheet, h.state)),
    { foes: [{ adversary: 'orc-soldier', count: 1 }], stances },
  );
  return company(heroes, { combat });
}

function systemRoll(input: object, value: object, id = 'e1'): OracleEvent {
  return {
    ...fateEvent(),
    id,
    kind: 'systemRoll',
    input,
    value,
    trace: [],
    rolls: [],
  } as unknown as OracleEvent;
}

function fakeRun(events: OracleEvent[] = []) {
  const calls = vi.fn();
  const run: TorRun = (name, args) => {
    calls(name, args);
    return Promise.resolve({ events, state: {}, company: {} } as unknown as TorPlayResponse);
  };
  const body = (i = 0) =>
    (calls.mock.calls[i] as [string, { body: Record<string, unknown> }] | undefined)?.[1].body;
  return { run, calls, body };
}

function wrap(node: ReactNode, client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>{node}</ToastProvider>
    </QueryClientProvider>,
  );
}

const rollDialog = (c: TorCompany, run: TorRun, onClose = () => undefined) => {
  wrap(
    <TorDialogs
      open="skill"
      onClose={onClose}
      company={c}
      adventureId="adv"
      run={run}
      pending={false}
    />,
  );
  return within(screen.getByRole('dialog', { name: 'Tirada' }));
};

const combatDialog = (c: TorCompany, run: TorRun) => {
  wrap(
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
  return within(screen.getByRole('dialog', { name: /^Combate/ }));
};

describe('qué Virtudes se ofrecen', () => {
  const skill = { attack: false, skill: 'travel', scene: null, phase: 'adventuring' } as const;

  it('solo las que sirven en esa tirada y, sin Esperanza, las que no la gastan', () => {
    const pia = hero(PIA, 'Pía', ['ways-of-the-wild', 'the-language-of-birds', 'stone-hard']);
    expect(virtueChoices(pia, skill)).toEqual(['ways-of-the-wild']);
    expect(virtueChoices(pia, { ...skill, scene: 'journey' })).toEqual([
      'the-language-of-birds',
      'ways-of-the-wild',
    ]);
    const spent = hero(PIA, 'Pía', ['ways-of-the-wild', 'baruk-khazad'], { hope: 0 });
    expect(virtueChoices(spent, skill)).toEqual([]);
    expect(
      virtueChoices(spent, { ...skill, attack: true, skill: null, forward: true, round: 1 }),
    ).toEqual(['baruk-khazad']);
  });

  it('sabe si van de viaje, igual que la API', () => {
    expect(isTravelling({ journey: null })).toBe(false);
    expect(isTravelling({ journey })).toBe(true);
    expect(isTravelling({ journey: { ...journey, progress: 10 } })).toBe(false);
  });

  it('las que inspiran solas: herido o a oscuras', () => {
    const brave = hero(PIA, 'Pía', ['brave-at-a-pinch'], { wounded: true });
    expect(inspiringVirtue(brave, { kind: 'skill' })).toBe('brave-at-a-pinch');
    expect(inspiringVirtue(hero(PIA, 'Pía', ['brave-at-a-pinch']), { kind: 'skill' })).toBeNull();
    const dark = hero(PIA, 'Pía', ['dark-for-dark-business']);
    expect(inspiringVirtue(dark, { kind: 'skill', dark: true })).toBe('dark-for-dark-business');
    expect(hasVirtue(dark, 'brave-at-a-pinch')).toBe(false);
  });

  it('«Gente pequeña»: en Retaguardia le basta un compañero delante', () => {
    const base = { strider: true, stances: ['open', 'rearward'], activeFoes: 1 } as const;
    expect(stanceProblem(base)).toBe('rearwardCover');
    expect(stanceProblem({ ...base, smallFolk: 1 })).toBeNull();
    const c = fight([hero(PIA, 'Pía', ['small-folk']), hero(BRUNO, 'Bruno')]);
    expect(stanceChangeProblem(c, PIA, 'rearward')).toBeNull();
    expect(stanceChangeProblem(c, BRUNO, 'rearward')).toBe('rearwardCover');
  });

  it('una tarea secundaria no gasta el turno', () => {
    const task = (secondary: boolean) =>
      systemRoll({ action: 'combatTask' }, { action: 'combatTask', heroId: PIA, secondary });
    expect(roundProgress([task(true)]).acted.size).toBe(0);
    expect(roundProgress([task(false)]).acted.has(PIA)).toBe(true);
    const c = fight([hero(PIA, 'Pía', ['royalty-revealed'])]);
    expect(secondaryVirtue(c, PIA, 'rally-comrades')).toBe('royalty-revealed');
    expect(secondaryVirtue(c, PIA, 'intimidate-foe')).toBeNull();
  });
});

describe('tirada suelta', () => {
  it('elegir una Virtud que gasta Esperanza marca la casilla y no la gasta dos veces', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const pia = hero(PIA, 'Pía', ['elbereth-gilthoniel'], {
      wisdom: 3,
      virtueUses: { 'elbereth-gilthoniel': 1 },
    });
    const dialog = rollDialog(company([pia]), run);
    const hope = dialog.getByRole('checkbox', { name: /Gastar 1 de Esperanza/ });
    expect(hope).not.toBeChecked();
    await user.selectOptions(
      dialog.getByRole('combobox', { name: 'Usar una Virtud' }),
      'elbereth-gilthoniel',
    );
    expect(dialog.getByText(/Le quedan 2 usos en esta Fase de Aventuras/)).toBeInTheDocument();
    expect(hope).toBeChecked();
    expect(hope).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Tirar' }));
    expect(body()).toMatchObject({ virtue: 'elbereth-gilthoniel', spendHope: false });
  });

  it('sin Virtudes que elegir no aparece el campo', () => {
    const dialog = rollDialog(company([hero(PIA, 'Pía', ['stone-hard'])]), fakeRun().run);
    expect(dialog.queryByRole('combobox', { name: 'Usar una Virtud' })).toBeNull();
    expect(dialog.queryByRole('checkbox', { name: /Es de noche/ })).toBeNull();
  });

  it('a oscuras, quien se crece en la oscuridad lo dice', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const dialog = rollDialog(company([hero(PIA, 'Pía', ['dark-for-dark-business'])]), run);
    await user.click(dialog.getByRole('checkbox', { name: 'Es de noche o están bajo tierra' }));
    const hope = dialog.getByRole('checkbox', { name: /Gastar 1 de Esperanza/ });
    expect(hope.parentElement).toHaveTextContent(/la Esperanza da 2 dados/);
    await user.click(hope);
    await user.click(dialog.getByRole('button', { name: 'Tirar' }));
    expect(body()).toMatchObject({ dark: true, spendHope: true });
  });

  it.each([
    ['yes', false, 'Normal', 'standard'],
    ['no', false, 'Arriesgada', 'hazardous'],
    ['no', true, 'Temeraria', 'foolish'],
  ] as const)(
    'los dados deciden el riesgo: %s (extremo: %s)',
    async (answer, extreme, name, risk) => {
      const user = userEvent.setup();
      const { run, calls, body } = fakeRun([
        systemRoll({ action: 'telling' }, { action: 'telling', answer, extreme }),
      ]);
      const onClose = vi.fn();
      const dialog = rollDialog(company([hero(PIA, 'Pía')]), run, onClose);
      await user.click(dialog.getByRole('button', { name: 'Que lo decidan los dados' }));
      expect(calls).toHaveBeenCalledWith('torTelling', {
        params: { adventureId: 'adv' },
        body: { question: '¿Es un riesgo normal?', chance: 'likely' },
      });
      expect(dialog.getByRole('radio', { name })).toBeChecked();
      expect(dialog.getByText(new RegExp(`Los dados dicen: ${name}`))).toBeInTheDocument();
      // Preguntar no tira la habilidad ni cierra el formulario.
      expect(onClose).not.toHaveBeenCalled();
      await user.click(dialog.getByRole('button', { name: 'Tirar' }));
      expect(body(1)).toMatchObject({ risk });
    },
  );

  it('prueba de Sombra: de dónde viene, cuánta y si la causa un espíritu', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const dialog = rollDialog(company([hero(PIA, 'Pía', ['against-the-unseen'])]), run);
    await user.click(dialog.getByRole('radio', { name: 'Prueba de Sombra' }));
    expect(dialog.queryByRole('textbox', { name: /Qué intenta/ })).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Subir Sombra en juego' }));
    await user.click(dialog.getByRole('checkbox', { name: /un espíritu o un fantasma/ }));
    await user.click(dialog.getByRole('button', { name: 'Tirar' }));
    expect(body()).toMatchObject({
      kind: 'shadow',
      shadowSource: 'dread',
      shadowPoints: 2,
      spirit: true,
    });
    expect(body()).not.toHaveProperty('skill');
    expect(body()).not.toHaveProperty('intent');
  });
});

describe('descansar y daño', () => {
  const props = { open: true, onClose: () => undefined, adventureId: 'adv', pending: false };

  it('enseña lo que recuperan antes de descansar y reparte la Comunidad', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const pia = hero(PIA, 'Pía', [], { endurance: 10, hope: 0, fatigue: 2 });
    const bruno = hero(BRUNO, 'Bruno');
    wrap(
      <RestDialog
        {...props}
        company={company([pia, bruno], { fellowship: { current: 1, max: 3 } })}
        run={run}
      />,
    );
    const dialog = within(screen.getByRole('dialog', { name: 'Descansar' }));
    const strength = pia.sheet.attributes.strength;
    expect(dialog.getByText(`Pía: +${String(strength)} de Aguante`)).toBeInTheDocument();
    expect(dialog.getByText('Bruno: nada')).toBeInTheDocument();

    await user.click(dialog.getByRole('radio', { name: /Descanso Prolongado/ }));
    await user.click(dialog.getByRole('checkbox', { name: 'Es un lugar seguro y resguardado' }));
    // Solo a quien le falta Esperanza, y no más puntos de los que hay.
    expect(dialog.queryByRole('button', { name: 'Subir Bruno' })).toBeNull();
    const more = dialog.getByRole('button', { name: 'Subir Pía' });
    await user.click(more);
    expect(more).toBeDisabled();
    const all = pia.sheet.maxEndurance - 10;
    expect(
      dialog.getByText(`Pía: +${String(all)} de Aguante, +2 de Esperanza y −1 de Fatiga`),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Descansar' }));
    expect(body()).toEqual({ kind: 'prolonged', refuge: true, fellowship: { [PIA]: 1 } });
  });

  it('no se descansa en mitad de un combate', () => {
    wrap(<RestDialog {...props} company={fight([hero(PIA, 'Pía')])} run={fakeRun().run} />);
    expect(screen.getByText('Primero terminen el combate.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descansar' })).toBeNull();
  });

  it('el daño pide quién, qué y cuánto', async () => {
    const user = userEvent.setup();
    const { run, calls } = fakeRun();
    const onClose = vi.fn();
    wrap(
      <HarmDialog {...props} onClose={onClose} company={company([hero(PIA, 'Pía')])} run={run} />,
    );
    const dialog = within(screen.getByRole('dialog', { name: 'Daño fuera de combate' }));
    await user.click(dialog.getByRole('radio', { name: 'Frío extremo' }));
    await user.click(dialog.getByRole('radio', { name: 'Severo' }));
    await user.type(dialog.getByRole('textbox', { name: 'Qué pasó (opcional)' }), 'El lago helado');
    await user.click(dialog.getByRole('button', { name: 'Tirar el daño' }));
    expect(calls).toHaveBeenCalledWith('torHarm', {
      params: { adventureId: 'adv' },
      body: { heroId: PIA, source: 'cold', level: 'severe', note: 'El lago helado' },
    });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('combate', () => {
  it('¡Baruk Khazâd!: el ataque la manda y no toca la Esperanza', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const c = fight([hero(PIA, 'Pía', ['baruk-khazad'])], { [PIA]: 'forward' });
    const dialog = combatDialog(c, run);
    const card = within(dialog.getByRole('region', { name: 'Pía' }));
    await user.click(card.getByRole('button', { name: 'Atacar' }));
    await user.selectOptions(
      card.getByRole('combobox', { name: 'Usar una Virtud' }),
      'baruk-khazad',
    );
    expect(card.getByRole('checkbox', { name: /Gastar 1 de Esperanza/ })).not.toBeChecked();
    await user.click(card.getByRole('button', { name: 'Tirar el ataque' }));
    expect(body()).toMatchObject({ virtue: 'baruk-khazad', spendHope: false });
  });

  it('la tarea secundaria se ofrece solo a quien puede; si vale una vez, la decide el jugador', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const dialog = combatDialog(
      fight([hero(PIA, 'Pía', ['royalty-revealed']), hero(BRUNO, 'Bruno')]),
      run,
    );
    const card = within(dialog.getByRole('region', { name: 'Pía' }));
    await user.click(card.getByRole('button', { name: 'Reagrupar a los compañeros' }));
    const also = card.getByRole('checkbox', { name: 'Hacerlo además de atacar' });
    expect(also).not.toBeChecked();
    await user.click(also);
    await user.click(card.getByRole('button', { name: 'Intentarlo' }));
    expect(body()).toMatchObject({ task: 'rally-comrades', secondary: true });

    const other = within(dialog.getByRole('region', { name: 'Bruno' }));
    await user.click(other.getByRole('button', { name: 'Reagrupar a los compañeros' }));
    expect(other.queryByRole('checkbox', { name: 'Hacerlo además de atacar' })).toBeNull();
  });

  it('un adversario guardado vuelve a pelear con sus números', async () => {
    const user = userEvent.setup();
    const { run, body } = fakeRun();
    const stats = { ...adversaryStats('wild-wolf'), endurance: 30, fearPoints: 0 };
    const c = company([hero(PIA, 'Pía')], { ownFoes: [{ name: 'Colmillo Gris', stats }] });
    expect(ownFoeStats(savedFoeDraft({ name: 'Colmillo Gris', stats }, 'es'), 'es')).toEqual(stats);
    const dialog = combatDialog(c, run);
    const saved = within(dialog.getByRole('group', { name: 'Guardados de otros combates' }));
    await user.click(saved.getByRole('button', { name: 'Agregar: Colmillo Gris' }));
    await user.click(saved.getByRole('button', { name: 'Agregar: Colmillo Gris' }));
    await user.click(dialog.getByRole('checkbox', { name: 'Es un sitio estrecho' }));
    await user.click(dialog.getByRole('button', { name: 'Empezar el combate' }));
    expect(body()).toMatchObject({
      cramped: true,
      foes: [{ name: 'Colmillo Gris', count: 2, stats }],
    });
  });

  it('olvidar uno guardado manda la lista sin él', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const stats = adversaryStats('wild-wolf');
    const c = company([hero(PIA, 'Pía')], {
      ownFoes: [
        { name: 'Colmillo Gris', stats },
        { name: 'La Sombra', stats },
      ],
    });
    const fetch = mockFetch(() => json(200, c));
    const dialog = combatDialog(c, fakeRun().run);
    await user.click(dialog.getByRole('button', { name: 'Olvidar: Colmillo Gris' }));
    const [, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    const sent = JSON.parse(init.body) as { ownFoes: { name: string }[] };
    expect(sent.ownFoes.map((f) => f.name)).toEqual(['La Sombra']);
  });
});

describe('tarjetas', () => {
  const march = (reliefs: object[]) =>
    systemRoll(
      { action: 'roll', heroId: PIA, kind: 'skill', skill: 'travel', march: true },
      {
        action: 'roll',
        heroId: PIA,
        heroName: 'Pía',
        kind: 'skill',
        feat: { mode: 'normal', rolled: [8], kept: 8 },
        dice: 2,
        successDice: [6, 4],
        counted: [6, 4],
        icons: 1,
        total: 18,
        tn: 14,
        success: true,
        automatic: null,
        degree: 'great',
        hopeSpent: 1,
        virtues: ['ways-of-the-wild'],
        virtueShadow: 0,
        march: {
          advance: 4,
          from: 0,
          to: 4,
          hexes: 10,
          days: 2,
          totalDays: 2,
          finished: false,
          forced: true,
          fatigue: 2,
          reliefs,
        },
      },
    );

  const withCompany = (c: TorCompany, event: OracleEvent) => {
    const client = new QueryClient();
    client.setQueryData(keys.torCompany('campaign'), c);
    wrap(<EventCard event={event} elementName={() => undefined} />, client);
  };

  it('la marcha forzada apunta la Fatiga de cada héroe, menos a quien una Virtud se la quita', async () => {
    const user = userEvent.setup();
    const c = company([hero(PIA, 'Pía'), hero(BRUNO, 'Bruno', [], { fatigue: 1 })]);
    const fetch = mockFetch(() => json(200, c));
    withCompany(
      c,
      march([{ heroId: PIA, heroName: 'Pía', fatigue: 0, virtue: 'endurance-of-the-ranger' }]),
    );
    expect(screen.getByText('Virtud: «Caminos de lo salvaje».')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Aplicar a cada héroe su Fatiga' }));
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toContain(BRUNO);
    expect(JSON.parse(init.body)).toEqual({ state: { fatigue: 3 } });
    expect(screen.getByRole('button', { name: 'Fatiga aplicada a cada héroe' })).toBeDisabled();
  });

  it('si todos ganan lo mismo, el botón dice cuánto', () => {
    withCompany(company([hero(PIA, 'Pía'), hero(BRUNO, 'Bruno')]), march([]));
    expect(
      screen.getByRole('button', { name: 'Aplicar 2 de Fatiga a toda la Compañía' }),
    ).toBeInTheDocument();
  });

  it('el descanso dice lo que recuperó cada uno', () => {
    withCompany(
      company([hero(PIA, 'Pía')]),
      systemRoll(
        { action: 'rest', kind: 'short', refuge: false, fellowship: { [PIA]: 1 } },
        {
          action: 'rest',
          kind: 'short',
          refuge: false,
          fellowship: 1,
          fellowshipLeft: 2,
          heroes: [
            {
              heroId: PIA,
              heroName: 'Pía',
              endurance: { from: 10, to: 15 },
              hope: { from: 3, to: 4 },
              fatigue: { from: 0, to: 0 },
              virtues: [],
            },
          ],
        },
      ),
    );
    expect(screen.getByText('Pía: +5 de Aguante y +1 de Esperanza')).toBeInTheDocument();
    expect(
      screen.getByText('Gastaron 1 punto de Comunidad. Puntos que quedan: 2.'),
    ).toBeInTheDocument();
  });

  it('el daño dice qué pasó y cómo queda', () => {
    withCompany(
      company([hero(PIA, 'Pía')]),
      systemRoll(
        { action: 'harm', heroId: PIA, source: 'cold', level: 'severe', note: 'El lago helado' },
        {
          action: 'harm',
          heroId: PIA,
          heroName: 'Pía',
          source: 'cold',
          level: 'severe',
          feat: { mode: 'normal', rolled: ['eye'], kept: 'eye' },
          endurance: { from: 12, to: 0 },
          unharmed: false,
          wound: null,
          wounded: false,
          injuryDays: null,
          dying: true,
          virtues: [],
        },
      ),
    );
    expect(screen.getByText('El lago helado')).toBeInTheDocument();
    expect(screen.getAllByText(/Frío extremo \(Severo\)/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Una tirada de CURACIÓN con éxito lo salva/)).toBeInTheDocument();
  });
});

describe('hoja del héroe', () => {
  it('dice cuánto queda de cada Virtud y qué habilidades marcó', () => {
    const pia = hero(PIA, 'Pía', ['elbereth-gilthoniel', 'broken-spells'], {
      wisdom: 2,
      virtueUses: { 'elbereth-gilthoniel': 1 },
      brokenSpells: ['song'],
    });
    wrap(
      <HeroSheet
        hero={pia}
        company={company([pia])}
        onSaved={() => undefined}
        onDeleted={() => undefined}
      />,
    );
    expect(screen.getByText('Le queda 1 uso en esta Fase de Aventuras.')).toBeInTheDocument();
    expect(screen.getByText('Habilidades marcadas: Canto.')).toBeInTheDocument();
  });
});

it('la Compañía de estas pruebas tiene la forma de la API', () => {
  const ids = { campaignId: PIA };
  const pia = { ...hero(PIA, 'Pía', ['small-folk']), ...ids };
  expect(TorCompanySchema.safeParse({ ...company([pia]), ...ids }).error?.issues ?? []).toEqual([]);
});
