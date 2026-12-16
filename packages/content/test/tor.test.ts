import {
  JOURNEY_EVENTS,
  TOR_ADVERSARIES,
  TOR_COMBAT_OUTCOMES,
  TOR_COMBAT_TASKS,
  TOR_FELL_ABILITIES,
  TOR_FOCUS_HARMS,
  TOR_FOE_ATTACKS,
  TOR_FOE_SPECIALS,
  TOR_HERO_SPECIALS,
  TOR_STANCES,
  TOR_WOUNDS,
  LORE_COLUMNS,
  TOR_ARMOURS,
  TOR_ATTITUDES,
  TOR_BOUTS,
  TOR_MADNESS_SOURCES,
  TOR_CALLINGS,
  TOR_CALLING_DATA,
  TOR_COUNCIL_OUTCOMES,
  TOR_CULTURES,
  TOR_FEATURES,
  TOR_GENERAL_VIRTUES,
  TOR_JOURNEY_ROLES,
  TOR_MILESTONES,
  TOR_PATRONS,
  TOR_QUEST_COUNT,
  TOR_RESISTANCES,
  TOR_REWARDS,
  TOR_SHIELDS,
  TOR_SKILLS,
  TOR_SONG_KINDS,
  TOR_UNDERTAKINGS,
  TOR_VIRTUES,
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
  torDescription,
  type TorNameGroup,
  torName,
  torProblemText,
  torQuest,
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
  ['virtues', TOR_VIRTUES],
  ['rewards', TOR_REWARDS],
  ['patrons', TOR_PATRONS],
  ['journeyEvents', JOURNEY_EVENTS],
  ['loreColumns', LORE_COLUMNS],
  ['stances', TOR_STANCES],
  ['combatTasks', TOR_COMBAT_TASKS],
  ['combatSpecials', [...TOR_HERO_SPECIALS, ...TOR_FOE_SPECIALS, 'free']],
  ['adversaries', TOR_ADVERSARIES],
  ['fellAbilities', TOR_FELL_ABILITIES],
  ['foeAttacks', TOR_FOE_ATTACKS],
  ['foePools', ['hate', 'resolve']],
  ['combatOutcomes', TOR_COMBAT_OUTCOMES],
  ['wounds', TOR_WOUNDS],
  ['milestones', TOR_MILESTONES],
  ['undertakings', TOR_UNDERTAKINGS],
  ['songKinds', TOR_SONG_KINDS],
  ['councilResistances', TOR_RESISTANCES.map(String)],
  ['councilAttitudes', TOR_ATTITUDES],
  ['councilOutcomes', TOR_COUNCIL_OUTCOMES],
  ['bouts', TOR_BOUTS],
  ['shadowSources', TOR_MADNESS_SOURCES],
  ['journeyRoles', TOR_JOURNEY_ROLES],
  ['focusHarms', TOR_FOCUS_HARMS],
  ['groupEvents', JOURNEY_EVENTS],
];

describe('TOR: textos', () => {
  for (const locale of LOCALES) {
    it(`tiene nombre para cada id del motor (${locale})`, () => {
      for (const [group, ids] of GROUPS) {
        for (const id of ids) expect(torName(group, id, locale), `${group}.${id}`).not.toBe(id);
      }
    });

    it(`cada Defecto de los Senderos y cada forma de locura tiene descripción (${locale})`, () => {
      for (const calling of TOR_CALLINGS) {
        for (const flaw of TOR_CALLING_DATA[calling].flaws) {
          expect(torDescription('flaws', flaw, locale), flaw).not.toBe('');
        }
      }
      for (const bout of TOR_BOUTS) expect(torDescription('bouts', bout, locale)).not.toBe('');
    });

    it(`cada Mecenas tiene seis misiones con su encargo y sus preguntas (${locale})`, () => {
      for (const patron of TOR_PATRONS) {
        const tasks = new Set<string>();
        for (let n = 1; n <= TOR_QUEST_COUNT; n += 1) {
          const quest = torQuest(patron, n, locale);
          expect(quest.task, `${patron}.${n}`).toMatch(/\.$/);
          expect(quest.questions.length, `${patron}.${n}`).toBeGreaterThan(0);
          for (const q of quest.questions) expect(q, `${patron}.${n}`).toMatch(/\?$/);
          tasks.add(quest.task);
        }
        expect(tasks.size).toBe(TOR_QUEST_COUNT);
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
    // Códigos que emiten `validateTorBuild` (packages/engine/src/tor/hero.ts) y las mejoras y
    // empresas de la Fase de Comunidad (packages/engine/src/tor/advancement.ts).
    const codes = [
      'alreadyChosen',
      'freeNotAvailable',
      'freeUsed',
      'heirParentRequired',
      'heroRequired',
      'heroUsed',
      'regularUsed',
      'rewardRepeated',
      'virtueOtherCulture',
      'virtueRepeated',
      'virtueTooEarly',
      'yuleOnly',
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
