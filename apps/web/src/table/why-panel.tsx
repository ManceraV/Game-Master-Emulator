/**
 * Panel "¿Por qué?" (docs/03 §3.5). Primero, en frases llanas, por qué el GM respondió eso y qué
 * hacer ahora; para las preguntas, qué habría salido con otra probabilidad. El detalle técnico
 * (línea factual, pasos de la traza con página y glosario, tiradas) queda plegado.
 */
import { describeStep, label, type Locale, ruleText } from '@gme/content';
import { askFateQuestion, type FateAnswer, ODDS, type Odds, scriptedRng } from '@gme/engine';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SelectField } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { safeExplain, safeNext, safeStory, safeWhy } from '../lib/plain-safe.ts';
import type { OracleEvent } from '../lib/types.ts';
import type { ElementName } from './event-helpers.ts';

type FateEvent = Extract<OracleEvent, { kind: 'fateQuestion' }>;

/** Respuesta que habría salido con otra probabilidad y las mismas tiradas. */
export function counterfactualAnswer(event: FateEvent, odds: Odds): FateAnswer | null {
  const v = event.value;
  const rolls = v.chart ? [v.chart.roll] : v.check ? [...v.check.dice] : [];
  try {
    const asRpgRule = event.input.asRpgRule ?? false;
    return askFateQuestion(scriptedRng(rolls), {
      odds,
      chaosFactor: asRpgRule ? v.chaosFactor : v.effectiveChaosFactor,
      method: v.method,
      chaosFlavor: 'standard',
      asRpgRule,
      ...(event.input.degreesOfSuccess === undefined
        ? {}
        : { degreesOfSuccess: event.input.degreesOfSuccess }),
    }).value.answer;
  } catch {
    return null;
  }
}

function Counterfactual({ event, locale }: { event: FateEvent; locale: Locale }) {
  const { t } = useTranslation();
  const others = ODDS.filter((o) => o !== event.value.odds);
  const [odds, setOdds] = useState<Odds>(others[0] ?? 'likely');
  const answer = counterfactualAnswer(event, odds);
  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="text-sm font-semibold">{t('table.why.counterfactual')}</h3>
      <SelectField
        label={t('table.question.odds')}
        value={odds}
        onChange={(e) => {
          const next = ODDS.find((o) => o === e.target.value);
          if (next) setOdds(next);
        }}
      >
        {others.map((o) => (
          <option key={o} value={o}>
            {label('odds', o, locale)}
          </option>
        ))}
      </SelectField>
      {answer ? (
        <p aria-live="polite" className="text-sm">
          {t('table.why.counterfactualResult', { answer: t(`table.answers.${answer}`) })}
        </p>
      ) : null}
    </section>
  );
}

export function WhyPanel({
  event,
  elementName,
  tableName,
}: {
  event: OracleEvent | null;
  elementName: ElementName;
  tableName?: (id: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const locale = useLocale();

  if (!event) return <p className="text-sm text-muted">{t('table.why.empty')}</p>;

  const ctx = { elementName, ...(tableName ? { tableName } : {}) };
  const story = safeStory(event, locale, ctx);
  const reasons = safeWhy(event, locale, ctx);
  const next = safeNext(event, locale, ctx);
  const steps = event.trace.filter((s) => s.rule !== 'DICE.ROLL');
  const headline =
    event.kind === 'fateQuestion' || event.kind === 'npcBehavior'
      ? `${event.kind === 'fateQuestion' ? event.input.question : event.input.expectedAction} → ${story.headline}`
      : story.headline;

  return (
    <div className="flex min-w-0 flex-col gap-4 break-words">
      <p className="font-display text-lg leading-snug">{headline}</p>
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t('table.why.reason')}</h3>
        {reasons.map((reason, i) => (
          <p key={i} className="text-sm leading-relaxed">
            {reason}
          </p>
        ))}
      </section>
      {next ? (
        <section className="flex flex-col gap-1 rounded-lg border border-accent/40 bg-accent/5 px-3 py-2">
          <h3 className="text-sm font-semibold">{t('table.why.next')}</h3>
          <p className="text-sm leading-relaxed">{next}</p>
        </section>
      ) : null}
      {event.kind === 'fateQuestion' ? (
        <Counterfactual key={event.id} event={event} locale={locale} />
      ) : null}
      <details className="group flex flex-col gap-3 border-t border-line pt-3">
        <summary className="cursor-pointer list-none text-sm font-semibold text-muted hover:text-ink">
          <span
            aria-hidden="true"
            className="mr-1 inline-block transition-transform group-open:rotate-90"
          >
            ▸
          </span>
          {t('table.why.technical')}
        </summary>
        <p className="mt-2 text-sm text-muted">{safeExplain(event, locale, { elementName })}</p>
        {steps.length > 0 ? (
          <section className="mt-3 flex flex-col gap-2">
            <h4 className="text-sm font-semibold">{t('table.why.steps')}</h4>
            <ol className="flex flex-col gap-2">
              {steps.map((step, i) => {
                const rule = ruleText(step.rule, locale);
                return (
                  <li key={i} className="flex gap-2 text-sm">
                    <span aria-hidden="true" className="font-mono text-xs text-muted">
                      {i + 1}.
                    </span>
                    <span className="min-w-0 flex-1">
                      {describeStep(step, locale)}
                      {rule.glossaryId ? (
                        <>
                          {' '}
                          <Link
                            to="/glossary"
                            hash={rule.glossaryId}
                            className="text-accent underline decoration-dotted"
                            aria-label={t('table.why.learnMore', { rule: rule.title })}
                          >
                            ?
                          </Link>
                        </>
                      ) : null}
                      {rule.page !== null ? (
                        <span className="ml-1 font-mono text-xs text-muted">
                          {t('app.page', { page: rule.page })}
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
        {event.rolls.length > 0 ? (
          <section className="mt-3">
            <h4 className="text-sm font-semibold">{t('table.why.rolls')}</h4>
            <p className="font-mono text-sm text-muted">
              {event.rolls.map((r) => `d${String(r.sides)}=${String(r.result)}`).join(' · ')}
            </p>
          </section>
        ) : null}
      </details>
    </div>
  );
}
