/**
 * Utilidades compartidas por los tests: tablas de los packs originales y una colección de trazas
 * reales producidas por el motor, que cubre todas las reglas y todas las variantes de plantilla.
 */
import {
  addEntry,
  addProgress,
  adjustChaosFactor,
  adjustKeyedCounter,
  askFateQuestion,
  changeEyeAwareness,
  CHAOS_FLAVORS,
  type ChaosFactor,
  cleanupList,
  createList,
  createPerilState,
  createProgressTrack,
  discoveryCheck,
  evaluateKeyedScenes,
  FATE_METHODS,
  fortuneTable,
  generateRandomEvent,
  journeyEvent,
  type KeyedScene,
  loreTable,
  npcBehavior,
  npcStatistic,
  ODDS,
  type Outcome,
  removeElement,
  rerollSceneAdjustment,
  revelationEpisode,
  rollDiceExpression,
  rollFourW,
  rollMeaning,
  rollOnList,
  rollSceneAdjustment,
  rollTor,
  scriptedRng,
  seededRng,
  spendPerilPoint,
  startPlaySession,
  tellingTable,
  testExpectedScene,
  type TraceStep,
} from '@gme/engine';
import { originalPack, type PackTable } from '../src/index.ts';
import { combatOutcomes } from './tor-combat-fixtures.ts';
import { councilOutcomes } from './tor-council-fixtures.ts';
import { focusOutcomes } from './tor-focus-fixtures.ts';
import { questOutcomes } from './tor-quest-fixtures.ts';
import { shadowOutcomes } from './tor-shadow-fixtures.ts';
import { virtueOutcomes } from './tor-virtue-fixtures.ts';
import { fellowshipOutcomes } from './tor-fellowship-fixtures.ts';

export function must<T>(value: T | undefined | null, what = 'valor'): T {
  if (value === undefined || value === null) throw new Error(`Falta ${what}.`);
  return value;
}

/** Tabla del pack original en español por sufijo de id (`actions`, `elements.locations`…). */
export function esTable(suffix: string): PackTable {
  const pack = must(originalPack('es'), 'el pack es');
  return must(
    pack.tables.find((t) => t.id === `${pack.id}.${suffix}`),
    `la tabla ${suffix}`,
  );
}

