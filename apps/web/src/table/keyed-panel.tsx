/**
 * Escenas programadas (docs/02 §2.10): reglas «si pasa X, ocurre Y» de la aventura. Se preparan
 * aquí; sus contadores se suben al cerrar escena y lo disparado ocurre al empezar la siguiente.
 */
import type { TFunction } from 'i18next';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Checkbox, Dialog, SelectField, TextField } from '../components/ui.tsx';
import type { AdventureState, KeyedScene } from '../lib/types.ts';

export interface KeyedDraft {
  event: string;
  trigger: string;
  threshold?: number;
  everyScene: boolean;
  diceCheck?: { sides: number; atMost: number };
  repeatable: boolean;
  randomEvent: boolean;
}

export interface KeyedActions {
  onCreate: (draft: KeyedDraft) => Promise<unknown>;
  onTrigger: (keyedId: string) => void;
  onDone: (keyedId: string) => void;
  onRemove: (keyedId: string) => void;
}

const MAX_KEYED_SCENES = 20;
const DIE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;

const CHIP =
  'rounded-md border border-line px-1.5 py-0.5 text-xs text-muted hover:border-accent hover:text-ink disabled:opacity-40';

/** «1–3 en 1d10», o «1 en 1d6» si solo sirve el 1. */
export function diceText(t: TFunction, dice: { sides: number; atMost: number }): string {
  return dice.atMost === 1
    ? t('keyed.diceOne', { sides: dice.sides })
    : t('keyed.dice', { atMost: dice.atMost, sides: dice.sides });
}

function KeyedRow({
  scene,
  readOnly,
  pending,
  actions,
}: {
  scene: KeyedScene;
  readOnly: boolean;
  pending: boolean;
  actions: KeyedActions;
}) {
  const { t } = useTranslation();
  const armed = scene.status === 'armed';
  const manual = scene.counter === null && scene.diceCheck === null;
  const remove = readOnly ? null : (
    <button
      type="button"
      className="ml-auto rounded px-1 text-xs text-muted hover:text-no"
      aria-label={`${t('keyed.remove')}: ${scene.event}`}
      title={t('keyed.remove')}
      onClick={() => {
        if (window.confirm(t('keyed.removeConfirm', { name: scene.event })))
          actions.onRemove(scene.id);
      }}
    >
      ✕
    </button>
  );
  return (
    <li className="flex flex-col gap-1.5 rounded-lg border border-line px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 flex-1 text-sm font-medium">{scene.event}</span>
        {scene.counter && scene.status !== 'spent' ? (
          <span
            className="font-mono text-xs text-muted"
            title={t('keyed.counterLabel', {
              name: scene.event,
              value: scene.counter.value,
              threshold: scene.counter.threshold,
            })}
          >
            {t('keyed.counter', {
              value: scene.counter.value,
              threshold: scene.counter.threshold,
            })}
          </span>
        ) : null}
      </div>
      <p className="text-xs leading-snug text-muted">{scene.trigger}</p>
      <div className="flex flex-wrap items-center gap-1">
        {scene.status === 'triggered' ? <Badge>{t('keyed.status.triggered')}</Badge> : null}
        {scene.status === 'spent' ? <Badge>{t('keyed.status.spent')}</Badge> : null}
        {armed && scene.everyScene ? <Badge>{t('keyed.everySceneBadge')}</Badge> : null}
        {armed && scene.diceCheck ? <Badge>{diceText(t, scene.diceCheck)}</Badge> : null}
        {armed && manual ? <Badge>{t('keyed.manual')}</Badge> : null}
        {scene.repeatable ? <Badge>{t('keyed.repeats')}</Badge> : null}
        {armed ? null : remove}
      </div>
      {!readOnly && armed ? (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            className={CHIP}
            disabled={pending}
            aria-label={`${t('keyed.trigger')}: ${scene.event}`}
            title={t('keyed.triggerHint')}
            onClick={() => {
              actions.onTrigger(scene.id);
            }}
          >
            <span aria-hidden="true">⚡ </span>
            {t('keyed.trigger')}
          </button>
          <button
            type="button"
            className={CHIP}
            disabled={pending}
            aria-label={`${t('keyed.done')}: ${scene.event}`}
            title={t('keyed.doneHint')}
            onClick={() => {
              actions.onDone(scene.id);
            }}
          >
            {t('keyed.done')}
          </button>
          {remove}
        </div>
      ) : null}
    </li>
  );
}

interface Form {
  event: string;
  trigger: string;
  useCounter: boolean;
  threshold: string;
  everyScene: boolean;
  useDice: boolean;
  atMost: string;
  sides: number;
  repeatable: boolean;
  randomEvent: boolean;
}

const EMPTY_FORM: Form = {
  event: '',
  trigger: '',
  useCounter: false,
  threshold: '3',
  everyScene: false,
  useDice: false,
  atMost: '3',
  sides: 10,
  repeatable: false,
  randomEvent: true,
};

