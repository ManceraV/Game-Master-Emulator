import { describe, expect, it } from 'vitest';
import {
  HARM_AT_ZERO,
  journeyDays,
  marchStep,
  scriptedRng,
  sourceOfInjury,
  takeRest,
  TOR_HARM_SOURCES,
  type TorHarmedHero,
  type TorHexTerrain,
  type TorRestingHero,
  type TorRestInput,
  type TorVirtue,
} from '../src/index.ts';

const rng = (...values: number[]) => scriptedRng(values);

const resting = (o: Partial<TorRestingHero> = {}): TorRestingHero => ({
  id: 'a',
  name: 'A',
  strength: 4,
  wisdom: 2,
  virtues: [],
  endurance: 5,
  maxEndurance: 24,
  hope: 3,
  maxHope: 10,
  fatigue: 2,
  wounded: false,
  ...o,
});

const rest = (o: Partial<TorRestInput>, heroes: TorRestingHero[]) =>
  takeRest({ kind: 'short', refuge: false, ...o, heroes }).value;

describe('TOR: descansos', () => {
  it('corto: Aguante igual a FUERZA; Herido, nada', () => {
    expect(rest({}, [resting()]).heroes[0]?.endurance).toEqual({ from: 5, to: 9 });
    expect(rest({}, [resting({ wounded: true })]).heroes[0]?.endurance.to).toBe(5);
    expect(rest({}, [resting({ endurance: 22 })]).heroes[0]?.endurance.to).toBe(24);
  });

  it('prolongado: todo el Aguante; Herido, FUERZA. A 0 de Esperanza, 1', () => {
    const value = rest({ kind: 'prolonged' }, [
      resting({ hope: 0 }),
      resting({ id: 'b', wounded: true }),
    ]);
    expect(value.heroes[0]).toMatchObject({
      endurance: { from: 5, to: 24 },
      hope: { from: 0, to: 1 },
      fatigue: { from: 2, to: 2 },
    });
    expect(value.heroes[1]?.endurance.to).toBe(9);
    expect(value.heroes[1]?.hope).toEqual({ from: 3, to: 3 });
  });

  it('en un refugio seguro, dormir quita 1 de Fatiga', () => {
    const at = (kind: 'short' | 'prolonged') =>
      rest({ kind, refuge: true }, [resting()]).heroes[0]?.fatigue.to;
    expect(at('prolonged')).toBe(1);
    expect(at('short')).toBe(2);
  });

  it('puntos de Comunidad: 1 de Esperanza cada uno, si cabe', () => {
    const value = rest({ fellowship: { a: 2, b: 1 } }, [resting(), resting({ id: 'b' })]);
    expect(value.fellowship).toBe(3);
    expect(value.heroes.map((h) => h.hope.to)).toEqual([5, 4]);
    expect(() => rest({ fellowship: { a: 8 } }, [resting()])).toThrow(/no le cabe/);
  });

  it('Virtudes al descansar', () => {
    const has = (...virtues: TorVirtue[]) => resting({ virtues });
    // Cram: toda la Compañía suma la SABIDURÍA de quien lo lleva.
    const cram = rest({}, [has('cram'), resting({ id: 'b' })]);
    expect(cram.heroes.map((h) => h.endurance.to)).toEqual([11, 11]);
    expect(cram.heroes[1]?.virtues).toEqual(['cram']);
    expect(
      rest({}, [has('cram'), resting({ id: 'b', wounded: true })]).heroes[1]?.endurance.to,
    ).toBe(5);
    // Sueños élficos: un Descanso Corto cuenta como Prolongado.
    expect(rest({ refuge: true }, [has('elvish-dreams')]).heroes[0]).toMatchObject({
      endurance: { to: 24 },
      fatigue: { to: 1 },
      virtues: ['elvish-dreams'],
    });
    // Duro como raíces viejas: el doble de FUERZA.
    expect(rest({}, [has('tough-as-old-tree-roots')]).heroes[0]?.endurance.to).toBe(13);
    // El arte de fumar: 1 más cuando recupera Esperanza.
    const smoker = rest({ fellowship: { a: 1 } }, [has('the-art-of-smoking')]).heroes[0];
    expect(smoker).toMatchObject({ hope: { to: 5 }, virtues: ['the-art-of-smoking'] });
    expect(rest({}, [has('the-art-of-smoking')]).heroes[0]?.hope.to).toBe(3);
  });
});

