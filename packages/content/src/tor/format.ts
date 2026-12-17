/** Formatos de parámetros de las trazas de The One Ring (ver rules/shapes.ts). */
import type { Locale } from '../locale.ts';
import { torName } from './names.ts';

export const TOR_PARAM_FORMATS = [
  'torFeat',
  'torMode',
  'torOutcome',
  'torChance',
  'torAnswer',
  'torEvent',
  'torRegion',
  'torSkill',
  'torColumn',
  'torTable',
  'torSpecial',
  'torFell',
  'torFoePool',
  'torTask',
  'torCombatOutcome',
  'torMilestone',
  'torUndertaking',
  'torAdvance',
  'torAttitude',
  'torCouncilOutcome',
  'torPatron',
  'torRole',
  'torVirtue',
  'torRest',
  'torHarm',
  'torHarmLevel',
] as const;
export type TorParamFormat = (typeof TOR_PARAM_FORMATS)[number];

export const isTorFormat = (format: string): format is TorParamFormat =>
  (TOR_PARAM_FORMATS as readonly string[]).includes(format);

const WORDS: Readonly<Record<Locale, Readonly<Record<string, string>>>> = {
  es: {
    eye: 'el Ojo',
    rune: 'la runa',
    normal: 'normal',
    favoured: 'Favorecida',
    illFavoured: 'Desfavorecida',
    failure: 'fallo',
    yes: 'Sí',
    no: 'No',
    fortune: 'Tabla de Fortuna',
    illFortune: 'Tabla de Mala Fortuna',
  },
  en: {
    eye: 'the Eye',
    rune: 'the rune',
    normal: 'normal',
    favoured: 'Favoured',
    illFavoured: 'Ill-favoured',
    failure: 'failure',
    yes: 'Yes',
    no: 'No',
    fortune: 'Fortune Table',
    illFortune: 'Ill-Fortune Table',
  },
};

export function formatTorParam(format: TorParamFormat, value: string, locale: Locale): string {
  const word = (v: string) => WORDS[locale][v] ?? v;
  switch (format) {
    case 'torFeat':
    case 'torMode':
    case 'torAnswer':
    case 'torTable':
      return word(value);
    case 'torOutcome':
      return value === 'failure' ? word(value) : torName('degrees', value, locale).toLowerCase();
    case 'torChance':
      return torName('tellingChances', value, locale);
    case 'torEvent':
      return torName('journeyEvents', value, locale);
    case 'torRegion':
      return torName('regions', value, locale);
    case 'torSkill':
      return torName('skills', value, locale);
    case 'torColumn':
      return torName('loreColumns', value, locale);
    case 'torSpecial':
      return torName('combatSpecials', value, locale);
    case 'torFell':
      return torName('fellAbilities', value, locale);
    case 'torFoePool':
      return torName('foePools', value, locale);
    case 'torTask':
      return torName('combatTasks', value, locale);
    case 'torCombatOutcome':
      return torName('combatOutcomes', value, locale);
    case 'torMilestone':
      return torName('milestones', value, locale);
    case 'torUndertaking':
      return torName('undertakings', value, locale);
    case 'torAttitude':
      return torName('councilAttitudes', value, locale).toLowerCase();
    case 'torCouncilOutcome':
      return torName('councilOutcomes', value, locale).toLowerCase();
    case 'torPatron':
      return torName('patrons', value, locale);
    case 'torRole':
      return torName('journeyRoles', value, locale);
    case 'torVirtue':
      return torName('virtues', value, locale);
    case 'torRest':
      return torName('rests', value, locale);
    case 'torHarm':
      return torName('harmSources', value, locale);
    case 'torHarmLevel':
      return torName('harmLevels', value, locale).toLowerCase();
    case 'torAdvance':
      // Una habilidad, una competencia, VALOR o SABIDURÍA.
      return value === 'valour' || value === 'wisdom'
        ? torName('rollKinds', value, locale)
        : torName('skills', value, locale) !== value
          ? torName('skills', value, locale)
          : torName('proficiencies', value, locale);
  }
}
