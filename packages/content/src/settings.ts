/**
 * Textos de los ajustes de reglas (`RuleSettings`) para el onboarding y "Personalizar"
 * (docs/03 §3.3): título, explicación propia y página del libro.
 */
import type { RuleSettings } from '@gme/engine';
import type { Locale } from './locale.ts';

export type SettingKey = keyof RuleSettings;

export interface SettingText {
  title: string;
  explanation: string;
  page: number | null;
}

/** Todas las claves de `RuleSettings`, en el orden en que las muestra la UI. */
export const SETTING_KEYS = [
  'fateMethod',
  'chaosFlavor',
  'chaosAdjustment',
  'eventFocusPolicy',
  'onEmptyListLine',
  'sceneBoundaries',
  'perilPoints',
  'preparedAdventure',
  'startingChaosFactor',
] as const satisfies readonly SettingKey[];

const PAGES: Readonly<Record<SettingKey, number | null>> = {
  fateMethod: 25,
  chaosFlavor: 147,
  chaosAdjustment: 114,
  eventFocusPolicy: 43,
  onEmptyListLine: 45,
  sceneBoundaries: 188,
  perilPoints: 170,
  preparedAdventure: 156,
  startingChaosFactor: 10,
};

type SettingCopy = Readonly<Record<SettingKey, { title: string; explanation: string }>>;

const ES: SettingCopy = {
  fateMethod: {
    title: 'Método de las Preguntas de Destino',
    explanation:
      'La Tabla del Destino usa un d100 y una tabla; la Tirada del Destino usa 2d10 con modificadores. Dan resultados parecidos: elige la que te resulte más cómoda en la mesa.',
  },
  chaosFlavor: {
    title: 'Variante de caos',
    explanation:
      'Decide cuánto influye el Factor de Caos en las respuestas. Estándar es la regla normal; caos medio, bajo o nulo hacen las respuestas más previsibles, para historias tranquilas o investigaciones largas.',
  },
  chaosAdjustment: {
    title: 'Ajuste del Caos al cerrar una escena',
    explanation:
      'Estándar: el Caos sube si tu PJ perdió el control y baja si lo tuvo. Volver a la media hace lo contrario, para que el Caos no se dispare ni se apague. Aleatorio lo decide un d10.',
  },
  eventFocusPolicy: {
    title: 'Elección del foco',
    explanation:
      'Por defecto el foco de cada Evento Aleatorio se tira. Puedes permitir elegirlo siempre o una vez cada cinco escenas, para empujar la historia hacia donde te interesa.',
  },
  onEmptyListLine: {
    title: 'Renglón vacío en una lista',
    explanation:
      'Si una tirada cae en un renglón vacío o tachado, puedes elegir tú el elemento o volver a tirar hasta que salga uno.',
  },
  sceneBoundaries: {
    title: 'Dónde termina una escena',
    explanation:
      'Una guía para decidir cuándo cerrar una escena: cuando deja de pasar algo interesante, al cambiar de tiempo o lugar, con un giro de la historia o con un cambio de ambiente. Solo orienta; decides tú.',
  },
  perilPoints: {
    title: 'Puntos de Peligro',
    explanation:
      'Unos pocos puntos para evitar un desenlace que acabaría la aventura de golpe. Eliges cuántos tienes y si se reponen al empezar cada sesión de juego.',
  },
  preparedAdventure: {
    title: 'Aventura preparada',
    explanation:
      'Para jugar una aventura escrita de antemano: las escenas siguen el guion, los eventos usan su propia tabla de foco y hay una lista de Rasgos de la aventura.',
  },
  startingChaosFactor: {
    title: 'Factor de Caos inicial',
    explanation:
      'El Caos con el que empieza la aventura. El 5 es el punto medio; empieza más alto si quieres una historia agitada desde el principio.',
  },
};

const EN: SettingCopy = {
  fateMethod: {
    title: 'Fate Question method',
    explanation:
      'The Fate Chart uses a d100 and a table; the Fate Check uses 2d10 with modifiers. They give similar results: pick whichever feels easier at the table.',
  },
  chaosFlavor: {
    title: 'Chaos variant',
    explanation:
      'Decides how much the Chaos Factor affects answers. Standard is the normal rule; mid, low or no chaos make answers more predictable, for calmer stories or long investigations.',
  },
  chaosAdjustment: {
    title: 'Chaos adjustment at the end of a scene',
    explanation:
      'Standard: Chaos goes up if your PC lost control and down if they kept it. Revert to the mean does the opposite, so Chaos neither explodes nor fades. Random lets a d10 decide.',
  },
  eventFocusPolicy: {
    title: 'Choosing the focus',
    explanation:
      'By default each Random Event’s focus is rolled. You can allow choosing it always or once every five scenes, to push the story where you want it to go.',
  },
  onEmptyListLine: {
    title: 'Empty line on a list',
    explanation:
      'If a roll lands on an empty or crossed-out line, you can pick the item yourself or roll again until one comes up.',
  },
  sceneBoundaries: {
    title: 'Where a scene ends',
    explanation:
      'A guide for deciding when to close a scene: when nothing interesting is happening any more, when time or place changes, with a shift in the story or with a change of mood. It only guides; you decide.',
  },
  perilPoints: {
    title: 'Peril Points',
    explanation:
      'A few points to avoid an outcome that would end the adventure outright. You choose how many you have and whether they come back at the start of each play session.',
  },
  preparedAdventure: {
    title: 'Prepared adventure',
    explanation:
      'For playing an adventure written in advance: scenes follow the script, events use their own focus table and there is a list of adventure Features.',
  },
  startingChaosFactor: {
    title: 'Starting Chaos Factor',
    explanation:
      'The Chaos the adventure starts with. 5 is the midpoint; start higher if you want a turbulent story from the beginning.',
  },
};

const COPY: Readonly<Record<Locale, SettingCopy>> = { es: ES, en: EN };

export function settingText(key: SettingKey, locale: Locale): SettingText {
  if (!Object.hasOwn(PAGES, key)) return { title: key, explanation: '', page: null };
  return { ...COPY[locale][key], page: PAGES[key] };
}
