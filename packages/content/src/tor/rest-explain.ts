/**
 * Descansos y daño fuera de combate de The One Ring (`systemRoll` con `action: 'rest' | 'harm'`): una
 * línea, la historia, qué hacer ahora y el porqué. Redacción propia; la usan las funciones de
 * explain.ts.
 */
import type { OracleEvent } from '@gme/contracts';
import { HARM_REPEAT } from '@gme/engine';
import type { Locale } from '../locale.ts';
import { torDescription, torName } from './names.ts';
import { joinNames, virtuesWhy } from './virtue-explain.ts';

type SystemRollValue = Extract<OracleEvent, { kind: 'systemRoll' }>['value'];
export type RestValue = Extract<SystemRollValue, { action: 'rest' | 'harm' }>;
type Rest = Extract<RestValue, { action: 'rest' }>;
type Harm = Extract<RestValue, { action: 'harm' }>;

export interface RestStory {
  headline: string;
  hint: string | null;
}

const gain = (change: { from: number; to: number }) => change.to - change.from;

/** «+5 de Aguante, +1 de Esperanza y −1 de Fatiga», o «nada». */
export function recoveredText(line: Rest['heroes'][number], locale: Locale): string {
  const es = locale === 'es';
  const parts: string[] = [];
  const endurance = gain(line.endurance);
  const hope = gain(line.hope);
  const fatigue = gain(line.fatigue);
  if (endurance > 0) parts.push(es ? `+${endurance} de Aguante` : `+${endurance} Endurance`);
  if (hope > 0) parts.push(es ? `+${hope} de Esperanza` : `+${hope} Hope`);
  if (fatigue < 0) parts.push(es ? `−${-fatigue} de Fatiga` : `−${-fatigue} Fatigue`);
  return parts.length > 0 ? joinNames(parts, locale) : es ? 'nada' : 'nothing';
}

/** «Caída, daño moderado». */
export function harmTitle(v: Harm, locale: Locale): string {
  const source = torName('harmSources', v.source, locale);
  const level = torName('harmLevels', v.level, locale).toLowerCase();
  return locale === 'es' ? `${source}, daño ${level}` : `${source}, ${level} harm`;
}

/** Cómo queda el héroe tras el daño. */
function harmResult(v: Harm, locale: Locale): string {
  const es = locale === 'es';
  if (v.unharmed) return es ? 'sale ileso' : 'comes out unharmed';
  const loss = v.endurance.from - v.endurance.to;
  const parts = [es ? `pierde ${loss} de Aguante` : `loses ${loss} Endurance`];
  if (v.wound) parts.push(torName('wounds', v.wound, locale).toLowerCase());
  else if (v.dying) parts.push(es ? 'queda moribundo' : 'is dying');
  return parts.join(', ');
}

/** Nivel 1: una frase. */
export function restLine(v: RestValue, locale: Locale): string {
  if (v.action === 'harm') {
    return `${harmTitle(v, locale)}: ${v.heroName} ${harmResult(v, locale)}.`;
  }
  const lines = v.heroes.map((h) => `${h.heroName}, ${recoveredText(h, locale)}`).join('; ');
  return `${torName('rests', v.kind, locale)}: ${lines}.`;
}

/** Capa 1 de plain.ts: qué significa para la historia. */
export function restStory(v: RestValue, locale: Locale): RestStory {
  const es = locale === 'es';
  if (v.action === 'rest') {
    return {
      headline: torName('rests', v.kind, locale),
      hint:
        v.kind === 'short'
          ? es
            ? 'Paran a comer y a recobrar el aliento. Cuenten de qué hablan mientras descansan.'
            : 'You stop to eat and catch your breath. Tell what you talk about while you rest.'
          : es
            ? 'Duermen hasta la mañana. Cuenten cómo es el campamento y quién hace guardia.'
            : 'You sleep until morning. Tell what the camp is like and who keeps watch.',
    };
  }
  const name = torName('harmSources', v.source, locale);
  const headline = `${v.heroName}: ${harmResult(v, locale)}`;
  if (v.unharmed) {
    return {
      headline,
      hint: es
        ? `${name}: por poco, pero no le pasa nada. Cuenta cómo se salva.`
        : `${name}: a close call, but nothing happens. Tell how they get away with it.`,
    };
  }
  if (v.dying) {
    return {
      headline,
      hint: es
        ? 'Está moribundo: sin ayuda, muere en una hora. Una tirada de CURACIÓN con éxito lo salva.'
        : 'They are dying: without help they die within the hour. A successful HEALING roll saves them.',
    };
  }
  return {
    headline,
    hint: v.wound
      ? torDescription('wounds', v.wound, locale)
      : es
        ? `${name}: cuenta cómo le afecta y cómo sigue adelante.`
        : `${name}: tell how it affects them and how they carry on.`,
  };
}

