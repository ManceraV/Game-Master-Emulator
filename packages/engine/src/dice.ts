import { EngineError } from './errors.ts';
import { Resolver } from './resolver.ts';
import type { Rng } from './rng.ts';
import type { Outcome } from './types.ts';

/**
 * Tirador genérico para los dados del sistema de rol del jugador (no es una mecánica de Mythic).
 * Sintaxis: términos sumados o restados; `NdM`, `d%` (= d100), `khN`/`klN` (quedarse con N altos/bajos)
 * y constantes. Ejemplos: `1d20+5`, `4d6kh3`, `2d10-1d4+2`.
 */
export type DiceTerm =
  | {
      type: 'dice';
      sign: 1 | -1;
      count: number;
      sides: number;
      keep?: { which: 'highest' | 'lowest'; n: number };
    }
  | { type: 'constant'; sign: 1 | -1; value: number };

export const DICE_LIMITS = { maxDice: 100, maxSides: 1000, maxTerms: 20 } as const;

const TERM = /([+-])?\s*(?:(\d*)d(\d+|%)(?:(kh|kl)(\d+))?|(\d+))/giy;

export function parseDiceExpression(expression: string): DiceTerm[] {
  const source = expression.replace(/\s+/g, '');
  if (source.length === 0)
    throw new EngineError('INVALID_INPUT', 'La expresión de dados está vacía.');
  const terms: DiceTerm[] = [];
  TERM.lastIndex = 0;
  while (TERM.lastIndex < source.length) {
    const start = TERM.lastIndex;
    const match = TERM.exec(source);
    if (!match || match.index !== start || (terms.length > 0 && match[1] === undefined)) {
      throw new EngineError(
        'INVALID_INPUT',
        `Expresión de dados inválida cerca de "${source.slice(start)}".`,
        {
          expression,
        },
      );
    }
    const sign = match[1] === '-' ? -1 : 1;
    const [, , countText, sidesText, keepText, keepN, constant] = match;
    if (constant !== undefined) {
      terms.push({ type: 'constant', sign, value: Number(constant) });
    } else {
      const count = countText ? Number(countText) : 1;
      const sides = sidesText === '%' ? 100 : Number(sidesText);
      if (count < 1 || count > DICE_LIMITS.maxDice || sides < 2 || sides > DICE_LIMITS.maxSides) {
        throw new EngineError('INVALID_INPUT', `Dados fuera de límites: ${count}d${sides}.`, {
          count,
          sides,
        });
      }
      const term: Extract<DiceTerm, { type: 'dice' }> = { type: 'dice', sign, count, sides };
      if (keepText) {
        const n = Number(keepN);
        if (n < 1 || n > count)
          throw new EngineError('INVALID_INPUT', `No puedes quedarte con ${n} de ${count} dados.`);
        term.keep = { which: keepText.toLowerCase() === 'kh' ? 'highest' : 'lowest', n };
      }
      terms.push(term);
    }
    if (terms.length > DICE_LIMITS.maxTerms)
      throw new EngineError('INVALID_INPUT', 'Demasiados términos.');
  }
  return terms;
}

export interface DiceTermResult {
  term: DiceTerm;
  rolls: number[];
  kept: number[];
  subtotal: number;
}

export function rollDiceExpression(
  rng: Rng,
  expression: string,
): Outcome<{ expression: string; terms: DiceTermResult[]; total: number }> {
  const terms = parseDiceExpression(expression);
  const r = new Resolver(rng);
  const results = terms.map((term): DiceTermResult => {
    if (term.type === 'constant') {
      return { term, rolls: [], kept: [], subtotal: term.sign * term.value };
    }
    const rolls = Array.from({ length: term.count }, () => r.roll(term.sides, 'dice.expression'));
    let kept = rolls;
    if (term.keep) {
      const sorted = [...rolls].sort((a, b) => (term.keep?.which === 'highest' ? b - a : a - b));
      kept = sorted.slice(0, term.keep.n);
    }
    return { term, rolls, kept, subtotal: term.sign * kept.reduce((sum, v) => sum + v, 0) };
  });
  const total = results.reduce((sum, t) => sum + t.subtotal, 0);
  r.step('DICE.EXPRESSION', { expression, total });
  return r.done({ expression, terms: results, total });
}
