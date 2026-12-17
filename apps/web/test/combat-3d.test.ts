import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OracleEvent } from '../src/lib/types.ts';
import type { CombatStageState, StageFoe, StageHero } from '../src/table/tor/combat-state.ts';
import { gesturesOf, useCombatPlayback } from '../src/three/combat/gestures.ts';
import { boardAspect, type Placement, stageLayout } from '../src/three/combat/layout.ts';
import { fateEvent } from './fixtures.ts';

// ── Datos ───────────────────────────────────────────────────────────────────

const hero = (id: string, over: Partial<StageHero> = {}): StageHero => ({
  id,
  name: `Héroe ${id}`,
  stance: 'open',
  state: 'fighting',
  endurance: 20,
  maxEndurance: 24,
  hope: 10,
  maxHope: 12,
  wounded: false,
  seizedBy: null,
  ...over,
});

const foe = (id: string, over: Partial<StageFoe> = {}): StageFoe => ({
  id,
  name: `Orco ${id}`,
  adversary: 'orc-soldier',
  family: 'orcs',
  status: 'active',
  endurance: 12,
  maxEndurance: 12,
  poolKind: 'hate',
  pool: 2,
  poolMax: 2,
  wounds: 0,
  might: 1,
  engagedWith: null,
  ranged: false,
  large: false,
  weary: false,
  ...over,
});

const stage = (heroes: StageHero[], foes: StageFoe[]): CombatStageState => ({
  round: 1,
  description: '',
  darkness: false,
  sunlight: false,
  fire: false,
  cramped: false,
  heroes,
  foes,
});

const at = (figures: Placement[], id: string): Placement => {
  const found = figures.find((f) => f.id === id);
  if (!found) throw new Error(`No está ${id}`);
  return found;
};

// ── Tablero ─────────────────────────────────────────────────────────────────

