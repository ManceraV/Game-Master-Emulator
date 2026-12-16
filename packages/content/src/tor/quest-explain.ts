/**
 * Explicación de las misiones de Mecenas de Strider Mode (`systemRoll` con `action: 'questStart' |
 * 'questEnd'`): una línea, la historia, qué hacer ahora y el porqué. Redacción propia; la usan las
 * funciones de explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import type { Locale } from '../locale.ts';
import { torName } from './names.ts';
import { torQuest } from './quests.ts';

type SystemRollEvent = Extract<OracleEvent, { kind: 'systemRoll' }>;
type SystemRollValue = SystemRollEvent['value'];
export type QuestValue = Extract<SystemRollValue, { action: 'questStart' | 'questEnd' }>;

export interface QuestStory {
  headline: string;
  hint: string | null;
}

const patronOf = (v: QuestValue, locale: Locale) => torName('patrons', v.patron, locale);

/** Nivel 1: una frase. */
export function questLine(v: QuestValue, locale: Locale): string {
  const es = locale === 'es';
  const { task } = torQuest(v.patron, v.number, locale);
  if (v.action === 'questStart') {
    return es
      ? `Misión de ${patronOf(v, locale)}: ${task}`
      : `${patronOf(v, locale)}’s quest: ${task}`;
  }
  return v.outcome === 'completed'
    ? es
      ? `Misión cumplida: ${task}`
      : `Quest completed: ${task}`
    : es
      ? `Misión abandonada: ${task}`
      : `Quest abandoned: ${task}`;
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function questStory(v: QuestValue, locale: Locale): QuestStory {
  const es = locale === 'es';
  const quest = torQuest(v.patron, v.number, locale);
  if (v.action === 'questStart') {
    return { headline: quest.task, hint: quest.questions.join(' ') || null };
  }
  return {
    headline: quest.task,
    hint:
      v.outcome === 'completed'
        ? es
          ? `${patronOf(v, locale)} sabrá que cumplieron su encargo.`
          : `${patronOf(v, locale)} will learn that the errand is done.`
        : es
          ? `La Compañía deja el encargo de ${patronOf(v, locale)} sin terminar.`
          : `The Company leaves ${patronOf(v, locale)}’s errand unfinished.`,
  };
}

/** Qué hacer ahora (panel «¿Por qué?»). */
export function questNext(v: QuestValue, locale: Locale): string {
  const es = locale === 'es';
  const patron = patronOf(v, locale);
  if (v.action === 'questStart') {
    return es
      ? `Imaginen cómo se la encarga ${patron} y respondan a sus preguntas; si dudan, la Tabla del Saber o la de Respuestas pueden inspirarlos. Si hay que viajar, decidan el destino. Al aceptarla, den el hito «Aceptar la misión de un Mecenas».`
      : `Picture how ${patron} hands it over and answer its questions; if unsure, the Lore Table or the Telling Table can inspire you. If it involves travel, decide the destination. On accepting it, award the “Accept a patron’s mission” milestone.`;
  }
  return v.outcome === 'completed'
    ? es
      ? `Den el hito «Cumplir la misión de un Mecenas» y cuéntenselo a ${patron} en la próxima Fase de Comunidad.`
      : `Award the “Complete a patron’s mission” milestone and tell ${patron} about it in the next Fellowship Phase.`
    : es
      ? `Piensen qué dirá ${patron} cuando se entere; pueden pedirle otra misión cuando quieran.`
      : `Think about what ${patron} will say on hearing it; you can ask for another quest whenever you like.`;
}

/** Capa 2 de plain.ts: por qué salió así. */
export function questWhy(v: QuestValue, locale: Locale): string[] {
  const es = locale === 'es';
  const patron = patronOf(v, locale);
  if (v.action === 'questEnd') {
    return [
      es
        ? `Era la misión ${v.number} de las seis de ${patron}.`
        : `It was quest ${v.number} of ${patron}’s six.`,
    ];
  }
  const how =
    v.how === 'roll'
      ? es
        ? `Salió un ${v.die ?? v.number} en el dado de Éxito: la misión ${v.number} de las seis de ${patron}.`
        : `The Success die showed ${v.die ?? v.number}: quest ${v.number} of ${patron}’s six.`
      : v.how === 'next'
        ? es
          ? `Es la siguiente de las seis de ${patron} que aún no habían cumplido: la ${v.number}.`
          : `It is the next of ${patron}’s six they had not yet completed: number ${v.number}.`
        : es
          ? `La mesa eligió la misión ${v.number} de las seis de ${patron}.`
          : `The table chose quest ${v.number} of ${patron}’s six.`;
  const out = [how];
  if (v.adopted) {
    out.push(
      es
        ? `La Compañía no tenía Mecenas: desde ahora es ${patron}.`
        : `The Company had no patron: from now on it is ${patron}.`,
    );
  }
  return out;
}
