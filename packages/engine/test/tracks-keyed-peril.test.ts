import { describe, expect, it } from 'vitest';
import {
  addProgress,
  adjustKeyedCounter,
  consumeKeyedScene,
  createPerilState,
  createProgressTrack,
  discoveryCheck,
  evaluateKeyedScenes,
  type KeyedScene,
  lookupDiscovery,
  type ProgressTrack,
  scriptedRng,
  spendPerilPoint,
  startPlaySession,
  startSceneForTrack,
} from '../src/index.ts';

const withPoints = (track: ProgressTrack, points: number): ProgressTrack => ({ ...track, points });

describe('Thread Progress Track (p. 132–135)', () => {
  it('fases con casilla: length/5 − 1', () => {
    expect(createProgressTrack(10).flashpointInPhase).toHaveLength(1);
    expect(createProgressTrack(15).flashpointInPhase).toHaveLength(2);
    expect(createProgressTrack(20).flashpointInPhase).toHaveLength(3);
    expect(() => createProgressTrack(12 as never)).toThrow();
  });

  it('cruzar un fin de fase sin Flashpoint lo dispara', () => {
    const { value } = addProgress(withPoints(createProgressTrack(15), 4), {
      kind: 'progress',
      points: 2,
    });
    expect(value.track.points).toBe(6);
    expect(value.triggeredFlashpointPhases).toEqual([0]);
    expect(value.track.flashpointInPhase).toEqual([true, false]);
  });

  it('ejemplo de la p. 135: Flashpoint de 4 a 6 puntos no dispara otro', () => {
    const { value } = addProgress(withPoints(createProgressTrack(10), 4), {
      kind: 'flashpoint',
      points: 2,
    });
    expect(value.triggeredFlashpointPhases).toEqual([]);
    expect(value.track.flashpointInPhase).toEqual([true]);
  });

  it('el Flashpoint disparado suma +2 al ocurrir sin marcar otra fase', () => {
    const { value } = addProgress(
      { ...withPoints(createProgressTrack(15), 6), flashpointInPhase: [true, false] },
      { kind: 'triggeredFlashpoint', points: 2 },
    );
    expect(value.track).toMatchObject({ points: 8, flashpointInPhase: [true, false] });
  });

  it('al llegar al final concluye y no admite más progreso', () => {
    const { value } = addProgress(withPoints(createProgressTrack(10), 9), {
      kind: 'progress',
      points: 2,
    });
    expect(value).toMatchObject({ concluded: true, track: { points: 10, status: 'concluded' } });
    expect(() => addProgress(value.track, { kind: 'progress', points: 2 })).toThrow(/concluyó/);
    expect(() => addProgress(createProgressTrack(10), { kind: 'progress', points: 0 })).toThrow();
  });

  it('un salto grande puede disparar varias fases', () => {
    const { value } = addProgress(withPoints(createProgressTrack(20), 4), {
      kind: 'track',
      points: 7,
    });
    expect(value.triggeredFlashpointPhases).toEqual([0, 1]);
  });
});

describe('Discovery Check (p. 136–138)', () => {
  it('tabla de descubrimientos (p. 219)', () => {
    expect(
      [1, 9, 10, 11, 14, 15, 17, 18, 19, 20, 24, 25, 40].map((t) => lookupDiscovery(t)),
    ).toEqual([
      { kind: 'progress', points: 2 },
      { kind: 'progress', points: 2 },
      { kind: 'flashpoint', points: 2 },
      { kind: 'track', points: 1 },
      { kind: 'track', points: 1 },
      { kind: 'progress', points: 3 },
      { kind: 'progress', points: 3 },
      { kind: 'flashpoint', points: 3 },
      { kind: 'track', points: 2 },
      { kind: 'strengthenProgress', points: 1 },
      { kind: 'strengthenProgress', points: 1 },
      { kind: 'strengthenProgress', points: 2 },
      { kind: 'strengthenProgress', points: 2 },
    ]);
  });

  it('ejemplo del libro: 6 puntos, 1d10 + 6 = 8 → Progress +2', () => {
    // 50/50 con CF 5 → Sí con ≤ 50. Luego d10 = 2.
    const track = { ...withPoints(createProgressTrack(15), 6), flashpointInPhase: [true, false] };
    const { value } = discoveryCheck(scriptedRng([30, 2]), track, {
      odds: 'fiftyFifty',
      chaosFactor: 5,
    });
    expect(value.discoveries).toEqual([{ roll: 2, total: 8, kind: 'progress', points: 2 }]);
    expect(value.track.points).toBe(8);
  });

  it('Sí excepcional: dos tiradas combinadas', () => {
    const { value } = discoveryCheck(scriptedRng([3, 1, 1]), createProgressTrack(20), {
      odds: 'fiftyFifty',
      chaosFactor: 5,
    });
    expect(value.discoveries).toHaveLength(2);
    expect(value.track.points).toBe(4);
  });

  it('No: nada; No excepcional: bloquea hasta la siguiente escena', () => {
    expect(
      discoveryCheck(scriptedRng([60]), createProgressTrack(10), {
        odds: 'fiftyFifty',
        chaosFactor: 5,
      }).value.discoveries,
    ).toEqual([]);
    const blocked = discoveryCheck(scriptedRng([95]), createProgressTrack(10), {
      odds: 'fiftyFifty',
      chaosFactor: 5,
    }).value.track;
    expect(blocked.discoveryBlockedThisScene).toBe(true);
    expect(() =>
      discoveryCheck(scriptedRng([1]), blocked, { odds: 'likely', chaosFactor: 5 }),
    ).toThrow(/escena/);
    expect(startSceneForTrack(blocked).discoveryBlockedThisScene).toBe(false);
  });

  it('exige probabilidad ≥ 50/50 y track activo', () => {
    expect(() =>
      discoveryCheck(scriptedRng([1]), createProgressTrack(10), {
        odds: 'unlikely',
        chaosFactor: 5,
      }),
    ).toThrow(/50\/50/);
    const done: ProgressTrack = { ...createProgressTrack(10), points: 10, status: 'concluded' };
    expect(() =>
      discoveryCheck(scriptedRng([1]), done, { odds: 'likely', chaosFactor: 5 }),
    ).toThrow(/concluyó/);
  });

  it('si el primer descubrimiento concluye el track, el segundo no se aplica', () => {
    const { value } = discoveryCheck(
      scriptedRng([1, 10, 10]),
      withPoints(createProgressTrack(10), 9),
      {
        odds: 'fiftyFifty',
        chaosFactor: 5,
      },
    );
    expect(value).toMatchObject({ concluded: true, track: { points: 10 } });
  });
});