export const CHAOS_FACTORS: readonly ChaosFactor[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Ids de elementos con forma de UUID (los eventos los validan con `z.uuid()`). */
export const uuid = (n: number): string =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

const distinct = (n: number): string[] => Array.from({ length: n }, (_, i) => uuid(1000 + i));

function keyed(id: string, trigger: KeyedScene['trigger']): KeyedScene {
  return { id, trigger, status: 'armed', repeatable: false };
}

/** Todas las operaciones del motor con entradas elegidas para recorrer cada rama de la traza. */
export function realOutcomes(): Outcome<unknown>[] {
  const out: Outcome<unknown>[] = [];
  const push = (o: Outcome<unknown>) => out.push(o);

  // Preguntas de Destino: todas las combinaciones de probabilidad, Caos, método y sabor.
  let seed = 1;
  for (const odds of ODDS) {
    for (const chaosFactor of CHAOS_FACTORS) {
      for (const method of FATE_METHODS) {
        for (const chaosFlavor of CHAOS_FLAVORS) {
          push(askFateQuestion(seededRng(seed++), { odds, chaosFactor, method, chaosFlavor }));
        }
      }
    }
  }
  // Doble que dispara el evento, doble que no, y regla del juego sin grados de éxito.
  push(askFateQuestion(scriptedRng([33]), { odds: 'likely', chaosFactor: 5 }));
  push(askFateQuestion(scriptedRng([77]), { odds: 'likely', chaosFactor: 5 }));
  push(askFateQuestion(scriptedRng([4, 4]), { odds: 'likely', chaosFactor: 5, method: 'check' }));
  push(
    askFateQuestion(scriptedRng([1]), {
      odds: 'certain',
      chaosFactor: 8,
      asRpgRule: true,
      degreesOfSuccess: false,
    }),
  );
  push(askFateQuestion(scriptedRng([22]), { odds: 'likely', chaosFactor: 3, asRpgRule: true }));

  // Eventos Aleatorios.
  const threads = createList('threads', [uuid(1)]);
  const six = createList('characters', distinct(6));
  push(generateRandomEvent(scriptedRng([30])));
  push(generateRandomEvent(scriptedRng([95, 7, 7]), { meaningTable: esTable('elements.objects') }));
  push(
    generateRandomEvent(scriptedRng([1]), {
      chosenFocus: 'closeThread',
      lists: { threads },
      plotArmorThreadIds: [uuid(1)],
    }),
  );
  push(
    generateRandomEvent(scriptedRng([10, 1]), {
      focusTable: 'preparedAdventure',
      lists: { features: createList('features', [uuid(2)]) },
    }),
  );
  push(generateRandomEvent(scriptedRng([35, 3, 1]), { lists: { characters: six } }));

  // Listas.
  push(rollOnList(scriptedRng([1]), threads));
  push(rollOnList(scriptedRng([10]), threads));
  push(rollOnList(scriptedRng([10, 1]), threads, 'reroll'));
  push(rollOnList(scriptedRng([]), createList('features')));
  const full = createList('threads', distinct(25));
  push(addEntry(threads, uuid(3)));
  push(addEntry(createList('characters', [uuid(4), uuid(4), uuid(4)]), uuid(4)));
  push(addEntry(full, uuid(5)));
  push(removeElement(createList('threads', [uuid(6), uuid(6)]), uuid(6)));
  push(cleanupList(full, { remove: [uuid(1000)] }));

  // Meaning Tables.
  push(rollMeaning(scriptedRng([1, 100]), esTable('actions')));
  push(rollMeaning(scriptedRng([50, 50]), esTable('elements.undead-descriptors')));
  push(
    rollMeaning(scriptedRng([3, 4]), {
      id: 'mythic-2e.elements.visions-and-dreams',
      family: 'elements',
      columns: [Array.from({ length: 100 }, (_, i) => `w${i + 1}`)],
    }),
  );
  push(
    rollFourW(seededRng(7), {
      who: esTable('elements.characters'),
      what: esTable('actions'),
      where: esTable('elements.locations'),
      why: esTable('actions'),
    }),
  );

  // Escenas.
  for (const roll of [8, 3, 4]) push(testExpectedScene(scriptedRng([roll]), { chaosFactor: 5 }));
  for (const roll of [3, 8]) {
    push(testExpectedScene(scriptedRng([roll]), { chaosFactor: 5, preparedAdventure: true }));
  }
  push(rollSceneAdjustment(scriptedRng([2])));
  push(rollSceneAdjustment(scriptedRng([8, 1, 3])));
  push(rollSceneAdjustment(scriptedRng([9, 1, 2])));
  push(rollSceneAdjustment(scriptedRng([7, 8, 1, 3])));
  push(rerollSceneAdjustment(scriptedRng([2]), 'No hay nadie a quien quitar'));

  // Factor de Caos.
  push(adjustChaosFactor(scriptedRng([3]), { chaosFactor: 5, mode: 'random' }));
  push(adjustChaosFactor(scriptedRng([8]), { chaosFactor: 5, mode: 'random' }));
  for (const pcInControl of [true, false]) {
    push(adjustChaosFactor(scriptedRng([]), { chaosFactor: 5, mode: 'standard', pcInControl }));
    push(adjustChaosFactor(scriptedRng([]), { chaosFactor: 5, mode: 'revertToMean', pcInControl }));
  }
  push(
    adjustChaosFactor(scriptedRng([]), { chaosFactor: 9, mode: 'standard', pcInControl: false }),
  );
  push(adjustChaosFactor(scriptedRng([]), { chaosFactor: 1, mode: 'standard', pcInControl: true }));

  // PNJ.
  push(npcBehavior(scriptedRng([22]), { odds: 'likely', chaosFactor: 5 }));
  push(npcBehavior(scriptedRng([90]), { odds: 'likely', chaosFactor: 5 }));
  push(npcStatistic(scriptedRng([44]), { odds: 'fiftyFifty', chaosFactor: 5, expectedValue: 12 }));
  push(npcStatistic(scriptedRng([5]), { odds: 'fiftyFifty', chaosFactor: 5, expectedValue: 7 }));

  // Progress Tracks.
  const track = createProgressTrack(10);
  const afterProgress = addProgress(track, { kind: 'progress', points: 6 });
  push(afterProgress);
  push(addProgress(afterProgress.value.track, { kind: 'flashpoint', points: 2 }));
  push(addProgress(afterProgress.value.track, { kind: 'track', points: 4 }));
  push(addProgress(track, { kind: 'triggeredFlashpoint', points: 2 }));
  push(discoveryCheck(scriptedRng([10, 5, 3]), track, { odds: 'fiftyFifty', chaosFactor: 5 }));
  push(discoveryCheck(scriptedRng([40, 9]), track, { odds: 'likely', chaosFactor: 5 }));
  push(discoveryCheck(scriptedRng([100]), track, { odds: 'fiftyFifty', chaosFactor: 5 }));

  // Keyed Scenes.
  push(adjustKeyedCounter(keyed('zombis', { counter: { value: 2, threshold: 3 } }), 1));
  push(
    evaluateKeyedScenes(scriptedRng([2, 8]), [
      keyed('emboscada', {
        counter: { value: 3, threshold: 3 },
        diceCheck: { sides: 10, atMost: 3 },
      }),
      keyed('tormenta', { diceCheck: { sides: 10, atMost: 3 } }),
      keyed('mensajero', { counter: { value: 4, threshold: 4 } }),
    ]),
  );

  // Peril Points y dados.
  push(spendPerilPoint(createPerilState(2, true)));
  push(startPlaySession({ quantity: 2, remaining: 0, replenishEachSession: true }));
  push(rollDiceExpression(scriptedRng([3, 5]), '2d6+3'));

  // The One Ring + Strider Mode.
  push(rollTor(scriptedRng([8, 6, 4]), { baseDice: 2, tn: 14 }));
  push(
    rollTor(scriptedRng([3, 9, 1, 2, 6, 5]), {
      baseDice: 2,
      tn: 10,
      favoured: true,
      hope: 'inspired',
      weary: true,
    }),
  );
  push(rollTor(scriptedRng([5, 4, 4]), { baseDice: 1, tn: 12, hope: 'hope' }));
  push(rollTor(scriptedRng([12, 1]), { baseDice: 1, tn: 20 }));
  push(rollTor(scriptedRng([11, 6]), { baseDice: 1, tn: 10, miserable: true }));
  push(rollTor(scriptedRng([6]), { baseDice: 1, tn: 20, magical: true }));
  push(tellingTable(scriptedRng([6]), 'middling'));
  push(tellingTable(scriptedRng([12]), 'doubtful'));
  push(loreTable(scriptedRng([11, 2, 5, 3, 12, 6]), ['action', 'aspect', 'focus']));
  push(fortuneTable(scriptedRng([11]), 'fortune'));
  push(fortuneTable(scriptedRng([4]), 'illFortune'));
  push(journeyEvent(scriptedRng([9, 11, 1]), 'dark', 'hard'));
  push(journeyEvent(scriptedRng([5, 8, 3]), 'border', 'road'));
  push(journeyEvent(scriptedRng([3, 2, 1]), 'border', null, 1));
  push(changeEyeAwareness(3, 1, 16));
  push(changeEyeAwareness(15, 2, 16));
  push(revelationEpisode(scriptedRng([7])));
  for (const outcome of combatOutcomes()) push(outcome);
  for (const outcome of fellowshipOutcomes()) push(outcome);
  for (const outcome of councilOutcomes()) push(outcome);
  for (const outcome of shadowOutcomes()) push(outcome);
  for (const outcome of questOutcomes()) push(outcome);
  for (const outcome of focusOutcomes()) push(outcome);
  for (const outcome of virtueOutcomes()) push(outcome);

  return out;
}

export function realSteps(): TraceStep[] {
  return realOutcomes().flatMap((o) => o.trace);
}