const victim = (o: Partial<TorHarmedHero> = {}): TorHarmedHero => ({
  id: 'a',
  name: 'A',
  virtues: [],
  endurance: 12,
  maxHope: 10,
  wounded: false,
  injuryDays: null,
  highDestiny: false,
  ...o,
});

describe('TOR: daño fuera de combate', () => {
  it('el nivel dice cómo se tira el dado', () => {
    const moderate = sourceOfInjury(rng(3, 7), victim(), 'falling', 'moderate').value;
    // Favorecida es quedarse con lo que menos duele: aquí, el número más bajo.
    expect(moderate).toMatchObject({ feat: { mode: 'favoured', kept: 3 }, endurance: { to: 9 } });
    const severe = sourceOfInjury(rng(3), victim(), 'fire', 'severe').value;
    expect(severe).toMatchObject({ feat: { mode: 'normal' }, endurance: { to: 9 }, wound: null });
    const worse = sourceOfInjury(rng(3, 7), victim(), 'cold', 'grievous').value;
    expect(worse).toMatchObject({ feat: { mode: 'illFavoured', kept: 7 }, endurance: { to: 5 } });
    const grievous = sourceOfInjury(rng(11, 4), victim(), 'cold', 'grievous').value;
    expect(grievous).toMatchObject({ feat: { kept: 'eye' }, endurance: { to: 0 }, dying: true });
  });

  it('la runa lo deja ileso', () => {
    const value = sourceOfInjury(rng(12), victim({ endurance: 0 }), 'poison', 'severe').value;
    expect(value).toMatchObject({ unharmed: true, dying: false, endurance: { from: 0, to: 0 } });
  });

  it('a 0 de Aguante: Herido por caída o fuego; moribundo por lo demás', () => {
    for (const source of TOR_HARM_SOURCES) {
      const value = sourceOfInjury(rng(11, 6), victim(), source, 'severe').value;
      if (HARM_AT_ZERO[source] === 'dying') {
        expect(value).toMatchObject({ dying: true, wound: null, wounded: false });
      } else {
        expect(value).toMatchObject({
          dying: false,
          wound: 'severe',
          injuryDays: 6,
          wounded: true,
        });
      }
    }
  });

  it('una segunda Herida lo deja moribundo, salvo «Alto destino»', () => {
    const hurt = { wounded: true, injuryDays: 3, endurance: 2 };
    expect(sourceOfInjury(rng(8), victim(hurt), 'fire', 'severe').value).toMatchObject({
      wound: 'dying',
      dying: true,
    });
    expect(
      sourceOfInjury(rng(8), victim({ ...hurt, highDestiny: true }), 'fire', 'severe').value,
    ).toMatchObject({ wound: 'severe', injuryDays: 3, dying: false, virtues: ['high-destiny'] });
  });

  it('«Duro como raíces viejas»: la mejor de dos en la gravedad', () => {
    const hobbit = victim({ endurance: 1, virtues: ['tough-as-old-tree-roots'] });
    // Entre 8 y 2 días, los 2.
    expect(sourceOfInjury(rng(5, 8, 2), hobbit, 'falling', 'severe').value.injuryDays).toBe(2);
    expect(sourceOfInjury(rng(5, 11, 12), hobbit, 'falling', 'severe').value).toMatchObject({
      wound: 'moderate',
      virtues: ['tough-as-old-tree-roots'],
    });
  });
});

describe('TOR: marcha forzada', () => {
  const terrain: TorHexTerrain[] = ['open', 'open', 'hard', 'road', 'open', 'open'];

  it('medio día por hexágono; el terreno difícil sigue costando un día de más', () => {
    expect(journeyDays(terrain, 0, 6)).toBe(7);
    expect(journeyDays(terrain, 0, 6, { forced: true })).toBe(4);
  });

  it('1 de Fatiga por cada día de marcha forzada, y no se suma al caballo', () => {
    const state = { hexes: 6, progress: 0, legs: [6], terrain, season: 'summer' as const };
    const roll = { success: true, icons: 1 };
    expect(marchStep({ ...state, forced: true }, roll)).toMatchObject({
      to: 4,
      days: 3,
      fatigue: 3,
    });
    expect(marchStep({ ...state, forced: true, mounted: true }, roll).days).toBe(3);
    expect(marchStep({ ...state, mounted: true }, roll)).toMatchObject({ days: 3, fatigue: 0 });
    expect(marchStep(state, roll)).toMatchObject({ days: 5, fatigue: 0 });
  });
});
