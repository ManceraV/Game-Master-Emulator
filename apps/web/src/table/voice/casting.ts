/**
 * Las voces de los personajes con el navegador (D27): para cada tipo se busca una voz distinta de la
 * del narrador y, si no alcanza, se cambia el tono (las voces en línea de Edge lo ignoran).
 */
import { speakerKey, suggestVoice } from '@gme/content';
import type { CastMember, VoiceType } from '@gme/contracts';

/** El tipo de voz de quien habla. */
export type Casting = (speaker: string) => VoiceType;

/** El reparto de la campaña; a quien no esté, la voz que sugiera su nombre. */
export function castingOf(cast: readonly CastMember[]): Casting {
  const types = new Map(cast.map((c) => [speakerKey(c.name), c.voice]));
  return (speaker) => types.get(speakerKey(speaker)) ?? suggestVoice(speaker, '');
}

/**
 * Nombres comerciales de las voces de Microsoft, Google y Apple en español e inglés, según suenen: la
 * API del navegador no lo dice.
 */
const LOW =
  /\b(?:jorge|cecilio|gerardo|liberto|luciano|pelayo|yago|alonso|alvaro|arnau|dario|elias|nil|saul|teo|tomas|marcelo|lorenzo|gonzalo|juan|manuel|emilio|luis|javier|andres|carlos|federico|roberto|alex|victor|mario|rodrigo|mateo|sebastian|raul|pablo|diego|guy|davis|andrew|brian|christopher|eric|roger|steffan|jason|tony|jacob|brandon|ryan|thomas|alfie|elliot|ethan|noah|oliver|david|mark|george|daniel|fred|tom|male)\b/;
const HIGH =
  /\b(?:dalia|beatriz|candela|carlota|larissa|marina|nuria|renata|paloma|elvira|abril|estrella|irene|laia|lia|triana|vera|ximena|elena|sofia|catalina|salome|maria|belkys|ramona|andrea|teresa|marta|karla|yolanda|margarita|camila|karina|tania|lorena|valentina|paola|sabina|helena|laura|paulina|monica|angelica|francisca|soledad|marisol|google espanol|aria|jenny|ava|emma|michelle|ana|amber|ashley|cora|elizabeth|nancy|sara|jane|sonia|libby|maisie|abbi|bella|hollie|olivia|zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|female|google us english)\b/;

const LOW_TYPES: readonly VoiceType[] = ['male', 'deepMale', 'oldMan', 'creature'];
const HIGH_TYPES: readonly VoiceType[] = ['female', 'high', 'oldWoman'];

/** Tono y velocidad de cada tipo: lo único que los distingue si el navegador tiene pocas voces. */
const PROFILE: Readonly<Record<VoiceType, { pitch: number; rate: number }>> = {
  male: { pitch: 1, rate: 1 },
  deepMale: { pitch: 0.7, rate: 0.95 },
  oldMan: { pitch: 0.85, rate: 0.85 },
  female: { pitch: 1.1, rate: 1 },
  oldWoman: { pitch: 0.85, rate: 0.85 },
  high: { pitch: 1.5, rate: 1.1 },
  creature: { pitch: 0.4, rate: 0.8 },
};

export interface CharacterVoice {
  voice: SpeechSynthesisVoice | null;
  pitch: number;
  rate: number;
}

/**
 * La voz del navegador para un tipo de personaje. `voices` son las del idioma de la partida, de la
 * más a la menos preferida.
 */
export function browserVoiceFor(
  type: VoiceType,
  voices: readonly SpeechSynthesisVoice[],
  narrator: SpeechSynthesisVoice | null,
): CharacterVoice {
  const high = HIGH_TYPES.includes(type);
  const others = voices.filter((v) => v !== narrator);
  const suited = others.filter((v) => (high ? HIGH : LOW).test(speakerKey(v.name)));
  const turn = (high ? HIGH_TYPES : LOW_TYPES).indexOf(type);
  // Sin ninguna que le vaya, otra cualquiera se distingue mejor que la del narrador.
  const pool = suited.length > 0 ? suited : others;
  return { voice: pool[turn % pool.length] ?? narrator, ...PROFILE[type] };
}
