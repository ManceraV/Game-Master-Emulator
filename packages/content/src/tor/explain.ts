/**
 * Explicación en lenguaje llano de los eventos `systemRoll` de The One Ring: una línea (nivel 1),
 * la historia (titular + pista) y el porqué. La usan explain.ts y plain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import { featIndex, type FeatFace } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { combatLine, combatStory, combatWhy } from './combat-explain.ts';
import { torName } from './names.ts';
import { fortuneText, journeyDetailText, loreWord, revelationText } from './tables.ts';

type SystemRollEvent = Extract<OracleEvent, { kind: 'systemRoll' }>;

export interface TorStory {
  headline: string;
  hint: string | null;
}

const face = (f: 'eye' | 'rune' | number, locale: Locale): string =>
  f === 'eye'
    ? locale === 'es'
      ? 'el Ojo'
      : 'the Eye'
    : f === 'rune'
      ? locale === 'es'
        ? 'la runa'
        : 'the rune'
      : String(f);

const outcomeWord = (
  success: boolean,
  degree: 'success' | 'great' | 'extraordinary' | null,
  locale: Locale,
): string =>
  success ? torName('degrees', degree ?? 'success', locale) : torName('degrees', 'failure', locale);

function rollTitle(event: SystemRollEvent, locale: Locale): string {
  const input = event.input;
  if (input.action !== 'roll') return '';
  if (input.kind === 'skill' && input.skill) return torName('skills', input.skill, locale);
  if (input.kind === 'combat' && input.proficiency) {
    return `${torName('rollKinds', 'combat', locale)} (${torName('proficiencies', input.proficiency, locale)})`;
  }
  return torName('rollKinds', input.kind, locale);
}

/** Nivel 1: una frase. */
export function torEventLine(event: SystemRollEvent, locale: Locale): string {
  const es = locale === 'es';
  const v = event.value;
  switch (v.action) {
    case 'roll': {
      const title = rollTitle(event, locale);
      const result = outcomeWord(v.success, v.degree, locale);
      const feat = v.feat ? face(v.feat.kept, locale) : es ? 'sin Proeza' : 'no Feat die';
      return es
        ? `${v.heroName}, ${title}: ${feat} + ${v.successDice.length} dados = ${v.total} contra NO ${v.tn} → ${result}.`
        : `${v.heroName}, ${title}: ${feat} + ${v.successDice.length} dice = ${v.total} vs TN ${v.tn} → ${result}.`;
    }
    case 'telling': {
      const answer = v.answer === 'yes' ? (es ? 'Sí' : 'Yes') : 'No';
      const strong = v.extreme ? (es ? ' rotundo' : ' (emphatic)') : '';
      return es
        ? `${torName('tellingChances', v.chance, locale)}: salió ${face(v.face, locale)} → ${answer}${strong}.`
        : `${torName('tellingChances', v.chance, locale)}: rolled ${face(v.face, locale)} → ${answer}${strong}.`;
    }
    case 'lore':
      return (
        v.entries
          .map(
            (e) =>
              `${torName('loreColumns', e.column, locale)}: ${loreWord(e.column, e.section, e.row, locale)}`,
          )
          .join(' · ') + '.'
      );
    case 'fortune':
      return `${v.table === 'fortune' ? (es ? 'Fortuna' : 'Fortune') : es ? 'Mala Fortuna' : 'Ill-Fortune'}: ${fortuneText(v.table, v.entry, locale)}`;
    case 'journeyEvent': {
      const name = torName('journeyEvents', v.event, locale);
      const detail = journeyDetailText(v.event, v.row, locale);
      const how = v.skill
        ? es
          ? `tirada de ${torName('skills', v.skill, locale)}`
          : `${torName('skills', v.skill, locale)} roll`
        : es
          ? 'Encuentro Notable'
          : 'Noteworthy Encounter';
      return `${name}: ${detail} (${how}, ${es ? 'Fatiga' : 'Fatigue'} ${v.fatigue}).`;
    }
    case 'eye':
      return es
        ? `Conciencia del Ojo: ${v.eye.from} → ${v.eye.to} (Umbral de Caza ${v.eye.threshold}).`
        : `Eye Awareness: ${v.eye.from} → ${v.eye.to} (Hunt threshold ${v.eye.threshold}).`;
    case 'combatStart':
    case 'combatStance':
    case 'combatAttack':
    case 'combatFoeAttack':
    case 'combatFell':
    case 'combatRound':
    case 'combatTask':
    case 'combatEnd':
      return combatLine(v, locale);
    case 'revelation':
      return `${es ? 'Revelación' : 'Revelation'}: ${revelationText(v.entry, locale)}`;
  }
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function torStory(event: SystemRollEvent, locale: Locale): TorStory {
  const es = locale === 'es';
  const v = event.value;
  switch (v.action) {
    case 'roll': {
      const result = outcomeWord(v.success, v.degree, locale);
      const hint = v.success
        ? v.icons > 0
          ? es
            ? 'Cada icono te deja añadir un efecto extra: hazlo más rápido, mejor o con algo a favor.'
            : 'Each icon lets you add an extra effect: faster, better or with something in your favour.'
          : es
            ? 'Lo consigues. Cuenta cómo.'
            : 'You manage it. Describe how.'
        : es
          ? 'No sale como esperabas: decide qué se complica y sigue.'
          : 'It does not go as hoped: decide what gets harder and go on.';
      return { headline: `${v.heroName}: ${result}`, hint };
    }
    case 'telling':
      return {
        headline: v.answer === 'yes' ? (es ? 'Sí' : 'Yes') : 'No',
        hint: v.extreme
          ? v.answer === 'yes'
            ? es
              ? 'Runa: un Sí rotundo, con algo extra a tu favor.'
              : 'Rune: an emphatic Yes, with something extra in your favour.'
            : es
              ? 'Ojo: un No rotundo, y además algo se complica.'
              : 'Eye: an emphatic No, and something else goes wrong.'
          : null,
      };
    case 'lore':
      return {
        headline: v.entries.map((e) => loreWord(e.column, e.section, e.row, locale)).join(' · '),
        hint: es
          ? 'Combina las palabras con lo que está pasando y quédate con la primera idea que encaje.'
          : 'Combine the words with what is going on and keep the first idea that fits.',
      };
    case 'fortune':
      return {
        headline: fortuneText(v.table, v.entry, locale),
        hint:
          v.table === 'fortune'
            ? es
              ? 'Un giro a tu favor: decide cómo aparece en la escena.'
              : 'A twist in your favour: decide how it shows up in the scene.'
            : es
              ? 'Un giro en contra: decide cómo complica la escena.'
              : 'A twist against you: decide how it complicates the scene.',
      };
    case 'journeyEvent':
      return {
        headline: `${torName('journeyEvents', v.event, locale)}: ${journeyDetailText(v.event, v.row, locale)}`,
        hint: v.skill
          ? `${torDescriptionOfEvent(v.event, locale)} ${es ? 'Tira' : 'Roll'} ${torName('skills', v.skill, locale)}${v.skillDiceModifier ? ` (${v.skillDiceModifier > 0 ? '+' : ''}${v.skillDiceModifier}d)` : ''}.`
          : es
            ? 'Encuentro Notable: juégalo como una escena con personajes.'
            : 'Noteworthy Encounter: play it as a scene with characters.',
      };
    case 'eye':
      return {
        headline: es ? `Conciencia del Ojo: ${v.eye.to}` : `Eye Awareness: ${v.eye.to}`,
        hint: v.eye.hunt
          ? es
            ? '¡El Ojo os ha encontrado! Toca un Episodio de Revelación.'
            : 'The Eye has found you! A Revelation Episode follows.'
          : es
            ? `Faltan ${Math.max(0, v.eye.threshold - v.eye.to)} para el Umbral de Caza.`
            : `${Math.max(0, v.eye.threshold - v.eye.to)} to go until the Hunt threshold.`,
      };
    case 'combatStart':
    case 'combatStance':
    case 'combatAttack':
    case 'combatFoeAttack':
    case 'combatFell':
    case 'combatRound':
    case 'combatTask':
    case 'combatEnd':
      return combatStory(v, locale);
    case 'revelation':
      return {
        headline: revelationText(v.entry, locale),
        hint: es
          ? 'La Sombra mueve ficha: decide cómo os afecta. El Ojo vuelve a su valor inicial.'
          : 'The Shadow makes its move: decide how it affects you. The Eye returns to its starting value.',
      };
  }
}

function torDescriptionOfEvent(event: string, locale: Locale): string {
  const text = torName('journeyEvents', event, locale);
  return locale === 'es' ? `«${text}».` : `“${text}”.`;
}

/** Capa 2 de plain.ts: por qué salió así. */
export function torWhy(event: SystemRollEvent, locale: Locale): string[] {
  const es = locale === 'es';
  const v = event.value;
  switch (v.action) {
    case 'roll': {
      const out: string[] = [];
      if (v.feat) {
        out.push(
          es
            ? `El dado de Proeza (d12) sacó ${face(v.feat.kept, locale)}${v.feat.rolled.length > 1 ? ` (tirada ${v.favoured === 'favoured' ? 'Favorecida: el mejor de dos' : 'Desfavorecida: el peor de dos'})` : ''}.`
            : `The Feat die (d12) showed ${face(v.feat.kept, locale)}${v.feat.rolled.length > 1 ? ` (${v.favoured === 'favoured' ? 'Favoured: best of two' : 'Ill-favoured: worst of two'})` : ''}.`,
        );
      }
      out.push(
        es
          ? `Los dados de Éxito (d6) sacaron ${v.successDice.join(', ') || 'nada'}; suman ${v.total} contra un NO de ${v.tn}.`
          : `The Success dice (d6) showed ${v.successDice.join(', ') || 'nothing'}; the total is ${v.total} against TN ${v.tn}.`,
      );
      if (v.weary) {
        out.push(
          es ? 'Fatigado: los 1, 2 y 3 no suman.' : 'Weary: 1s, 2s and 3s count as nothing.',
        );
      }
      if (v.automatic === 'rune') {
        out.push(
          es
            ? 'La runa de Gandalf es un éxito automático.'
            : 'The Gandalf rune is an automatic success.',
        );
      }
      if (v.automatic === 'eyeMiserable') {
        out.push(
          es ? 'Abatido: el Ojo hace fallar la tirada.' : 'Miserable: the Eye fails the roll.',
        );
      }
      if (v.icons > 0 && v.success) {
        out.push(
          es
            ? `${v.icons} icono(s) (6) mejoran el éxito.`
            : `${v.icons} icon(s) (6) improve the success.`,
        );
      }
      if (v.hopeSpent > 0) {
        out.push(
          es ? 'Gastaste 1 de Esperanza para sumar dados.' : 'You spent 1 Hope to add dice.',
        );
      }
      if (v.eye) {
        out.push(
          es
            ? `Fuera de combate, el Ojo y la Sombra alertan al Enemigo: Conciencia del Ojo ${v.eye.from} → ${v.eye.to}.`
            : `Outside combat, the Eye and Shadow alert the Enemy: Eye Awareness ${v.eye.from} → ${v.eye.to}.`,
        );
      }
      if (v.shadowGained !== null) {
        out.push(
          es
            ? `Prueba de Sombra: ganas ${v.shadowGained} de Sombra.`
            : `Shadow test: you gain ${v.shadowGained} Shadow.`,
        );
      }
      return out;
    }
    case 'telling':
      return [
        es
          ? `Con probabilidad «${torName('tellingChances', v.chance, locale)}» hace falta ${v.threshold} o más en el dado de Proeza; salió ${face(v.face, locale)}.`
          : `At "${torName('tellingChances', v.chance, locale)}" you need ${v.threshold} or more on the Feat die; it showed ${face(v.face, locale)}.`,
        es
          ? 'La runa siempre es Sí y el Ojo siempre es No, y ambos de forma rotunda.'
          : 'The rune is always Yes and the Eye always No, both emphatically.',
      ];
    case 'lore':
      return v.entries.map((e) =>
        es
          ? `${torName('loreColumns', e.column, locale)}: el dado de Proeza (${face(e.face, locale)}) eligió la sección y el de Éxito (${e.row}) la palabra.`
          : `${torName('loreColumns', e.column, locale)}: the Feat die (${face(e.face, locale)}) picked the section and the Success die (${e.row}) the word.`,
      );
    case 'fortune':
      return [
        es
          ? `Un dado de Proeza en la tabla de ${v.table === 'fortune' ? 'Fortuna' : 'Mala Fortuna'} sacó ${face(v.face, locale)}.`
          : `A Feat die on the ${v.table === 'fortune' ? 'Fortune' : 'Ill-Fortune'} Table showed ${face(v.face, locale)}.`,
      ];
    case 'journeyEvent':
      return [
        es
          ? `En ${torName('regions', v.region, locale).toLowerCase()} el dado de Proeza sacó ${face(v.face, locale)}: «${torName('journeyEvents', v.event, locale)}» (Fatiga ${v.fatigue}).`
          : `In a ${torName('regions', v.region, locale).toLowerCase()} the Feat die showed ${face(v.face, locale)}: “${torName('journeyEvents', v.event, locale)}” (Fatigue ${v.fatigue}).`,
        es
          ? `Un dado de Éxito (${v.row}) eligió el detalle.`
          : `A Success die (${v.row}) picked the detail.`,
      ];
    case 'eye':
      return [
        event.input.action === 'eye' && event.input.reason
          ? event.input.reason
          : es
            ? 'Cambio de la Conciencia del Ojo.'
            : 'Eye Awareness change.',
      ];
    case 'combatStart':
    case 'combatStance':
    case 'combatAttack':
    case 'combatFoeAttack':
    case 'combatFell':
    case 'combatRound':
    case 'combatTask':
    case 'combatEnd':
      return combatWhy(v, locale);
    case 'revelation':
      return [
        es
          ? `La Conciencia del Ojo alcanzó el Umbral de Caza; un dado de Proeza sacó ${face(v.face, locale)}.`
          : `Eye Awareness reached the Hunt threshold; a Feat die showed ${face(v.face, locale)}.`,
      ];
  }
}

/** Índice 0-11 de una cara del dado de Proeza (para las tablas de 12 entradas). */
export const faceEntry = (f: FeatFace): number => featIndex(f);
