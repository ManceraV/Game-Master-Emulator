/**
 * Barra de pregunta (docs/03 §3.4): control segmentado de 9 probabilidades con el porcentaje de
 * cada una según el Caos actual; atajos 1–9 y ←/→, Intro para tirar.
 */
import { label } from '@gme/content';
import { type ChaosFactor, fateProbabilities, ODDS, type Odds } from '@gme/engine';
import {
  type SubmitEvent,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, cx } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { formatPercent, parseManualRolls } from '../lib/format.ts';
import type { RuleSettings } from '../lib/types.ts';

export interface OddsSelectorProps {
  value: Odds;
  onChange: (odds: Odds) => void;
  chaosFactor: ChaosFactor;
  settings: Pick<RuleSettings, 'fateMethod' | 'chaosFlavor'>;
  asRpgRule?: boolean;
  /** Intro sobre el control. */
  onSubmit?: () => void;
  label?: string;
}

/** Tecla → índice de probabilidad (1–9), o `null`. */
export const oddsFromDigit = (key: string): Odds | null => {
  const n = Number(key);
  return Number.isInteger(n) && n >= 1 && n <= 9 ? (ODDS[n - 1] ?? null) : null;
};

export function OddsSelector({
  value,
  onChange,
  chaosFactor,
  settings,
  asRpgRule = false,
  onSubmit,
  label: groupLabel,
}: OddsSelectorProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const stripRef = useRef<HTMLDivElement>(null);
  const index = ODDS.indexOf(value);

  // En el móvil la fila se desplaza en horizontal: la opción elegida siempre queda a la vista.
  useEffect(() => {
    const strip = stripRef.current;
    const chip = refs.current[index];
    if (!strip || !chip || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2 });
  }, [index]);

  const select = (next: number) => {
    const clamped = Math.max(0, Math.min(ODDS.length - 1, next));
    const odds = ODDS[clamped];
    if (odds) {
      onChange(odds);
      refs.current[clamped]?.focus();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const digit = oddsFromDigit(event.key);
    if (digit) {
      event.preventDefault();
      select(ODDS.indexOf(digit));
      return;
    }
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault();
        select(index + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault();
        select(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        select(0);
        break;
      case 'End':
        event.preventDefault();
        select(ODDS.length - 1);
        break;
      case 'Enter':
        event.preventDefault();
        onSubmit?.();
        break;
    }
  };

  return (
    <div
      ref={stripRef}
      role="radiogroup"
      aria-label={groupLabel ?? t('table.question.odds')}
      onKeyDown={onKeyDown}
      className="relative -mx-1 flex snap-x gap-1 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-9 sm:overflow-visible sm:px-0 sm:pb-0"
    >
      {ODDS.map((odds, i) => {
        const p = fateProbabilities({
          odds,
          chaosFactor,
          method: settings.fateMethod,
          chaosFlavor: settings.chaosFlavor,
          asRpgRule,
        });
        const selected = odds === value;
        const name = label('odds', odds, locale);
        const percent = t('table.question.chance', { percent: formatPercent(p.yes, locale) });
        return (
          <button
            key={odds}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${name} (${percent})`}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onChange(odds);
            }}
            className={cx(
              'flex min-w-19 shrink-0 snap-start flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-center transition-colors sm:min-w-0',
              selected
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line bg-bg text-muted hover:border-accent hover:text-ink',
            )}
          >
            <span className="font-mono text-[0.65rem] opacity-70" aria-hidden="true">
              {i + 1}
            </span>
            <span className="line-clamp-2 text-[0.7rem] leading-tight font-medium">{name}</span>
            <span className="font-mono text-xs font-semibold">{percent}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface AskInput {
  question: string;
  odds: Odds;
  asRpgRule?: boolean;
  manualRolls?: number[];
}

const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export function QuestionBar({
  chaosFactor,
  settings,
  onAsk,
  pending = false,
  inputRef,
}: {
  chaosFactor: ChaosFactor;
  settings: Pick<RuleSettings, 'fateMethod' | 'chaosFlavor'>;
  onAsk: (input: AskInput) => Promise<unknown> | undefined;
  pending?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [odds, setOdds] = useState<Odds>('fiftyFifty');
  const [asRpgRule, setAsRpgRule] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [manual, setManual] = useState('');
  const [error, setError] = useState<string | null>(null);
  const localRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? localRef;
  const questionId = useId();
  const hintId = useId();
  const oddsLabelId = useId();

  // Atajos 1–9 fuera de los campos de texto.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isEditable(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const digit = oddsFromDigit(event.key);
      if (digit) setOdds(digit);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const submit = () => {
    const text = question.trim();
    if (!text) {
      setError(t('table.question.required'));
      ref.current?.focus();
      return;
    }
    const manualRolls = manualOpen ? parseManualRolls(manual) : [];
    if (manualRolls === null) {
      setError(t('table.question.manualInvalid'));
      return;
    }
    setError(null);
    const input: AskInput = { question: text, odds };
    if (asRpgRule) input.asRpgRule = true;
    if (manualRolls.length > 0) input.manualRolls = manualRolls;
    const result = onAsk(input);
    void result?.then(
      () => {
        setQuestion('');
        setManual('');
      },
      () => undefined,
    );
  };

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    submit();
  };

  const activeOptions = (asRpgRule ? 1 : 0) + (manualOpen ? 1 : 0);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" aria-describedby={hintId}>
      <div className="flex gap-2">
        <label htmlFor={questionId} className="sr-only">
          {t('table.question.label')}
        </label>
        <span aria-hidden="true" className="self-center font-mono text-accent">
          ❯
        </span>
        <input
          ref={ref}
          id={questionId}
          value={question}
          maxLength={500}
          autoComplete="off"
          placeholder={t('table.question.placeholder')}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setQuestion(e.target.value);
          }}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2.5 text-base focus:border-accent focus:outline-none"
        />
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? t('table.question.asking') : t('table.question.ask')}
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <p id={oddsLabelId} className="text-sm font-medium">
          {t('table.question.oddsLabel')}
        </p>
        <OddsSelector
          value={odds}
          onChange={setOdds}
          chaosFactor={chaosFactor}
          settings={settings}
          asRpgRule={asRpgRule}
          onSubmit={submit}
          label={t('table.question.odds')}
        />
      </div>
      <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
        <details
          className="group min-w-0 flex-1"
          open={optionsOpen}
          onToggle={(e) => {
            setOptionsOpen(e.currentTarget.open);
          }}
        >
          <summary className="w-fit cursor-pointer list-none rounded text-sm text-muted hover:text-ink">
            <span
              aria-hidden="true"
              className="mr-1 inline-block transition-transform group-open:rotate-90"
            >
              ▸
            </span>
            {activeOptions > 0
              ? t('table.question.optionsActive', { count: activeOptions })
              : t('table.question.options')}
          </summary>
          <div className="mt-2 flex flex-col gap-3 rounded-lg border border-line px-3 py-2.5">
            <Checkbox
              label={t('table.question.rpgRule')}
              hint={t('table.question.rpgRuleHint')}
              checked={asRpgRule}
              onChange={(e) => {
                setAsRpgRule(e.target.checked);
              }}
            />
            <Checkbox
              label={t('table.question.manual')}
              hint={t('table.question.manualHint')}
              checked={manualOpen}
              onChange={(e) => {
                setManualOpen(e.target.checked);
              }}
            />
            {manualOpen ? (
              <input
                aria-label={t('table.question.manualLabel')}
                placeholder={t('table.question.manualPlaceholder')}
                value={manual}
                inputMode="numeric"
                onChange={(e) => {
                  setManual(e.target.value);
                }}
                className="ml-6 w-32 rounded-lg border border-line bg-bg px-2 py-1 font-mono text-sm focus:border-accent focus:outline-none"
              />
            ) : null}
          </div>
        </details>
        <p id={hintId} className="hidden text-xs text-muted md:block">
          {t('table.question.shortcuts')}
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
