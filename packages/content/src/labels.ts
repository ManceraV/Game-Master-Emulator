/**
 * Etiquetas traducidas de las enumeraciones del motor y de los contratos.
 * El tipo `LabelTable` obliga a cubrir todos los valores de cada grupo en los dos idiomas.
 */
import type {
  CampaignKind,
  FirstSceneStrategy,
  OracleEventKind,
  RandomEventCause,
} from '@gme/contracts';
import type {
  ChaosAdjustmentMode,
  ChaosFlavor,
  DiscoveryKind,
  EmptyLinePolicy,
  EventFocus,
  EventFocusPolicy,
  FateAnswer,
  FateMethod,
  ListKind,
  MeaningFamily,
  NpcBehaviorGuidance,
  Odds,
  ProgressKind,
  RulePreset,
  SceneAdjustment,
  SceneBoundaryStyle,
  SceneType,
} from '@gme/engine';
import type { z } from 'zod';
import type { Locale } from './locale.ts';

export const LABEL_GROUPS = [
  'odds',
  'answer',
  'focus',
  'list',
  'listSingular',
  'sceneType',
  'adjustment',
  'npcGuidance',
  'chaosAdjustment',
  'chaosFlavor',
  'fateMethod',
  'focusPolicy',
  'emptyLinePolicy',
  'sceneBoundaries',
  'preset',
  'campaignKind',
  'eventKind',
  'meaningFamily',
  'firstSceneStrategy',
  'randomEventCause',
] as const;
export type LabelGroup = (typeof LABEL_GROUPS)[number];

/** Valores que admite cada grupo. */
export interface LabelValues {
  odds: Odds;
  answer: FateAnswer;
  focus: EventFocus;
  list: ListKind;
  listSingular: ListKind;
  sceneType: SceneType;
  adjustment: SceneAdjustment;
  npcGuidance: NpcBehaviorGuidance;
  chaosAdjustment: ChaosAdjustmentMode;
  chaosFlavor: ChaosFlavor;
  fateMethod: FateMethod;
  focusPolicy: EventFocusPolicy;
  emptyLinePolicy: EmptyLinePolicy;
  sceneBoundaries: SceneBoundaryStyle;
  preset: RulePreset;
  campaignKind: z.infer<typeof CampaignKind>;
  eventKind: z.infer<typeof OracleEventKind>;
  meaningFamily: MeaningFamily;
  firstSceneStrategy: z.infer<typeof FirstSceneStrategy>;
  randomEventCause: z.infer<typeof RandomEventCause>;
}

export type LabelTable = { readonly [G in LabelGroup]: Readonly<Record<LabelValues[G], string>> };