/** Qué hacer ahora. */
export function restNext(v: RestValue, locale: Locale): string {
  const es = locale === 'es';
  if (v.action === 'rest') {
    return es
      ? 'Lo recuperado ya está en las fichas. Sigan con la escena.'
      : 'What you regained is already on the sheets. Go on with the scene.';
  }
  if (v.dying) {
    return es
      ? 'Que alguien intente una tirada de CURACIÓN ya. El daño está apuntado en la ficha.'
      : 'Have someone try a HEALING roll now. The harm is already on the sheet.';
  }
  const noted = es ? 'El daño ya está en la ficha.' : 'The harm is already on the sheet.';
  if (v.unharmed && v.source === 'poison') {
    return es
      ? 'El veneno se le ha pasado: sigan con la escena.'
      : 'The poison has run its course: go on with the scene.';
  }
  const every = HARM_REPEAT[v.source];
  const often =
    every &&
    {
      'half-hour': es ? 'cada media hora' : 'every half hour',
      round: es ? 'cada ronda' : 'every round',
      day: es ? 'al final de cada día' : 'at the end of each day',
    }[every];
  const after =
    often === null
      ? es
        ? 'Sigan con la escena.'
        : 'Go on with the scene.'
      : es
        ? `Mientras siga expuesto, repitan la tirada ${often}.`
        : `While they stay exposed, roll again ${often}.`;
  return v.unharmed ? after : `${noted} ${after}`;
}

/** Capa 2: por qué salió así. */
export function restWhy(v: RestValue, locale: Locale): string[] {
  const es = locale === 'es';
  if (v.action === 'rest') {
    const out = [torDescription('rests', v.kind, locale)];
    if (v.refuge && v.kind === 'prolonged') {
      out.push(
        es
          ? 'Es un lugar seguro y resguardado: cada héroe se quita además 1 de Fatiga.'
          : 'It is a safe, sheltered place: each hero also sheds 1 Fatigue.',
      );
    }
    if (v.fellowship > 0) {
      out.push(
        es
          ? `Gastaron ${v.fellowship} de Comunidad en recuperar Esperanza; ${v.fellowshipLeft === 1 ? 'queda 1' : `quedan ${v.fellowshipLeft}`}.`
          : `You spent ${v.fellowship} Fellowship to regain Hope; ${v.fellowshipLeft} left.`,
      );
    }
    for (const h of v.heroes) out.push(...virtuesWhy(h.virtues, locale, h.heroName));
    return out;
  }
  const { kept } = v.feat;
  const face =
    kept === 'eye'
      ? es
        ? 'el Ojo: pierde todo el Aguante'
        : 'the Eye: they lose all their Endurance'
      : kept === 'rune'
        ? es
          ? 'la runa: ileso'
          : 'the rune: unharmed'
        : es
          ? `un ${kept}: es el Aguante que pierde`
          : `a ${kept}: the Endurance they lose`;
  const out = [
    es
      ? `${harmTitle(v, locale)}: el dado de Proeza sacó ${face} (${v.endurance.from} → ${v.endurance.to}).`
      : `${harmTitle(v, locale)}: the Feat die showed ${face} (${v.endurance.from} → ${v.endurance.to}).`,
    torDescription('harmLevels', v.level, locale),
  ];
  if (v.endurance.to === 0 && !v.unharmed) {
    out.push(torDescription('harmSources', v.source, locale));
  }
  out.push(...virtuesWhy(v.virtues, locale));
  return out;
}
