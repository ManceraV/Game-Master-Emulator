/**
 * Forma de los parámetros de cada regla, independiente del idioma: página del libro, entrada del
 * glosario, cómo se formatea cada parámetro y qué variante de la plantilla toca.
 *
 * Los parámetros salen de `r.step(...)` y de `Resolver.roll` en packages/engine/src.
 */
import type { RuleId, TraceStep } from '@gme/engine';
import type { InternalLabelGroup, LabelGroup } from '../labels.ts';
import type { TorParamFormat } from '../tor/format.ts';
import { TOR_RULE_SHAPES } from '../tor/rules.ts';

export type Params = TraceStep['params'];

/**
 * - Un grupo de etiquetas (`odds`, `answer`…): el valor se traduce con `label()`.
 * - Un grupo interno (`rollPurpose`, `bool`…): idem con las etiquetas de las trazas.
 * - `signed`: número con signo (+2, −1).
 * - `tableId`: nombre legible de una Meaning Table.
 * - `adjustmentList`: ajustes de escena separados por comas, traducidos y unidos.
 */
export type ParamFormat =
  LabelGroup | InternalLabelGroup | TorParamFormat | 'signed' | 'tableId' | 'adjustmentList';

export interface RuleShape {
  page: number | null;
  glossaryId: string | null;
  formats?: Readonly<Record<string, ParamFormat>>;
  /** Claves de variante que cada idioma debe definir en `variants`. */
  variants?: readonly string[];
  /** Elige la variante según los parámetros; `null` usa la plantilla base (`line`). */
  variant?: (params: Params) => string | null;
}

const has = (params: Params, key: string): boolean => Object.hasOwn(params, key);