const ES: LabelTable = {
  odds: {
    impossible: 'Imposible',
    nearlyImpossible: 'Casi imposible',
    veryUnlikely: 'Muy improbable',
    unlikely: 'Improbable',
    fiftyFifty: '50/50',
    likely: 'Probable',
    veryLikely: 'Muy probable',
    nearlyCertain: 'Casi seguro',
    certain: 'Seguro',
  },
  answer: {
    exceptionalYes: 'Sí excepcional',
    yes: 'Sí',
    no: 'No',
    exceptionalNo: 'No excepcional',
  },
  focus: {
    remoteEvent: 'Evento remoto',
    ambiguousEvent: 'Evento ambiguo',
    newNpc: 'PNJ nuevo',
    npcAction: 'Acción de un PNJ',
    npcNegative: 'PNJ negativo',
    npcPositive: 'PNJ positivo',
    moveTowardThread: 'Avance hacia un hilo',
    moveAwayFromThread: 'Alejamiento de un hilo',
    closeThread: 'Cierre de un hilo',
    pcNegative: 'PJ negativo',
    pcPositive: 'PJ positivo',
    currentContext: 'Contexto actual',
    adventureFeature: 'Rasgo de la aventura',
  },
  list: {
    threads: 'Lista de Hilos',
    characters: 'Lista de Personajes',
    features: 'Lista de Rasgos',
  },
  listSingular: { threads: 'Hilo', characters: 'Personaje', features: 'Rasgo' },
  sceneType: {
    first: 'Primera escena',
    expected: 'Esperada',
    altered: 'Alterada',
    interrupt: 'Interrumpida',
  },
  adjustment: {
    removeCharacter: 'Quitar un personaje',
    addCharacter: 'Añadir un personaje',
    reduceActivity: 'Reducir o quitar una actividad',
    increaseActivity: 'Intensificar una actividad',
    removeObject: 'Quitar un objeto',
    addObject: 'Añadir un objeto',
  },
  npcGuidance: {
    expectedAction: 'Hace lo que esperabas',
    expectedActionIntensified: 'Hace lo que esperabas, con más intensidad',
    nextMostExpected: 'Hace lo siguiente más esperable',
    oppositeOrNextIntensified: 'Hace lo contrario, o lo siguiente más esperable con más fuerza',
  },
  chaosAdjustment: {
    standard: 'Estándar',
    revertToMean: 'Volver a la media',
    random: 'Aleatorio',
  },
  chaosFlavor: {
    standard: 'Estándar',
    mid: 'Caos medio',
    low: 'Caos bajo',
    none: 'Sin caos',
  },
  fateMethod: { chart: 'Tabla del Destino', check: 'Tirada del Destino' },
  focusPolicy: {
    alwaysRoll: 'Siempre al azar',
    freeChoice: 'Elección libre',
    onePerFiveScenes: 'Una elección cada 5 escenas',
  },
  emptyLinePolicy: { ask: 'Elijo yo', reroll: 'Volver a tirar' },
  sceneBoundaries: {
    interest: 'Cuando deja de ser interesante',
    timeOrLocation: 'Cambio de tiempo o lugar',
    narrativeShift: 'Giro de la historia',
    mood: 'Cambio de ambiente',
  },
  preset: { classic: 'Clásico', narrative: 'Narrativo', unpredictable: 'Imprevisible' },
  campaignKind: { oneShot: 'One-shot', adventure: 'Aventura', campaign: 'Campaña' },
  eventKind: {
    fateQuestion: 'Pregunta de Destino',
    randomEvent: 'Evento Aleatorio',
    meaning: 'Significado',
    fourW: '4W',
    firstScene: 'Primera escena',
    sceneTest: 'Prueba de escena',
    sceneAdjustment: 'Ajuste de escena',
    sceneEnd: 'Cierre de escena',
    chaosOverride: 'Cambio manual del Caos',
    listRoll: 'Tirada en una lista',
    listUpdate: 'Cambio en una lista',
    npcBehavior: 'Comportamiento de PNJ',
    npcStatistic: 'Estadística de PNJ',
    dice: 'Tirada de dados',
    retcon: 'Retcon',
    discoveryCheck: 'Prueba de descubrimiento',
    trackProgress: 'Progreso del marcador',
    keyedTrigger: 'Escena programada',
    perilSpent: 'Punto de Peligro',
    systemRoll: 'Tirada del sistema',
    narration: 'Narración del GM',
    trackUpdate: 'Marcador de progreso',
    keyedUpdate: 'Cambio de escena programada',
    playSession: 'Sesión de juego',
    listSet: 'Varias listas',
    backtrack: 'Vuelta atrás',
    gmCorrection: 'Corrección al GM',
  },
  meaningFamily: { actions: 'Acciones', descriptions: 'Descripciones', elements: 'Elementos' },
  firstSceneStrategy: {
    idea: 'Tengo una idea',
    randomEvent: 'Sorpréndeme',
    meaning: 'Inspírame',
    fourW: '4W',
  },
  randomEventCause: {
    manual: 'Pedido por el jugador',
    fateQuestion: 'Por una Pregunta de Destino',
    sceneInterrupt: 'Por una escena interrumpida',
    preparedScene: 'Al empezar una escena de aventura preparada',
    firstScene: 'Para la primera escena',
    flashpoint: 'Por un Punto crítico del marcador',
    conclusion: 'Por la Conclusión del marcador',
    keyedScene: 'Por una escena programada',
  },
};

