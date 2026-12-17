/**
 * Qué señal da cada suceso y cuáles son los momentos clave de la partida. Lo usan los efectos de la
 * Mesa (D25) y el margen de la crónica (D33).
 *
 * - Un resultado: éxito, fracaso y sus versiones grandes.
 * - Un icono del dado de Proeza de The One Ring: la runa de Gandalf o el Ojo de Sauron. Manda sobre
 *   el resultado.
 */
import type { OracleEvent } from '@gme/contracts';
import type { FateAnswer } from '@gme/engine';
import type { Locale } from './locale.ts';
import { answerGuide, type PlainContext, storyOf } from './plain.ts';
import { combatLine, foeName } from './tor/combat-explain.ts';
import { rollTitle } from './tor/explain.ts';
import { torName } from './tor/names.ts';

export type EventTone = 'success' | 'failure' | 'triumph' | 'disaster';
export type EventSign = EventTone | 'rune' | 'eye';

type SystemRollEvent = Extract<OracleEvent, { kind: 'systemRoll' }>;

const ANSWER_TONE: Readonly<Record<FateAnswer, EventTone>> = {
  exceptionalYes: 'triumph',
  yes: 'success',
  no: 'failure',
  exceptionalNo: 'disaster',
};

const isIcon = (face: unknown): face is 'rune' | 'eye' => face === 'rune' || face === 'eye';

interface HeroRoll {
  feat: { kept: unknown } | null;
  success: boolean;
  degree: 'success' | 'great' | 'extraordinary' | null;
}

function heroSign({ feat, success, degree }: HeroRoll): EventSign {
  if (isIcon(feat?.kept)) return feat.kept;
  if (!success) return 'failure';
  return degree === 'great' || degree === 'extraordinary' ? 'triumph' : 'success';
}

function torSign(value: SystemRollEvent['value']): EventSign | null {
  switch (value.action) {
    case 'roll':
      return heroSign(value);
    case 'combatAttack':
    case 'combatTask':
      return value.roll ? heroSign(value.roll) : null;
    case 'combatFoeAttack':
      // Aquí tira el enemigo: que falle es lo que sale bien.
      if (!value.roll.success) return 'success';
      if (value.roll.feat.kept === 'eye') return 'eye';
      return value.wound ? 'disaster' : 'failure';
    case 'telling':
      if (isIcon(value.face)) return value.face;
      return value.answer === 'yes' ? 'success' : 'failure';
    case 'fortune':
      return value.table === 'fortune' ? 'triumph' : 'disaster';
    case 'journeyEvent':
      return isIcon(value.face) ? value.face : null;
    case 'revelation':
      return 'eye';
    default:
      return null;
  }
}

export function signOf(event: OracleEvent): EventSign | null {
  switch (event.kind) {
    case 'fateQuestion':
      return ANSWER_TONE[event.value.answer];
    case 'npcBehavior':
    case 'npcStatistic':
    case 'discoveryCheck':
      return ANSWER_TONE[event.value.fate.answer];
    case 'systemRoll':
      return torSign(event.value);
    default:
      return null;
  }
}

// ── Momentos clave ─────────────────────────────────────────────────────────

/** `fallen`: un enemigo deja de pelear. */
export const MOMENT_SIGNS = ['triumph', 'disaster', 'rune', 'eye', 'fallen'] as const;
export type MomentSign = (typeof MOMENT_SIGNS)[number];
export interface KeyMoment {
  sign: MomentSign;
  /** Una línea para el margen, sin cifras. */
  text: string;
}

const FALLEN: Readonly<Record<Locale, Readonly<Record<string, string>>>> = {
  es: {
    slain: 'muere a manos de',
    defeated: 'queda fuera de combate a manos de',
    fled: 'huye ante',
    surrendered: 'se rinde ante',
  },
  en: {
    slain: 'is slain by',
    defeated: 'is put out of the fight by',
    fled: 'flees from',
    surrendered: 'surrenders to',
  },
};

const degreeWord = ({ success, degree }: HeroRoll, locale: Locale): string =>
  torName('degrees', success ? (degree ?? 'success') : 'failure', locale).toLowerCase();

/** «¿Está vigilada la puerta? No, y encima…»; sin pregunta, solo la respuesta. */
const answered = (question: string | undefined, answer: string): string =>
  question ? `${question} ${answer}` : answer;

function torMoment(event: SystemRollEvent, locale: Locale): string {
  const es = locale === 'es';
  const v = event.value;
  switch (v.action) {
    case 'roll': {
      const title = v.march ? (es ? 'Marcha' : 'March') : rollTitle(event, locale);
      return `${v.heroName}, ${title}: ${degreeWord(v, locale)}`;
    }
    case 'combatAttack': {
      const foe = v.foe ? foeName(v.foe, locale) : es ? 'el enemigo' : 'the enemy';
      const fate = v.change ? FALLEN[locale][v.change.status] : undefined;
      if (fate) return `${foe} ${fate} ${v.heroName}`;
      if (v.escape || !v.roll) return combatLine(v, locale);
      return `${v.heroName} ${es ? 'contra' : 'against'} ${foe}: ${degreeWord(v.roll, locale)}`;
    }
    case 'combatFoeAttack': {
      const foe = foeName(v.foe, locale);
      if (!v.wound) return `${foe} ${es ? 'alcanza a' : 'strikes'} ${v.heroName}`;
      const wound = torName('wounds', v.wound, locale).toLowerCase();
      return `${foe} ${es ? 'hiere a' : 'wounds'} ${v.heroName} (${wound})`;
    }
    case 'telling': {
      const yes = v.answer === 'yes';
      const answer = yes ? (es ? 'Sí, rotundo' : 'Yes, emphatic') : 'No';
      return answered(
        event.input.action === 'telling' ? event.input.question : undefined,
        yes || !v.extreme ? answer : es ? 'No, rotundo' : 'No, emphatic',
      );
    }
    default:
      return storyOf(event, locale).headline;
  }
}

/**
 * Lo que merece el margen de la crónica: un Ojo, una runa, un resultado excepcional o un enemigo
 * que cae. Lo demás, `null`.
 */
export function keyMoment(
  event: OracleEvent,
  locale: Locale,
  context: PlainContext = {},
): KeyMoment | null {
  const fallen =
    event.kind === 'systemRoll' &&
    event.value.action === 'combatAttack' &&
    event.value.change !== null &&
    event.value.change.status !== 'active';
  const sign = fallen ? 'fallen' : signOf(event);
  if (sign === null || sign === 'success' || sign === 'failure') return null;
  const text =
    event.kind === 'systemRoll'
      ? torMoment(event, locale)
      : event.kind === 'fateQuestion'
        ? answered(event.input.question, answerGuide(event.value.answer, locale).title)
        : storyOf(event, locale, context).headline;
  return { sign, text: text.replace(/\.$/, '') };
}