export const RULE_SHAPES: Readonly<Record<RuleId, RuleShape>> = {
  'DICE.ROLL': { page: null, glossaryId: null, formats: { purpose: 'rollPurpose' } },

  'FATE.ODDS': {
    page: 18,
    glossaryId: 'odds',
    formats: { odds: 'odds', method: 'fateMethod' },
  },
  'FATE.CHART.LOOKUP': {
    page: 19,
    glossaryId: 'fate-chart',
    formats: { odds: 'odds' },
    variants: ['noExceptionalYes', 'noExceptionalNo'],
    variant: (p) =>
      p['exceptionalYes'] === null
        ? 'noExceptionalYes'
        : p['exceptionalNo'] === null
          ? 'noExceptionalNo'
          : null,
  },
  'FATE.CHAOS_FLAVOR': {
    page: 147,
    glossaryId: 'chaos-flavors',
    formats: { flavor: 'chaosFlavor' },
  },
  'FATE.CHECK.MODIFIERS': {
    page: 25,
    glossaryId: 'fate-check',
    formats: { oddsModifier: 'signed', chaosModifier: 'signed', modifier: 'signed' },
  },
  'FATE.ANSWER': {
    page: 24,
    glossaryId: 'exceptional-answers',
    formats: { answer: 'answer', modifier: 'signed' },
    variants: ['check'],
    variant: (p) => (has(p, 'dice') ? 'check' : null),
  },
  'FATE.EXCEPTIONAL_IGNORED': {
    page: 30,
    glossaryId: 'rpg-rule',
    formats: { rawAnswer: 'answer', answer: 'answer' },
  },
  'FATE.RANDOM_EVENT.CHECK': {
    page: 35,
    glossaryId: 'random-event',
    variants: ['noDoubles', 'triggered'],
    variant: (p) =>
      p['doubles'] === null ? 'noDoubles' : p['triggered'] === true ? 'triggered' : null,
  },
  'FATE.AS_RPG_RULE': { page: 28, glossaryId: 'rpg-rule' },

  'EVENT.FOCUS.ROLL': { page: 37, glossaryId: 'event-focus', formats: { focus: 'focus' } },
  'EVENT.FOCUS.CHOSEN': { page: 42, glossaryId: 'event-focus', formats: { focus: 'focus' } },
  'EVENT.FOCUS.EMPTY_LIST_FALLBACK': {
    page: 44,
    glossaryId: 'event-focus',
    formats: { focus: 'focus', list: 'list' },
  },
  'EVENT.FOCUS.PREPARED': {
    page: 164,
    glossaryId: 'prepared-adventure',
    formats: { focus: 'focus' },
  },

  'MEANING.ROLL': { page: 46, glossaryId: 'meaning-tables', formats: { tableId: 'tableId' } },
  'MEANING.DOUBLED': { page: 50, glossaryId: 'meaning-tables' },
  'MEANING.4W': {
    page: 64,
    glossaryId: 'first-scene',
    formats: { who: 'tableId', what: 'tableId', where: 'tableId', why: 'tableId' },
  },

  'LIST.ROLL.SECTION': { page: 44, glossaryId: 'lists' },
  'LIST.ROLL.LINE': { page: 45, glossaryId: 'lists' },
  'LIST.ROLL.CHOOSE': { page: 45, glossaryId: 'lists' },
  'LIST.ROLL.EMPTY': { page: 44, glossaryId: 'lists', formats: { list: 'list' } },
  'LIST.ADD': { page: 111, glossaryId: 'lists', formats: { list: 'list' } },
  'LIST.MAX_WEIGHT': { page: 111, glossaryId: 'lists' },
  'LIST.FULL': { page: 113, glossaryId: 'lists', formats: { list: 'list' } },
  'LIST.REMOVE': { page: 113, glossaryId: 'lists', formats: { list: 'list' } },
  'LIST.CLEANUP': { page: 113, glossaryId: 'lists', formats: { list: 'list' } },

  'SCENE.TEST': {
    page: 67,
    glossaryId: 'expected-scene',
    formats: { type: 'sceneType' },
    variants: ['altered', 'interrupt'],
    variant: (p) => (p['type'] === 'altered' || p['type'] === 'interrupt' ? p['type'] : null),
  },
  'SCENE.ADJUSTMENT': {
    page: 70,
    glossaryId: 'scene-adjustment-table',
    formats: { adjustments: 'adjustmentList' },
    variants: ['makeTwo'],
    variant: (p) => (typeof p['roll'] === 'number' && p['roll'] >= 7 ? 'makeTwo' : null),
  },
  'SCENE.ADJUSTMENT.REROLL': {
    page: 71,
    glossaryId: 'scene-adjustment-table',
    variants: ['makeTwoAgain'],
    variant: (p) => (p['reason'] === 'makeTwoAgain' && has(p, 'roll') ? 'makeTwoAgain' : null),
  },
  'SCENE.ADJUSTMENT.CONFLICT': {
    page: 71,
    glossaryId: 'scene-adjustment-table',
    formats: { first: 'adjustment', second: 'adjustment' },
  },
  'SCENE.PREPARED_TEST': {
    page: 191,
    glossaryId: 'prepared-adventure',
    variants: ['randomEvent'],
    variant: (p) => (p['randomEvent'] === true ? 'randomEvent' : null),
  },

  'CHAOS.ADJUST': {
    page: 114,
    glossaryId: 'chaos-factor',
    formats: { mode: 'chaosAdjustment', delta: 'signed' },
    variants: ['randomDown', 'randomUp', 'inControl'],
    variant: (p) => {
      if (p['mode'] === 'random') return p['delta'] === -1 ? 'randomDown' : 'randomUp';
      return p['pcInControl'] === true ? 'inControl' : null;
    },
  },
  'CHAOS.CLAMP': { page: 114, glossaryId: 'chaos-factor' },

  'NPC.BEHAVIOR': {
    page: 106,
    glossaryId: 'npc-behavior',
    formats: { answer: 'answer', guidance: 'npcGuidance' },
    variants: ['additionalAction'],
    variant: (p) => (p['additionalAction'] === true ? 'additionalAction' : null),
  },
  'NPC.STATISTIC': {
    page: 127,
    glossaryId: 'npc-statistics',
    variants: ['specialCondition'],
    variant: (p) => (p['specialCondition'] === true ? 'specialCondition' : null),
  },

  'TRACK.PROGRESS': { page: 132, glossaryId: 'progress-track', formats: { kind: 'progressKind' } },
  'TRACK.FLASHPOINT': { page: 134, glossaryId: 'progress-track' },
  'TRACK.PHASE_FLASHPOINT': { page: 134, glossaryId: 'progress-track' },
  'TRACK.CONCLUSION': { page: 135, glossaryId: 'progress-track' },
  'TRACK.PLOT_ARMOR': { page: 135, glossaryId: 'progress-track' },
  'TRACK.DISCOVERY.QUESTION': {
    page: 136,
    glossaryId: 'progress-track',
    formats: { odds: 'odds' },
  },
  'TRACK.DISCOVERY.TABLE': {
    page: 137,
    glossaryId: 'progress-track',
    formats: { kind: 'discoveryKind' },
  },
  'TRACK.DISCOVERY.BLOCKED': { page: 136, glossaryId: 'progress-track' },

  'KEYED.COUNTER': { page: 149, glossaryId: 'keyed-scenes', formats: { delta: 'signed' } },
  'KEYED.TRIGGER': {
    page: 150,
    glossaryId: 'keyed-scenes',
    variants: ['notTriggered', 'counterOnly'],
    variant: (p) => {
      if (!has(p, 'roll')) return 'counterOnly';
      return p['triggered'] === true ? null : 'notTriggered';
    },
  },

  'PERIL.SPENT': { page: 170, glossaryId: 'peril-points' },
  'PERIL.REPLENISH': { page: 170, glossaryId: 'peril-points' },

  'DICE.EXPRESSION': { page: null, glossaryId: 'dice-roller' },
  ...TOR_RULE_SHAPES,
};
