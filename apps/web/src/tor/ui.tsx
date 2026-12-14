/**
 * Piezas comunes de The One Ring en la web: nombres traducidos, lista de problemas en lenguaje
 * llano, hoja del héroe (vista previa del creador y hoja completa), condiciones y contadores.
 */
import { TOR_ATTRIBUTES, TOR_PROFICIENCIES, TOR_SKILL_ATTRIBUTE, TOR_SKILLS } from '@gme/engine';
import { type ReactNode, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, cx } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import type { TorBuildProblem, TorHero, TorHeroBuild } from '../lib/types.ts';
import { type TorNameGroup, torDescription, torName, torProblemText } from './names.ts';

type Sheet = TorHero['sheet'];
type Conditions = TorHero['conditions'];

export function useTorNames() {
  const locale = useLocale();
  const name = useCallback(
    (group: TorNameGroup, id: string) => torName(group, id, locale),
    [locale],
  );
  const description = useCallback(
    (group: TorNameGroup, id: string) => torDescription(group, id, locale),
    [locale],
  );
  return { name, description, locale };
}

export function useProblemText() {
  const { t } = useTranslation();
  const locale = useLocale();
  return useCallback(
    (problem: TorBuildProblem): string => {
      return torProblemText(problem, locale) ?? t('tor.problems.unknown', { code: problem.code });
    },
    [t, locale],
  );
}

