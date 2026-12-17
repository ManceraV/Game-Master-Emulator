import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EVOCATIONS, evocationOf } from '@gme/content';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sign } from '../src/fx/cues.ts';
import { FxLayer, type QueuedFx } from '../src/fx/fx-layer.tsx';
import type { OracleEvent } from '../src/lib/types.ts';
import { type SoundCue, soundOf } from '../src/sound/cues.ts';
import {
  armSound,
  duckSound,
  getSound,
  playSound,
  resetSoundForTests,
  SOUND_KEY,
  updateSound,
} from '../src/sound/engine.ts';
import { SoundField } from '../src/sound/sound-field.tsx';
import { createBus, playCue } from '../src/sound/synth.ts';
import { TableSounds } from '../src/sound/table-sounds.tsx';
import { fateEvent } from './fixtures.ts';

const { playFx, voice } = vi.hoisted(() => ({
  playFx: vi.fn(),
  voice: { speaking: null as string | null },
}));
vi.mock('../src/fx/scene.ts', () => ({ playFx }));
vi.mock('../src/table/voice/gm-voice.tsx', () => ({ useGmVoice: () => voice }));

// ── Audio falso ─────────────────────────────────────────────────────────────

/** Como el del navegador: se queja de lo que el de verdad no acepta. */
class FakeParam {
  value = 1;
  target: number | null = null;
  private check(value: number, at: number): void {
    if (!Number.isFinite(value) || !Number.isFinite(at)) throw new TypeError('Valor no finito');
  }
  setValueAtTime(value: number, at: number) {
    this.check(value, at);
    this.value = value;
  }
  exponentialRampToValueAtTime(value: number, at: number) {
    this.check(value, at);
    if (value <= 0) throw new RangeError('Una rampa exponencial no llega a cero');
  }
  setTargetAtTime(value: number, at: number) {
    this.check(value, at);
    this.target = value;
  }
}

class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
  type = '';
  buffer: unknown = null;
  loop = false;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  connect(to: FakeNode) {
    return to;
  }
  start(at: number) {
    this.startedAt = at;
  }
  stop(at: number) {
    this.stoppedAt = at;
  }
}

class FakeContext {
  static all: FakeContext[] = [];
  state: 'suspended' | 'running' = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  gains: FakeNode[] = [];
  sources: FakeNode[] = [];
  constructor() {
    FakeContext.all.push(this);
  }
  createGain() {
    const node = new FakeNode();
    this.gains.push(node);
    return node;
  }
  createBiquadFilter() {
    return new FakeNode();
  }
  createConvolver() {
    return new FakeNode();
  }
  createDynamicsCompressor() {
    return new FakeNode();
  }
  createOscillator() {
    const node = new FakeNode();
    this.sources.push(node);
    return node;
  }
  createBufferSource() {
    return this.createOscillator();
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }
}

/** Cuántas notas y ruidos han empezado a sonar. */
const played = (): number => FakeContext.all.reduce((n, c) => n + c.sources.length, 0);
/** El volumen al que tiende la salida: el primer nodo de ganancia que crea el motor. */
const level = (): number | null => FakeContext.all[0]?.gains[0]?.gain.target ?? null;

const SUCCESS: SoundCue = { kind: 'sign', sign: 'success' };

let disarm: (() => void) | null = null;

/** Abre la Mesa y hace el primer clic. */
async function wakeUp(): Promise<void> {
  disarm = armSound();
  fireEvent.pointerUp(window);
  await waitFor(() => {
    expect(level()).not.toBeNull();
  });
}

beforeEach(() => {
  FakeContext.all = [];
  voice.speaking = null;
  vi.stubGlobal('AudioContext', FakeContext);
  resetSoundForTests();
});

