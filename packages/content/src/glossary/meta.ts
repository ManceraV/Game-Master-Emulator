import type { RuleId } from '@gme/engine';

/** Datos del glosario que no dependen del idioma: id, término del libro, reglas y páginas. */
export const GLOSSARY_META = [
  {
    id: 'fate-question',
    bookTerm: 'Fate Question',
    ruleIds: ['FATE.ODDS', 'FATE.ANSWER'],
    pages: [17],
  },
  { id: 'odds', bookTerm: 'Odds', ruleIds: ['FATE.ODDS'], pages: [18] },
  {
    id: 'fate-chart',
    bookTerm: 'Fate Chart',
    ruleIds: ['FATE.CHART.LOOKUP', 'FATE.ANSWER'],
    pages: [19],
  },
  {
    id: 'fate-check',
    bookTerm: 'Fate Check',
    ruleIds: ['FATE.CHECK.MODIFIERS', 'FATE.ANSWER'],
    pages: [25],
  },
  {
    id: 'exceptional-answers',
    bookTerm: 'Exceptional Yes / Exceptional No',
    ruleIds: ['FATE.ANSWER'],
    pages: [24],
  },
  {
    id: 'chaos-factor',
    bookTerm: 'Chaos Factor',
    ruleIds: ['CHAOS.ADJUST', 'CHAOS.CLAMP', 'FATE.CHART.LOOKUP', 'SCENE.TEST'],
    pages: [114],
  },
  {
    id: 'chaos-flavors',
    bookTerm: 'Mid-Chaos, Low-Chaos and No-Chaos',
    ruleIds: ['FATE.CHAOS_FLAVOR'],
    pages: [147],
  },
  {
    id: 'random-event',
    bookTerm: 'Random Event',
    ruleIds: ['FATE.RANDOM_EVENT.CHECK', 'EVENT.FOCUS.ROLL', 'MEANING.ROLL'],
    pages: [35],
  },
  {
    id: 'event-focus',
    bookTerm: 'Event Focus',
    ruleIds: ['EVENT.FOCUS.ROLL', 'EVENT.FOCUS.CHOSEN', 'EVENT.FOCUS.EMPTY_LIST_FALLBACK'],
    pages: [37, 42, 44],
  },
  {
    id: 'meaning-tables',
    bookTerm: 'Meaning Tables',
    ruleIds: ['MEANING.ROLL', 'MEANING.DOUBLED'],
    pages: [46, 50],
  },
  {
    id: 'lists',
    bookTerm: 'Lists',
    ruleIds: [
      'LIST.ROLL.SECTION',
      'LIST.ROLL.LINE',
      'LIST.ROLL.CHOOSE',
      'LIST.ROLL.EMPTY',
      'LIST.ADD',
      'LIST.MAX_WEIGHT',
      'LIST.FULL',
      'LIST.REMOVE',
      'LIST.CLEANUP',
    ],
    pages: [44, 111, 113, 169],
  },
  {
    id: 'threads-list',
    bookTerm: 'Threads List',
    ruleIds: ['LIST.ADD', 'LIST.ROLL.LINE'],
    pages: [44],
  },
  {
    id: 'characters-list',
    bookTerm: 'Characters List',
    ruleIds: ['LIST.ADD', 'LIST.ROLL.LINE'],
    pages: [44],
  },
  { id: 'first-scene', bookTerm: 'First Scene', ruleIds: ['MEANING.4W'], pages: [63, 64] },
  { id: 'expected-scene', bookTerm: 'Expected Scene', ruleIds: ['SCENE.TEST'], pages: [67] },
  {
    id: 'altered-scene',
    bookTerm: 'Altered Scene',
    ruleIds: ['SCENE.TEST', 'SCENE.ADJUSTMENT'],
    pages: [67],
  },
  { id: 'interrupt-scene', bookTerm: 'Interrupt Scene', ruleIds: ['SCENE.TEST'], pages: [72] },
  {
    id: 'scene-adjustment-table',
    bookTerm: 'Scene Adjustment Table',
    ruleIds: ['SCENE.ADJUSTMENT', 'SCENE.ADJUSTMENT.REROLL', 'SCENE.ADJUSTMENT.CONFLICT'],
    pages: [70, 71],
  },
  {
    id: 'bookkeeping',
    bookTerm: 'Bookkeeping',
    ruleIds: ['CHAOS.ADJUST', 'LIST.ADD', 'LIST.REMOVE'],
    pages: [111],
  },
  { id: 'npc-behavior', bookTerm: 'NPC Behavior', ruleIds: ['NPC.BEHAVIOR'], pages: [106] },
  { id: 'npc-statistics', bookTerm: 'NPC Statistics', ruleIds: ['NPC.STATISTIC'], pages: [127] },
  {
    id: 'rpg-rule',
    bookTerm: 'Fate Questions as RPG rules',
    ruleIds: ['FATE.AS_RPG_RULE', 'FATE.EXCEPTIONAL_IGNORED'],
    pages: [28],
  },
  {
    id: 'progress-track',
    bookTerm: 'Thread Progress Track',
    ruleIds: [
      'TRACK.PROGRESS',
      'TRACK.FLASHPOINT',
      'TRACK.PHASE_FLASHPOINT',
      'TRACK.CONCLUSION',
      'TRACK.PLOT_ARMOR',
      'TRACK.DISCOVERY.QUESTION',
      'TRACK.DISCOVERY.TABLE',
      'TRACK.DISCOVERY.BLOCKED',
    ],
    pages: [132, 136],
  },
  {
    id: 'keyed-scenes',
    bookTerm: 'Keyed Scenes',
    ruleIds: ['KEYED.COUNTER', 'KEYED.TRIGGER'],
    pages: [149],
  },
  {
    id: 'peril-points',
    bookTerm: 'Peril Points',
    ruleIds: ['PERIL.SPENT', 'PERIL.REPLENISH'],
    pages: [170],
  },
  {
    id: 'prepared-adventure',
    bookTerm: 'Prepared Adventures',
    ruleIds: ['EVENT.FOCUS.PREPARED', 'SCENE.PREPARED_TEST'],
    pages: [156],
  },
  { id: 'dice-roller', bookTerm: '—', ruleIds: ['DICE.EXPRESSION'], pages: [] },
  { id: 'verified-log', bookTerm: '—', ruleIds: ['DICE.ROLL'], pages: [] },
] as const satisfies readonly {
  id: string;
  bookTerm: string;
  ruleIds: readonly RuleId[];
  pages: readonly number[];
}[];

export type GlossaryId = (typeof GLOSSARY_META)[number]['id'];

export interface GlossaryCopy {
  term: string;
  summary: string;
  body: string;
}

export type GlossaryTexts = Readonly<Record<GlossaryId, GlossaryCopy>>;