const EN: LabelTable = {
  odds: {
    impossible: 'Impossible',
    nearlyImpossible: 'Nearly Impossible',
    veryUnlikely: 'Very Unlikely',
    unlikely: 'Unlikely',
    fiftyFifty: '50/50',
    likely: 'Likely',
    veryLikely: 'Very Likely',
    nearlyCertain: 'Nearly Certain',
    certain: 'Certain',
  },
  answer: {
    exceptionalYes: 'Exceptional Yes',
    yes: 'Yes',
    no: 'No',
    exceptionalNo: 'Exceptional No',
  },
  focus: {
    remoteEvent: 'Remote Event',
    ambiguousEvent: 'Ambiguous Event',
    newNpc: 'New NPC',
    npcAction: 'NPC Action',
    npcNegative: 'NPC Negative',
    npcPositive: 'NPC Positive',
    moveTowardThread: 'Move Toward A Thread',
    moveAwayFromThread: 'Move Away From A Thread',
    closeThread: 'Close A Thread',
    pcNegative: 'PC Negative',
    pcPositive: 'PC Positive',
    currentContext: 'Current Context',
    adventureFeature: 'Adventure Feature',
  },
  list: {
    threads: 'Threads List',
    characters: 'Characters List',
    features: 'Features List',
  },
  listSingular: { threads: 'Thread', characters: 'Character', features: 'Feature' },
  sceneType: {
    first: 'First Scene',
    expected: 'Expected',
    altered: 'Altered',
    interrupt: 'Interrupt',
  },
  adjustment: {
    removeCharacter: 'Remove a character',
    addCharacter: 'Add a character',
    reduceActivity: 'Reduce or remove an activity',
    increaseActivity: 'Increase an activity',
    removeObject: 'Remove an object',
    addObject: 'Add an object',
  },
  npcGuidance: {
    expectedAction: 'Does what you expected',
    expectedActionIntensified: 'Does what you expected, more intensely',
    nextMostExpected: 'Does the next most expected thing',
    oppositeOrNextIntensified: 'Does the opposite, or the next most expected thing more strongly',
  },
  chaosAdjustment: {
    standard: 'Standard',
    revertToMean: 'Revert to the mean',
    random: 'Random',
  },
  chaosFlavor: {
    standard: 'Standard',
    mid: 'Mid-Chaos',
    low: 'Low-Chaos',
    none: 'No-Chaos',
  },
  fateMethod: { chart: 'Fate Chart', check: 'Fate Check' },
  focusPolicy: {
    alwaysRoll: 'Always roll',
    freeChoice: 'Free choice',
    onePerFiveScenes: 'One choice every 5 scenes',
  },
  emptyLinePolicy: { ask: 'I choose', reroll: 'Roll again' },
  sceneBoundaries: {
    interest: 'When it stops being interesting',
    timeOrLocation: 'Change of time or place',
    narrativeShift: 'Shift in the story',
    mood: 'Change of mood',
  },
  preset: { classic: 'Classic', narrative: 'Narrative', unpredictable: 'Unpredictable' },
  campaignKind: { oneShot: 'One-shot', adventure: 'Adventure', campaign: 'Campaign' },
  eventKind: {
    fateQuestion: 'Fate Question',
    randomEvent: 'Random Event',
    meaning: 'Meaning',
    fourW: '4W',
    firstScene: 'First scene',
    sceneTest: 'Scene test',
    sceneAdjustment: 'Scene adjustment',
    sceneEnd: 'End of scene',
    chaosOverride: 'Manual Chaos change',
    listRoll: 'List roll',
    listUpdate: 'List change',
    npcBehavior: 'NPC behavior',
    npcStatistic: 'NPC statistic',
    dice: 'Dice roll',
    retcon: 'Retcon',
    discoveryCheck: 'Discovery Check',
    trackProgress: 'Track progress',
    keyedTrigger: 'Keyed Scene',
    perilSpent: 'Peril Point',
    systemRoll: 'System roll',
    narration: 'GM narration',
    trackUpdate: 'Progress track',
    keyedUpdate: 'Keyed Scene change',
    playSession: 'Play session',
    listSet: 'Several lists',
    backtrack: 'Going back',
    gmCorrection: 'Correction to the GM',
  },
  meaningFamily: { actions: 'Actions', descriptions: 'Descriptions', elements: 'Elements' },
  firstSceneStrategy: {
    idea: 'I have an idea',
    randomEvent: 'Surprise me',
    meaning: 'Inspire me',
    fourW: '4W',
  },
  randomEventCause: {
    manual: 'Requested by the player',
    fateQuestion: 'From a Fate Question',
    sceneInterrupt: 'From an Interrupt Scene',
    preparedScene: 'At the start of a prepared-adventure scene',
    firstScene: 'For the first scene',
    flashpoint: 'From a track Flashpoint',
    conclusion: 'From the track Conclusion',
    keyedScene: 'From a Keyed Scene',
  },
};

export const LABELS: Readonly<Record<Locale, LabelTable>> = { es: ES, en: EN };

/** Etiqueta traducida de un valor (`label('odds', 'likely', 'es')` → "Probable"). */
export function label(group: LabelGroup, value: string, locale: Locale): string {
  const table: Readonly<Record<string, string>> = LABELS[locale][group];
  return Object.hasOwn(table, value) ? (table[value] ?? value) : value;
}

// ── Etiquetas internas (solo para las trazas) ──────────────────────────────

/** Propósitos que pasa el motor a `Resolver.roll`. */
export const ROLL_PURPOSES = [
  'fate.chart',
  'fate.check',
  'event.focus',
  'list.section',
  'list.line',
  'meaning.first',
  'meaning.second',
  'scene.test',
  'scene.adjustment',
  'chaos.random',
  'track.discovery',
  'keyed.trigger',
  'dice.expression',
  'tor.feat',
  'tor.success',
  'tor.telling',
  'tor.lore',
  'tor.lore.row',
  'tor.fortune',
  'tor.illFortune',
  'tor.journey',
  'tor.journey.detail',
  'tor.journey.target',
  'tor.harm',
  'tor.revelation',
  'tor.quest',
] as const;
export type RollPurpose = (typeof ROLL_PURPOSES)[number];

