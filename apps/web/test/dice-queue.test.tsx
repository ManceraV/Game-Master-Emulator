import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OracleEvent } from '../src/lib/types.ts';
import { useDiceQueue } from '../src/three/dice/dice-overlay.tsx';
import {
  EFFECTS_KEY,
  getEffectsSetting,
  resetEffectsForTests,
  setEffectsSetting,
  useEffects3d,
} from '../src/three/effects.ts';
import { fateEvent } from './fixtures.ts';

type Actor = Partial<Pick<OracleEvent, 'actorId' | 'actorName' | 'actorType'>>;

const event = (seq: number, overrides: Actor = {}): OracleEvent =>
  fateEvent({ id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`, seq, ...overrides });

interface Props {
  scope: string;
  events: OracleEvent[];
  ready: boolean;
  active: boolean;
}

function setup(initial: Props) {
  return renderHook((props: Props) => useDiceQueue({ ...props, meId: 'user-1' }), {
    initialProps: initial,
  });
}

describe('cola de dados', () => {
  it('lo que había al abrir la Mesa no rueda; lo nuevo sí, y su tarjeta espera', () => {
    const old = [event(1), event(2)];
    const { result, rerender } = setup({ scope: 'a', events: old, ready: true, active: true });
    expect(result.current.current).toBeNull();

    const fresh = event(3);
    rerender({ scope: 'a', events: [...old, fresh], ready: true, active: true });
    expect(result.current.current?.eventIds).toEqual([fresh.id]);
    expect(result.current.current?.plan.dice.map((d) => d.kind)).toEqual(['tens', 'units']);
    expect(result.current.current?.who).toBeNull();
    expect(result.current.veiled.has(fresh.id)).toBe(true);

    // Al pararse los dados se ve la tarjeta; al irse, la cola avanza.
    act(() => {
      result.current.reveal(result.current.current?.id ?? '');
    });
    expect(result.current.veiled.has(fresh.id)).toBe(false);
    act(() => {
      result.current.next();
    });
    expect(result.current.current).toBeNull();
  });

  it('cargar tiradas más antiguas no las anima', () => {
    const { result, rerender } = setup({
      scope: 'a',
      events: [event(5)],
      ready: true,
      active: true,
    });
    rerender({ scope: 'a', events: [event(2), event(5)], ready: true, active: true });
    expect(result.current.current).toBeNull();
  });

  it('las tiradas de otra persona dicen quién tiró', () => {
    const { result, rerender } = setup({ scope: 'a', events: [], ready: true, active: true });
    rerender({
      scope: 'a',
      events: [event(1, { actorId: 'user-2', actorName: 'Ana' })],
      ready: true,
      active: true,
    });
    expect(result.current.current?.who).toBe('Ana preguntó');
  });

  it('sin efectos activos, o en otra aventura, no encola nada', () => {
    const { result, rerender } = setup({
      scope: 'a',
      events: [event(1)],
      ready: true,
      active: false,
    });
    rerender({ scope: 'a', events: [event(1), event(2)], ready: true, active: false });
    expect(result.current.current).toBeNull();
    // En otra aventura todo lo que hay al llegar es historia.
    rerender({ scope: 'b', events: [event(9)], ready: true, active: true });
    expect(result.current.current).toBeNull();
  });

  it('los eventos que llegan juntos se tiran juntos', () => {
    const { result, rerender } = setup({ scope: 'a', events: [], ready: true, active: true });
    rerender({ scope: 'a', events: [event(1), event(2)], ready: true, active: true });
    expect(result.current.current?.eventIds).toHaveLength(2);
    expect(result.current.current?.plan.dice).toHaveLength(4);
  });
});

describe('preferencia de efectos 3D', () => {
  beforeEach(() => {
    resetEffectsForTests(true);
  });

  it('por defecto es Automático y se guarda solo si cambia', () => {
    expect(getEffectsSetting()).toBe('auto');
    setEffectsSetting('off');
    expect(localStorage.getItem(EFFECTS_KEY)).toBe('off');
    setEffectsSetting('auto');
    expect(localStorage.getItem(EFFECTS_KEY)).toBeNull();
  });

  it('Automático los enciende con WebGL; Nunca los apaga', () => {
    const { result } = renderHook(() => useEffects3d());
    expect(result.current).toEqual({ setting: 'auto', active: true, unsupported: false });
    act(() => {
      setEffectsSetting('off');
    });
    expect(result.current.active).toBe(false);
  });

  it('sin WebGL 2 ni «Siempre» puede encenderlos', () => {
    resetEffectsForTests(false);
    setEffectsSetting('on');
    const { result } = renderHook(() => useEffects3d());
    expect(result.current).toEqual({ setting: 'on', active: false, unsupported: true });
  });
});
