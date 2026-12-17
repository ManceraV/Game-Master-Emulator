/**
 * Reparto de voces (D27, docs/08 §0.6): qué tipo de voz le va a un personaje y con cuál se suple un
 * tipo que no tiene voz propia.
 */
import type { VoiceSlot, VoiceType } from '@gme/contracts';

/** Nombre para comparar: sin tildes, en minúsculas y con un espacio entre palabras. */
export const speakerKey = (name: string): string =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');

/**
 * Palabras que dicen qué voz va, ya sin tildes, en el orden en que se miran. Solo lo que se dice de
 * alguien (en su descripción o en nombres como «la reina»): un nombre propio no dice nada.
 */
const HINTS: readonly (readonly [VoiceType, string])[] = [
  [
    'creature',
    'dragon|dragona|trol|troll|orco|orc|ogro|ogre|demonio|demon|diablo|devil|espectro|wraith|fantasma|ghost|bestia|beast|monstruo|monster|criatura|creature|huargo|warg|gigante|giant|arana|spider|golem|vampiro|vampire|zombi|zombie|tumulario|wight',
  ],
  [
    'high',
    'nino|nina|ninos|chiquillo|chiquilla|crio|cria|bebe|child|boy|girl|kid|hada|fairy|duende|goblin|trasgo|imp|diablillo|pixie',
  ],
  [
    'oldWoman',
    'anciana|vieja|abuela|viejecita|grandmother|granny|crone|hag|old woman|elderly woman',
  ],
  [
    'female',
    'mujer|reina|dama|senora|senorita|doncella|princesa|sacerdotisa|guerrera|capitana|elfa|enana|posadera|tabernera|mercadera|hechicera|bruja|maga|madre|hija|hermana|tia|viuda|condesa|duquesa|alcaldesa|soldada|cazadora|ladrona|ella|woman|queen|lady|maiden|princess|priestess|mother|daughter|sister|aunt|widow|witch|sorceress|countess|duchess|she',
  ],
  ['oldMan', 'anciano|viejo|abuelo|viejecito|ermitano|grandfather|old man|elderly man|hermit'],
  [
    'deepMale',
    'enano|guerrero|barbaro|herrero|capitan|rey|verdugo|bandido|maton|jefe|dwarf|warrior|barbarian|blacksmith|captain|king|executioner|bandit|thug|warlord',
  ],
  [
    'male',
    'hombre|senor|principe|sacerdote|elfo|posadero|tabernero|mercader|hechicero|mago|padre|hijo|hermano|tio|viudo|conde|duque|alcalde|soldado|cazador|ladron|monje|guardia|centinela|man|lord|prince|priest|innkeeper|merchant|wizard|father|son|brother|uncle|widower|count|duke|mayor|soldier|monk|guard|sentry|he',
  ],
];
const HINT_WORDS = HINTS.map(
  ([voice, words]) => [voice, new RegExp(`(?<![a-z])(?:${words})(?![a-z])`)] as const,
);

/**
 * Si nada lo dice, lo dice la gramática: el artículo («la del molino») o la terminación de un oficio
 * («carretero», «mensajera»). Los nombres propios cortos no cuentan.
 */
const GRAMMAR: readonly (readonly [VoiceType, RegExp])[] = [
  ['female', /^(?:la|una) /],
  ['male', /^(?:el|un) /],
  ['female', /(?<![a-z])[a-z]{3,}(?:era|dora)(?![a-z])/],
  ['male', /(?<![a-z])[a-z]{3,}(?:ero|dor)(?![a-z])/],
];

/** Lo que es, sin lo que sigue: de «guardia de la reina» o «elfo que busca a su madre», el principio. */
const WHAT_FOLLOWS = /[,.;:()«»"]|(?<![a-z])(?:que|quien|de|del|con|who|that|with|of)(?![a-z])/;

/** Voces para alternar cuando no se sabe nada, de modo que dos personajes suenen distinto. */
const TURNS: readonly VoiceType[] = ['male', 'female', 'deepMale', 'high', 'oldMan', 'oldWoman'];

/**
 * La voz que el sistema le da a quien habla por primera vez: por lo que se sabe del personaje o, sin
 * pistas, la menos usada del reparto.
 */
export function suggestVoice(
  name: string,
  description: string,
  inUse: readonly VoiceType[] = [],
): VoiceType {
  const texts = [name, description].map((text) => speakerKey(text).split(WHAT_FOLLOWS)[0] ?? '');
  for (const clues of [HINT_WORDS, GRAMMAR]) {
    for (const text of texts) {
      const hint = clues.find(([, words]) => words.test(text));
      if (hint) return hint[0];
    }
  }
  const times = (voice: VoiceType) => inUse.filter((v) => v === voice).length;
  return TURNS.reduce((best, voice) => (times(voice) < times(best) ? voice : best));
}

/** Con qué se suple cada tipo si no tiene voz propia, de lo más parecido a lo menos. */
const STAND_INS: Readonly<Record<VoiceType, readonly VoiceType[]>> = {
  male: ['deepMale', 'oldMan'],
  deepMale: ['male', 'creature', 'oldMan'],
  oldMan: ['deepMale', 'male'],
  female: ['high', 'oldWoman'],
  oldWoman: ['female', 'high'],
  high: ['female', 'oldWoman'],
  creature: ['deepMale', 'oldMan', 'male'],
};

/** La voz configurada para un tipo, la de otro parecido o, si no hay ninguna, la del narrador. */
export function voiceFor(
  type: VoiceType,
  voices: Readonly<Partial<Record<VoiceSlot, string>>> & { narrator: string },
): string {
  for (const candidate of [type, ...STAND_INS[type]]) {
    const voice = voices[candidate];
    if (voice) return voice;
  }
  return voices.narrator;
}
