/**
 * Qué hacer con una tirada de habilidad de The One Ring: qué significa el resultado (iconos y
 * nivel de riesgo) y el siguiente paso del panel «¿Por qué?».
 */
import type { OracleEvent } from '@gme/contracts';
import { describe, expect, it } from 'vitest';
import {
  LOCALES,
  nextOf,
  rollRisk,
  storyOf,
  TOR_SPECIAL_SUCCESSES,
  torDescription,
  torName,
} from '../src/index.ts';
import { SAMPLES } from './samples.ts';

type SystemRoll = Extract<OracleEvent, { kind: 'systemRoll' }>;

const [sample] = SAMPLES.systemRoll;

/** La tirada de habilidad de muestra con otro resultado u otro riesgo. */
function skillRoll(
  value: Record<string, unknown>,
  input: Record<string, unknown> = {},
): SystemRoll {
  if (sample?.kind !== 'systemRoll') throw new Error('falta la muestra');
  return {
    ...sample,
    input: { ...sample.input, ...input },
    value: { ...sample.value, ...value },
  };
}

const success = (icons: number) =>
  skillRoll({
    success: true,
    icons,
    degree: icons === 0 ? 'success' : icons === 1 ? 'great' : 'extraordinary',
  });
const failure = (risk?: 'standard' | 'hazardous' | 'foolish') =>
  skillRoll({ success: false, icons: 0, degree: null }, risk ? { risk } : {});

describe('TOR: qué hacer con una tirada de habilidad', () => {
  it('un éxito sin iconos: se narra y no hay que preguntar nada más', () => {
    expect(storyOf(success(0), 'es').hint).toBe(
      'Lo consigue, sin nada extra. Cuenta cómo lo hace y sigue con la escena.',
    );
    expect(nextOf(success(0), 'es')).toMatch(/no hace falta preguntar nada más/);
  });

  it('cada icono es una ventaja para elegir', () => {
    expect(storyOf(success(1), 'es').hint).toMatch(/elige 1 ventaja \(una por icono\)/);
    expect(storyOf(success(2), 'es').hint).toMatch(/elige 2 ventajas/);
    expect(nextOf(success(2), 'en')).toMatch(/^Pick the 2 advantages on the card/);
  });

  it('el fallo depende del riesgo; sin riesgo, es normal', () => {
    expect(rollRisk(failure())).toBe('standard');
    expect(storyOf(failure(), 'es').hint).toMatch(/o lo logra con un contratiempo/);
    expect(storyOf(failure('hazardous'), 'es').hint).toMatch(/surge un problema nuevo/);
    expect(storyOf(failure('foolish'), 'es').hint).toMatch(/^¡Desastre!/);
    // Siempre se ofrece cómo seguir: preguntar al destino, la Tabla del Saber u otra habilidad.
    for (const risk of ['standard', 'hazardous', 'foolish'] as const) {
      const next = nextOf(failure(risk), 'es') ?? '';
      expect(next).toMatch(/pregunta al destino/);
      expect(next).toMatch(/Tabla del Saber/);
      expect(next).toMatch(/otra habilidad/);
    }
  });

  it('las tiradas que no son de habilidad conservan el consejo general', () => {
    const valour = skillRoll({ kind: 'valour', success: false, icons: 0, degree: null });
    expect(nextOf(valour, 'es')).toBe('Sigue jugando: pregunta al GM cuando dudes.');
  });

  for (const locale of LOCALES) {
    it(`riesgos y ventajas tienen nombre y descripción (${locale})`, () => {
      for (const risk of ['standard', 'hazardous', 'foolish']) {
        expect(torName('risks', risk, locale)).not.toBe(risk);
        expect(torDescription('risks', risk, locale).length).toBeGreaterThan(20);
      }
      for (const id of TOR_SPECIAL_SUCCESSES) {
        expect(torName('specialSuccesses', id, locale)).not.toBe(id);
        expect(torDescription('specialSuccesses', id, locale).length).toBeGreaterThan(15);
      }
    });
  }
});