describe('tablero del combate 3D', () => {
  it('franjas en el orden del escenario 2D: enemigos, posturas y, si hay, los de fuera', () => {
    const one = stageLayout(stage([hero('a')], [foe('o1')]));
    expect(one.bands.map((b) => b.id)).toEqual([
      'enemies',
      'forward',
      'open',
      'defensive',
      'rearward',
    ]);
    const after = stageLayout(
      stage([hero('a', { stance: 'skirmish' })], [foe('o1', { status: 'defeated' })]),
    );
    expect(after.bands.map((b) => b.id)).toEqual([
      'enemies',
      'forward',
      'open',
      'defensive',
      'rearward',
      'skirmish',
      'out',
    ]);
    // De atrás adelante, sin huecos.
    for (const [i, band] of after.bands.entries()) {
      const prev = after.bands[i - 1];
      if (prev) expect(band.z - band.depth / 2).toBeCloseTo(prev.z + prev.depth / 2);
    }
  });

  it('cada héroe con sus enemigos trabados a la derecha, mirándose', () => {
    const { figures } = stageLayout(
      stage(
        [hero('a', { stance: 'forward' })],
        [foe('o1', { engagedWith: 'a' }), foe('o2', { engagedWith: 'a' }), foe('o3')],
      ),
    );
    const a = at(figures, 'a');
    const o1 = at(figures, 'o1');
    const o2 = at(figures, 'o2');
    expect([a.band, o1.band, o2.band]).toEqual(['forward', 'forward', 'forward']);
    expect(o1.z).toBeCloseTo(a.z);
    expect(o1.x).toBeGreaterThan(a.x);
    expect(o2.x).toBeGreaterThan(o1.x);
    // El héroe mira a la derecha (+x) y ellos a la izquierda.
    expect(Math.sin(a.yaw)).toBeGreaterThan(0.5);
    expect(Math.sin(o1.yaw)).toBeLessThan(-0.5);
    // El que no está trabado espera al fondo.
    const o3 = at(figures, 'o3');
    expect(o3.band).toBe('enemies');
    expect(o3.z).toBeLessThan(a.z);
  });

  it('si no caben, siguen en otra fila sin pisarse', () => {
    const foes = Array.from({ length: 7 }, (_, i) => foe(`o${String(i)}`));
    const { figures } = stageLayout(stage([hero('a')], foes));
    const rows = new Set(foes.map((f) => at(figures, f.id).z));
    expect(rows.size).toBe(3);
    for (const z of rows) {
      const xs = figures
        .filter((f) => f.z === z)
        .map((f) => f.x)
        .sort((p, q) => p - q);
      expect(xs.length).toBeLessThanOrEqual(3);
      for (let i = 1; i < xs.length; i += 1) {
        expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThanOrEqual(0.99);
      }
    }
  });

  it('caídos, huidos y quien se fue: cada uno con su postura', () => {
    const { figures } = stageLayout(
      stage(
        [hero('a', { state: 'dying' }), hero('b', { state: 'left' })],
        [
          foe('o1', { status: 'slain' }),
          foe('o2', { status: 'fled' }),
          foe('o3', { family: 'wolves' }),
          foe('t', { family: 'trolls', large: true }),
          foe('x', { family: null }),
        ],
      ),
    );
    expect(at(figures, 'a')).toMatchObject({ band: 'open', pose: 'down' });
    expect(at(figures, 'b')).toMatchObject({ band: 'out', pose: 'gone' });
    expect(at(figures, 'o1')).toMatchObject({ band: 'out', pose: 'fallen' });
    expect(at(figures, 'o2')).toMatchObject({ band: 'out', pose: 'gone' });
    expect(at(figures, 'o3').kind).toBe('wolves');
    expect(at(figures, 't')).toMatchObject({ kind: 'trolls', large: true });
    // Un adversario inventado, sin familia, se talla como un hombre.
    expect(at(figures, 'x').kind).toBe('men');
  });

  it('que aparezca la franja de los de fuera no mueve a nadie más', () => {
    const before = stageLayout(stage([hero('a')], [foe('o1'), foe('o2', { engagedWith: 'a' })]));
    const after = stageLayout(
      stage(
        [hero('a')],
        [foe('o1'), foe('o2', { engagedWith: 'a' }), foe('o3', { status: 'defeated' })],
      ),
    );
    for (const id of ['a', 'o1', 'o2']) {
      expect(at(after.figures, id)).toMatchObject({
        x: at(before.figures, id).x,
        z: at(before.figures, id).z,
      });
    }
  });

  it('el recuadro tiene una proporción razonable aunque haya mucha gente', () => {
    const small = stageLayout(stage([hero('a')], [foe('o1')]));
    const crowd = stageLayout(
      stage(
        Array.from({ length: 6 }, (_, i) => hero(`h${String(i)}`)),
        Array.from({ length: 10 }, (_, i) => foe(`o${String(i)}`)),
      ),
    );
    for (const layout of [small, crowd]) {
      expect(boardAspect(layout)).toBeGreaterThanOrEqual(0.75);
      expect(boardAspect(layout)).toBeLessThanOrEqual(1.9);
    }
    expect(boardAspect(crowd)).toBeLessThan(boardAspect(small));
  });
});

// ── Gestos ──────────────────────────────────────────────────────────────────

