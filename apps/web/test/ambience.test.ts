import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OracleEvent } from '../src/lib/types.ts';
import { useAmbiencePulses } from '../src/three/ambience/ambience-layer.tsx';
import { pulseOf, strongestPulse } from '../src/three/ambience/cues.ts';
import {
  ACCENTS,
  type AmbienceTheme,
  bandExtreme,
  bandFor,
  contrast,
  hexToRgb,
  levelFromChaos,
  levelFromEye,
  type Mood,
} from '../src/three/ambience/palette.ts';
import {
  AMBIENCE_KEY,
  EFFECTS_KEY,
  getEffectsSetting,
  resetEffectsForTests,
  setAmbienceSetting,
  useAmbience3d,
} from '../src/three/effects.ts';
import { fateEvent } from './fixtures.ts';

// ── Colores de la app, leídos de styles.css (así el test sigue a los cambios de diseño) ──

interface CssBlock {
  selectors: string[];
  vars: Map<string, string>;
}

function cssBlocks(): CssBlock[] {
  // Vitest corre en la carpeta de la app web.
  const css = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  const blocks: CssBlock[] = [];
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const vars = new Map<string, string>();
    for (const v of (match[2] ?? '').matchAll(/--gme-([\w-]+):\s*(#[0-9a-f]{6})/gi)) {
      vars.set(v[1] ?? '', v[2] ?? '');
    }
    const selectors = (match[1] ?? '').split(',').map((s) => s.trim().replace(/"/g, "'"));
    blocks.push({ selectors, vars });
  }
  return blocks;
}

const TEXT = ['ink', 'muted', 'yes', 'no', 'event', 'danger', 'focus'] as const;
/** Texto normal: AA (4,5:1). El resto de colores de texto (acentos, estados): 3:1. */
const BODY = new Set(['ink', 'muted']);

function textColors(theme: AmbienceTheme, accent: string): Map<string, string> {
  const blocks = cssBlocks();
  const themeSel = `[data-theme='${theme}']`;
  const base = blocks.find((b) => b.selectors.includes(themeSel) && b.vars.has('ink'));
  const accentSel =
    theme === 'dark'
      ? `[data-accent='${accent}']`
      : `[data-theme='light'] [data-accent='${accent}']`;
  const accentBlock = blocks.find((b) => b.selectors.includes(accentSel) && b.vars.has('accent'));
  const colors = new Map<string, string>();
  for (const name of TEXT) {
    const value = base?.vars.get(name);
    if (value) colors.set(name, value);
  }
  const accentColor = accentBlock?.vars.get('accent');
  if (accentColor) colors.set('accent', accentColor);
  return colors;
}

const LEVELS = [0, 0.25, 0.5, 0.75, 1];
const PULSES: Omit<Mood, 'level'>[] = [
  { gust: 0, ember: 0, glow: 0 },
  { gust: 1, ember: 0, glow: 0 },
  { gust: 0, ember: 1, glow: 0 },
  { gust: 0, ember: 0, glow: 1 },
  { gust: 1, ember: 1, glow: 1 },
];

describe('gama del ambiente', () => {
  it('lee de styles.css los colores de texto de los dos temas y de cada acento', () => {
    for (const theme of ['dark', 'light'] as const) {
      for (const accent of ACCENTS) {
        expect([...textColors(theme, accent).keys()].sort()).toEqual([...TEXT, 'accent'].sort());
      }
    }
  });

  it('el texto se lee encima de cualquier punto de la escena, con cualquier tensión y pulso', () => {
    for (const theme of ['dark', 'light'] as const) {
      for (const accent of ACCENTS) {
        const colors = textColors(theme, accent);
        for (const level of LEVELS) {
          for (const pulse of PULSES) {
            const band = bandFor(theme, accent, { level, ...pulse });
            const worst = bandExtreme(band, theme);
            for (const [name, hex] of colors) {
              const ratio = contrast(hexToRgb(hex), worst);
              const min = BODY.has(name) ? 4.5 : 3;
              expect(
                ratio,
                `${theme}/${accent}/${name} nivel ${String(level)} ${JSON.stringify(pulse)}`,
              ).toBeGreaterThanOrEqual(min);
            }
          }
        }
      }
    }
  });

  it('la luz cambia de color con la tensión y con los pulsos', () => {
    const calm = bandFor('dark', 'amber', { level: 0, gust: 0, ember: 0, glow: 0 }).high;
    const tense = bandFor('dark', 'amber', { level: 1, gust: 0, ember: 0, glow: 0 }).high;
    const ember = bandFor('dark', 'amber', { level: 0, gust: 0, ember: 1, glow: 0 }).high;
    // Calma: luz cálida (más rojo que azul). Tensión: más fría. Brasa: más roja.
    expect(calm[0]).toBeGreaterThan(calm[2]);
    expect(tense[2] - tense[0]).toBeGreaterThan(calm[2] - calm[0]);
    expect(ember[0] - ember[1]).toBeGreaterThan(calm[0] - calm[1]);
  });
});

describe('nivel de tensión', () => {
  it('Mythic: el Caos de 1 a 9', () => {
    expect(levelFromChaos(1)).toBe(0);
    expect(levelFromChaos(5)).toBe(0.5);
    expect(levelFromChaos(9)).toBe(1);
  });

  it('The One Ring: de la Conciencia inicial al umbral de Caza', () => {
    expect(levelFromEye({ current: 2, starting: 2, threshold: 18 })).toBe(0);
    expect(levelFromEye({ current: 10, starting: 2, threshold: 18 })).toBe(0.5);
    expect(levelFromEye({ current: 20, starting: 2, threshold: 18 })).toBe(1);
    expect(levelFromEye({ current: 5, starting: 5, threshold: 5 })).toBe(1);
  });
});

// ── Pulsos ──────────────────────────────────────────────────────────────────

const id = (seq: number) => `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;

function fate(seq: number, answer = 'yes', triggered = false): OracleEvent {
  const base = fateEvent({ id: id(seq), seq });
  return {
    ...base,
    value: { ...base.value, answer, randomEvent: { triggered, suppressed: false } },
  } as OracleEvent;
}

function tor(value: object, seq = 1): OracleEvent {
  return {
    ...fateEvent({ id: id(seq), seq }),
    kind: 'systemRoll',
    input: { action: (value as { action: string }).action },
    value,
    rolls: [],
  } as unknown as OracleEvent;
}

const roll = (over: object) =>
  tor({
    action: 'roll',
    success: true,
    degree: 'success',
    automatic: null,
    eye: null,
    ...over,
  });

describe('pulsos', () => {
  it('Mythic: evento aleatorio, «sí» y «no» excepcionales', () => {
    expect(pulseOf(fate(1))).toBeNull();
    expect(pulseOf(fate(1, 'yes', true))).toBe('gust');
    expect(pulseOf(fate(1, 'exceptionalNo'))).toBe('ember');
    expect(pulseOf(fate(1, 'exceptionalYes'))).toBe('glow');
    expect(
      pulseOf({ ...fate(1, 'exceptionalYes'), retconnedBy: { eventId: id(2), reason: 'x' } }),
    ).toBeNull();
  });

  it('The One Ring: el Ojo, la Revelación, la Fortuna y los grandes éxitos', () => {
    expect(pulseOf(roll({}))).toBeNull();
    expect(pulseOf(roll({ degree: 'great' }))).toBe('glow');
    expect(pulseOf(roll({ automatic: 'rune' }))).toBe('glow');
    expect(pulseOf(roll({ success: false, degree: null }))).toBeNull();
    expect(
      pulseOf(
        roll({ success: false, degree: null, eye: { from: 3, to: 4, threshold: 18, hunt: false } }),
      ),
    ).toBe('ember');
    expect(pulseOf(tor({ action: 'telling', extreme: true, answer: 'no' }))).toBe('ember');
    expect(pulseOf(tor({ action: 'telling', extreme: false, answer: 'no' }))).toBeNull();
    expect(pulseOf(tor({ action: 'fortune', table: 'fortune', eye: null }))).toBe('glow');
    expect(pulseOf(tor({ action: 'fortune', table: 'illFortune', eye: null }))).toBe('ember');
    expect(pulseOf(tor({ action: 'journeyEvent' }))).toBe('gust');
    expect(pulseOf(tor({ action: 'revelation' }))).toBe('ember');
    expect(pulseOf(tor({ action: 'combatRound' }))).toBeNull();
  });

  it('si llegan juntos, gana el más serio', () => {
    expect(strongestPulse([fate(1, 'exceptionalYes'), fate(2, 'yes', true)])).toBe('gust');
    expect(strongestPulse([fate(1, 'yes', true), tor({ action: 'revelation' })])).toBe('ember');
    expect(strongestPulse([fate(1)])).toBeNull();
  });
});

interface Props {
  scope: string;
  events: OracleEvent[];
  veiled: ReadonlySet<string>;
}

function setup(initial: Props) {
  return renderHook((props: Props) => useAmbiencePulses({ ...props, ready: true }), {
    initialProps: initial,
  });
}

describe('useAmbiencePulses', () => {
  const none: ReadonlySet<string> = new Set();

  it('lo que había al abrir la Mesa no agita nada; lo nuevo sí', () => {
    const old = [fate(1, 'yes', true)];
    const { result, rerender } = setup({ scope: 'a', events: old, veiled: none });
    expect(result.current).toBeNull();

    rerender({ scope: 'a', events: [...old, fate(2, 'exceptionalNo')], veiled: none });
    expect(result.current).toEqual({ kind: 'ember', n: 1 });

    // Un evento sin pulso no cambia nada; otro igual vuelve a disparar (otro `n`).
    rerender({ scope: 'a', events: [...old, fate(2, 'exceptionalNo'), fate(3)], veiled: none });
    expect(result.current).toEqual({ kind: 'ember', n: 1 });
    rerender({
      scope: 'a',
      events: [...old, fate(2, 'exceptionalNo'), fate(3), fate(4, 'exceptionalNo')],
      veiled: none,
    });
    expect(result.current).toEqual({ kind: 'ember', n: 2 });
  });

  it('espera a que los dados se paren y su tarjeta se vea', () => {
    const { result, rerender } = setup({ scope: 'a', events: [fate(1)], veiled: none });
    const events = [fate(1), fate(2, 'yes', true)];
    rerender({ scope: 'a', events, veiled: new Set([id(2)]) });
    expect(result.current).toBeNull();
    act(() => {
      rerender({ scope: 'a', events, veiled: none });
    });
    expect(result.current).toEqual({ kind: 'gust', n: 1 });
  });

  it('cambiar de aventura olvida lo visto', () => {
    const { result, rerender } = setup({ scope: 'a', events: [fate(1)], veiled: none });
    rerender({ scope: 'a', events: [fate(1), fate(2, 'exceptionalYes')], veiled: none });
    expect(result.current?.kind).toBe('glow');
    rerender({ scope: 'b', events: [fate(5, 'yes', true)], veiled: none });
    expect(result.current).toBeNull();
  });
});

// ── Ajuste ──────────────────────────────────────────────────────────────────

describe('ajuste «Ambiente 3D»', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('Automático: encendido con tarjeta gráfica; apagado sin ella o sin WebGL 2', () => {
    resetEffectsForTests(true, false);
    expect(renderHook(() => useAmbience3d()).result.current).toMatchObject({
      setting: 'auto',
      active: true,
      software: false,
      still: false,
    });
    resetEffectsForTests(true, true);
    expect(renderHook(() => useAmbience3d()).result.current).toMatchObject({
      active: false,
      software: true,
    });
    resetEffectsForTests(false);
    expect(renderHook(() => useAmbience3d()).result.current).toMatchObject({
      active: false,
      unsupported: true,
    });
  });

  it('«Siempre» lo enciende también sin tarjeta gráfica; es independiente de los dados', () => {
    resetEffectsForTests(true, true);
    const { result } = renderHook(() => useAmbience3d());
    act(() => {
      setAmbienceSetting('on');
    });
    expect(result.current).toMatchObject({ setting: 'on', active: true, software: true });
    expect(localStorage.getItem(AMBIENCE_KEY)).toBe('on');
    expect(localStorage.getItem(EFFECTS_KEY)).toBeNull();
    expect(getEffectsSetting()).toBe('auto');
    act(() => {
      setAmbienceSetting('off');
    });
    expect(result.current.active).toBe(false);
  });
});