export interface InternalLabelValues {
  rollPurpose: RollPurpose;
  progressKind: ProgressKind;
  discoveryKind: DiscoveryKind;
  bool: 'true' | 'false';
}
export type InternalLabelGroup = keyof InternalLabelValues;
export const INTERNAL_LABEL_GROUPS = [
  'rollPurpose',
  'progressKind',
  'discoveryKind',
  'bool',
] as const satisfies readonly InternalLabelGroup[];
type InternalTable = {
  readonly [G in InternalLabelGroup]: Readonly<Record<InternalLabelValues[G], string>>;
};

export const INTERNAL_LABELS: Readonly<Record<Locale, InternalTable>> = {
  es: {
    rollPurpose: {
      'fate.chart': 'la Tabla del Destino',
      'fate.check': 'la Tirada del Destino',
      'event.focus': 'el foco del evento',
      'list.section': 'la sección de la lista',
      'list.line': 'el renglón de la lista',
      'meaning.first': 'la primera palabra',
      'meaning.second': 'la segunda palabra',
      'scene.test': 'la prueba de escena',
      'scene.adjustment': 'el ajuste de escena',
      'chaos.random': 'el ajuste aleatorio del Caos',
      'track.discovery': 'el descubrimiento',
      'keyed.trigger': 'la escena programada',
      'dice.expression': 'tus dados',
      'tor.feat': 'el dado de Proeza',
      'tor.success': 'un dado de Éxito',
      'tor.telling': 'la Tabla de Respuestas',
      'tor.lore': 'la sección de la Tabla del Saber',
      'tor.lore.row': 'la palabra de la Tabla del Saber',
      'tor.fortune': 'la Tabla de Fortuna',
      'tor.illFortune': 'la Tabla de Mala Fortuna',
      'tor.journey': 'el suceso de viaje',
      'tor.journey.detail': 'el detalle del suceso',
      'tor.journey.target': 'a quién le toca el suceso',
      'tor.harm': 'cuánto daño hace',
      'tor.quest': 'la misión del Mecenas',
      'tor.revelation': 'el Episodio de Revelación',
    },
    progressKind: {
      progress: 'avance',
      flashpoint: 'Punto crítico',
      track: 'avance por la búsqueda',
      triggeredFlashpoint: 'Punto crítico provocado',
    },
    discoveryKind: {
      progress: 'Avance',
      flashpoint: 'Punto crítico',
      track: 'Avance del marcador',
      strengthenProgress: 'Refuerzo del avance',
    },
    bool: { true: 'sí', false: 'no' },
  },
  en: {
    rollPurpose: {
      'fate.chart': 'the Fate Chart',
      'fate.check': 'the Fate Check',
      'event.focus': 'the event focus',
      'list.section': 'the list section',
      'list.line': 'the list line',
      'meaning.first': 'the first word',
      'meaning.second': 'the second word',
      'scene.test': 'the scene test',
      'scene.adjustment': 'the scene adjustment',
      'chaos.random': 'the random Chaos adjustment',
      'track.discovery': 'the discovery',
      'keyed.trigger': 'the Keyed Scene',
      'dice.expression': 'your dice',
      'tor.feat': 'the Feat die',
      'tor.success': 'a Success die',
      'tor.telling': 'the Telling Table',
      'tor.lore': 'the Lore Table section',
      'tor.lore.row': 'the Lore Table word',
      'tor.fortune': 'the Fortune Table',
      'tor.illFortune': 'the Ill-Fortune Table',
      'tor.journey': 'the journey event',
      'tor.journey.detail': 'the event detail',
      'tor.journey.target': 'who faces the event',
      'tor.harm': 'how much it hurts',
      'tor.quest': 'the patron’s quest',
      'tor.revelation': 'the Revelation Episode',
    },
    progressKind: {
      progress: 'progress',
      flashpoint: 'Flashpoint',
      track: 'progress from the search',
      triggeredFlashpoint: 'Flashpoint caused by the track',
    },
    discoveryKind: {
      progress: 'Progress',
      flashpoint: 'Flashpoint',
      track: 'Track progress',
      strengthenProgress: 'Strengthen progress',
    },
    bool: { true: 'yes', false: 'no' },
  },
};

export function internalLabel(group: InternalLabelGroup, value: string, locale: Locale): string {
  const table: Readonly<Record<string, string>> = INTERNAL_LABELS[locale][group];
  return Object.hasOwn(table, value) ? (table[value] ?? value) : value;
}
