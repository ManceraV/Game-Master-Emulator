/**
 * Una muestra (o varias) de cada tipo de evento del oráculo, con trazas reales del motor y
 * validadas con el contrato. Las comparten los tests de explicaciones.
 */
import { OracleEvent } from '@gme/contracts';
import {
  adjustChaosFactor,
  askFateQuestion,
  changeEyeAwareness,
  boutOfMadness,
  councilRoll,
  endCouncil,
  endQuest,
  focusShadow,
  patronQuest,
  hardenWill,
  featIndex,
  fortuneTable,
  journeyEvent,
  loreTable,
  revelationEpisode,
  rollTor,
  startCouncil,
  tellingTable,
  type TorRollInput,
  addProgress,
  adjustKeyedCounter,
  createList,
  createPerilState,
  createProgressTrack,
  discoveryCheck,
  evaluateKeyedScenes,
  generateRandomEvent,
  npcBehavior,
  npcStatistic,
  type Outcome,
  rollDiceExpression,
  rollFourW,
  rollMeaning,
  rollOnList,
  rollSceneAdjustment,
  scriptedRng,
  spendPerilPoint,
  startPlaySession,
  testExpectedScene,
  sourceOfInjury,
  takeRest,
  type TorHarmLevel,
  type TorHarmSource,
} from '@gme/engine';
import { esTable, uuid } from './fixtures.ts';
import { combatSamples } from './tor-combat-fixtures.ts';
import { SHADOWED } from './tor-shadow-fixtures.ts';
import { harmed, resting, virtueRoll } from './tor-virtue-fixtures.ts';

export type Kind = OracleEvent['kind'];

const SCENE = uuid(900);
let seq = 0;

/** Evento completo y validado con el contrato a partir de una jugada del motor. */
export function event(
  kind: Kind,
  input: unknown,
  outcome: Outcome<unknown> | { value: unknown },
): OracleEvent {
  seq++;
  return OracleEvent.parse({
    id: uuid(seq),
    adventureId: uuid(800),
    sceneId: SCENE,
    seq,
    actorType: 'user',
    actorId: 'user-1',
    rollSource: 'server',
    engineVersion: '0.1.0',
    contentVersions: { 'gme-core-es': '1' },
    rolls: 'rolls' in outcome ? outcome.rolls : [],
    trace: 'trace' in outcome ? outcome.trace : [],
    createdAt: '2026-01-02T03:04:05.000Z',
    prevHash: seq === 1 ? null : 'a'.repeat(64),
    hash: 'b'.repeat(64),
    signature: 'c2lnbmF0dXJl',
    retconnedBy: null,
    kind,
    input,
    value: outcome.value,
  });
}

export const QUEEN = uuid(501);
const characters = createList('characters', [QUEEN]);
const sceneRef = (sceneNumber: number) => ({ sceneId: SCENE, sceneNumber });

/** Marcador de 10 puntos sobre el hilo uuid(600), con 3 puntos ya anotados. */
export const TRACK = uuid(700);
const trackRef = { trackId: TRACK, threadId: uuid(600) };
const track10 = createProgressTrack(10);
const track3 = { ...track10, points: 3 };

function progress(
  track: typeof track10,
  kind: 'progress' | 'flashpoint' | 'triggeredFlashpoint',
  points: number,
  atSceneEnd?: boolean,
): OracleEvent {
  const outcome = addProgress(track, { kind, points });
  return event(
    'trackProgress',
    { trackId: TRACK, kind, points, ...(atSceneEnd === undefined ? {} : { atSceneEnd }) },
    {
      ...outcome,
      value: {
        ...trackRef,
        before: track.points,
        after: outcome.value.track.points,
        length: track.length,
        triggeredFlashpointPhases: outcome.value.triggeredFlashpointPhases,
        concluded: outcome.value.concluded,
      },
    },
  );
}

/** Escena programada «Ataque de zombis»: 3 escenas sin zombis y 1–3 en 1d10. */
export const KEYED = uuid(710);
const zombies = {
  id: KEYED,
  trigger: { counter: { value: 2, threshold: 3 }, diceCheck: { sides: 10, atMost: 3 } },
  status: 'armed' as const,
  repeatable: true,
};

function keyedCheck(roll: number): OracleEvent {
  const counted = adjustKeyedCounter(zombies, 1);
  const evaluated = evaluateKeyedScenes(scriptedRng([roll]), [counted.value]);
  return event(
    'keyedTrigger',
    { phase: 'check' },
    {
      rolls: evaluated.rolls,
      trace: [...counted.trace, ...evaluated.trace],
      value: {
        phase: 'check',
        checks: [
          {
            keyedId: KEYED,
            event: 'Ataque de zombis',
            counter: { before: 2, after: 3, threshold: 3 },
            dice: { roll, sides: 10, atMost: 3 },
            triggered: evaluated.value.triggeredIds.length > 0,
          },
        ],
      },
    },
  );
}

