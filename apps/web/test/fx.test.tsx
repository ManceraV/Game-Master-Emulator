import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOf } from '@gme/content';
import { cuesOf, type FxCue, wordsOf } from '../src/fx/cues.ts';
import { FxLayer, type QueuedFx, useFxQueue } from '../src/fx/fx-layer.tsx';
import type { OracleEvent } from '../src/lib/types.ts';
import { FX_KEY, resetEffectsForTests, setFxSetting, useSpecialFx } from '../src/three/effects.ts';
import { fateEvent } from './fixtures.ts';

const { playFx } = vi.hoisted(() => ({ playFx: vi.fn() }));
vi.mock('../src/fx/scene.ts', () => ({ playFx }));

type Answer = Extract<OracleEvent, { kind: 'fateQuestion' }>['value']['answer'];

const fate = (seq: number, answer: Answer, extra: Partial<OracleEvent> = {}): OracleEvent => {
  const base = fateEvent();
  return { ...base, id: `f${seq}`, seq, value: { ...base.value, answer }, ...extra } as OracleEvent;
};

/** Evento de otro tipo con solo lo que miran los efectos. */
const eventOf = (kind: string, value: object, seq = 8): OracleEvent =>
  ({ ...fateEvent(), id: `${kind}-${seq}`, seq, kind, value }) as unknown as OracleEvent;
const tor = (value: object, seq = 8): OracleEvent => eventOf('systemRoll', value, seq);

describe('qué efecto merece cada suceso', () => {
  it.each([
    ['exceptionalYes', 'triumph'],
    ['yes', 'success'],
    ['no', 'failure'],
    ['exceptionalNo', 'disaster'],
  ] as const)('la respuesta %s da %s', (answer, sign) => {
    expect(signOf(fate(1, answer))).toBe(sign);
  });

  it.each([
    ['éxito', { kept: 7 }, true, 'success', 'success'],
    ['gran éxito', { kept: 7 }, true, 'great', 'triumph'],
    ['fracaso', { kept: 7 }, false, null, 'failure'],
    ['la runa manda sobre el éxito', { kept: 'rune' }, true, 'extraordinary', 'rune'],
    ['el Ojo manda aunque salga bien', { kept: 'eye' }, true, 'success', 'eye'],
    ['sin dado de Proeza', null, true, 'success', 'success'],
  ] as const)('tirada de un héroe: %s', (_, feat, success, degree, sign) => {
    expect(signOf(tor({ action: 'roll', feat, success, degree }))).toBe(sign);
    expect(signOf(tor({ action: 'combatAttack', roll: { feat, success, degree } }))).toBe(sign);
  });

  it.each([
    ['falla', { success: false, feat: { kept: 3 } }, null, 'success'],
    ['acierta', { success: true, feat: { kept: 8 } }, null, 'failure'],
    ['acierta con el Ojo', { success: true, feat: { kept: 'eye' } }, {}, 'eye'],
    ['hiere', { success: true, feat: { kept: 10 } }, {}, 'disaster'],
  ] as const)('el ataque de un enemigo que %s', (_, roll, wound, sign) => {
    expect(signOf(tor({ action: 'combatFoeAttack', roll, wound }))).toBe(sign);
  });

  it('las tablas de The One Ring', () => {
    expect(signOf(tor({ action: 'telling', face: 4, answer: 'yes' }))).toBe('success');
    expect(signOf(tor({ action: 'telling', face: 'eye', answer: 'no' }))).toBe('eye');
    expect(signOf(tor({ action: 'fortune', table: 'fortune' }))).toBe('triumph');
    expect(signOf(tor({ action: 'fortune', table: 'illFortune' }))).toBe('disaster');
    expect(signOf(tor({ action: 'revelation' }))).toBe('eye');
    expect(signOf(tor({ action: 'journeyEvent', face: 5 }))).toBeNull();
    expect(signOf(tor({ action: 'stance' }))).toBeNull();
  });

  it('las palabras de inspiración, con lo que evocan', () => {
    const meaning = eventOf('meaning', { words: ['Quemar', 'Oculto'] });
    expect(wordsOf(meaning, 'es')).toEqual([
      { text: 'Quemar', theme: 'fire' },
      { text: 'Oculto', theme: 'shadow' },
    ]);
    expect(wordsOf(eventOf('randomEvent', { meaning: null }), 'es')).toEqual([]);
    const pair = (a: string, b: string) => ({ words: [a, b] });
    const fourW = wordsOf(
      eventOf('fourW', {
        who: pair('Zzz', 'Quemar'),
        what: pair('Zzz', 'Yyy'),
        where: pair('Oculto', 'Quemar'),
        why: pair('Zzz', 'Oculto'),
      }),
      'es',
    );
    expect(fourW.map((w) => w.theme)).toEqual(['fire', null, 'shadow', 'shadow']);
    expect(fourW[0]?.text).toBe('Zzz · Quemar');
  });

  it('de varios sucesos a la vez: el signo que más pesa y luego las palabras', () => {
    const events = [
      fate(1, 'exceptionalNo'),
      tor({ action: 'telling', face: 'rune', answer: 'yes' }, 2),
      eventOf('meaning', { words: ['Quemar'] }, 3),
    ];
    expect(cuesOf(events, 'es')).toEqual([
      { kind: 'sign', sign: 'rune' },
      { kind: 'words', words: [{ text: 'Quemar', theme: 'fire' }] },
    ]);
  });

  it('una jugada deshecha no da efecto', () => {
    expect(
      cuesOf([fate(1, 'yes', { retconnedBy: { eventId: 'otro', reason: 'No pasó' } })], 'es'),
    ).toEqual([]);
  });
});

