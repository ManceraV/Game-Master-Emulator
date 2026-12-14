/**
 * Catálogo de reglas (docs/02 §2.13) y nivel 2 de explicación: un paso de la traza en una frase.
 */
import type { RuleId, TraceParam, TraceStep } from '@gme/engine';
import { INTERNAL_LABEL_GROUPS, internalLabel, label, type InternalLabelGroup } from '../labels.ts';
import { formatNumber, formatSigned, joinList, type Locale } from '../locale.ts';
import { tableName } from '../packs/index.ts';
import { formatTorParam, isTorFormat } from '../tor/format.ts';
import { RULES_EN } from './en.ts';
import { RULES_ES } from './es.ts';
import { type ParamFormat, type Params, RULE_SHAPES } from './shapes.ts';
import type { RuleCatalog } from './types.ts';

export { RULE_SHAPES } from './shapes.ts';
export type { ParamFormat, RuleShape } from './shapes.ts';
export type { RuleCatalog, RuleCopy } from './types.ts';

export const RULE_CATALOGS: Readonly<Record<Locale, RuleCatalog>> = { es: RULES_ES, en: RULES_EN };

export interface RuleText {
  /** "Tabla del Destino". */
  title: string;
  /** Plantilla de una línea con `{param}` (los valores de enumeraciones se traducen). */
  line: string;
  /** 2–4 frases propias (no copiadas del libro): qué es y por qué se aplica. */
  explanation: string;
  /** Página del libro (2ª edición) o `null`. */
  page: number | null;
  /** Entrada del glosario relacionada. */
  glossaryId: string | null;
}

const isKnownRule = (ruleId: string): ruleId is RuleId => Object.hasOwn(RULE_SHAPES, ruleId);

export function ruleText(ruleId: RuleId, locale: Locale): RuleText {
  if (!isKnownRule(ruleId)) {
    return { title: ruleId, line: ruleId, explanation: '', page: null, glossaryId: null };
  }
  const { title, line, explanation } = RULE_CATALOGS[locale][ruleId];
  const { page, glossaryId } = RULE_SHAPES[ruleId];
  return { title, line, explanation, page, glossaryId };
}

const isInternalGroup = (format: ParamFormat): format is InternalLabelGroup =>
  (INTERNAL_LABEL_GROUPS as readonly string[]).includes(format);

/** Texto de un parámetro según su formato. `null` o ausente → "—". */
export function formatParam(
  value: TraceParam | undefined,
  format: ParamFormat | undefined,
  locale: Locale,
): string {
  if (value === undefined || value === null) return '—';
  if (format === undefined) {
    if (typeof value === 'number') return formatNumber(value, locale);
    if (typeof value === 'boolean') return internalLabel('bool', String(value), locale);
    return value;
  }
  switch (format) {
    case 'signed':
      return typeof value === 'number' ? formatSigned(value, locale) : String(value);
    case 'tableId':
      return tableName(String(value));
    case 'adjustmentList':
      return joinList(
        String(value)
          .split(',')
          .filter((a) => a.length > 0)
          .map((a) => label('adjustment', a, locale)),
        locale,
      );
    default:
      if (isTorFormat(format)) return formatTorParam(format, String(value), locale);
      return isInternalGroup(format)
        ? internalLabel(format, String(value), locale)
        : label(format, String(value), locale);
  }
}

const PLACEHOLDER = /\{(\w+)\}/g;

/** Sustituye `{param}`; un parámetro que falta se muestra como "—" para no dejar llaves. */
export function renderTemplate(
  template: string,
  params: Params,
  formats: Readonly<Record<string, ParamFormat>> = {},
  locale: Locale,
): string {
  return template.replace(PLACEHOLDER, (_, name: string) =>
    formatParam(Object.hasOwn(params, name) ? params[name] : undefined, formats[name], locale),
  );
}

/** Plantilla que corresponde a un paso (la variante si la hay, si no la base). */
export function templateFor(step: TraceStep, locale: Locale): string {
  const copy = RULE_CATALOGS[locale][step.rule];
  const key = RULE_SHAPES[step.rule].variant?.(step.params) ?? null;
  const variant = key === null ? undefined : copy.variants?.[key];
  return variant ?? copy.line;
}

/** Nivel 2 de explicación: un paso de la traza en una frase. */
export function describeStep(step: TraceStep, locale: Locale): string {
  // Una traza guardada puede traer una regla de una versión del motor más nueva que este catálogo.
  const rule: string = step.rule;
  if (!isKnownRule(rule)) {
    const params = Object.entries(step.params)
      .map(([k, v]) => `${k}: ${formatParam(v, undefined, locale)}`)
      .join(', ');
    return params.length > 0 ? `${rule} (${params})` : rule;
  }
  return renderTemplate(
    templateFor(step, locale),
    step.params,
    RULE_SHAPES[step.rule].formats,
    locale,
  );
}