function discovery(rolls: number[], odds: 'fiftyFifty' | 'likely', track = track3): OracleEvent {
  const outcome = discoveryCheck(scriptedRng(rolls), track, { odds, chaosFactor: 5 });
  return event(
    'discoveryCheck',
    { trackId: TRACK, odds },
    { ...outcome, value: { ...outcome.value, ...trackRef, before: track.points } },
  );
}

function chaosEnd(
  pcInControl: boolean | undefined,
  outcome: ReturnType<typeof adjustChaosFactor>,
  listChanges: unknown[] = [],
): OracleEvent {
  return event(
    'sceneEnd',
    { summary: 'Llegamos a la torre.', pcInControl, listUpdates: [] },
    {
      ...outcome,
      value: { ...sceneRef(3), chaos: outcome.value, listChanges },
    },
  );
}

const HERO = uuid(700);
const TOR_ROLL_INPUT = {
  action: 'roll',
  heroId: HERO,
  spendHope: false,
  inspired: false,
  journey: false,
  inCombat: false,
  modifierDice: 0,
  favoured: false,
  illFavoured: false,
  magical: false,
} as const;

/** Tirada de TOR con la forma del contrato (`TorRollValue`). */
function torRoll(
  kind: 'skill' | 'valour' | 'shadow',
  rolls: number[],
  input: TorRollInput,
  extra: Record<string, unknown> = {},
): OracleEvent {
  const outcome = rollTor(scriptedRng(rolls), input);
  return event(
    'systemRoll',
    { ...TOR_ROLL_INPUT, kind, ...(kind === 'skill' ? { skill: 'explore' } : {}) },
    {
      ...outcome,
      value: {
        action: 'roll',
        heroId: HERO,
        heroName: 'Pía',
        kind,
        ...outcome.value,
        hopeSpent: input.hope && input.hope !== 'none' ? 1 : 0,
        favoured: outcome.value.feat?.mode ?? 'normal',
        weary: input.weary ?? false,
        miserable: input.miserable ?? false,
        shadowGained: null,
        eye: null,
        ...extra,
      },
    },
  );
}

