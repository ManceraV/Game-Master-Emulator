/**
 * Cierre de escena (docs/03 §3.6): resumen, listas (lo que apareció en las tarjetas) y si el PJ
 * tuvo el control, con la vista previa del nuevo Caos. Los contadores llegan en la fase 3.
 */
import { adjustChaosFactor, type ChaosFactor } from '@gme/engine';
import { useTranslation } from 'react-i18next';
import { type SubmitEvent, useId, useMemo, useState } from 'react';
import { useLocale } from '../i18n/index.ts';
import { Button, cx, TextArea, WeightDots } from '../components/ui.tsx';
import { lines } from '../lib/format.ts';
import type {
  AdventureState,
  EndSceneBody,
  ListKind,
  ListUpdate,
  OracleEvent,
} from '../lib/types.ts';
import {
  cardTitle,
  type ElementName,
  elementIdsInEvent,
  entryCount,
  listOfElement,
  liveElements,
} from './event-helpers.ts';

export type ElementChoice = 'none' | 'important' | 'irrelevant';

export interface SceneCloseDraft {
  summary: string;
  choices: Record<string, ElementChoice>;
  newThreads: string;
  newCharacters: string;
  pcInControl: boolean | null;
}

/** Cuerpo de `endScene` a partir del borrador. */
export function buildEndSceneBody(state: AdventureState, draft: SceneCloseDraft): EndSceneBody {
  const listUpdates: ListUpdate[] = [];
  for (const [elementId, choice] of Object.entries(draft.choices)) {
    if (choice === 'none') continue;
    const list = listOfElement(state, elementId);
    if (!list) continue;
    if (choice === 'important') {
      if (entryCount(state.lists[list], elementId) < 3)
        listUpdates.push({ op: 'reinforce', list, elementId });
    } else {
      listUpdates.push({ op: 'remove', list, elementId });
    }
  }
  const create = (list: ListKind, text: string) => {
    for (const name of lines(text))
      listUpdates.push({ op: 'create', list, name: name.slice(0, 200) });
  };
  create('threads', draft.newThreads);
  create('characters', draft.newCharacters);

  const body: EndSceneBody = { summary: draft.summary.trim(), listUpdates };
  if (draft.pcInControl !== null) body.pcInControl = draft.pcInControl;
  return body;
}

/** Nuevo Caos previsto (sin tirar); `null` en modo aleatorio o sin respuesta. */
export function previewChaos(
  chaosFactor: ChaosFactor,
  mode: AdventureState['ruleSettings']['chaosAdjustment'],
  pcInControl: boolean | null,
): ChaosFactor | null {
  if (mode === 'random' || pcInControl === null) return null;
  const noDice = {
    die: (): number => {
      throw new Error('sin dados');
    },
  };
  return adjustChaosFactor(noDice, { chaosFactor, mode, pcInControl }).value.after;
}