export function ProblemList({
  problems,
  title,
}: {
  problems: readonly TorBuildProblem[];
  title?: string;
}) {
  const text = useProblemText();
  if (problems.length === 0) return null;
  const unique = [...new Set(problems.map(text))];
  return (
    <div role="alert" className="rounded-lg border border-danger/50 bg-danger/5 px-3 py-2 text-sm">
      {title ? <p className="mb-1 font-semibold">{title}</p> : null}
      <ul className="flex list-disc flex-col gap-0.5 pl-5">
        {unique.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/** Tarjeta elegible (radio o casilla) con título y explicación breve. */
export function OptionCard({
  selected,
  onSelect,
  title,
  children,
  role = 'radio',
  disabled = false,
  aside,
}: {
  selected: boolean;
  onSelect: () => void;
  title: ReactNode;
  children?: ReactNode;
  role?: 'radio' | 'checkbox';
  disabled?: boolean;
  aside?: ReactNode;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cx(
        'gme-card flex min-w-0 flex-col items-start gap-1 px-3.5 py-2.5 text-left transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line',
        selected && 'border-accent bg-raised ring-1 ring-accent',
      )}
    >
      <span className="flex w-full items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        {aside ? <span className="shrink-0 text-xs text-muted">{aside}</span> : null}
      </span>
      {children ? <span className="text-xs leading-snug text-muted">{children}</span> : null}
    </button>
  );
}

/** Rango de 0 a 6 como puntos (●●○○○○). */
export function Pips({ value, max = 6, label }: { value: number; max?: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="font-mono text-xs tracking-tight text-accent">
      {'●'.repeat(Math.max(0, Math.min(value, max)))}
      <span className="text-line">{'○'.repeat(Math.max(0, max - value))}</span>
    </span>
  );
}

export function ConditionBadges({ conditions }: { conditions: Conditions }) {
  const { t } = useTranslation();
  const active = (['weary', 'miserable', 'wounded', 'illFavouredAll'] as const).filter(
    (c) => conditions[c],
  );
  if (active.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {active.map((c) => (
        <span
          key={c}
          title={t(`tor.conditionHints.${c}`)}
          className="rounded-full border border-no/60 px-2 py-0.5 text-xs text-no"
        >
          {t(`tor.conditions.${c}`)}
        </span>
      ))}
    </span>
  );
}

export function Stepper({
  label,
  value,
  min = 0,
  max,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
  suffix?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm">{label}</span>
      <span className="flex items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('tor.sheet.decrease', { name: label })}
          disabled={value <= min}
          onClick={() => {
            onChange(value - 1);
          }}
        >
          −
        </Button>
        <output aria-label={label} className="min-w-8 text-center font-mono text-sm">
          {value}
        </output>
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('tor.sheet.increase', { name: label })}
          disabled={max !== undefined && value >= max}
          onClick={() => {
            onChange(value + 1);
          }}
        >
          +
        </Button>
        {suffix ? <span className="text-xs text-muted">{suffix}</span> : null}
      </span>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div
      title={hint}
      className="flex flex-col items-center rounded-lg border border-line px-2 py-1.5"
    >
      <span className="text-[0.7rem] tracking-wide text-muted uppercase">{label}</span>
      <span className="font-display text-xl font-semibold">{value}</span>
    </div>
  );
}

/** Hoja del héroe: atributos con NO, valores derivados, habilidades y competencias. */
export function SheetView({
  sheet,
  build,
  compact = false,
}: {
  sheet: Sheet;
  build: TorHeroBuild;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {TOR_ATTRIBUTES.map((a) => (
          <div key={a} className="rounded-lg border border-line px-2 py-1.5 text-center">
            <p className="text-[0.7rem] tracking-wide text-muted uppercase">
              {name('attributes', a)}
            </p>
            <p className="font-display text-2xl font-semibold">{sheet.attributes[a]}</p>
            <p className="text-xs text-muted">{t('tor.sheet.tn', { tn: sheet.tn[a] })}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        <Stat label={t('tor.sheet.endurance')} value={sheet.maxEndurance} />
        <Stat label={t('tor.sheet.hope')} value={sheet.maxHope} />
        <Stat
          label={t('tor.sheet.parry')}
          value={sheet.shieldParry ? `${sheet.parry}+${sheet.shieldParry}` : sheet.parry}
        />
        <Stat label={t('tor.sheet.protection')} value={`${sheet.protection}d`} />
        <Stat label={t('tor.sheet.load')} value={sheet.load} />
      </div>
      <section aria-label={t('tor.sheet.skills')}>
        <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
          {t('tor.sheet.skills')}
        </h3>
        <div className={cx('grid gap-x-4 gap-y-0.5', compact ? 'grid-cols-1' : 'sm:grid-cols-3')}>
          {TOR_ATTRIBUTES.map((attribute) => (
            <ul key={attribute} className="flex flex-col gap-0.5">
              {TOR_SKILLS.filter((s) => TOR_SKILL_ATTRIBUTE[s] === attribute).map((skill) => {
                const line = sheet.skills[skill];
                return (
                  <li key={skill} className="flex items-center justify-between gap-2 text-sm">
                    <span className={cx(line.favoured && 'font-semibold')}>
                      {line.favoured ? (
                        <span aria-label={t('tor.sheet.favoured')} className="mr-1 text-accent">
                          ◆
                        </span>
                      ) : null}
                      {name('skills', skill)}
                    </span>
                    <Pips value={line.rank} label={`${name('skills', skill)}: ${line.rank}`} />
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </section>
      <section aria-label={t('tor.sheet.proficiencies')} className="flex flex-col gap-0.5">
        <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
          {t('tor.sheet.proficiencies')}
        </h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
          {TOR_PROFICIENCIES.map((p) => (
            <span key={p} className="flex items-center justify-between gap-2 text-sm">
              {name('proficiencies', p)}
              <Pips
                value={sheet.proficiencies[p]}
                max={3}
                label={`${name('proficiencies', p)}: ${sheet.proficiencies[p]}`}
              />
            </span>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap gap-1">
        {sheet.features.map((f) => (
          <Badge key={f}>{name('features', f)}</Badge>
        ))}
        {sheet.strider ? (
          <Badge className="border-accent text-ink">
            <span title={t('tor.sheet.striderHint')}>{t('tor.sheet.strider')}</span>
          </Badge>
        ) : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
        <dt className="text-muted">{t('tor.sheet.blessing')}</dt>
        <dd>{name('blessings', sheet.blessing)}</dd>
        <dt className="text-muted">{t('tor.sheet.shadowPath')}</dt>
        <dd>{name('shadowPaths', sheet.shadowPath)}</dd>
        <dt className="text-muted">{t('tor.sheet.virtue')}</dt>
        <dd>{name('virtues', build.virtue)}</dd>
        <dt className="text-muted">{t('tor.sheet.reward')}</dt>
        <dd>{name('rewards', build.reward)}</dd>
        <dt className="text-muted">{t('tor.sheet.treasure')}</dt>
        <dd>
          {sheet.treasure} · {name('standards', sheet.standard)}
        </dd>
      </dl>
      <p className="text-xs text-muted">
        {t('tor.sheet.experience', {
          spent: sheet.experienceSpent,
          budget: sheet.experienceBudget,
        })}
      </p>
    </div>
  );
}
