import {
  JOURNEY_EVENTS,
  LORE_COLUMNS,
  TOR_ARMOURS,
  TOR_CALLINGS,
  TOR_CULTURES,
  TOR_FEATURES,
  TOR_GENERAL_VIRTUES,
  TOR_PATRONS,
  TOR_REWARDS,
  TOR_SHIELDS,
  TOR_SKILLS,
  TOR_WEAPONS,
} from '@gme/engine';
import { describe, expect, it } from 'vitest';
import {
  fortuneText,
  journeyDetailText,
  LOCALES,
  loreWords,
  revelationText,
  TOR_PROBLEM_CODES,
  type TorNameGroup,
  torName,
  torProblemText,
} from '../src/index.ts';

const GROUPS: readonly [TorNameGroup, readonly string[]][] = [
  ['skills', TOR_SKILLS],
  ['cultures', TOR_CULTURES],
  ['callings', TOR_CALLINGS],
  ['features', TOR_FEATURES],
  ['weapons', TOR_WEAPONS],
  ['armour', TOR_ARMOURS],
  ['shields', TOR_SHIELDS],
  ['virtues', TOR_GENERAL_VIRTUES],
  ['rewards', TOR_REWARDS],
  ['patrons', TOR_PATRONS],
  ['journeyEvents', JOURNEY_EVENTS],
  ['loreColumns', LORE_COLUMNS],
];

describe('TOR: textos', () => {
  for (const locale of LOCALES) {
    it(`tiene nombre para cada id del motor (${locale})`, () => {
      for (const [group, ids] of GROUPS) {
        for (const id of ids) expect(torName(group, id, locale), `${group}.${id}`).not.toBe(id);
      }
    });

    it(`la Tabla del Saber tiene 12 × 6 palabras por columna (${locale})`, () => {
      for (const column of LORE_COLUMNS) {
        const words = loreWords(column, locale);
        expect(words).toHaveLength(12);
        for (const section of words) {
          expect(section).toHaveLength(6);
          for (const word of section) expect(word.trim()).not.toBe('');
        }
      }
    });

    it(`Fortuna, Mala Fortuna, Revelación y detalles de viaje están completos (${locale})`, () => {
      for (let entry = 0; entry < 12; entry += 1) {
        expect(fortuneText('fortune', entry, locale)).not.toBe('');
        expect(fortuneText('illFortune', entry, locale)).not.toBe('');
        expect(revelationText(entry, locale)).not.toBe('');
      }
      for (const event of JOURNEY_EVENTS) {
        for (let row = 1; row <= 6; row += 1) {
          expect(journeyDetailText(event, row, locale), `${event} ${row}`).not.toBe('');
        }
      }
    });
  }

  it('cada código de problema del creador tiene mensaje', () => {
    // Códigos que emite `validateTorBuild` (packages/engine/src/tor/hero.ts).
    const codes = [
      'attributeRowRange',
      'callingFavouredCount',
      'callingFavouredOption',
      'combatPrimaryOption',
      'combatSecondaryDiffers',
      'cultureFavouredOption',
      'enemyLoreRequired',
      'experienceNegative',
      'experienceOverBudget',
      'experienceProficiencyMax',
      'experienceSkillMax',
      'featureNotInCulture',
      'featuresCount',
      'gearForbidden',
      'kingsOfMenNotAllowed',
      'kingsOfMenRequired',
      'masteryAlreadyFavoured',
      'masteryCount',
      'nameRequired',
      'oneWeaponPerProficiency',
      'prowessRequired',
      'rewardTargetKind',
      'rewardTargetNotOwned',
      'standardTooLow',
      'tooManyUsefulItems',
      'virtueNotAtCreation',
      'weaponWithoutProficiency',
    ];
    expect(new Set(TOR_PROBLEM_CODES)).toEqual(new Set(codes));
    expect(
      torProblemText({ code: 'experienceOverBudget', params: { spent: 12, budget: 10 } }, 'es'),
    ).toBe('Has gastado 12 puntos de experiencia; el límite es 10.');
  });
});
