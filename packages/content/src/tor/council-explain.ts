/**
 * Explicación de los consejos de The One Ring (`systemRoll` con `action: 'councilStart' |
 * 'councilEnd'`, y el progreso de cada tirada con `council`): una línea, la historia, qué hacer
 * ahora y el porqué. Redacción propia; la usan las funciones de explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import type { Locale } from '../locale.ts';
import { torDescription, torName } from './names.ts';

type SystemRollValue = Extract<OracleEvent, { kind: 'systemRoll' }>['value'];
export type CouncilValue = Extract<SystemRollValue, { action: 'councilStart' | 'councilEnd' }>;
type RollValue = Extract<SystemRollValue, { action: 'roll' }>;
export type CouncilProgress = NonNullable<RollValue['council']>;

export interface CouncilStory {
  headline: string;
  hint: string | null;
}

const resistanceName = (r: number, locale: Locale) =>
  torName('councilResistances', String(r), locale);
const attitudeName = (a: string, locale: Locale) =>
  torName('councilAttitudes', a, locale).toLowerCase();
const outcomeName = (o: string, locale: Locale) => torName('councilOutcomes', o, locale);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const MILESTONE_HINT = {
  es: 'Si fue un momento importante de la aventura, den el hito «Participar en un consejo» en el panel Comunidad.',
  en: 'If it was an important moment of the adventure, award the “Take part in a council” milestone in the Fellowship panel.',
};

/** Nivel 1: una frase. */
export function councilLine(v: CouncilValue, locale: Locale): string {
  const es = locale === 'es';
  if (v.action === 'councilStart') {
    const before = v.audience ? (es ? ` ante ${v.audience}` : ` before ${v.audience}`) : '';
    return es
      ? `Consejo${before}: «${v.goal}». Resistencia ${v.resistance}, audiencia ${attitudeName(v.attitude, locale)}.`
      : `Council${before}: “${v.goal}”. Resistance ${v.resistance}, ${attitudeName(v.attitude, locale)} audience.`;
  }
  if (v.withdrawn) {
    return es
      ? `La Compañía se retira del consejo: fracaso (${v.successes} de ${v.resistance} éxitos).`
      : `The Company withdraws from the council: failure (${v.successes} of ${v.resistance} successes).`;
  }
  return es
    ? `Fin del consejo: ${outcomeName(v.outcome, locale).toLowerCase()} (${v.successes} de ${v.resistance} éxitos).`
    : `End of the council: ${outcomeName(v.outcome, locale).toLowerCase()} (${v.successes} of ${v.resistance} successes).`;
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function councilStory(v: CouncilValue, locale: Locale): CouncilStory {
  const es = locale === 'es';
  if (v.action === 'councilStart') {
    return {
      headline: es ? `Consejo: ${v.goal}` : `Council: ${v.goal}`,
      hint: es
        ? `${resistanceName(v.resistance, locale)} (Resistencia ${v.resistance}) ante una audiencia ${attitudeName(v.attitude, locale)}. ${torDescription('councilAttitudes', v.attitude, locale)}`
        : `${resistanceName(v.resistance, locale)} (Resistance ${v.resistance}) before a ${attitudeName(v.attitude, locale)} audience. ${torDescription('councilAttitudes', v.attitude, locale)}`,
    };
  }
  const hint = {
    success: es
      ? 'La audiencia accede a lo que pedían. Narren cómo se cierra el trato.'
      : 'The audience grants what they asked for. Narrate how the deal is sealed.',
    failure: es
      ? 'La audiencia se niega, pero sin más daño: podrán buscar otro camino.'
      : 'The audience refuses, with no further harm: they can look for another way.',
    woe: es
      ? 'Lo consiguen, pero a un precio. La tarjeta siguiente, de la Tabla del Saber, sugiere cuál.'
      : 'They get it, at a price. The next card, from the Lore Table, suggests which.',
    disaster: es
      ? 'La audiencia se niega y se vuelve contra la Compañía: los echan, los encierran o algo peor.'
      : 'The audience refuses and turns against the Company: they are thrown out, locked up or worse.',
  }[v.outcome];
  return {
    headline: `${outcomeName(v.outcome, locale)}: ${v.goal}`,
    hint: v.withdrawn
      ? es
        ? 'La Compañía se retira antes de que se acabe el tiempo: no consigue lo que pedía.'
        : 'The Company withdraws before time runs out: it does not get what it asked for.'
      : hint,
  };
}

/** Qué hacer ahora (panel «¿Por qué?»). */
export function councilNext(v: CouncilValue, locale: Locale): string {
  const es = locale === 'es';
  if (v.action === 'councilStart') {
    return es
      ? 'Elijan un portavoz y hagan la Presentación en el panel Consejo, con Presencia, Cortesía o Acertijos. Antes, cuenten cómo se presentan y qué piden.'
      : 'Choose a spokesperson and make the Introduction in the Council panel, with Awe, Courtesy or Riddle. First, describe how they present themselves and what they ask.';
  }
  const narrate = {
    success: es ? 'Narren lo que consiguen.' : 'Narrate what they get.',
    failure: es
      ? 'Narren la negativa y busquen otra forma de lograrlo.'
      : 'Narrate the refusal and look for another way.',
    woe: es
      ? 'Usen las palabras de la Tabla del Saber para decidir el precio y nárrenlo.'
      : 'Use the words from the Lore Table to decide the price and narrate it.',
    disaster: es
      ? 'Narren cómo se tuerce todo; si llega a las armas, empiecen un combate.'
      : 'Narrate how it all goes wrong; if it comes to blows, start a combat.',
  }[v.outcome];
  return `${narrate} ${MILESTONE_HINT[locale]}`;
}

/** Capa 2 de plain.ts: por qué salió así. */
export function councilWhy(v: CouncilValue, locale: Locale): string[] {
  const es = locale === 'es';
  if (v.action === 'councilStart') {
    const out = [
      es
        ? `${resistanceName(v.resistance, locale)}: hacen falta ${v.resistance} éxitos para convencer a la audiencia.`
        : `${resistanceName(v.resistance, locale)}: it takes ${v.resistance} successes to convince the audience.`,
    ];
    const told = (what: string, t: NonNullable<typeof v.resistanceTelling>) =>
      es
        ? `La mesa dudaba de ${what}: la Tabla de Respuestas sacó ${t.answer === 'yes' ? 'Sí, la opción probable' : 'No, la otra opción'}.`
        : `The table was unsure about ${what}: the Telling Table said ${t.answer === 'yes' ? 'Yes, the likely option' : 'No, the other option'}.`;
    if (v.resistanceTelling)
      out.push(told(es ? 'la Resistencia' : 'the Resistance', v.resistanceTelling));
    if (v.attitudeTelling) out.push(told(es ? 'la actitud' : 'the attitude', v.attitudeTelling));
    return out;
  }
  const time =
    v.timeLimit === null
      ? es
        ? 'No llegaron a hacer la Presentación.'
        : 'They never made the Introduction.'
      : es
        ? `Sumaron ${v.successes} de ${v.resistance} éxitos en ${v.attempts} de ${v.timeLimit} tiradas.`
        : `They gathered ${v.successes} of ${v.resistance} successes in ${v.attempts} of ${v.timeLimit} rolls.`;
  const rule = {
    success: es
      ? 'Llegar a la Resistencia antes de que se acabe el tiempo es un éxito.'
      : 'Reaching the Resistance before time runs out is a success.',
    failure: v.withdrawn
      ? es
        ? 'Retirarse antes de tiempo es un fracaso.'
        : 'Withdrawing early is a failure.'
      : es
        ? 'Se acabó el tiempo con algún éxito y la mesa eligió el fracaso.'
        : 'Time ran out with some successes and the table chose failure.',
    woe: es
      ? 'Se acabó el tiempo con algún éxito y la mesa eligió lograrlo con pesar.'
      : 'Time ran out with some successes and the table chose success with woe.',
    disaster: es
      ? 'Se acabó el tiempo sin ningún éxito, o tras una mala Presentación: es un desastre.'
      : 'Time ran out with no successes, or after a failed Introduction: a disaster.',
  }[v.outcome];
  return [time, rule];
}

// ── Progreso de una tirada del consejo ─────────────────────────────────────

/** Coletilla de la línea de la tirada. */
export function councilProgressLine(p: CouncilProgress, locale: Locale): string {
  const es = locale === 'es';
  if (p.stage === 'introduction') {
    return es
      ? ` Presentación: ${plural(p.timeLimit, 'tirada', 'tiradas')} de Interacción.`
      : ` Introduction: ${plural(p.timeLimit, 'Interaction roll', 'Interaction rolls')}.`;
  }
  return es
    ? ` Consejo: ${p.successes} de ${p.resistance} éxitos (${p.attempts} de ${p.timeLimit} tiradas).`
    : ` Council: ${p.successes} of ${p.resistance} successes (${p.attempts} of ${p.timeLimit} rolls).`;
}

/** Qué significa la tirada para el consejo. */
export function councilProgressMeaning(
  p: CouncilProgress,
  success: boolean,
  locale: Locale,
): string {
  const es = locale === 'es';
  if (p.stage === 'introduction') {
    return success
      ? es
        ? `Buena Presentación: tendrán ${plural(p.timeLimit, 'tirada', 'tiradas')} de Interacción para llegar a ${p.resistance} éxitos.`
        : `A good Introduction: they will have ${plural(p.timeLimit, 'Interaction roll', 'Interaction rolls')} to reach ${p.resistance} successes.`
      : es
        ? `La Presentación sale mal: tendrán ${plural(p.timeLimit, 'tirada', 'tiradas')}, y si no llegan a ${p.resistance} éxitos, será un desastre.`
        : `The Introduction goes badly: they will have ${plural(p.timeLimit, 'roll', 'rolls')}, and falling short of ${p.resistance} successes will be a disaster.`;
  }
  const left = p.timeLimit - p.attempts;
  switch (p.result) {
    case 'success':
      return es
        ? `¡Llegan a ${p.resistance} éxitos: la audiencia accede!`
        : `They reach ${p.resistance} successes: the audience agrees!`;
    case 'timeUp':
      return es
        ? `Se acabó el tiempo con ${p.successes} de ${p.resistance} éxitos: la mesa elige entre fracasar o lograrlo con pesar.`
        : `Time ran out with ${p.successes} of ${p.resistance} successes: the table chooses between failure and success with woe.`;
    case 'disaster':
      return es
        ? `Se acabó el tiempo con ${p.successes} de ${p.resistance} éxitos: el consejo acaba en desastre.`
        : `Time ran out with ${p.successes} of ${p.resistance} successes: the council ends in disaster.`;
    case null:
      return es
        ? `${success ? `Suman ${p.gained}` : 'No suman nada'}: llevan ${p.successes} de ${p.resistance} éxitos y les ${left === 1 ? 'queda 1 tirada' : `quedan ${left} tiradas`}.`
        : `${success ? `They gain ${p.gained}` : 'They gain nothing'}: ${p.successes} of ${p.resistance} successes, ${plural(left, 'roll', 'rolls')} left.`;
  }
}

/** Qué hacer tras una tirada del consejo. */
export function councilProgressNext(p: CouncilProgress, locale: Locale): string {
  const es = locale === 'es';
  if (p.stage === 'introduction' || p.result === null) {
    return es
      ? 'Interpreten la conversación y hagan la siguiente tirada de Interacción en el panel Consejo, cada héroe con la habilidad que pegue con lo que dice (Alentar, Perspicacia, Persuadir, Acertijos o Canto). Si el discurso toca lo que le importa a la audiencia, sumen 1 o 2 dados.'
      : 'Roleplay the conversation and make the next Interaction roll in the Council panel, each hero with the skill that fits what they say (Enhearten, Insight, Persuade, Riddle or Song). If the speech touches what matters to the audience, add 1 or 2 dice.';
  }
  if (p.result === 'timeUp') {
    return es
      ? 'Elijan en el panel Consejo cómo termina: fracaso, o éxito con pesar (la Tabla del Saber sugerirá el precio).'
      : 'Choose in the Council panel how it ends: failure, or success with woe (the Lore Table will suggest the price).';
  }
  return es
    ? 'Miren la tarjeta siguiente: el final del consejo.'
    : 'Look at the next card: the end of the council.';
}

/** El porqué: los dados que puso o quitó la audiencia. */
export function councilProgressWhy(p: CouncilProgress, locale: Locale): string[] {
  const es = locale === 'es';
  if (p.stage === 'introduction') {
    return [
      es
        ? `El tiempo es la Resistencia (${p.resistance}) más una tirada por icono si la Presentación sale bien.`
        : `The time limit is the Resistance (${p.resistance}) plus one roll per icon on a successful Introduction.`,
    ];
  }
  const out = [
    es
      ? 'Cada tirada con éxito suma 1 al consejo y cada icono, 1 más.'
      : 'Each successful roll adds 1 to the council and each icon 1 more.',
  ];
  if (p.attitudeDice !== 0) {
    out.push(
      es
        ? `La audiencia ${p.attitudeDice > 0 ? 'amistosa puso 1 dado más' : 'reacia quitó 1 dado'}.`
        : `The ${p.attitudeDice > 0 ? 'friendly audience added 1 die' : 'reluctant audience took away 1 die'}.`,
    );
  }
  return out;
}