afterEach(() => {
  disarm?.();
  disarm = null;
  resetSoundForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── Sintetizador ────────────────────────────────────────────────────────────

describe('cada sonido', () => {
  const signs: readonly Sign[] = ['success', 'failure', 'triumph', 'disaster', 'rune', 'eye'];
  const cues: readonly (readonly [string, SoundCue])[] = [
    ...(['felt', 'wood', 'dice'] as const).flatMap((surface) =>
      [0, 0.4, 1, 9].map(
        (force) => [`golpe en ${surface} a ${force}`, { kind: 'hit', surface, force }] as const,
      ),
    ),
    ['puñado de 1', { kind: 'rattle', dice: 1 }],
    ['puñado de 12', { kind: 'rattle', dice: 12 }],
    ...signs.map((sign) => [sign, { kind: 'sign', sign }] as const),
    ...EVOCATIONS.map((theme) => [theme, { kind: 'words', themes: [theme] }] as const),
    ['palabras sin tema', { kind: 'words', themes: [null, null] }],
    ['cuatro líneas', { kind: 'words', themes: ['fire', 'storm', null, 'steel'] }],
  ];

  it.each(cues)('%s: suena, no se pasa de largo y acaba solo', (_, cue) => {
    const ctx = new FakeContext();
    const real = ctx as unknown as BaseAudioContext;
    playCue(createBus(real, ctx.destination as unknown as AudioNode), cue, 2);
    expect(ctx.sources.length).toBeGreaterThan(0);
    for (const source of ctx.sources) {
      expect(source.startedAt).toBeGreaterThanOrEqual(2);
      expect(source.stoppedAt).toBeGreaterThan(source.startedAt ?? Infinity);
      expect(source.stoppedAt).toBeLessThan(2 + 4);
    }
  });

  it('las palabras suenan a lo que evocan', () => {
    const cue = soundOf({
      kind: 'words',
      words: ['Quemar', 'Zzz'].map((text) => ({ text, theme: evocationOf(text, 'es') })),
    });
    expect(cue).toEqual({ kind: 'words', themes: ['fire', null] });
    expect(soundOf({ kind: 'sign', sign: 'eye' })).toEqual({ kind: 'sign', sign: 'eye' });
  });
});

// ── Motor ───────────────────────────────────────────────────────────────────

describe('cuándo suena', () => {
  it('nada hasta el primer gesto, y lo de antes no se guarda', async () => {
    disarm = armSound();
    playSound(SUCCESS);
    expect(FakeContext.all).toHaveLength(0);
    disarm();
    await wakeUp();
    expect(played()).toBe(0);
    playSound(SUCCESS);
    expect(played()).toBeGreaterThan(0);
  });

  it('apagado no crea ni el audio; al encenderlo, sí', async () => {
    updateSound({ on: false });
    disarm = armSound();
    fireEvent.pointerUp(window);
    await Promise.resolve();
    expect(FakeContext.all).toHaveLength(0);
    disarm();
    updateSound({ on: true });
    await wakeUp();
    playSound(SUCCESS);
    const before = played();
    expect(before).toBeGreaterThan(0);
    updateSound({ on: false });
    expect(level()).toBe(0);
    playSound(SUCCESS);
    expect(played()).toBe(before);
  });

  it('con la pestaña oculta, calla', async () => {
    await wakeUp();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    playSound(SUCCESS);
    expect(played()).toBe(0);
  });

  it('baja mientras habla el GM y vuelve al acabar', async () => {
    await wakeUp();
    const normal = level() ?? 0;
    duckSound(true);
    expect(level()).toBeCloseTo(normal * 0.3);
    duckSound(false);
    expect(level()).toBeCloseTo(normal);
  });

  it('se duerme sin nada que sonar y despierta con el siguiente sonido', async () => {
    await wakeUp();
    const ctx = FakeContext.all[0];
    await ctx?.suspend();
    playSound(SUCCESS);
    expect(played()).toBe(0);
    await waitFor(() => {
      expect(played()).toBeGreaterThan(0);
    });
    expect(FakeContext.all).toHaveLength(1);
  });

  it('si despertar tarda demasiado, el momento ya pasó', async () => {
    await wakeUp();
    const ctx = FakeContext.all[0];
    await ctx?.suspend();
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    playSound(SUCCESS);
    clock += 400;
    await Promise.resolve();
    await Promise.resolve();
    expect(played()).toBe(0);
  });

  it('el ajuste se recuerda, y uno estropeado vuelve al de siempre', () => {
    expect(getSound()).toEqual({ on: true, volume: 0.6 });
    updateSound({ volume: 0.25 });
    resetSoundForTests();
    expect(getSound()).toEqual({ on: true, volume: 0.25 });
    localStorage.setItem(SOUND_KEY, '{"on":"quizá","volume":7}');
    resetSoundForTests();
    expect(getSound()).toEqual({ on: true, volume: 1 });
    localStorage.setItem(SOUND_KEY, 'nada');
    resetSoundForTests();
    expect(getSound()).toEqual({ on: true, volume: 0.6 });
  });
});

// ── Efectos especiales ──────────────────────────────────────────────────────

describe('el sonido de los efectos', () => {
  const fx: QueuedFx = { id: 'x', cue: { kind: 'sign', sign: 'eye' } };
  const settle = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  /** La ganancia de salida del último sonido: la primera que crea `playCue`. */
  let firstNew = 0;

  beforeEach(async () => {
    await wakeUp();
    vi.useFakeTimers();
    firstNew = FakeContext.all[0]?.gains.length ?? 0;
    playFx.mockReset();
    playFx.mockImplementation((_canvas: unknown, _cue: unknown, o: { onStart: () => void }) => {
      o.onStart();
      return () => undefined;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const out = () => FakeContext.all[0]?.gains[firstNew]?.gain.target ?? null;

  it('empieza con la imagen y se corta con ella', async () => {
    render(<FxLayer fx={fx} still={false} onDone={vi.fn()} />);
    await settle(300);
    expect(played()).toBe(0);
    await settle(300);
    expect(played()).toBeGreaterThan(0);
    expect(out()).toBeNull();
    fireEvent.pointerDown(window);
    expect(out()).toBe(0);
  });

  it('si se quita antes de empezar, no suena', async () => {
    render(<FxLayer fx={fx} still={false} onDone={vi.fn()} />);
    await settle(200);
    fireEvent.keyDown(window, { key: 'a' });
    await settle(600);
    expect(played()).toBe(0);
  });

  it('con los efectos apagados solo se oye', async () => {
    const onDone = vi.fn();
    render(<FxLayer fx={fx} still={false} visual={false} onDone={onDone} />);
    expect(screen.queryByTestId('fx-layer')).toBeNull();
    await settle(500);
    expect(played()).toBeGreaterThan(0);
    expect(playFx).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    await settle(1500);
    expect(onDone).toHaveBeenCalledOnce();
  });
});

// ── Dados sin 3D y voz ──────────────────────────────────────────────────────

describe('la Mesa', () => {
  const event = (seq: number, rolls = fateEvent().rolls): OracleEvent => ({
    ...fateEvent(),
    id: `e${seq}`,
    seq,
    rolls,
  });
  const base = { scope: 'a1', ready: true, dice3d: false };

  it('sin dados 3D, cada tirada nueva suena una vez; lo ya jugado, no', async () => {
    await wakeUp();
    const { rerender } = render(<TableSounds {...base} events={[event(1)]} />);
    expect(played()).toBe(0);
    rerender(<TableSounds {...base} events={[event(1), event(2)]} />);
    const once = played();
    expect(once).toBeGreaterThan(0);
    rerender(<TableSounds {...base} events={[event(1), event(2)]} />);
    // Una nota del diario o una postura no tiran dados.
    rerender(<TableSounds {...base} events={[event(1), event(2), event(3, [])]} />);
    expect(played()).toBe(once);
    // Otra aventura trae su propia historia.
    rerender(<TableSounds {...base} scope="a2" events={[event(9)]} />);
    expect(played()).toBe(once);
  });

  it('con dados 3D calla: ya suenan al chocar', async () => {
    await wakeUp();
    const { rerender } = render(<TableSounds {...base} dice3d events={[event(1)]} />);
    rerender(<TableSounds {...base} dice3d events={[event(1), event(2)]} />);
    expect(played()).toBe(0);
  });

  it('baja los sonidos mientras el GM habla', async () => {
    await wakeUp();
    const normal = level() ?? 0;
    const { rerender, unmount } = render(<TableSounds {...base} events={[]} />);
    voice.speaking = 'n1';
    rerender(<TableSounds {...base} events={[]} />);
    expect(level()).toBeLessThan(normal);
    unmount();
    expect(level()).toBeCloseTo(normal);
  });
});

// ── Ajuste ──────────────────────────────────────────────────────────────────

describe('el ajuste «Sonidos de la Mesa»', () => {
  it('se prueba, se baja y se apaga', async () => {
    const user = userEvent.setup();
    render(<SoundField />);
    await user.click(screen.getByRole('button', { name: 'Probar los sonidos' }));
    await waitFor(() => {
      expect(played()).toBeGreaterThan(0);
    });
    fireEvent.change(screen.getByRole('slider', { name: /Volumen de los sonidos/ }), {
      target: { value: '0.2' },
    });
    expect(getSound().volume).toBe(0.2);
    await user.click(screen.getByRole('checkbox', { name: /Que suenen los dados/ }));
    expect(getSound().on).toBe(false);
    expect(screen.getByRole('button', { name: 'Probar los sonidos' })).toBeDisabled();
    expect(screen.getByRole('slider', { name: /Volumen de los sonidos/ })).toBeDisabled();
  });

  it('sin audio en el navegador, lo dice', () => {
    vi.stubGlobal('AudioContext', undefined);
    render(<SoundField />);
    expect(screen.getByText('Este navegador no puede reproducir estos sonidos.')).toBeVisible();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
