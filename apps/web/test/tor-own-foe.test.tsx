/**
 * Combate de The One Ring: adversarios propios, nombres y «Odio» al empezar, y cómo se ataca (a una
 * o dos manos y en qué orden se gastan los iconos).
 */
import { TorFoeStats } from '@gme/contracts';
import {
  adversaryStats,
  computeTorSheet,
  initialTorState,
  startCombat,
  torCombatHero,
  torConditions,
  type TorWeapon,
} from '@gme/engine';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { TorCompany, TorHero, TorPlayResponse } from '../src/lib/types.ts';
import { CombatDialog } from '../src/table/tor/combat-panel.tsx';
import { attackSpecials, foeSpecs, weaponInjury } from '../src/table/tor/combat-state.ts';
import {
  copyAdversary,
  newAttack,
  newOwnFoe,
  ownFoeProblem,
  ownFoeStats,
} from '../src/table/tor/own-foe.ts';
import type { TorRun } from '../src/table/tor/tor-tools.tsx';
import { defaultBuild } from '../src/tor/build.ts';

const BAIN = '11111111-1111-4111-8111-111111111111';

function hero(weapons: TorWeapon[], shield: TorHero['build']['shield'] = null): TorHero {
  const build: TorHero['build'] = { ...defaultBuild('bardings'), name: 'Bain', weapons, shield };
  const sheet = computeTorSheet(build, 'solo');
  const state = initialTorState(sheet);
  return {
    id: BAIN,
    campaignId: 'campaign',
    name: 'Bain',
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

function company(h: TorHero, fighting: boolean): TorCompany {
  const combat = fighting
    ? startCombat([torCombatHero(h.id, h.build, h.sheet, h.state)], {
        foes: [{ adversary: 'footpad' }],
      }).combat
    : null;
  return {
    campaignId: 'campaign',
    mode: 'solo',
    region: 'border',
    combat,
    ownFoes: [],
    heroes: [h],
  } as unknown as TorCompany;
}

function open(h: TorHero, fighting: boolean) {
  const calls = vi.fn();
  const run: TorRun = (name, args) => {
    calls(name, args);
    return Promise.resolve({ events: [], state: {}, company: {} } as unknown as TorPlayResponse);
  };
  render(
    <CombatDialog
      open
      onClose={() => undefined}
      company={company(h, fighting)}
      events={[]}
      adventureId="adv"
      run={run}
      pending={false}
    />,
  );
  return { dialog: within(screen.getByRole('dialog', { name: /^Combate/ })), calls };
}

describe('adversario propio: del formulario a las estadísticas', () => {
  it('copiar uno del libro da sus mismos números', () => {
    for (const adversary of ['goblin-archer', 'great-cave-troll', 'fell-wraith'] as const) {
      const draft = { ...copyAdversary(newOwnFoe(), adversary, 'es'), name: 'El otro' };
      const stats = ownFoeStats(draft, 'es');
      const book = adversaryStats(adversary);
      expect(stats).toEqual({
        ...book,
        // Los puntos de miedo solo cuentan con «Infundir miedo».
        fearPoints: book.abilities.includes('strike-fear') ? book.fearPoints : 0,
      });
    }
  });

  it('recorta lo que se sale de los límites: la API siempre lo acepta', () => {
    const draft = {
      ...newOwnFoe(),
      name: 'Cosa enorme',
      attributeLevel: '99',
      endurance: '',
      might: '-3',
      armour: '4.6',
      attacks: [{ ...newAttack(), name: 'Tentáculos', damage: '500', injury: 'x' }],
    };
    const stats = ownFoeStats(draft, 'es');
    expect(stats).toMatchObject({ attributeLevel: 20, endurance: 1, might: 1, armour: 5 });
    expect(stats.attacks[0]).toMatchObject({ id: 'Tentáculos', damage: 20, injury: 0 });
    expect(TorFoeStats.safeParse(stats).success).toBe(true);
  });

  it('dice qué falta: nombre, ataque y a quién odia', () => {
    const named = { ...newOwnFoe(), name: 'Araña' };
    const armed = { ...named, attacks: [{ ...newAttack(), name: 'Colmillos' }] };
    expect(ownFoeProblem(newOwnFoe())).toBe('name');
    expect(ownFoeProblem(named)).toBe('attackName');
    expect(ownFoeProblem(armed)).toBeNull();
    expect(ownFoeProblem({ ...armed, abilities: ['hatred-all'] })).toBe('hatred');
    expect(ownFoeProblem({ ...armed, abilities: ['hatred-all'], hatred: 'bardings' })).toBeNull();
  });

  it('los grupos llevan el nombre y el odio que les puso la mesa', () => {
    const specs = foeSpecs(
      { 'orc-soldier': 2, footpad: 1 },
      { 'orc-soldier': { name: ' Los de Gundabad ', hatred: 'dwarves-of-durins-folk' } },
    );
    expect(specs).toEqual([
      { adversary: 'footpad', count: 1 },
      {
        adversary: 'orc-soldier',
        count: 2,
        name: 'Los de Gundabad',
        hatred: 'dwarves-of-durins-folk',
      },
    ]);
  });
});

describe('empezar un combate contra alguien inventado', () => {
  it('copia un lobo, lo cambia y lo manda con sus estadísticas', async () => {
    const user = userEvent.setup();
    const { dialog, calls } = open(hero(['sword']), false);
    await user.click(dialog.getByRole('button', { name: 'Inventar un adversario' }));
    const form = within(dialog.getByRole('group', { name: 'Adversario propio' }));

    await user.click(form.getByRole('button', { name: 'Agregar al combate' }));
    expect(form.getByRole('alert')).toHaveTextContent('Falta ponerle un nombre.');

    await user.type(form.getByRole('textbox', { name: 'Cómo se llama' }), 'Colmillo Gris');
    await user.selectOptions(
      form.getByRole('combobox', { name: 'Copiar los números de' }),
      'Lobo salvaje',
    );
    await user.clear(form.getByRole('spinbutton', { name: 'Aguante' }));
    await user.type(form.getByRole('spinbutton', { name: 'Aguante' }), '30');
    await user.selectOptions(
      form.getByRole('combobox', { name: 'Odia a' }),
      'hobbits-of-the-shire',
    );
    await user.click(form.getByRole('button', { name: 'Agregar al combate' }));

    expect(dialog.getByText('1 enemigo: Colmillo Gris')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Empezar el combate' }));
    const wolf = adversaryStats('wild-wolf');
    const [, { body }] = calls.mock.calls[0] as [string, { body: { foes: unknown[] } }];
    expect(body.foes).toEqual([
      {
        name: 'Colmillo Gris',
        count: 1,
        hatred: 'hobbits-of-the-shire',
        stats: { ...wolf, endurance: 30, fearPoints: 0, hatred: 'hobbits-of-the-shire' },
      },
    ]);
  });

  it('los orcos del libro pueden odiar a un pueblo; los lobos, no', async () => {
    const user = userEvent.setup();
    const { dialog } = open(hero(['sword']), false);
    await user.click(dialog.getByRole('button', { name: 'Agregar: Lobo salvaje' }));
    expect(dialog.queryByText('Nombre propio y odio')).not.toBeInTheDocument();
    expect(dialog.getByText('Nombre propio')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Agregar: Soldado orco' }));
    expect(dialog.getByText('Nombre propio y odio')).toBeInTheDocument();
  });
});

describe('cómo se ataca', () => {
  const attackForm = async (h: TorHero) => {
    const user = userEvent.setup();
    const { dialog, calls } = open(h, true);
    const card = within(dialog.getByRole('region', { name: 'Bain' }));
    await user.click(card.getByRole('button', { name: 'Atacar' }));
    return { user, card, calls };
  };
  const bodyOf = (calls: ReturnType<typeof vi.fn>) =>
    (calls.mock.calls[0] as [string, { body: Record<string, unknown> }])[1].body;

  it('sin escudo, la espada larga va a dos manos y hiere más', async () => {
    const { user, card, calls } = await attackForm(hero(['long-sword']));
    const both = card.getByRole('checkbox', { name: 'A dos manos' });
    expect(both).toBeChecked();
    expect(card.getByRole('option', { name: /Espada larga · Daño 5, Herida 18/ })).toBeVisible();
    await user.click(both);
    expect(card.getByRole('option', { name: /Espada larga · Daño 5, Herida 16/ })).toBeVisible();
    await user.click(card.getByRole('button', { name: 'Tirar el ataque' }));
    expect(bodyOf(calls)).toMatchObject({ twoHanded: false });
  });

  it('con escudo, solo le queda una mano', async () => {
    const { card } = await attackForm(hero(['long-sword'], 'shield'));
    const both = card.getByRole('checkbox', { name: 'A dos manos' });
    expect(both).not.toBeChecked();
    expect(both).toBeDisabled();
  });

  it('una espada corriente no pregunta por las manos', async () => {
    const { card } = await attackForm(hero(['sword']));
    expect(card.queryByRole('checkbox', { name: 'A dos manos' })).not.toBeInTheDocument();
  });

  it('el orden de los iconos se elige antes de tirar', async () => {
    const { user, card, calls } = await attackForm(hero(['sword']));
    await user.click(card.getByText('Si salen iconos'));
    await user.selectOptions(card.getByRole('combobox', { name: 'Icono 1' }), 'fend-off');
    await user.selectOptions(card.getByRole('combobox', { name: 'Icono 2' }), 'pierce');
    await user.click(card.getByRole('button', { name: 'Tirar el ataque' }));
    expect(bodyOf(calls)).toMatchObject({ specials: ['fend-off', 'pierce'] });
  });

  it('solo se ofrecen los iconos que sirven con esa arma', () => {
    const h = hero(['sword', 'axe', 'bow'], 'shield');
    const { combat } = company(h, true);
    const status = combat?.heroes[0];
    const foe = combat?.foes[0];
    if (!status || !foe) throw new Error('sin combate');
    const close = { ranged: false, twoHanded: false };
    expect(attackSpecials(h, status, foe, ['sword'], close)).toEqual([
      'heavy-blow',
      'fend-off',
      'pierce',
      'shield-thrust',
    ]);
    expect(attackSpecials(h, status, foe, ['axe'], close)).not.toContain('pierce');
    expect(
      attackSpecials(h, status, foe, ['bow'], { ranged: true, twoHanded: false }),
    ).not.toContain('fend-off');
    expect(
      attackSpecials(h, { ...status, shieldBroken: true }, foe, ['sword'], close),
    ).not.toContain('shield-thrust');
    expect(weaponInjury('sword', true)).toBe(weaponInjury('sword', false));
  });
});