describe('Keyed Scenes (p. 149–152)', () => {
  const horror: KeyedScene = {
    id: 'horror',
    trigger: { counter: { value: 4, threshold: 5 }, diceCheck: { sides: 10, atMost: 3 } },
    status: 'armed',
    repeatable: true,
  };

  it('no se evalúa hasta llegar al umbral; luego necesita la tirada', () => {
    expect(evaluateKeyedScenes(scriptedRng([]), [horror]).value.triggeredIds).toEqual([]);
    const ready = adjustKeyedCounter(horror, 1).value;
    expect(evaluateKeyedScenes(scriptedRng([4]), [ready]).value.triggeredIds).toEqual([]);
    const { value } = evaluateKeyedScenes(scriptedRng([2]), [ready]);
    expect(value.triggeredIds).toEqual(['horror']);
    expect(value.scenes[0]?.status).toBe('triggered');
  });

  it('el contador no baja de 0 y exige contador', () => {
    expect(adjustKeyedCounter(horror, -10).value.trigger.counter?.value).toBe(0);
    expect(() => adjustKeyedCounter({ ...horror, trigger: {} }, 1)).toThrow();
  });

  it('solo contador o solo dado', () => {
    const counterOnly: KeyedScene = {
      id: 'zombies',
      trigger: { counter: { value: 3, threshold: 3 } },
      status: 'armed',
      repeatable: false,
    };
    const diceOnly: KeyedScene = {
      id: 'monster',
      trigger: { diceCheck: { sides: 6, atMost: 1 } },
      status: 'armed',
      repeatable: true,
    };
    const manual: KeyedScene = { id: 'manual', trigger: {}, status: 'armed', repeatable: false };
    expect(
      evaluateKeyedScenes(scriptedRng([1]), [counterOnly, diceOnly, manual]).value.triggeredIds,
    ).toEqual(['zombies', 'monster']);
  });

  it('al consumirla se rearma o se gasta', () => {
    const triggered = { ...horror, status: 'triggered' as const };
    expect(consumeKeyedScene(triggered)).toMatchObject({
      status: 'armed',
      trigger: { counter: { value: 0 } },
    });
    expect(consumeKeyedScene({ ...triggered, repeatable: false }).status).toBe('spent');
    expect(
      consumeKeyedScene({ ...triggered, trigger: { diceCheck: { sides: 6, atMost: 1 } } }).status,
    ).toBe('armed');
    expect(() => consumeKeyedScene(horror)).toThrow();
  });
});

describe('Peril Points (p. 170)', () => {
  it('se gastan y se reponen por sesión si así se configuró', () => {
    let state = createPerilState(2, true);
    state = spendPerilPoint(state).value;
    state = spendPerilPoint(state).value;
    expect(() => spendPerilPoint(state)).toThrow(/No quedan/);
    expect(startPlaySession(state).value.remaining).toBe(2);
    expect(startPlaySession(createPerilState(2, false)).value.remaining).toBe(2);
    expect(startPlaySession({ ...createPerilState(2, false), remaining: 0 }).value.remaining).toBe(
      0,
    );
    expect(() => createPerilState(-1)).toThrow();
  });
});
