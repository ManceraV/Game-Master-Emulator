import * as engine from '@gme/engine';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import {
  AskFateQuestionRequest,
  ChaosAdjustment,
  DiscoveryCheckRequest,
  DiscoveryCheckResult,
  EndSceneRequest,
  FateQuestionResult,
  NpcBehaviorResult,
  NpcStatisticResult,
  OracleEvent,
  outcome,
  RandomEventResult,
  RuleSettings,
  SceneAdjustmentResult,
  SceneTestResult,
} from '../src/index.ts';

const rng = () => engine.seededRng(7);
const column = (p: string) => Array.from({ length: 100 }, (_, i) => `${p}${i}`);
const ADVENTURE = '5b0c6a52-6a0e-4c43-9b9f-0f2d9a3c1e10';

describe('Los esquemas aceptan lo que produce el motor', () => {
  it('Pregunta de Destino (Fate Chart y Fate Check)', () => {
    for (const method of engine.FATE_METHODS) {
      const result = engine.askFateQuestion(rng(), { odds: 'likely', chaosFactor: 6, method });
      expect(outcome(FateQuestionResult).parse(result)).toEqual(result);
    }
  });

  it('Evento Aleatorio con lista y significado', () => {
    const characters = engine.createList('characters', ['villain']);
    const result = engine.generateRandomEvent(engine.scriptedRng([30, 1, 4, 5]), {
      lists: { characters },
      meaningTable: { id: 't', family: 'actions', columns: [column('a'), column('b')] },
    });
    expect(outcome(RandomEventResult).parse(result)).toEqual(result);
  });

  it('escenas, caos, PNJ y descubrimientos', () => {
    const scene = engine.testExpectedScene(rng(), { chaosFactor: 5 });
    expect(outcome(SceneTestResult).parse(scene)).toEqual(scene);
    const adjustment = engine.rollSceneAdjustment(engine.scriptedRng([8, 1, 6]));
    expect(outcome(SceneAdjustmentResult).parse(adjustment)).toEqual(adjustment);
    const chaos = engine.adjustChaosFactor(rng(), { chaosFactor: 5, mode: 'random' });
    expect(outcome(ChaosAdjustment).parse(chaos)).toEqual(chaos);
    const npc = engine.npcBehavior(rng(), { odds: 'likely', chaosFactor: 5 });
    expect(outcome(NpcBehaviorResult).parse(npc)).toEqual(npc);
    const stat = engine.npcStatistic(rng(), { odds: 'likely', chaosFactor: 5, expectedValue: 12 });
    expect(outcome(NpcStatisticResult).parse(stat)).toEqual(stat);
    const discovery = engine.discoveryCheck(
      engine.scriptedRng([1, 5, 6]),
      engine.createProgressTrack(15),
      {
        odds: 'fiftyFifty',
        chaosFactor: 5,
      },
    );
    expect(outcome(DiscoveryCheckResult).parse(discovery)).toEqual(discovery);
  });

  it('ajustes por defecto y preajustes', () => {
    for (const preset of engine.RULE_PRESETS)
      expect(RuleSettings.parse(engine.presetSettings(preset))).toBeTruthy();
  });
});

describe('Los tipos inferidos coinciden con los del motor', () => {
  it('resultados', () => {
    expectTypeOf<z.infer<typeof FateQuestionResult>>().toEqualTypeOf<engine.FateQuestionResult>();
    expectTypeOf<z.infer<typeof RandomEventResult>>().toEqualTypeOf<engine.RandomEventResult>();
    expectTypeOf<z.infer<typeof SceneTestResult>>().toEqualTypeOf<engine.SceneTestResult>();
    expectTypeOf<z.infer<typeof ChaosAdjustment>>().toEqualTypeOf<engine.ChaosAdjustment>();
    expectTypeOf<z.infer<typeof RuleSettings>>().toEqualTypeOf<engine.RuleSettings>();
  });
});

describe('Peticiones', () => {
  it('validan y normalizan la entrada', () => {
    const parsed = AskFateQuestionRequest.parse({
      adventureId: ADVENTURE,
      question: '  ¿Está cerrada?  ',
      odds: 'likely',
    });
    expect(parsed.question).toBe('¿Está cerrada?');
    expect(() =>
      AskFateQuestionRequest.parse({ adventureId: ADVENTURE, question: '', odds: 'likely' }),
    ).toThrow();
    expect(() =>
      AskFateQuestionRequest.parse({ adventureId: 'x', question: 'a', odds: 'likely' }),
    ).toThrow();
    expect(() =>
      AskFateQuestionRequest.parse({
        adventureId: ADVENTURE,
        question: 'a',
        odds: 'likely',
        manualRolls: [101],
      }),
    ).toThrow();
  });

  it('Discovery Check exige 50/50 o más', () => {
    const base = { adventureId: ADVENTURE, trackId: ADVENTURE };
    expect(DiscoveryCheckRequest.safeParse({ ...base, odds: 'unlikely' }).success).toBe(false);
    expect(DiscoveryCheckRequest.safeParse({ ...base, odds: 'fiftyFifty' }).success).toBe(true);
  });

  it('cierre de escena con valores por defecto', () => {
    const parsed = EndSceneRequest.parse({
      adventureId: ADVENTURE,
      summary: 'Huimos del templo.',
      pcInControl: false,
    });
    expect(parsed).toMatchObject({ listUpdates: [] });
  });
});

describe('Evento del oráculo', () => {
  const fate = engine.askFateQuestion(rng(), { odds: 'likely', chaosFactor: 5 });
  const event = {
    id: ADVENTURE,
    adventureId: ADVENTURE,
    sceneId: null,
    seq: 0,
    kind: 'fateQuestion',
    actorType: 'user',
    actorId: ADVENTURE,
    rollSource: 'server',
    engineVersion: engine.ENGINE_VERSION,
    contentVersions: {},
    input: { question: '¿Hay alguien?', odds: 'likely' },
    value: fate.value,
    rolls: fate.rolls,
    trace: fate.trace,
    createdAt: '2026-12-13T22:00:00.000Z',
    prevHash: null,
    hash: 'a'.repeat(64),
    signature: 'c2ln',
    retconnedBy: null,
  };

  it('discrimina por tipo y exige hashes SHA-256 y fecha ISO', () => {
    expect(OracleEvent.parse(event)).toEqual(event);
    expect(OracleEvent.safeParse({ ...event, hash: 'nope' }).success).toBe(false);
    expect(OracleEvent.safeParse({ ...event, kind: 'meaning' }).success).toBe(false);
    expect(OracleEvent.safeParse({ ...event, createdAt: 'ayer' }).success).toBe(false);
  });
});
