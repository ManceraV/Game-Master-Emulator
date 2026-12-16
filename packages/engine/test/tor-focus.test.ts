import { describe, expect, it } from 'vitest';
import { scriptedRng } from '../src/rng.ts';
import { focusShadow, support } from '../src/tor/focus.ts';
import { TOR_MODE_RULES } from '../src/tor/hero.ts';
import {
  eventTargetRole,
  journeyRolesProblem,
  suggestJourneyRoles,
  type TorJourneyRoles,
} from '../src/tor/journey.ts';
import { journeyEvent } from '../src/tor/strider.ts';

describe('TOR: Foco de Comunidad y apoyo', () => {
  it('hay Foco desde 2 héroes; en solitario, no', () => {
    expect(TOR_MODE_RULES.solo.fellowshipFocus).toBe(false);
    expect(TOR_MODE_RULES.pair.fellowshipFocus).toBe(true);
    expect(TOR_MODE_RULES.company.fellowshipFocus).toBe(true);
  });

  it('el apoyo da 1 dado, o 2 si el que tira es el Foco del que apoya', () => {
    const plain = support('otro', 'tirador');
    expect(plain.value).toEqual({ dice: 1, focus: false });
    expect(plain.trace.map((s) => s.rule)).toEqual(['TOR.SUPPORT']);
    expect(support('tirador', 'tirador').value).toEqual({ dice: 2, focus: true });
    expect(support(null, 'tirador').value.dice).toBe(1);
  });

  it('Sombra por el Foco: la ganan quienes lo tienen como Foco, nunca el propio dañado', () => {
    const heroes = [
      { id: 'a', focus: 'b' },
      { id: 'b', focus: 'a' },
      { id: 'c', focus: 'b' },
      { id: 'd', focus: null },
    ];
    const out = focusShadow(heroes, 'b', 'wounded');
    expect(out.value).toEqual({ reason: 'wounded', heroIds: ['a', 'c'] });
    expect(out.trace.map((s) => s.rule)).toEqual(['TOR.FOCUS.SHADOW']);
    expect(focusShadow(heroes, 'd', 'madness').value.heroIds).toEqual([]);
  });
});

describe('TOR: papeles de viaje', () => {
  const roles = (r: Partial<TorJourneyRoles>): TorJourneyRoles => ({
    guide: [],
    hunter: [],
    lookout: [],
    scout: [],
    ...r,
  });

  it('el dado de Éxito elige el papel objetivo: 1-2 Explorador, 3-4 Vigía, 5-6 Cazador', () => {
    expect([1, 2, 3, 4, 5, 6].map(eventTargetRole)).toEqual([
      'scout',
      'scout',
      'lookout',
      'lookout',
      'hunter',
      'hunter',
    ]);
  });

  it('un reparto vale con un único Guía, todos los papeles cubiertos y nadie sin papel', () => {
    const ids = ['a', 'b', 'c'];
    expect(
      journeyRolesProblem(
        roles({ guide: ['a'], hunter: ['b'], lookout: ['c'], scout: ['b'] }),
        ids,
      ),
    ).toBeNull();
    expect(
      journeyRolesProblem(
        roles({ guide: ['a', 'b'], hunter: ['b'], lookout: ['c'], scout: ['c'] }),
        ids,
      ),
    ).toBe('guide');
    expect(journeyRolesProblem(roles({ guide: ['a'], hunter: ['b'], lookout: ['c'] }), ids)).toBe(
      'uncovered',
    );
    expect(
      journeyRolesProblem(
        roles({ guide: ['a'], hunter: ['a'], lookout: ['b'], scout: ['b'] }),
        ids,
      ),
    ).toBe('idle');
    expect(
      journeyRolesProblem(
        roles({ guide: ['x'], hunter: ['b'], lookout: ['c'], scout: ['a'] }),
        ids,
      ),
    ).toBe('unknown');
  });

  it('la propuesta da cada papel al que más sabe y no deja a nadie sin papel', () => {
    const heroes = [
      { id: 'a', skills: { travel: 3, hunting: 0, awareness: 1, explore: 1 } },
      { id: 'b', skills: { travel: 1, hunting: 3, awareness: 0, explore: 2 } },
      { id: 'c', skills: { travel: 0, hunting: 1, awareness: 3, explore: 0 } },
    ];
    const out = suggestJourneyRoles(heroes);
    expect(out).toEqual({ guide: ['a'], hunter: ['b'], lookout: ['c'], scout: ['b'] });
    expect(
      journeyRolesProblem(
        out,
        heroes.map((h) => h.id),
      ),
    ).toBeNull();
    // Con cuatro, uno por cabeza aunque uno sepa más de dos cosas.
    const four = suggestJourneyRoles([
      { id: 'a', skills: { travel: 3, hunting: 3, awareness: 3, explore: 3 } },
      { id: 'b', skills: {} },
      { id: 'c', skills: {} },
      { id: 'd', skills: {} },
    ]);
    expect(Object.values(four).flat().sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('TOR: sucesos de viaje según la Compañía', () => {
  it('en solitario, la tabla de Strider sin papel', () => {
    const { value } = journeyEvent(scriptedRng([5, 2]), 'wild');
    expect(value).toMatchObject({ group: false, role: null, targetDie: null, event: 'mishap' });
    expect(value.skill).toBe('explore');
  });

  it('en pareja, la tabla básica con la fila de detalle', () => {
    const { value, trace } = journeyEvent(scriptedRng([5, 2]), 'wild', null, 0, 'pair');
    expect(value).toMatchObject({ group: true, role: null, skill: 'explore' });
    expect(trace.map((s) => s.rule)).not.toContain('TOR.JOURNEY.TARGET');
  });

  it('con 3-4 héroes, el dado de Éxito elige el papel y su habilidad', () => {
    // Dado de objetivo 5 → Cazador; Proeza 1 → Desesperanza; fila 1 (sería Encuentro Notable).
    const { value, trace } = journeyEvent(scriptedRng([5, 1, 1]), 'wild', null, 0, 'company');
    expect(value).toMatchObject({
      group: true,
      role: 'hunter',
      targetDie: 5,
      event: 'despair',
      skill: 'hunting',
      noteworthyEncounter: false,
    });
    expect(trace.map((s) => s.rule)).toEqual([
      'DICE.ROLL',
      'TOR.JOURNEY.TARGET',
      'DICE.ROLL',
      'TOR.FEAT',
      'TOR.JOURNEY.EVENT',
      'DICE.ROLL',
      'TOR.JOURNEY.DETAIL',
    ]);
  });
});
