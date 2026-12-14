import { EngineError } from './errors.ts';

/** Única fuente de aleatoriedad del motor. */
export interface Rng {
  /** Entero uniforme en [1, sides]. */
  die(sides: number): number;
}

const U32 = 0x1_0000_0000;

function assertSides(sides: number): void {
  if (!Number.isInteger(sides) || sides < 1 || sides > 1_000_000) {
    throw new EngineError('INVALID_INPUT', `Número de caras inválido: ${sides}.`, { sides });
  }
}

/** Uniforme sin sesgo de módulo por muestreo con rechazo sobre enteros de 32 bits. */
function uniformFromU32(nextU32: () => number, sides: number): number {
  const limit = U32 - (U32 % sides);
  let x = nextU32();
  while (x >= limit) x = nextU32();
  return (x % sides) + 1;
}

interface WebCrypto {
  getRandomValues<T extends Uint32Array>(array: T): T;
}

/**
 * RNG criptográfico (Web Crypto: Node ≥ 19 y navegadores). Es el que usa el servidor para tiradas
 * reales (docs/01-arquitectura.md §1.8.2).
 */
export function cryptoRng(): Rng {
  const webCrypto = (globalThis as { crypto?: WebCrypto }).crypto;
  if (!webCrypto) {
    throw new EngineError('NOT_ALLOWED', 'Web Crypto no está disponible en este entorno.');
  }
  const buffer = new Uint32Array(1);
  const next = (): number => webCrypto.getRandomValues(buffer)[0] ?? 0;
  return {
    die(sides) {
      assertSides(sides);
      return uniformFromU32(next, sides);
    },
  };
}

/** RNG determinista (mulberry32) para tests y simulaciones. No usar para tiradas reales. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    die(sides) {
      assertSides(sides);
      return uniformFromU32(next, sides);
    },
  };
}

export interface ScriptedRng extends Rng {
  /** Tiradas guionizadas aún no consumidas. */
  remaining(): number;
}

/**
 * Devuelve las tiradas dadas en orden. Sirve para dados físicos (el jugador introduce lo que sacó)
 * y para tests dorados. Si se agotan, usa `fallback`; sin `fallback`, falla.
 */
export function scriptedRng(values: readonly number[], fallback?: Rng): ScriptedRng {
  let index = 0;
  return {
    die(sides) {
      assertSides(sides);
      if (index >= values.length) {
        if (fallback) return fallback.die(sides);
        throw new EngineError(
          'INVALID_ROLL',
          'Faltan tiradas: se pidió un dado más de los proporcionados.',
          {
            sides,
            provided: values.length,
          },
        );
      }
      const value = values[index++] ?? Number.NaN;
      if (!Number.isInteger(value) || value < 1 || value > sides) {
        throw new EngineError('INVALID_ROLL', `Tirada imposible: ${value} en un d${sides}.`, {
          sides,
          value,
        });
      }
      return value;
    },
    remaining: () => values.length - index,
  };
}
