/**
 * Explicación en lenguaje llano de los eventos `systemRoll` de The One Ring: una línea (nivel 1),
 * la historia (titular + pista) y el porqué. La usan explain.ts y plain.ts.
 */
import type { OracleEvent, TorRisk } from '@gme/contracts';
import { featIndex, type FeatFace } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { combatLine, combatStory, combatWhy } from './combat-explain.ts';
import {
  councilLine,
  councilNext,
  councilProgressLine,
  councilProgressMeaning,
  councilProgressNext,
  councilProgressWhy,
  councilStory,
  councilWhy,
} from './council-explain.ts';
import {
  fellowshipLine,
  fellowshipNext,
  fellowshipStory,
  fellowshipWhy,
} from './fellowship-explain.ts';
import { focusLine, focusNext, focusStory, focusWhy } from './focus-explain.ts';
import { shadowLine, shadowNext, shadowStory, shadowWhy } from './madness-explain.ts';
import {
  journeyOutcomeLine,
  journeyOutcomeMeaning,
  journeyOutcomeNext,
  marchLine,
  marchMeaning,
  marchNext,
} from './journey-explain.ts';
import { restLine, restNext, restStory, restWhy } from './rest-explain.ts';
import { questLine, questNext, questStory, questWhy } from './quest-explain.ts';
import { torDescription, torName } from './names.ts';
import { fortuneText, journeyDetailText, loreWord, revelationText } from './tables.ts';
import { reliefText, virtuesWhy } from './virtue-explain.ts';

type SystemRollEvent = Extract<OracleEvent, { kind: 'systemRoll' }>;
type RollValue = Extract<SystemRollEvent['value'], { action: 'roll' }>;

/** Ventajas que compra cada icono de una tirada de habilidad con éxito (reglas básicas, p. 19). */
export const TOR_SPECIAL_SUCCESSES = [
  'insight',
  'quiet',
  'haste',
  'influence',
  'extra',
  'rescue',
] as const;

/** Riesgo con el que se juzga el fallo; las tiradas sin él son de riesgo normal. */
export const rollRisk = (event: SystemRollEvent): TorRisk =>
  event.input.action === 'roll' ? (event.input.risk ?? 'standard') : 'standard';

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

/** « Apoyo de Thorin (+2d, su Foco).» o nada. */
function supportLine(v: RollValue, locale: Locale): string {
  if (!v.support) return '';
  const es = locale === 'es';
  const focus = v.support.focus ? (es ? ', su Foco' : ', their Focus') : '';
  return es
    ? ` Apoyo de ${v.support.heroName} (+${v.support.dice}d${focus}).`
    : ` Support from ${v.support.heroName} (+${v.support.dice}d${focus}).`;
}

