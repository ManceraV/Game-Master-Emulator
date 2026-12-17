/**
 * @gme/content — interfaz pública (docs/02 §2.13, docs/03 §3.5 y §3.8).
 *
 * Textos de reglas y glosario en es/en, etiquetas de enumeraciones, explicaciones de eventos,
 * tablas originales del repo, géneros y sistemas. Este archivo solo reexporta: cada parte vive en
 * su módulo.
 */
import { RULE_IDS, type RuleId } from '@gme/engine';

export { LOCALES, type Locale } from './locale.ts';

// ── Catálogo de reglas ─────────────────────────────────────────────────────
export { describeStep, RULE_SHAPES, ruleText, type RuleText } from './rules/index.ts';
export { explainEvent, type ExplainContext } from './explain.ts';
export {
  keyMoment,
  MOMENT_SIGNS,
  signOf,
  type EventSign,
  type EventTone,
  type KeyMoment,
  type MomentSign,
} from './moments.ts';
export { chapterParts, type ChapterPart } from './chronicle.ts';
export { EVOCATIONS, type Evocation, evocationOf } from './evocation.ts';
export {
  defaultIllustrationStyle,
  ILLUSTRATION_STYLE_TEXT,
  illustrationPrompt,
  lookOf,
  namesCharacter,
  portraitPrompt,
  type IllustrationBrief,
} from './illustration.ts';
export {
  NARRATION_MARKS,
  NARRATION_STYLES,
  narrationLines,
  narrationSpeakers,
  parseNarration,
  plainNarration,
  taggedNarration,
  type NarrationLine,
  type NarrationPiece,
  type NarrationStyle,
} from './narration.ts';
export { speakerKey, suggestVoice, voiceFor } from './voices.ts';
export {
  answerGuide,
  focusGuide,
  nextOf,
  storyOf,
  whyOf,
  type AnswerGuide,
  type FocusGuide,
  type PlainContext,
  type PlainStory,
} from './plain.ts';

// ── The One Ring + Strider Mode (docs/07) ──────────────────────────────────
export {
  TOR_NAME_GROUPS,
  TOR_NAMES,
  torDescription,
  torName,
  type TorNameGroup,
} from './tor/names.ts';
export {
  fortuneText,
  journeyDetailText,
  loreWord,
  loreWords,
  revelationText,
} from './tor/tables.ts';
export { foeName } from './tor/combat-explain.ts';
export { recoveredText } from './tor/rest-explain.ts';
export { virtueNames } from './tor/virtue-explain.ts';
export { pointsText, rewardText } from './tor/fellowship-explain.ts';
export { rollRisk, TOR_SPECIAL_SUCCESSES } from './tor/explain.ts';
export { TOR_PROBLEM_CODES, torProblemText } from './tor/problems.ts';
export { torQuest, type TorQuestText } from './tor/quests.ts';

// ── Glosario de la Tierra Media (docs/07 §Glosario) ────────────────────────
export {
  findTolkienTerms,
  searchTolkienGlossary,
  TOLKIEN_CATEGORIES,
  TOLKIEN_CATEGORY_NAMES,
  tolkienCategoryCounts,
  tolkienEntry,
  tolkienGlossary,
  type TolkienCategory,
  type TolkienEntry,
  type TolkienMatch,
} from './tolkien/index.ts';
export {
  ERIADOR_BEYOND,
  ERIADOR_BOUNDS,
  ERIADOR_LINKS,
  ERIADOR_PLACES,
  findRoute,
  linkHexes,
  MAP_DESTINATIONS,
  type MapLink,
  mapPlace,
  type MapPlace,
  type MapPlaceKind,
  mapPlaceName,
  type MapRoute,
  resolveMapPlace,
} from './tolkien/map.ts';

// ── Etiquetas de enumeraciones ─────────────────────────────────────────────
export { internalLabel, label, LABEL_GROUPS, type LabelGroup } from './labels.ts';

// ── Ajustes de reglas (onboarding, "¿Qué significa?") ──────────────────────
export { SETTING_KEYS, settingText, type SettingKey, type SettingText } from './settings.ts';

// ── Glosario ───────────────────────────────────────────────────────────────
export { glossary, type GlossaryEntry } from './glossary/index.ts';

// ── Packs de Meaning Tables ────────────────────────────────────────────────
export { ContentPack, ORIGINAL_PACKS, originalPack, PackTable, tableName } from './packs/index.ts';

// ── Géneros y sistemas (onboarding, paso 2) ────────────────────────────────
export {
  ACCENTS,
  GENRES,
  resolveSuggestedTables,
  SYSTEMS,
  type Accent,
  type Genre,
  type SystemPreset,
} from './genres.ts';

/** Para comprobar en los tests que el catálogo cubre todo el motor. */
export const ALL_RULE_IDS: readonly RuleId[] = RULE_IDS;