const id = (seq: number) => `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;

function tor(value: object, seq = 1, rolls = 0): OracleEvent {
  return {
    ...fateEvent({ id: id(seq), seq }),
    kind: 'systemRoll',
    input: { action: (value as { action: string }).action },
    value,
    rolls: Array.from({ length: rolls }, () => ({ sides: 6, result: 3, purpose: 'tor.success' })),
  } as unknown as OracleEvent;
}

const ref = (foeId: string) => ({ id: foeId, adversary: 'orc-soldier', name: 'Orco', ordinal: 1 });

const attack = (over: object = {}, seq = 1) =>
  tor(
    {
      action: 'combatAttack',
      heroId: 'a',
      foe: ref('o1'),
      weapon: 'sword',
      escape: false,
      damage: 5,
      change: {
        endurance: { from: 12, to: 7 },
        pool: { from: 2, to: 2 },
        wounds: 0,
        status: 'active',
      },
      ...over,
    },
    seq,
    2,
  );

describe('gestos', () => {
  it('un ataque es una embestida (o un disparo) que acierta o falla', () => {
    expect(gesturesOf(attack())).toEqual([
      { kind: 'strike', actor: 'a', target: 'o1', hit: true, ranged: false },
    ]);
    expect(gesturesOf(attack({ weapon: 'bow', damage: 0, change: null }))).toEqual([
      { kind: 'strike', actor: 'a', target: 'o1', hit: false, ranged: true },
    ]);
    expect(gesturesOf(attack({ escape: true, foe: null }))).toEqual([{ kind: 'flee', actor: 'a' }]);
    const foeAttack = tor({
      action: 'combatFoeAttack',
      foe: ref('o2'),
      heroId: 'a',
      ranged: true,
      damage: 0,
      wound: null,
    });
    expect(gesturesOf(foeAttack)).toEqual([
      { kind: 'strike', actor: 'o2', target: 'a', hit: false, ranged: true },
    ]);
  });

  it('habilidades terribles, tareas; y nada para lo que no es del combate', () => {
    const fell = tor({
      action: 'combatFell',
      foe: ref('t'),
      heroes: [{ heroId: 'a' }, { heroId: 'b' }],
    });
    expect(gesturesOf(fell)).toEqual([{ kind: 'fell', actor: 't', targets: ['a', 'b'] }]);
    expect(gesturesOf(tor({ action: 'combatTask', heroId: 'b' }))).toEqual([
      { kind: 'task', actor: 'b' },
    ]);
    expect(gesturesOf(tor({ action: 'combatStance', changes: [] }))).toEqual([]);
    expect(gesturesOf(fateEvent({ id: id(9), seq: 9 }))).toEqual([]);
    const undone = { ...attack(), retconnedBy: { eventId: id(10), reason: 'error' } };
    expect(gesturesOf(undone as OracleEvent)).toEqual([]);
  });
});

// ── Lo que enseña el tablero ────────────────────────────────────────────────

interface PlaybackProps {
  state: CombatStageState;
  events: OracleEvent[];
  veiled: ReadonlySet<string>;
}

describe('el tablero espera a los dados', () => {
  const before = stage([hero('a')], [foe('o1', { engagedWith: 'a' })]);
  const afterHit = stage([hero('a')], [foe('o1', { engagedWith: 'a', status: 'defeated' })]);
  const history: OracleEvent[] = [fateEvent({ id: id(1), seq: 1 })];

  function setup() {
    return renderHook((props: PlaybackProps) => useCombatPlayback(props), {
      initialProps: { state: before, events: history, veiled: new Set<string>() },
    });
  }

  it('lo que había al abrir el combate no se anima', () => {
    const { result } = setup();
    expect(result.current).toEqual({ shown: before, batch: null, holding: false });
  });

  it('mientras ruedan, no adelanta quién cae; cuando paran, llegan los gestos y el estado', () => {
    const { result, rerender } = setup();
    const hit = attack({ change: { status: 'defeated' } }, 2);
    // Llega la jugada: sus dados ruedan.
    rerender({ state: before, events: [...history, hit], veiled: new Set([hit.id]) });
    expect(result.current.holding).toBe(true);
    // La Compañía ya trae al orco derrotado, pero el tablero no lo dice todavía.
    rerender({ state: afterHit, events: [...history, hit], veiled: new Set([hit.id]) });
    expect(result.current.shown).toBe(before);
    expect(result.current.batch).toBeNull();
    // Paran los dados.
    rerender({ state: afterHit, events: [...history, hit], veiled: new Set() });
    expect(result.current.shown).toBe(afterHit);
    expect(result.current.batch).toEqual({
      n: 1,
      gestures: [{ kind: 'strike', actor: 'a', target: 'o1', hit: true, ranged: false }],
    });
    // Repintar no repite la tanda.
    rerender({ state: afterHit, events: [...history, hit], veiled: new Set() });
    expect(result.current.batch?.n).toBe(1);
  });

  it('sin dados (cambiar de postura), el tablero sigue al estado sin esperar', () => {
    const { result, rerender } = setup();
    const moved = stage([hero('a', { stance: 'forward' })], before.foes);
    const stance = tor({ action: 'combatStance', changes: [] }, 2);
    rerender({ state: moved, events: [...history, stance], veiled: new Set() });
    expect(result.current).toEqual({ shown: moved, batch: null, holding: false });
  });
});