export function rollTitle(event: SystemRollEvent, locale: Locale): string {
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
      const title = v.march
        ? es
          ? 'Tirada de Marcha'
          : 'Marching Test'
        : rollTitle(event, locale);
      const result = outcomeWord(v.success, v.degree, locale);
      const feat = v.feat ? face(v.feat.kept, locale) : es ? 'sin Proeza' : 'no Feat die';
      const tail =
        (v.march
          ? marchLine(v.march, locale)
          : v.council
            ? councilProgressLine(v.council, locale)
            : v.journeyEvent
              ? journeyOutcomeLine(v.journeyEvent, v.heroName, locale)
              : '') + supportLine(v, locale);
      return es
        ? `${v.heroName}, ${title}: ${feat} + ${v.successDice.length} dados = ${v.total} contra NO ${v.tn} → ${result}.${tail}`
        : `${v.heroName}, ${title}: ${feat} + ${v.successDice.length} dice = ${v.total} vs TN ${v.tn} → ${result}.${tail}`;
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
      const at = v.hex !== null ? (es ? ` (hexágono ${v.hex})` : ` (hex ${v.hex})`) : '';
      const role = v.role
        ? es
          ? `, le toca al ${torName('journeyRoles', v.role, locale)}`
          : `, it falls to the ${torName('journeyRoles', v.role, locale)}`
        : '';
      return `${name}${at}: ${detail} (${how}${role}, ${es ? 'Fatiga' : 'Fatigue'} ${v.fatigue}${v.group ? (es ? ' para todos' : ' for everyone') : ''}).${reliefText(v.reliefs, locale)}`;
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
    case 'milestone':
    case 'fellowshipStart':
    case 'fellowshipShadow':
    case 'advance':
    case 'undertaking':
    case 'fellowshipEnd':
      return fellowshipLine(v, locale);
    case 'councilStart':
    case 'councilEnd':
      return councilLine(v, locale);
    case 'madness':
    case 'hardenWill':
      return shadowLine(v, locale);
    case 'questStart':
    case 'questEnd':
      return questLine(v, locale);
    case 'rest':
    case 'harm':
      return restLine(v, locale);
    case 'focusShadow':
      return focusLine(v, locale);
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
      return {
        headline: `${v.heroName}: ${result}`,
        hint: v.march
          ? marchMeaning(v.march, locale)
          : v.council
            ? councilProgressMeaning(v.council, v.success, locale)
            : v.journeyEvent
              ? journeyOutcomeMeaning(v.journeyEvent, v.success, v.heroName, locale)
              : rollMeaning(event, v, locale),
      };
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
          ? `${v.group ? torDescription('groupEvents', v.event, locale) : torDescriptionOfEvent(v.event, locale)} ${v.role ? (es ? `Le toca al ${torName('journeyRoles', v.role, locale)}: tira` : `It falls to the ${torName('journeyRoles', v.role, locale)}: roll`) : es ? 'Tira' : 'Roll'} ${torName('skills', v.skill, locale)}${v.skillDiceModifier ? ` (${v.skillDiceModifier > 0 ? '+' : ''}${v.skillDiceModifier}d)` : ''}.`
          : es
            ? 'Encuentro Notable: juégalo como una escena con personajes.'
            : 'Noteworthy Encounter: play it as a scene with characters.',
      };
    case 'eye':
      return {
        headline: es ? `Conciencia del Ojo: ${v.eye.to}` : `Eye Awareness: ${v.eye.to}`,
        hint: v.eye.hunt
          ? es
            ? '¡El Ojo los ha encontrado! Toca un Episodio de Revelación.'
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
    case 'milestone':
    case 'fellowshipStart':
    case 'fellowshipShadow':
    case 'advance':
    case 'undertaking':
    case 'fellowshipEnd':
      return fellowshipStory(v, locale);
    case 'councilStart':
    case 'councilEnd':
      return councilStory(v, locale);
    case 'madness':
    case 'hardenWill':
      return shadowStory(v, locale);
    case 'questStart':
    case 'questEnd':
      return questStory(v, locale);
    case 'rest':
    case 'harm':
      return restStory(v, locale);
    case 'focusShadow':
      return focusStory(v, locale);
    case 'revelation':
      return {
        headline: revelationText(v.entry, locale),
        hint: es
          ? 'La Sombra mueve ficha: decide cómo los afecta. El Ojo vuelve a su valor inicial.'
          : 'The Shadow makes its move: decide how it affects you. The Eye returns to its starting value.',
      };
  }
}

/** Qué significa el resultado de una tirada para la historia. */
function rollMeaning(event: SystemRollEvent, v: RollValue, locale: Locale): string {
  const es = locale === 'es';
  if (v.kind !== 'skill') {
    return v.success
      ? es
        ? 'Lo consigues. Cuenta cómo.'
        : 'You manage it. Describe how.'
      : es
        ? 'No sale como esperabas: decide qué se complica y sigue.'
        : 'It does not go as hoped: decide what gets harder and go on.';
  }
  if (v.success) {
    if (v.icons === 0) {
      return es
        ? 'Lo consigue, sin nada extra. Cuenta cómo lo hace y sigue con la escena.'
        : 'It works, nothing more. Describe how and go on with the scene.';
    }
    return es
      ? `Lo consigue y, además, elige ${v.icons === 1 ? '1 ventaja' : `${v.icons} ventajas`} (una por icono).`
      : `It works and, on top of that, pick ${v.icons === 1 ? '1 advantage' : `${v.icons} advantages`} (one per icon).`;
  }
  switch (rollRisk(event)) {
    case 'standard':
      return es
        ? 'No lo consigue. Con riesgo normal eliges tú: o simplemente no lo logra (se pierde tiempo o la ocasión), o lo logra con un contratiempo.'
        : 'It does not work. At standard risk you choose: it simply fails (time or the chance is lost), or it succeeds with a setback.';
    case 'hazardous':
      return es
        ? 'No lo consigue y, como era arriesgado, además surge un problema nuevo que habrá que atender.'
        : 'It does not work and, as it was hazardous, a new problem turns up that must be dealt with.';
    case 'foolish':
      return es
        ? '¡Desastre! No lo consigue y, como era temerario, pasa algo grave que ya no se puede evitar.'
        : 'Disaster! It does not work and, as it was foolish, something grave happens that nothing can stop.';
  }
}

