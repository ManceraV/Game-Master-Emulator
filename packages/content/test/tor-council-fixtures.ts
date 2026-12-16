/**
 * Consejos de The One Ring: cada jugada recorre una rama distinta de TOR.COUNCIL.*
 * (ver packages/engine/test/tor-council.test.ts).
 */
import {
  councilRoll,
  endCouncil,
  type Outcome,
  scriptedRng,
  startCouncil,
  type TorCouncilState,
} from '@gme/engine';

const base: TorCouncilState = {
  goal: 'Que el alcalde abra el puente',
  audience: 'El alcalde',
  resistance: 3,
  attitude: 'open',
  timeLimit: 3,
  attempts: 0,
  successes: 0,
  introductionFailed: false,
  spokespersonId: 'h',
};

export function councilOutcomes(): Outcome<unknown>[] {
  const out: Outcome<unknown>[] = [];
  const goal = { goal: base.goal, audience: base.audience };
  out.push(startCouncil(scriptedRng([]), { ...goal, resistance: 6, attitude: 'reluctant' }));
  // La mesa duda: la Tabla de Respuestas (probable) decide las dos.
  out.push(
    startCouncil(scriptedRng([10, 2]), {
      ...goal,
      resistance: { likely: 3, other: 6 },
      attitude: { likely: 'friendly', other: 'open' },
    }),
  );
  const intro = { ...base, timeLimit: null, spokespersonId: null };
  out.push(councilRoll(intro, { success: true, icons: 1 }, 'h'));
  out.push(councilRoll(intro, { success: false, icons: 0 }, 'h'));
  out.push(councilRoll(base, { success: true, icons: 0 }, 'h'));
  out.push(councilRoll({ ...base, successes: 2 }, { success: true, icons: 0 }, 'h'));
  out.push(councilRoll({ ...base, attempts: 2, successes: 1 }, { success: false, icons: 0 }, 'h'));
  out.push(councilRoll({ ...base, attempts: 2 }, { success: false, icons: 0 }, 'h'));
  out.push(endCouncil({ ...base, successes: 3, attempts: 2 }, null));
  out.push(endCouncil({ ...base, successes: 1, attempts: 1 }, null));
  out.push(endCouncil({ ...base, successes: 1, attempts: 3 }, 'woe'));
  out.push(endCouncil({ ...base, successes: 1, attempts: 3 }, 'failure'));
  out.push(endCouncil({ ...base, attempts: 3 }, null));
  return out;
}
