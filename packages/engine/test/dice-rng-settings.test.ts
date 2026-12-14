import { describe, expect, it } from 'vitest';
import {
  cryptoRng,
  DEFAULT_RULE_SETTINGS,
  mergeSettings,
  parseDiceExpression,
  presetSettings,
  rollDiceExpression,
  scriptedRng,
  seededRng,
} from '../src/index.ts';

describe('Tirador de dados genérico', () => {
  it('suma términos y constantes', () => {
    const { value } = rollDiceExpression(scriptedRng([17, 4, 3]), '1d20+1d6-1d4+2');
    expect(value.total).toBe(17 + 4 - 3 + 2);
  });

  it('se queda con los más altos o bajos', () => {
    expect(rollDiceExpression(scriptedRng([6, 1, 4, 5]), '4d6kh3').value.total).toBe(15);
    expect(rollDiceExpression(scriptedRng([20, 3]), '2d20kl1').value.total).toBe(3);
  });

  it('d% es d100 y el número de dados por defecto es 1', () => {
    expect(parseDiceExpression('d%')).toEqual([{ type: 'dice', sign: 1, count: 1, sides: 100 }]);
  });

  it.each(['', '2x6', '1d20*5', '0d6', '1d1', '101d6', '3d6kh4', '1d6+', `1${'+1'.repeat(20)}`])(
    'rechaza "%s"',
    (expression) => {
      expect(() => parseDiceExpression(expression)).toThrow();
    },
  );
});

describe('RNG', () => {
  it('seededRng es determinista', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const draws = (rng: typeof a) => Array.from({ length: 20 }, () => rng.die(100));
    expect(draws(a)).toEqual(draws(b));
  });

  it('cryptoRng devuelve valores en rango', () => {
    const rng = cryptoRng();
    for (let i = 0; i < 1000; i++) {
      const v = rng.die(10);
      expect(v >= 1 && v <= 10 && Number.isInteger(v)).toBe(true);
    }
  });

  it('valida el número de caras', () => {
    expect(() => seededRng(1).die(0)).toThrow();
    expect(() => cryptoRng().die(1.5)).toThrow();
  });

  it('scriptedRng con fallback continúa cuando se agotan las tiradas', () => {
    const rng = scriptedRng([3], seededRng(7));
    expect(rng.die(6)).toBe(3);
    expect(rng.remaining()).toBe(0);
    expect(rng.die(6)).toBeGreaterThanOrEqual(1);
    expect(() => scriptedRng([]).die(6)).toThrow(/Faltan tiradas/);
  });
});

describe('Ajustes de reglas', () => {
  it('por defecto: tabla, caos estándar, CF inicial 5', () => {
    expect(DEFAULT_RULE_SETTINGS).toMatchObject({
      fateMethod: 'chart',
      chaosFlavor: 'standard',
      startingChaosFactor: 5,
    });
  });

  it('preajustes del onboarding', () => {
    expect(presetSettings('classic')).toEqual(DEFAULT_RULE_SETTINGS);
    expect(presetSettings('narrative')).toMatchObject({
      eventFocusPolicy: 'onePerFiveScenes',
      chaosFlavor: 'mid',
      perilPoints: { enabled: true },
    });
    expect(presetSettings('unpredictable')).toMatchObject({ chaosAdjustment: 'random' });
  });

  it('la aventura sobrescribe a la campaña sin perder campos anidados', () => {
    const merged = mergeSettings(presetSettings('classic'), {
      perilPoints: { enabled: true },
      fateMethod: 'check',
    });
    expect(merged.perilPoints).toEqual({ enabled: true, quantity: 2, replenishEachSession: false });
    expect(merged.fateMethod).toBe('check');
  });

  it('los preajustes no comparten objetos con los valores por defecto', () => {
    const preset = presetSettings('classic');
    preset.perilPoints.quantity = 9;
    expect(DEFAULT_RULE_SETTINGS.perilPoints.quantity).toBe(2);
  });
});

describe('Guardas internas', () => {
  it('una operación sin dados que intenta tirar falla', async () => {
    const { NO_DICE } = await import('../src/resolver.ts');
    expect(() => NO_DICE.die(6)).toThrow(/no tira dados/);
  });

  it('un RNG defectuoso se detecta', async () => {
    const { askFateQuestion } = await import('../src/index.ts');
    expect(() => askFateQuestion({ die: () => 0 }, { odds: 'likely', chaosFactor: 5 })).toThrow(
      /RNG devolvió 0/,
    );
  });

  it('cryptoRng exige Web Crypto', async () => {
    const { vi } = await import('vitest');
    vi.stubGlobal('crypto', undefined);
    try {
      expect(() => cryptoRng()).toThrow(/Web Crypto/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