function ChoiceGroup({
  name,
  value,
  onChange,
  maxed,
}: {
  name: string;
  value: ElementChoice;
  onChange: (choice: ElementChoice) => void;
  maxed: boolean;
}) {
  const { t } = useTranslation();
  const options: { id: ElementChoice; label: string; disabled?: boolean }[] = [
    { id: 'none', label: t('sceneClose.noChange') },
    {
      id: 'important',
      label: maxed ? t('sceneClose.maxed') : t('sceneClose.important'),
      disabled: maxed,
    },
    { id: 'irrelevant', label: t('sceneClose.irrelevant') },
  ];
  return (
    <div
      role="radiogroup"
      aria-label={t('sceneClose.choice', { name })}
      className="flex flex-wrap gap-1"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          disabled={option.disabled}
          onClick={() => {
            onChange(option.id);
          }}
          className={cx(
            'rounded-md border px-2 py-1 text-xs disabled:opacity-40',
            value === option.id
              ? 'border-accent bg-raised text-ink'
              : 'border-line text-muted hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SceneClosePanel({
  state,
  events,
  elementName,
  onSubmit,
  pending,
}: {
  state: AdventureState;
  /** Eventos de la escena abierta (para detectar elementos y prellenar el resumen). */
  events: readonly OracleEvent[];
  elementName: ElementName;
  onSubmit: (body: EndSceneBody) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const formId = useId();
  const mode = state.ruleSettings.chaosAdjustment;
  const chaos = state.adventure.chaosFactor;

  const appeared = useMemo(() => {
    const ids = new Set<string>();
    for (const event of events) for (const id of elementIdsInEvent(event)) ids.add(id);
    return [...ids].filter((id) => listOfElement(state, id) !== null);
  }, [events, state]);

  const others = useMemo(
    () =>
      [...liveElements(state.lists.threads), ...liveElements(state.lists.characters)].filter(
        (id) => !appeared.includes(id),
      ),
    [state, appeared],
  );

  const [draft, setDraft] = useState<SceneCloseDraft>(() => ({
    summary: events
      .filter((e) => e.kind !== 'sceneTest' && e.kind !== 'firstScene')
      .map((e) => cardTitle(e, t, locale, elementName))
      .join('; ')
      .slice(0, 5000),
    choices: {},
    newThreads: '',
    newCharacters: '',
    pcInControl: null,
  }));
  const [error, setError] = useState<string | null>(null);

  const setChoice = (id: string, choice: ElementChoice) => {
    setDraft((d) => ({ ...d, choices: { ...d.choices, [id]: choice } }));
  };

  const after = previewChaos(chaos, mode, draft.pcInControl);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (mode !== 'random' && draft.pcInControl === null) {
      setError(t('sceneClose.required'));
      return;
    }
    setError(null);
    onSubmit(buildEndSceneBody(state, draft));
  };

  const elementRow = (id: string) => {
    const list = listOfElement(state, id);
    const count = list ? entryCount(state.lists[list], id) : 0;
    const name = elementName(id) ?? t('table.cards.unknownElement');
    return (
      <li key={id} className="flex flex-col gap-1.5 border-b border-line py-2 last:border-b-0">
        <span className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">{name}</span>
          <WeightDots count={count} label={t('table.entries', { count })} />
        </span>
        <ChoiceGroup
          name={name}
          value={draft.choices[id] ?? 'none'}
          maxed={count >= 3}
          onChange={(choice) => {
            setChoice(id, choice);
          }}
        />
      </li>
    );
  };

  const sectionTitle = (n: number, text: string) => (
    <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
      <span className="flex size-6 items-center justify-center rounded-full bg-raised font-mono text-xs">
        {n}
      </span>
      {text}
    </h3>
  );

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        {sectionTitle(1, t('sceneClose.steps.summary'))}
        <TextArea
          label={t('sceneClose.summary')}
          hint={t('sceneClose.summaryHint')}
          value={draft.summary}
          maxLength={5000}
          onChange={(e) => {
            setDraft((d) => ({ ...d, summary: e.target.value }));
          }}
        />
      </section>

      <section className="flex flex-col gap-2">
        {sectionTitle(2, t('sceneClose.steps.lists'))}
        <p className="text-sm text-muted">{t('sceneClose.listsHint')}</p>
        <p className="text-sm font-medium">{t('sceneClose.appeared')}</p>
        {appeared.length === 0 ? (
          <p className="text-sm text-muted">{t('sceneClose.noneAppeared')}</p>
        ) : (
          <ul>{appeared.map(elementRow)}</ul>
        )}
        {others.length > 0 ? (
          <details>
            <summary className="cursor-pointer text-sm text-muted">
              {t('sceneClose.others')}
            </summary>
            <ul>{others.map(elementRow)}</ul>
          </details>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <TextArea
            label={t('sceneClose.newThread')}
            placeholder={t('sceneClose.newPlaceholder')}
            value={draft.newThreads}
            onChange={(e) => {
              setDraft((d) => ({ ...d, newThreads: e.target.value }));
            }}
          />
          <TextArea
            label={t('sceneClose.newCharacter')}
            placeholder={t('sceneClose.newPlaceholder')}
            value={draft.newCharacters}
            onChange={(e) => {
              setDraft((d) => ({ ...d, newCharacters: e.target.value }));
            }}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        {sectionTitle(3, t('sceneClose.steps.control'))}
        <fieldset>
          <legend className="mb-1 text-sm font-medium">{t('sceneClose.control')}</legend>
          <p className="mb-2 text-sm text-muted">{t('sceneClose.controlHint')}</p>
          <div role="radiogroup" className="flex flex-col gap-2 sm:flex-row">
            {([true, false] as const).map((value) => (
              <button
                key={String(value)}
                type="button"
                role="radio"
                aria-checked={draft.pcInControl === value}
                onClick={() => {
                  setDraft((d) => ({ ...d, pcInControl: value }));
                }}
                className={cx(
                  'flex-1 rounded-lg border px-3 py-2 text-sm',
                  draft.pcInControl === value
                    ? 'border-accent bg-raised'
                    : 'border-line hover:border-accent',
                )}
              >
                {value ? t('sceneClose.controlYes') : t('sceneClose.controlNo')}
              </button>
            ))}
          </div>
        </fieldset>
        <div aria-live="polite" className="text-sm">
          {mode === 'random' ? <p>{t('sceneClose.randomMode')}</p> : null}
          {after !== null && after !== chaos ? (
            <p>
              <strong>{t('sceneClose.preview', { before: chaos, after })}</strong>{' '}
              <span className="text-muted">
                {after > chaos ? t('sceneClose.explainUp') : t('sceneClose.explainDown')}
              </span>
            </p>
          ) : null}
          {after !== null && after === chaos ? (
            <p>{t('sceneClose.previewSame', { value: chaos })}</p>
          ) : null}
        </div>
      </section>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {t('sceneClose.submit')}
      </Button>
    </form>
  );
}