export function KeyedPanel({
  state,
  actions,
  pending = false,
}: {
  state: AdventureState;
  actions: KeyedActions;
  pending?: boolean;
}) {
  const { t } = useTranslation();
  const readOnly = state.phase === 'completed';
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  if (state.keyedScenes.length === 0 && readOnly) return null;

  const set = (change: Partial<Form>) => {
    setForm((f) => ({ ...f, ...change }));
  };
  const threshold = Number(form.threshold);
  const atMost = Number(form.atMost);
  const thresholdOk = Number.isInteger(threshold) && threshold >= 1 && threshold <= 99;
  const diceOk = Number.isInteger(atMost) && atMost >= 1 && atMost < form.sides;

  const create = (event: SubmitEvent) => {
    event.preventDefault();
    if (form.useCounter && !thresholdOk) {
      setError(t('keyed.thresholdInvalid'));
      return;
    }
    if (form.useDice && !diceOk) {
      setError(t('keyed.diceInvalid'));
      return;
    }
    setError(null);
    const draft: KeyedDraft = {
      event: form.event.trim(),
      trigger: form.trigger.trim(),
      everyScene: form.useCounter && form.everyScene,
      repeatable: form.repeatable,
      randomEvent: form.randomEvent,
      ...(form.useCounter && { threshold }),
      ...(form.useDice && { diceCheck: { sides: form.sides, atMost } }),
    };
    void actions.onCreate(draft).then(
      () => {
        setCreating(false);
        setForm(EMPTY_FORM);
      },
      () => undefined,
    );
  };

  return (
    <section aria-labelledby="keyed-title" className="flex flex-col gap-2">
      <h2 id="keyed-title" className="text-xs font-semibold tracking-wide text-muted uppercase">
        {t('keyed.title')}
      </h2>
      {state.keyedScenes.length === 0 ? (
        <p className="text-sm leading-snug text-muted">{t('keyed.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.keyedScenes.map((scene) => (
            <KeyedRow
              key={scene.id}
              scene={scene}
              readOnly={readOnly}
              pending={pending}
              actions={actions}
            />
          ))}
        </ul>
      )}
      {!readOnly && state.keyedScenes.length < MAX_KEYED_SCENES ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => {
            setError(null);
            setCreating(true);
          }}
        >
          + {t('keyed.add')}
        </Button>
      ) : null}

      <Dialog
        open={creating}
        onClose={() => {
          setCreating(false);
        }}
        title={t('keyed.createTitle')}
      >
        <form onSubmit={create} className="flex flex-col gap-4">
          <p className="text-sm text-muted">{t('keyed.createHint')}</p>
          <TextField
            label={t('keyed.event')}
            placeholder={t('keyed.eventPlaceholder')}
            value={form.event}
            maxLength={300}
            required
            onChange={(e) => {
              set({ event: e.target.value });
            }}
          />
          <TextField
            label={t('keyed.triggerField')}
            placeholder={t('keyed.triggerPlaceholder')}
            value={form.trigger}
            maxLength={300}
            required
            onChange={(e) => {
              set({ trigger: e.target.value });
            }}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-medium">{t('keyed.check')}</legend>
            <Checkbox
              label={t('keyed.useCounter')}
              hint={t('keyed.useCounterHint')}
              checked={form.useCounter}
              onChange={(e) => {
                set({ useCounter: e.target.checked });
              }}
            />
            {form.useCounter ? (
              <div className="ml-6 flex flex-col gap-2">
                <TextField
                  label={t('keyed.threshold')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  value={form.threshold}
                  className="max-w-40"
                  onChange={(e) => {
                    set({ threshold: e.target.value });
                  }}
                />
                <Checkbox
                  label={t('keyed.everyScene')}
                  hint={t('keyed.everySceneHint')}
                  checked={form.everyScene}
                  onChange={(e) => {
                    set({ everyScene: e.target.checked });
                  }}
                />
              </div>
            ) : null}
            <Checkbox
              label={t('keyed.useDice')}
              hint={t('keyed.useDiceHint')}
              checked={form.useDice}
              onChange={(e) => {
                set({ useDice: e.target.checked });
              }}
            />
            {form.useDice ? (
              <div className="ml-6 flex flex-wrap gap-3">
                <TextField
                  label={t('keyed.atMost')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  value={form.atMost}
                  className="max-w-32"
                  onChange={(e) => {
                    set({ atMost: e.target.value });
                  }}
                />
                <SelectField
                  label={t('keyed.sides')}
                  value={String(form.sides)}
                  className="max-w-32"
                  onChange={(e) => {
                    set({ sides: Number(e.target.value) });
                  }}
                >
                  {DIE_SIDES.map((sides) => (
                    <option key={sides} value={sides}>
                      {`1d${String(sides)}`}
                    </option>
                  ))}
                </SelectField>
              </div>
            ) : null}
            {!form.useCounter && !form.useDice ? (
              <p className="text-xs text-muted">{t('keyed.manualOnly')}</p>
            ) : null}
          </fieldset>
          <Checkbox
            label={t('keyed.repeatable')}
            hint={t('keyed.repeatableHint')}
            checked={form.repeatable}
            onChange={(e) => {
              set({ repeatable: e.target.checked });
            }}
          />
          <Checkbox
            label={t('keyed.randomEvent')}
            hint={t('keyed.randomEventHint')}
            checked={form.randomEvent}
            onChange={(e) => {
              set({ randomEvent: e.target.checked });
            }}
          />
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" className="self-end" disabled={pending}>
            {t('keyed.create')}
          </Button>
        </form>
      </Dialog>
    </section>
  );
}