describe('cola de efectos', () => {
  const NONE: ReadonlySet<string> = new Set();
  const base = { scope: 'a1', ready: true, veiled: NONE, active: true, locale: 'es' as const };
  const cueOf = (fx: QueuedFx | null): FxCue | null => fx?.cue ?? null;

  it('lo que ya estaba es historia; lo nuevo, en orden y como mucho tres', () => {
    const { result, rerender } = renderHook((props) => useFxQueue(props), {
      initialProps: { ...base, events: [fate(1, 'exceptionalNo')] },
    });
    expect(result.current.current).toBeNull();

    const events = [fate(1, 'exceptionalNo')];
    for (const [seq, answer] of [
      [2, 'yes'],
      [3, 'no'],
      [4, 'exceptionalYes'],
      [5, 'exceptionalNo'],
    ] as const) {
      events.push(fate(seq, answer));
      rerender({ ...base, events: [...events] });
    }
    const seen: string[] = [];
    while (result.current.current) {
      const cue = cueOf(result.current.current);
      seen.push(cue?.kind === 'sign' ? cue.sign : 'palabras');
      act(result.current.next);
    }
    expect(seen).toEqual(['failure', 'triumph', 'disaster']);
  });

  it('espera a que paren los dados', () => {
    const { result, rerender } = renderHook((props) => useFxQueue(props), {
      initialProps: { ...base, events: [fate(1, 'yes')] },
    });
    const events = [fate(1, 'yes'), fate(2, 'no')];
    rerender({ ...base, events, veiled: new Set(['f2']) });
    expect(result.current.current).toBeNull();
    rerender({ ...base, events });
    expect(cueOf(result.current.current)).toEqual({ kind: 'sign', sign: 'failure' });
  });

  it('apagados no se guardan para cuando se enciendan', () => {
    const { result, rerender } = renderHook((props) => useFxQueue(props), {
      initialProps: { ...base, active: false, events: [fate(1, 'yes')] },
    });
    const events = [fate(1, 'yes'), fate(2, 'no')];
    rerender({ ...base, active: false, events });
    rerender({ ...base, events });
    expect(result.current.current).toBeNull();
  });

  it('al cambiar de aventura se olvida lo pendiente', () => {
    const { result, rerender } = renderHook((props) => useFxQueue(props), {
      initialProps: { ...base, events: [fate(1, 'yes')] },
    });
    rerender({ ...base, events: [fate(1, 'yes'), fate(2, 'no')] });
    expect(result.current.current).not.toBeNull();
    rerender({ ...base, scope: 'a2', events: [fate(9, 'no')] });
    expect(result.current.current).toBeNull();
  });
});

describe('capa de efectos', () => {
  const fx: QueuedFx = { id: 'x', cue: { kind: 'sign', sign: 'eye' } };
  const stop = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    stop.mockReset();
    playFx.mockReset();
    playFx.mockImplementation((_canvas: unknown, _cue: unknown, o: { onStart: () => void }) => {
      o.onStart();
      return stop;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const settle = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it('deja ver los dados, pinta y se va con un clic, que sigue llegando a lo de abajo', async () => {
    const onDone = vi.fn();
    const onClick = vi.fn();
    render(
      <>
        <button onPointerDown={onClick}>Debajo</button>
        <FxLayer fx={fx} still={false} onDone={onDone} />
      </>,
    );
    const layer = screen.getByTestId('fx-layer');
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer).toHaveAttribute('data-cue', 'eye');
    await settle(300);
    expect(playFx).not.toHaveBeenCalled();
    await settle(300);
    expect(playFx).toHaveBeenCalledOnce();
    expect(playFx.mock.calls[0]?.[2]).toMatchObject({ caption: 'Ojo de Sauron', still: false });
    expect(layer).toHaveAttribute('data-state', 'playing');

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Debajo' }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(layer).toHaveAttribute('data-state', 'leaving');
    await settle(200);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('si alguien teclea antes de que empiece, ya no se ve', async () => {
    const onDone = vi.fn();
    render(<FxLayer fx={fx} still={false} onDone={onDone} />);
    await settle(400);
    fireEvent.keyDown(window, { key: 'a' });
    await settle(60);
    expect(screen.getByTestId('fx-layer')).toHaveAttribute('data-state', 'leaving');
    await settle(150);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('con la pestaña oculta pasa de largo', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const onDone = vi.fn();
    render(<FxLayer fx={fx} still={false} onDone={onDone} />);
    expect(onDone).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('nunca se queda puesta, y al quitarla deja de pintar', async () => {
    const onDone = vi.fn();
    const { rerender } = render(<FxLayer fx={fx} still={false} onDone={onDone} />);
    await settle(9000);
    expect(onDone).toHaveBeenCalled();
    rerender(<FxLayer fx={null} still={false} onDone={onDone} />);
    expect(stop).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('fx-layer')).toBeNull();
  });
});

describe('ajuste «Efectos especiales»', () => {
  const reduceMotion = (reduce: boolean): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  };
  beforeEach(() => {
    localStorage.clear();
    resetEffectsForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('en Automático respeta «menos movimiento»; con «Siempre» se ven quietos', () => {
    reduceMotion(true);
    const { result } = renderHook(() => useSpecialFx());
    expect(result.current).toEqual({ setting: 'auto', active: false, still: false });
    act(() => {
      setFxSetting('on');
    });
    expect(result.current).toEqual({ setting: 'on', active: true, still: true });
  });

  it('«Nunca» los apaga y se recuerda en este dispositivo', () => {
    reduceMotion(false);
    const { result } = renderHook(() => useSpecialFx());
    expect(result.current.active).toBe(true);
    act(() => {
      setFxSetting('off');
    });
    expect(result.current.active).toBe(false);
    expect(localStorage.getItem(FX_KEY)).toBe('off');
  });
});
