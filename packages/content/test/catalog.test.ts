import {
  CampaignKind,
  FirstSceneStrategy,
  NpcBehaviorResult,
  OracleEventKind,
  RandomEventCause,
  RuleSettings,
} from '@gme/contracts';
import {
  CHAOS_ADJUSTMENT_MODES,
  CHAOS_FLAVORS,
  EVENT_FOCI,
  EVENT_FOCUS_POLICIES,
  FATE_ANSWERS,
  FATE_METHODS,
  LIST_KINDS,
  MEANING_FAMILIES,
  ODDS,
  RULE_IDS,
  RULE_PRESETS,
  type RuleSettings as EngineRuleSettings,
  SCENE_ADJUSTMENTS,
  SCENE_TYPES,
  type TraceStep,
} from '@gme/engine';
import { describe, expect, it } from 'vitest';
import {
  ALL_RULE_IDS,
  describeStep,
  glossary,
  label,
  LABEL_GROUPS,
  type LabelGroup,
  LOCALES,
  RULE_SHAPES,
  ruleText,
  SETTING_KEYS,
  settingText,
} from '../src/index.ts';
import { INTERNAL_LABELS, LABELS, ROLL_PURPOSES } from '../src/labels.ts';
import { RULE_CATALOGS } from '../src/rules/index.ts';
import { realSteps } from './fixtures.ts';

/** Valores que debe cubrir cada grupo de etiquetas, sacados del motor y de los contratos. */
const GROUP_VALUES: Readonly<Record<LabelGroup, readonly string[]>> = {
  odds: ODDS,
  answer: FATE_ANSWERS,
  focus: EVENT_FOCI,
  list: LIST_KINDS,
  listSingular: LIST_KINDS,
  sceneType: SCENE_TYPES,
  adjustment: SCENE_ADJUSTMENTS,
  npcGuidance: NpcBehaviorResult.shape.guidance.options,
  chaosAdjustment: CHAOS_ADJUSTMENT_MODES,
  chaosFlavor: CHAOS_FLAVORS,
  fateMethod: FATE_METHODS,
  focusPolicy: EVENT_FOCUS_POLICIES,
  emptyLinePolicy: RuleSettings.shape.onEmptyListLine.options,
  sceneBoundaries: RuleSettings.shape.sceneBoundaries.options,
  preset: RULE_PRESETS,
  campaignKind: CampaignKind.options,
  eventKind: OracleEventKind.options,
  meaningFamily: MEANING_FAMILIES,
  firstSceneStrategy: FirstSceneStrategy.options,
  randomEventCause: RandomEventCause.options,
};

const BROKEN = /[{}]|undefined|NaN|\[object Object\]/;

const sorted = (values: Iterable<string>): string[] => [...values].sort();

describe('catálogo de reglas', () => {
  it('ALL_RULE_IDS es la lista del motor', () => {
    expect(ALL_RULE_IDS).toEqual(RULE_IDS);
    expect(sorted(Object.keys(RULE_SHAPES))).toEqual(sorted(RULE_IDS));
  });

  for (const locale of LOCALES) {
    describe(locale, () => {
      const glossaryIds = new Set(glossary(locale).map((e) => e.id));

      it('tiene exactamente las reglas del motor', () => {
        expect(sorted(Object.keys(RULE_CATALOGS[locale]))).toEqual(sorted(RULE_IDS));
      });

      it.each(RULE_IDS)('%s tiene título, línea, explicación, página y glosario', (ruleId) => {
        const text = ruleText(ruleId, locale);
        expect(text.title.trim()).not.toBe('');
        expect(text.title).not.toBe(ruleId);
        expect(text.line.trim()).not.toBe('');
        expect(text.explanation).not.toMatch(BROKEN);
        // 2–4 frases.
        const sentences = text.explanation.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
        expect(sentences.length).toBeGreaterThanOrEqual(2);
        expect(sentences.length).toBeLessThanOrEqual(4);
        expect(text.page).toBe(RULE_SHAPES[ruleId].page);
        expect(text.glossaryId).toBe(RULE_SHAPES[ruleId].glossaryId);
        if (text.glossaryId !== null) expect(glossaryIds).toContain(text.glossaryId);
      });

      it('define todas las variantes declaradas y ninguna más', () => {
        for (const ruleId of RULE_IDS) {
          const declared = sorted(RULE_SHAPES[ruleId].variants ?? []);
          const defined = sorted(Object.keys(RULE_CATALOGS[locale][ruleId].variants ?? {}));
          expect(defined, ruleId).toEqual(declared);
          for (const template of Object.values(RULE_CATALOGS[locale][ruleId].variants ?? {})) {
            expect(template.trim(), ruleId).not.toBe('');
          }
        }
      });

      it('una regla desconocida no rompe nada', () => {
        const step = { rule: 'FUTURE.RULE', params: { a: 1, b: null } } as unknown as TraceStep;
        expect(describeStep(step, locale)).toBe('FUTURE.RULE (a: 1, b: —)');
      });
    });
  }
});

