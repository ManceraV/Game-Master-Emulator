import type { RuleId } from '@gme/engine';

/** Textos de una regla en un idioma. `variants` cubre las claves declaradas en `RULE_SHAPES`. */
export interface RuleCopy {
  title: string;
  line: string;
  explanation: string;
  variants?: Readonly<Record<string, string>>;
}

export type RuleCatalog = Readonly<Record<RuleId, RuleCopy>>;