/** Sombra: una tirada con un Defecto, un ataque de locura y endurecer la voluntad. */
function shadowSamples(): OracleEvent[] {
  const bout = boutOfMadness(SHADOWED, 'dread');
  const harden = hardenWill({ ...SHADOWED, shadow: 3 });
  const hero = { heroId: HERO, heroName: 'Pía' };
  return [
    event(
      'systemRoll',
      { ...TOR_ROLL_INPUT, kind: 'skill', skill: 'courtesy', flaw: 'grasping' },
      (() => {
        const o = rollTor(scriptedRng([7, 2, 4, 3]), { baseDice: 2, tn: 14, illFavoured: true });
        return {
          ...o,
          value: {
            action: 'roll',
            ...hero,
            kind: 'skill',
            ...o.value,
            hopeSpent: 0,
            favoured: o.value.feat?.mode ?? 'normal',
            weary: false,
            miserable: false,
            shadowGained: null,
            eye: null,
          },
        };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'madness', heroId: HERO, source: 'dread' },
      { ...bout, value: { action: 'madness', ...hero, ...bout.value } },
    ),
    event(
      'systemRoll',
      { action: 'hardenWill', heroId: HERO },
      { ...harden, value: { action: 'hardenWill', ...hero, ...harden.value } },
    ),
  ];
}

/** Misiones de Mecenas: una tirada que da misión (y adopta Mecenas) y su final cumplido. */
function questSamples(): OracleEvent[] {
  const start = patronQuest(scriptedRng([2]), 'gandalf', 'roll', { done: [] });
  const end = endQuest({ patron: 'gandalf', number: 2 }, 'completed');
  return [
    event(
      'systemRoll',
      { action: 'questStart', patron: 'gandalf', how: 'roll' },
      { ...start, value: { action: 'questStart', ...start.value, adopted: true } },
    ),
    event(
      'systemRoll',
      { action: 'questEnd', outcome: 'completed', note: 'El aliado llegó a tiempo' },
      { ...end, value: { action: 'questEnd', ...end.value } },
    ),
  ];
}

/** Viaje: una marcha que entra en una Zona Peligrosa y las tiradas que resuelven sucesos. */
function journeySamples(): OracleEvent[] {
  const outcome = { eventId: uuid(720), effect: null, amount: 0, everyone: false, totalDays: 6 };
  const roll = (dice: number[], value: Record<string, unknown>) =>
    torRoll('skill', dice, { baseDice: 2, tn: 14 }, value);
  const peril = { name: 'Las Ciénagas', from: 6, to: 8, rating: 2, left: 2 };
  const march = { advance: 4, from: 3, to: 6, legEnd: 12, hexes: 12, days: 2, totalDays: 4 };
  return [
    roll([8, 6, 4], {
      march: { ...march, arrived: false, finished: false, peril, mounted: true },
    }),
    roll([3, 1, 1], {
      journeyEvent: {
        ...outcome,
        event: 'mishap',
        applies: true,
        days: 1,
        effect: 'fatigue',
        amount: 1,
      },
    }),
    roll([8, 6, 4], {
      journeyEvent: { ...outcome, event: 'short-cut', applies: true, days: -1, totalDays: 1 },
    }),
    roll([3, 1, 1], {
      journeyEvent: {
        ...outcome,
        event: 'despair',
        applies: true,
        days: 0,
        effect: 'shadow',
        amount: 1,
        everyone: true,
      },
    }),
    roll([8, 6, 4], { journeyEvent: { ...outcome, event: 'mishap', applies: false, days: 0 } }),
    roll([3, 1, 1], {
      journeyEvent: { ...outcome, event: 'joyful-sight', applies: false, days: 0 },
    }),
  ];
}

/** Virtudes, marcha forzada, descansos y daño fuera de combate. */
function virtueSamples(): OracleEvent[] {
  const friend = uuid(701);
  const reliefs = [
    { heroId: friend, heroName: 'Bran', fatigue: 0, virtue: 'endurance-of-the-ranger' },
  ];
  const help = virtueRoll(['desperate-courage'], 'desperate-courage');
  const magic = virtueRoll(['ways-of-the-wild'], 'ways-of-the-wild');
  const march = { advance: 4, from: 3, to: 6, legEnd: 12, hexes: 12, days: 2, totalDays: 4 };
  const remembered = journeyEvent(scriptedRng([5, 9, 3]), 'dark', null, 0, 'pair', true);
  const rest = (kind: 'short' | 'prolonged', heroes: Parameters<typeof resting>[0][]) => {
    const refuge = kind === 'prolonged';
    const fellowship = refuge ? { [HERO]: 2 } : {};
    const o = takeRest({ kind, refuge, fellowship, heroes: heroes.map((h) => resting(h)) });
    return event(
      'systemRoll',
      { action: 'rest', kind, refuge, fellowship },
      { ...o, value: { action: 'rest', ...o.value, fellowshipLeft: 1 } },
    );
  };
  const harm = (
    dice: number[],
    source: TorHarmSource,
    level: TorHarmLevel,
    o: Parameters<typeof harmed>[0] = {},
  ) => {
    const out = sourceOfInjury(scriptedRng(dice), harmed({ id: HERO, ...o }), source, level);
    return event(
      'systemRoll',
      { action: 'harm', heroId: HERO, source, level },
      { ...out, value: { action: 'harm', ...out.value } },
    );
  };
  return [
    torRoll(
      'skill',
      [8, 6, 4, 5, 3],
      { baseDice: 2, hope: 'inspired', tn: 14 },
      { virtues: help.value.virtues, virtueShadow: 1 },
    ),
    torRoll(
      'skill',
      [6, 4],
      { baseDice: 2, magical: true, tn: 14 },
      { virtues: magic.value.virtues, hopeSpent: 1 },
    ),
    torRoll(
      'skill',
      [8, 6, 4],
      { baseDice: 2, tn: 14 },
      {
        march: {
          ...march,
          arrived: false,
          finished: false,
          peril: null,
          forced: true,
          fatigue: 2,
          reliefs,
        },
      },
    ),
    event(
      'systemRoll',
      { action: 'journeyEvent' },
      {
        ...remembered,
        value: { action: 'journeyEvent', ...remembered.value, heroId: HERO, reliefs },
      },
    ),
    rest('short', [
      { id: HERO, virtues: ['cram'], endurance: 12 },
      { id: friend, name: 'Bran', wounded: true, virtues: ['tough-as-old-tree-roots'] },
    ]),
    rest('prolonged', [{ id: HERO, hope: 0, virtues: ['the-art-of-smoking'] }]),
    harm([3, 7], 'falling', 'moderate'),
    harm([12], 'poison', 'severe'),
    harm([11, 4], 'cold', 'grievous'),
    harm([11, 6], 'fire', 'severe'),
    harm([9], 'fire', 'severe', {
      endurance: 4,
      wounded: true,
      virtues: ['high-destiny'],
      highDestiny: true,
    }),
    harm([4], 'suffocation', 'severe'),
  ];
}

/** Foco de Comunidad y papeles: tirada con apoyo, suceso con papel y Sombra por el Foco. */
function focusSamples(): OracleEvent[] {
  const friend = uuid(701);
  const shadow = focusShadow([{ id: HERO, focus: friend }], friend, 'wounded');
  const company = journeyEvent(scriptedRng([5, 1, 1]), 'wild', null, 0, 'company');
  return [
    torRoll(
      'skill',
      [8, 6, 4, 5, 3],
      { baseDice: 2, modifierDice: 2, tn: 14 },
      { support: { heroId: friend, heroName: 'Bran', dice: 2, focus: true } },
    ),
    event(
      'systemRoll',
      { action: 'journeyEvent' },
      {
        ...company,
        value: { action: 'journeyEvent', ...company.value, heroId: HERO, targets: [HERO] },
      },
    ),
    event(
      'systemRoll',
      { action: 'focusShadow', heroId: friend, reason: 'wounded', automatic: true },
      {
        ...shadow,
        value: {
          action: 'focusShadow',
          heroId: friend,
          heroName: 'Bran',
          reason: 'wounded',
          heroes: [{ heroId: HERO, heroName: 'Pía', shadow: { from: 1, to: 2 } }],
          eye: null,
        },
      },
    ),
  ];
}

/** Un consejo: empieza (la Tabla decide), Presentación, Interacción que lo gana y el final. */
function councilSamples(): OracleEvent[] {
  const start = startCouncil(scriptedRng([10]), {
    goal: 'Que el alcalde abra el puente',
    audience: 'El alcalde',
    resistance: { likely: 3, other: 6 },
    attitude: 'friendly',
  });
  const council = start.value.council;
  const told = start.value.resistanceTelling;
  const intro = councilRoll(council, { success: true, icons: 1 }, HERO);
  const win = councilRoll(
    { ...intro.value.council, successes: 2 },
    { success: true, icons: 0 },
    HERO,
  );
  const end = endCouncil(win.value.council, null);
  return [
    event(
      'systemRoll',
      { action: 'councilStart', goal: council.goal, resistance: { likely: 3, other: 6 } },
      {
        ...start,
        value: {
          action: 'councilStart',
          goal: council.goal,
          audience: council.audience,
          resistance: council.resistance,
          attitude: council.attitude,
          resistanceTelling: told && {
            face: told.face,
            answer: told.answer,
            extreme: told.extreme,
          },
          attitudeTelling: null,
        },
      },
    ),
    torRoll('skill', [8, 6, 4], { baseDice: 2, tn: 14 }, { council: intro.value.progress }),
    torRoll(
      'skill',
      [9, 5, 4, 3],
      { baseDice: 2, tn: 14, modifierDice: 1 },
      { council: win.value.progress },
    ),
    event(
      'systemRoll',
      { action: 'councilEnd', automatic: true },
      {
        ...end,
        value: { action: 'councilEnd', ...end.value },
      },
    ),
  ];
}

const listChange = (op: string, applied: boolean, reason: string | null, line: number | null) => ({
  op,
  list: 'threads',
  elementId: uuid(600),
  applied,
  reason,
  line,
});

/** Al menos un evento por tipo; el tipo obliga a cubrirlos todos. */
export const SAMPLES: { readonly [K in Kind]: readonly OracleEvent[] } = {
  fateQuestion: [
    event(
      'fateQuestion',
      { question: '¿Hay guardias en la puerta?', odds: 'likely' },
      askFateQuestion(scriptedRng([42]), { odds: 'likely', chaosFactor: 5 }),
    ),
    event(
      'fateQuestion',
      { question: '¿Me ven?', odds: 'unlikely', method: 'check' },
      askFateQuestion(scriptedRng([4, 4]), { odds: 'unlikely', chaosFactor: 6, method: 'check' }),
    ),
    event(
      'fateQuestion',
      { question: '¿Acierto?', odds: 'certain', asRpgRule: true, degreesOfSuccess: false },
      askFateQuestion(scriptedRng([1]), {
        odds: 'certain',
        chaosFactor: 8,
        asRpgRule: true,
        degreesOfSuccess: false,
      }),
    ),
    event(
      'fateQuestion',
      { question: '¿Esquivo?', odds: 'likely', asRpgRule: true },
      askFateQuestion(scriptedRng([22]), { odds: 'likely', chaosFactor: 3, asRpgRule: true }),
    ),
    event(
      'fateQuestion',
      { question: '¿Llueve?', odds: 'fiftyFifty' },
      askFateQuestion(scriptedRng([60]), {
        odds: 'fiftyFifty',
        chaosFactor: 7,
        chaosFlavor: 'low',
      }),
    ),
  ],
  randomEvent: [
    event(
      'randomEvent',
      {
        context: null,
        focus: null,
        meaningTableId: 'gme-core-es.actions',
        cause: 'fateQuestion',
        causeEventId: uuid(1),
      },
      generateRandomEvent(scriptedRng([30, 1, 7, 7]), {
        lists: { characters },
        meaningTable: esTable('elements.objects'),
      }),
    ),
    event(
      'randomEvent',
      {
        context: 'En el mercado',
        focus: null,
        meaningTableId: 'gme-core-es.actions',
        cause: 'manual',
        causeEventId: null,
      },
      generateRandomEvent(scriptedRng([95])),
    ),
    event(
      'randomEvent',
      {
        context: null,
        focus: 'npcAction',
        meaningTableId: 'gme-core-es.actions',
        cause: 'manual',
        causeEventId: null,
      },
      generateRandomEvent(scriptedRng([10]), { chosenFocus: 'npcAction', lists: { characters } }),
    ),
    event(
      'randomEvent',
      {
        context: 'Encontrar al traidor',
        focus: 'currentContext',
        meaningTableId: 'gme-core-es.actions',
        cause: 'flashpoint',
        causeEventId: uuid(1),
      },
      generateRandomEvent(scriptedRng([50, 3, 9]), { chosenFocus: 'currentContext' }),
    ),
    event(
      'randomEvent',
      {
        context: 'Encontrar al traidor',
        focus: 'currentContext',
        meaningTableId: 'gme-core-es.actions',
        cause: 'conclusion',
        causeEventId: uuid(1),
      },
      generateRandomEvent(scriptedRng([50, 4, 2]), { chosenFocus: 'currentContext' }),
    ),
    event(
      'randomEvent',
      {
        context: 'Ataque de zombis',
        focus: 'currentContext',
        meaningTableId: 'gme-core-es.actions',
        cause: 'keyedScene',
        causeEventId: uuid(1),
      },
      generateRandomEvent(scriptedRng([50, 7, 1]), { chosenFocus: 'currentContext' }),
    ),
  ],
  meaning: [
    event(
      'meaning',
      { tableId: 'gme-core-es.actions' },
      rollMeaning(scriptedRng([1, 100]), esTable('actions')),
    ),
    event(
      'meaning',
      { tableId: 'gme-core-es.elements.undead-descriptors' },
      rollMeaning(scriptedRng([9, 9]), esTable('elements.undead-descriptors')),
    ),
  ],
  fourW: [
    event(
      'fourW',
      {
        tables: {
          who: 'gme-core-es.elements.characters',
          what: 'gme-core-es.actions',
          where: 'gme-core-es.elements.locations',
          why: 'gme-core-es.actions',
        },
      },
      rollFourW(scriptedRng([1, 2, 3, 4, 5, 6, 7, 8]), {
        who: esTable('elements.characters'),
        what: esTable('actions'),
        where: esTable('elements.locations'),
        why: esTable('actions'),
      }),
    ),
  ],
  firstScene: [
    event(
      'firstScene',
      { strategy: 'idea', idea: 'Una boda que sale muy mal' },
      { value: sceneRef(1) },
    ),
    event('firstScene', { strategy: 'fourW' }, { value: sceneRef(1) }),
  ],
  sceneTest: [
    ...[8, 3, 4].map((roll) => {
      const outcome = testExpectedScene(scriptedRng([roll]), { chaosFactor: 5 });
      return event(
        'sceneTest',
        { expectedScene: 'Llegamos a la posada' },
        { ...outcome, value: { ...outcome.value, ...sceneRef(2) } },
      );
    }),
    // La Conclusión de un marcador abre la escena sin probarla (p. 138).
    event(
      'sceneTest',
      { expectedScene: 'El traidor, al descubierto' },
      {
        trace: [{ rule: 'TRACK.CONCLUSION', params: { points: 10, length: 10 } }],
        value: {
          type: 'expected',
          startsWithRandomEvent: false,
          roll: null,
          conclusionTrackId: TRACK,
          ...sceneRef(3),
        },
      },
    ),
  ],
  sceneAdjustment: [
    event('sceneAdjustment', {}, rollSceneAdjustment(scriptedRng([2]))),
    event('sceneAdjustment', {}, rollSceneAdjustment(scriptedRng([9, 1, 2]))),
  ],
  sceneEnd: [
    chaosEnd(
      false,
      adjustChaosFactor(scriptedRng([]), { chaosFactor: 5, mode: 'standard', pcInControl: false }),
      [listChange('create', true, null, 4), listChange('reinforce', false, 'maxEntries', null)],
    ),
    chaosEnd(undefined, adjustChaosFactor(scriptedRng([3]), { chaosFactor: 5, mode: 'random' })),
    chaosEnd(
      true,
      adjustChaosFactor(scriptedRng([]), { chaosFactor: 1, mode: 'standard', pcInControl: true }),
    ),
  ],
  chaosOverride: [
    event(
      'chaosOverride',
      { chaosFactor: 7, reason: 'La ciudad arde' },
      { value: { before: 4, after: 7 } },
    ),
  ],
  listRoll: [
    event('listRoll', { list: 'characters' }, rollOnList(scriptedRng([1]), characters)),
    event('listRoll', { list: 'characters' }, rollOnList(scriptedRng([10]), characters)),
    event('listRoll', { list: 'threads' }, rollOnList(scriptedRng([]), createList('threads'))),
  ],
  listUpdate: [
    event(
      'listUpdate',
      { op: 'create', list: 'threads', name: 'Encontrar al traidor' },
      { value: listChange('create', true, null, 4) },
    ),
    event(
      'listUpdate',
      { op: 'reinforce', list: 'threads', elementId: uuid(600) },
      { value: listChange('reinforce', true, null, 7) },
    ),
    event(
      'listUpdate',
      { op: 'reinforce', list: 'threads', elementId: uuid(600) },
      { value: listChange('reinforce', false, 'maxEntries', null) },
    ),
    event(
      'listUpdate',
      { op: 'create', list: 'threads', name: 'Otro hilo' },
      { value: { ...listChange('create', false, 'listFull', null), elementId: null } },
    ),
    event(
      'listUpdate',
      { op: 'remove', list: 'threads', elementId: uuid(600) },
      { value: listChange('remove', true, null, null) },
    ),
  ],
  listSet: [
    event(
      'listSet',
      { op: 'create', kinds: ['threads', 'characters'], label: 'Mazmorra' },
      {
        value: {
          op: 'create',
          lists: [
            { id: uuid(610), kind: 'threads', label: 'Mazmorra', main: false },
            { id: uuid(611), kind: 'characters', label: 'Mazmorra', main: false },
          ],
        },
      },
    ),
    event(
      'listSet',
      { op: 'rename', listId: uuid(612), label: 'Ciudad' },
      {
        value: {
          op: 'rename',
          lists: [{ id: uuid(612), kind: 'threads', label: 'Ciudad', main: true }],
          previousLabel: null,
        },
      },
    ),
    event(
      'listSet',
      { op: 'use', listIds: [uuid(610), uuid(613)] },
      {
        value: {
          op: 'use',
          lists: [
            { id: uuid(610), kind: 'threads', label: 'Mazmorra', main: false },
            { id: uuid(613), kind: 'characters', label: null, main: true },
          ],
        },
      },
    ),
    event(
      'listSet',
      { op: 'move', elementId: uuid(600), fromListId: uuid(612), toListId: uuid(610) },
      {
        value: {
          op: 'move',
          lists: [
            { id: uuid(612), kind: 'threads', label: null, main: true },
            { id: uuid(610), kind: 'threads', label: 'Mazmorra', main: false },
          ],
          entries: 2,
        },
      },
    ),
    event(
      'listSet',
      { op: 'copy', elementId: uuid(600), fromListId: uuid(612), toListId: uuid(610) },
      {
        value: {
          op: 'copy',
          lists: [
            { id: uuid(612), kind: 'threads', label: 'Ciudad', main: true },
            { id: uuid(610), kind: 'threads', label: 'Mazmorra', main: false },
          ],
          entries: 1,
        },
      },
    ),
    event(
      'listSet',
      { op: 'remove', listId: uuid(611) },
      {
        value: {
          op: 'remove',
          lists: [{ id: uuid(611), kind: 'characters', label: 'Mazmorra', main: false }],
        },
      },
    ),
  ],
  npcBehavior: [
    event(
      'npcBehavior',
      { expectedAction: 'Desenvaina la espada', odds: 'likely' },
      npcBehavior(scriptedRng([22]), { odds: 'likely', chaosFactor: 5 }),
    ),
    event(
      'npcBehavior',
      { expectedAction: 'Huye', odds: 'likely' },
      npcBehavior(scriptedRng([90]), { odds: 'likely', chaosFactor: 5 }),
    ),
  ],
  npcStatistic: [
    event(
      'npcStatistic',
      { statistic: 'Fuerza', expectedValue: 7, odds: 'fiftyFifty' },
      npcStatistic(scriptedRng([5]), { odds: 'fiftyFifty', chaosFactor: 5, expectedValue: 7 }),
    ),
  ],
  dice: [
    event(
      'dice',
      { expression: '2d6+3', label: 'Ataque' },
      rollDiceExpression(scriptedRng([3, 5]), '2d6+3'),
    ),
    event('dice', { expression: '1d20' }, rollDiceExpression(scriptedRng([17]), '1d20')),
  ],
  systemRoll: [
    torRoll('skill', [8, 6, 4], { baseDice: 2, tn: 14 }),
    torRoll('skill', [3, 9, 1, 2, 6, 5], {
      baseDice: 2,
      tn: 10,
      favoured: true,
      hope: 'inspired',
      weary: true,
    }),
    torRoll('valour', [12, 1], { baseDice: 1, tn: 20 }),
    torRoll(
      'shadow',
      [11, 6],
      { baseDice: 1, tn: 10, miserable: true },
      { shadowGained: 2, eye: { from: 3, to: 6, threshold: 16, hunt: false } },
    ),
    event(
      'systemRoll',
      { action: 'telling', question: '¿Hay luz en la posada?', chance: 'middling' },
      (() => {
        const o = tellingTable(scriptedRng([6]), 'middling');
        return { ...o, value: { action: 'telling', ...o.value } };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'telling', chance: 'doubtful' },
      (() => {
        const o = tellingTable(scriptedRng([11]), 'doubtful');
        return { ...o, value: { action: 'telling', ...o.value } };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'lore', columns: ['action', 'aspect', 'focus'] },
      (() => {
        const o = loreTable(scriptedRng([11, 2, 5, 3, 12, 6]), ['action', 'aspect', 'focus']);
        return { ...o, value: { action: 'lore', entries: o.value } };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'fortune', table: 'illFortune', automatic: true },
      (() => {
        const o = fortuneTable(scriptedRng([11]), 'illFortune');
        return {
          ...o,
          value: {
            action: 'fortune',
            table: o.value.table,
            face: o.value.face,
            entry: featIndex(o.value.face),
            heroId: HERO,
            eye: { from: 4, to: 6, threshold: 16, hunt: false },
          },
        };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'journeyEvent', terrain: 'hard' },
      (() => {
        const o = journeyEvent(scriptedRng([9, 11, 1]), 'dark', 'hard');
        return { ...o, value: { action: 'journeyEvent', ...o.value, heroId: HERO } };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'journeyEvent', terrain: 'road' },
      (() => {
        const o = journeyEvent(scriptedRng([5, 8, 3]), 'border', 'road');
        return { ...o, value: { action: 'journeyEvent', ...o.value, heroId: null } };
      })(),
    ),
    event(
      'systemRoll',
      { action: 'eye', delta: 2, reset: false, reason: 'Sombra ganada en la ciénaga' },
      (() => {
        const o = changeEyeAwareness(15, 2, 16);
        return { ...o, value: { action: 'eye', eye: o.value, reset: false } };
      })(),
    ),
    ...combatSamples([HERO, uuid(701)]).map((c) => event('systemRoll', c.input, c.outcome)),
    ...councilSamples(),
    ...shadowSamples(),
    ...questSamples(),
    ...focusSamples(),
    ...journeySamples(),
    ...virtueSamples(),
    event(
      'systemRoll',
      { action: 'revelation' },
      (() => {
        const o = revelationEpisode(scriptedRng([7]));
        return {
          ...o,
          value: {
            action: 'revelation',
            face: o.value.face,
            entry: featIndex(o.value.face),
            eyeAfter: 2,
          },
        };
      })(),
    ),
  ],
  retcon: [
    event(
      'retcon',
      { reason: 'Me equivoqué de probabilidad', targetEventId: uuid(1) },
      { value: { targetEventId: uuid(1) } },
    ),
  ],
  backtrack: [
    event(
      'backtrack',
      { to: 'event', targetEventId: uuid(1), reason: 'Mi personaje no haría eso' },
      {
        value: {
          fromSeq: 4,
          undone: 6,
          scene: { number: 2, open: true },
          chaos: { before: 6, after: 5 },
          restores: true,
        },
      },
    ),
    event(
      'backtrack',
      { to: 'lastPlay', targetEventId: uuid(1) },
      {
        value: {
          fromSeq: 9,
          undone: 1,
          scene: { number: 3, open: false },
          chaos: { before: 5, after: 5 },
          restores: false,
        },
      },
    ),
    event(
      'backtrack',
      { to: 'event', targetEventId: uuid(1) },
      {
        value: {
          fromSeq: 0,
          undone: 12,
          scene: null,
          chaos: { before: 5, after: 5 },
          restores: true,
        },
      },
    ),
  ],
  gmCorrection: [
    event(
      'gmCorrection',
      { op: 'add', text: 'El puente ya estaba roto', targetEventId: uuid(1) },
      { value: { correctionId: uuid(900), text: 'El puente ya estaba roto' } },
    ),
    event(
      'gmCorrection',
      { op: 'resolve', correctionId: uuid(900) },
      { value: { correctionId: uuid(900), text: 'El puente ya estaba roto' } },
    ),
  ],
  trackUpdate: [
    event(
      'trackUpdate',
      { op: 'create', threadId: uuid(600), length: 10 },
      { value: { ...trackRef, op: 'create', length: 10 } },
    ),
    event(
      'trackUpdate',
      { op: 'remove', trackId: TRACK },
      { value: { ...trackRef, op: 'remove', length: 10 } },
    ),
  ],
  trackProgress: [
    progress(track10, 'progress', 2),
    // Cruza el umbral de la fase 1 sin Punto crítico: el marcador lo provoca.
    progress(track3, 'progress', 2, true),
    progress(track3, 'flashpoint', 3),
    progress({ ...track10, points: 8, flashpointInPhase: [true] }, 'triggeredFlashpoint', 2),
  ],
  discoveryCheck: [
    // Sí: una tirada en la tabla de descubrimiento.
    discovery([30, 6], 'fiftyFifty'),
    // Sí excepcional: dos tiradas, sumadas.
    discovery([5, 3, 8], 'likely'),
    // No excepcional: no hay más pruebas en esta escena.
    discovery([95], 'fiftyFifty'),
  ],
  keyedUpdate: [
    event(
      'keyedUpdate',
      {
        op: 'create',
        event: 'Ataque de zombis',
        trigger: '3 escenas sin zombis',
        threshold: 3,
        everyScene: false,
        diceCheck: { sides: 10, atMost: 3 },
        repeatable: true,
        randomEvent: true,
      },
      { value: { op: 'create', keyedId: KEYED, event: 'Ataque de zombis', status: 'armed' } },
    ),
    event(
      'keyedUpdate',
      {
        op: 'create',
        event: 'La luna llena',
        trigger: 'Pasan 5 escenas',
        threshold: 5,
        everyScene: true,
        repeatable: false,
        randomEvent: true,
      },
      { value: { op: 'create', keyedId: uuid(712), event: 'La luna llena', status: 'armed' } },
    ),
    event(
      'keyedUpdate',
      {
        op: 'create',
        event: 'Una reliquia extraña',
        trigger: 'Cuando lo decida',
        everyScene: false,
        repeatable: false,
        randomEvent: false,
      },
      {
        value: { op: 'create', keyedId: uuid(711), event: 'Una reliquia extraña', status: 'armed' },
      },
    ),
    ...(['trigger', 'done', 'remove'] as const).map((op) =>
      event(
        'keyedUpdate',
        { op, keyedId: KEYED },
        {
          value: {
            op,
            keyedId: KEYED,
            event: 'Ataque de zombis',
            status: op === 'trigger' ? 'triggered' : op === 'done' ? 'spent' : 'armed',
          },
        },
      ),
    ),
  ],
  keyedTrigger: [
    // El contador llega a 3 y la tirada (2 ≤ 3) la dispara.
    keyedCheck(2),
    // La tirada (8) falla: sigue esperando.
    keyedCheck(8),
    event(
      'keyedTrigger',
      { phase: 'occurs' },
      {
        value: {
          phase: 'occurs',
          keyedId: KEYED,
          event: 'Ataque de zombis',
          repeatable: true,
          randomEvent: true,
        },
      },
    ),
  ],
  perilSpent: [
    (() => {
      const spent = spendPerilPoint(createPerilState(2));
      return event(
        'perilSpent',
        { note: 'El puente cede y caigo al río' },
        { ...spent, value: { before: 2, remaining: spent.value.remaining, quantity: 2 } },
      );
    })(),
    // El último: ya no quedan.
    event('perilSpent', {}, { value: { before: 1, remaining: 0, quantity: 2 } }),
  ],
  playSession: [
    (() => {
      const replenished = startPlaySession({
        quantity: 2,
        remaining: 0,
        replenishEachSession: true,
      });
      return event(
        'playSession',
        { op: 'start' },
        { ...replenished, value: { number: 3, peril: { before: 0, after: 2 } } },
      );
    })(),
    event('playSession', { op: 'start' }, { value: { number: 1, peril: null } }),
    event('playSession', { op: 'end' }, { value: { number: 3, peril: null } }),
  ],
  narration: [
    event(
      'narration',
      { text: '[susurro] La puerta cede… [pausa larga] ¿Qué hacen?' },
      { value: { plain: 'La puerta cede… ¿Qué hacen?', characters: 27 } },
    ),
  ],
};

export const ALL = Object.values(SAMPLES).flat();