describe('pasos de traza reales', () => {
  const steps = realSteps();

  it('cubren todas las reglas del motor', () => {
    expect(sorted(new Set(steps.map((s) => s.rule)))).toEqual(sorted(RULE_IDS));
  });

  it('pasan por todas las variantes de plantilla', () => {
    const seen = new Set<string>();
    for (const step of steps) {
      const key = RULE_SHAPES[step.rule].variant?.(step.params) ?? null;
      if (key !== null) seen.add(`${step.rule}:${key}`);
    }
    const declared = RULE_IDS.flatMap((id) =>
      (RULE_SHAPES[id].variants ?? []).map((v) => `${id}:${v}`),
    );
    expect(sorted(seen)).toEqual(sorted(declared));
  });

  it('solo usan propósitos de tirada conocidos', () => {
    const purposes = new Set(
      steps.filter((s) => s.rule === 'DICE.ROLL').map((s) => String(s.params['purpose'])),
    );
    expect(sorted(purposes)).toEqual(sorted(ROLL_PURPOSES));
  });

  for (const locale of LOCALES) {
    it(`se renderizan sin huecos en ${locale}`, () => {
      const seen = new Set<string>();
      for (const step of steps) {
        const text = describeStep(step, locale);
        const where = `${step.rule} ${JSON.stringify(step.params)} → ${text}`;
        expect(text.trim(), where).not.toBe('');
        expect(text, where).not.toMatch(BROKEN);
        // "—" solo aparece si una plantilla pide un parámetro que el motor no emite.
        expect(text, where).not.toContain('—');
        // Ningún valor de enumeración sin traducir ("fiftyFifty", "fate.chart"…).
        expect(text, where).not.toMatch(/\b[a-z]+[A-Z][a-zA-Z]*\b|\b[a-z]+\.[a-z]+\b/);
        seen.add(step.rule);
      }
      expect(seen.size).toBe(RULE_IDS.length);
    });
  }

  it('dan textos distintos en cada idioma', () => {
    const step = steps.find((s) => s.rule === 'FATE.ANSWER');
    expect(step).toBeDefined();
    if (step) expect(describeStep(step, 'es')).not.toBe(describeStep(step, 'en'));
  });
});

describe('etiquetas', () => {
  for (const locale of LOCALES) {
    describe(locale, () => {
      it.each(LABEL_GROUPS)('%s cubre todos los valores', (group) => {
        const table: Readonly<Record<string, string>> = LABELS[locale][group];
        expect(sorted(Object.keys(table))).toEqual(sorted(GROUP_VALUES[group]));
        for (const value of GROUP_VALUES[group]) {
          const text = label(group, value, locale);
          expect(text.trim(), `${group}.${value}`).not.toBe('');
          expect(text, `${group}.${value}`).not.toMatch(BROKEN);
        }
      });

      it('las etiquetas internas no están vacías', () => {
        for (const table of Object.values(INTERNAL_LABELS[locale])) {
          for (const text of Object.values(table as Record<string, string>)) {
            expect(text.trim()).not.toBe('');
          }
        }
      });
    });
  }

  it('traducen y devuelven el valor si no lo conocen', () => {
    expect(label('odds', 'likely', 'es')).toBe('Probable');
    expect(label('odds', 'likely', 'en')).toBe('Likely');
    expect(label('odds', 'nope', 'es')).toBe('nope');
    expect(label('focus', 'toString', 'es')).toBe('toString');
  });
});

describe('ajustes de reglas', () => {
  it('SETTING_KEYS son las claves de RuleSettings', () => {
    const keys: readonly (keyof EngineRuleSettings)[] = SETTING_KEYS;
    expect(sorted(keys)).toEqual(sorted(Object.keys(RuleSettings.shape)));
  });

  for (const locale of LOCALES) {
    it.each(SETTING_KEYS)(`%s tiene texto en ${locale}`, (key) => {
      const text = settingText(key, locale);
      expect(text.title.trim()).not.toBe('');
      expect(text.title).not.toBe(key);
      expect(text.explanation.length).toBeGreaterThan(40);
      expect(text.explanation).not.toMatch(BROKEN);
      expect(text.page === null || Number.isInteger(text.page)).toBe(true);
    });
  }
});