/** Qué hacer ahora (panel «¿Por qué?»); `null` deja el consejo general. */
export function torNext(event: SystemRollEvent, locale: Locale): string | null {
  const es = locale === 'es';
  const v = event.value;
  switch (v.action) {
    case 'roll': {
      if (v.march) return marchNext(v.march, locale);
      if (v.journeyEvent) return journeyOutcomeNext(v.journeyEvent, locale);
      if (v.council) return councilProgressNext(v.council, locale);
      if (v.kind !== 'skill') return null;
      if (v.success) {
        return v.icons > 0
          ? es
            ? `Elige ${v.icons === 1 ? 'la ventaja' : `las ${v.icons} ventajas`} en la tarjeta y nárralo todo junto. Después sigue con la escena: no hace falta preguntar nada más.`
            : `Pick ${v.icons === 1 ? 'the advantage' : `the ${v.icons} advantages`} on the card and narrate it all together. Then go on with the scene: there is nothing else to ask.`
          : es
            ? 'Narra cómo lo consigue y sigue con la escena: no hace falta preguntar nada más.'
            : 'Narrate how it works and go on with the scene: there is nothing else to ask.';
      }
      const narrate = {
        standard: es
          ? 'Elige entre fallar sin más o lograrlo con un contratiempo, y nárralo.'
          : 'Choose between a plain failure and a success with a setback, and narrate it.',
        hazardous: es
          ? 'Narra el fallo y el problema nuevo que aparece.'
          : 'Narrate the failure and the new problem that turns up.',
        foolish: es
          ? 'Narra el desastre: algo grave pasa y nadie lo puede evitar.'
          : 'Narrate the disaster: something grave happens and no one can stop it.',
      }[rollRisk(event)];
      return es
        ? `${narrate} Si no sabes qué se complica, pregunta al destino (por ejemplo, «¿Nos ha oído alguien?») o tira en la Tabla del Saber. También puedes intentarlo de otra forma, con otra habilidad.`
        : `${narrate} If you are unsure what goes wrong, ask fate (for example, “Did anyone hear us?”) or roll on the Lore Table. You can also try another way, with another skill.`;
    }
    case 'telling':
      return v.answer === 'yes'
        ? v.extreme
          ? es
            ? 'Tómalo como cierto, añade algo a tu favor y sigue narrando.'
            : 'Take it as true, add something in your favour and keep narrating.'
          : es
            ? 'Tómalo como cierto y sigue narrando.'
            : 'Take it as true and keep narrating.'
        : v.extreme
          ? es
            ? 'Tómalo como falso, añade una complicación y sigue narrando.'
            : 'Take it as false, add a complication and keep narrating.'
          : es
            ? 'Tómalo como falso y busca otro camino.'
            : 'Take it as false and look for another way.';
    case 'lore':
      return es
        ? 'Escribe en una nota la idea que te dieron las palabras y sigue con la escena.'
        : 'Write the idea the words gave you in a note and go on with the scene.';
    case 'fortune':
      return v.table === 'fortune'
        ? es
          ? 'Haz que el giro a favor ocurra ya en la escena.'
          : 'Make the twist in your favour happen in the scene right now.'
        : es
          ? 'Haz que el giro en contra ocurra ya en la escena y que tu héroe reaccione.'
          : 'Make the twist against you happen in the scene right now and have your hero react.';
    case 'journeyEvent':
      // En un viaje contado, la tirada se hace en el panel: suma el terreno y cambia los días.
      if (v.skill && v.hex !== null) {
        const all = v.group
          ? es
            ? ' La Fatiga es para todos.'
            : ' Everyone gains the Fatigue.'
          : '';
        return es
          ? `Abre el panel Viaje y haz la tirada que pide el suceso: allí ya cuenta el terreno y cambian solos los días.${all}`
          : `Open the Journey panel and make the roll the event asks for: it already counts the terrain and changes the days by itself.${all}`;
      }
      if (v.role) {
        return es
          ? `Quien ocupa el papel de ${torName('journeyRoles', v.role, locale)} hace la tirada (botón «Tirada», marcando «Estamos de viaje»); otro con el mismo papel puede apoyarle. La Fatiga es para todos.`
          : `Whoever holds the ${torName('journeyRoles', v.role, locale)} role makes the roll ("Roll" button, ticking "We are journeying"); another hero in the same role may support. Everyone gains the Fatigue.`;
      }
      return v.skill
        ? es
          ? `Haz la tirada que pide la tarjeta (botón «Tirada», marcando «Estamos de viaje») y narra el suceso según salga.${v.group ? ' La Fatiga es para todos.' : ''}`
          : `Make the roll the card asks for ("Roll" button, ticking "We are journeying") and narrate the event as it turns out.${v.group ? ' Everyone gains the Fatigue.' : ''}`
        : es
          ? 'Juega el encuentro como una escena y pregunta al destino cuando dudes.'
          : 'Play the encounter as a scene and ask fate when in doubt.';
    case 'eye':
      return v.eye.hunt
        ? es
          ? 'Mira la tarjeta siguiente: la Revelación que provoca el Ojo.'
          : 'Look at the next card: the Revelation the Eye brings.'
        : null;
    case 'revelation':
      return es
        ? 'Narra cómo actúa la Sombra y cómo afecta a la Compañía; luego sigue con la escena.'
        : 'Narrate how the Shadow acts and how it affects the Company; then go on with the scene.';
    case 'milestone':
    case 'fellowshipStart':
    case 'fellowshipShadow':
    case 'advance':
    case 'undertaking':
    case 'fellowshipEnd':
      return fellowshipNext(v, locale);
    case 'councilStart':
    case 'councilEnd':
      return councilNext(v, locale);
    case 'madness':
    case 'hardenWill':
      return shadowNext(v, locale);
    case 'questStart':
    case 'questEnd':
      return questNext(v, locale);
    case 'rest':
    case 'harm':
      return restNext(v, locale);
    case 'focusShadow':
      return focusNext(locale);
    default:
      return null;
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
          v.automatic === 'magical'
            ? es
              ? 'Gastaste 1 de Esperanza en un éxito mágico: no hace falta tirar el dado de Proeza.'
              : 'You spent 1 Hope on a Magical success: no Feat die needed.'
            : es
              ? 'Gastaste 1 de Esperanza para sumar dados.'
              : 'You spent 1 Hope to add dice.',
        );
      }
      out.push(...virtuesWhy(v.virtues, locale));
      if (v.virtueShadow > 0) {
        out.push(
          es
            ? `Esa Virtud le costó ${v.virtueShadow} de Sombra.`
            : `That Virtue cost them ${v.virtueShadow} Shadow.`,
        );
      }
      if (v.support) {
        out.push(
          v.support.focus
            ? es
              ? `${v.support.heroName} gastó 1 de Esperanza para apoyar: como quien tira es su Foco de Comunidad, suma ${v.support.dice} dados.`
              : `${v.support.heroName} spent 1 Hope to support: as the roller is their Fellowship Focus, it adds ${v.support.dice} dice.`
            : es
              ? `${v.support.heroName} gastó 1 de Esperanza para apoyar: suma ${v.support.dice} dado.`
              : `${v.support.heroName} spent 1 Hope to support: it adds ${v.support.dice} die.`,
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
      const flaw = event.input.action === 'roll' ? event.input.flaw : undefined;
      if (flaw) {
        out.push(
          es
            ? `Su Defecto «${torName('flaws', flaw, locale)}» la empeora: tirada Desfavorecida.`
            : `Their “${torName('flaws', flaw, locale)}” Flaw makes it worse: an Ill-favoured roll.`,
        );
      }
      if (v.council) out.push(...councilProgressWhy(v.council, locale));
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
        ...(v.remembered
          ? [
              es
                ? '«Memoria de los Días Antiguos»: quien afronta el suceso ya conoció estas tierras, así que se tira como en Tierras Fronterizas.'
                : '“Memory of Ancient Days”: whoever faces the event knew these lands long ago, so it is rolled as in a Border Land.',
            ]
          : []),
        es
          ? `En ${torName('regions', v.region, locale).toLowerCase()} el dado de Proeza sacó ${face(v.face, locale)}: «${torName('journeyEvents', v.event, locale)}» (Fatiga ${v.fatigue}).`
          : `In a ${torName('regions', v.region, locale).toLowerCase()} the Feat die showed ${face(v.face, locale)}: “${torName('journeyEvents', v.event, locale)}” (Fatigue ${v.fatigue}).`,
        es
          ? `Un dado de Éxito (${v.row}) eligió el detalle.`
          : `A Success die (${v.row}) picked the detail.`,
        ...(v.role && v.targetDie !== null
          ? [
              es
                ? `Antes, otro dado de Éxito (${v.targetDie}) eligió a quién le toca: al ${torName('journeyRoles', v.role, locale)}, con ${torName('skills', v.skill ?? 'travel', locale)}.`
                : `Before that, another Success die (${v.targetDie}) picked who faces it: the ${torName('journeyRoles', v.role, locale)}, with ${torName('skills', v.skill ?? 'travel', locale)}.`,
            ]
          : []),
        ...(v.group
          ? [
              es
                ? 'Con dos héroes o más se usa la tabla del libro básico: la Fatiga es para todos.'
                : 'With two or more heroes the core table applies: everyone gains the Fatigue.',
            ]
          : []),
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
    case 'milestone':
    case 'fellowshipStart':
    case 'fellowshipShadow':
    case 'advance':
    case 'undertaking':
    case 'fellowshipEnd':
      return fellowshipWhy(v, locale);
    case 'councilStart':
    case 'councilEnd':
      return councilWhy(v, locale);
    case 'madness':
    case 'hardenWill':
      return shadowWhy(v, locale);
    case 'questStart':
    case 'questEnd':
      return questWhy(v, locale);
    case 'rest':
    case 'harm':
      return restWhy(v, locale);
    case 'focusShadow':
      return focusWhy(v, locale);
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
