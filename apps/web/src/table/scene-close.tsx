/**
 * Cierre de escena (docs/03 §3.6): resumen, listas (lo que apareció en las tarjetas), el progreso
 * de los marcadores, los contadores de las escenas programadas y si el PJ tuvo el control, con la
 * vista previa del nuevo Caos.
 */
import {
  addProgress,
  adjustChaosFactor,
  type ChaosFactor,
  PHASE_SIZE,
  type ProgressTrack,
} from '@gme/engine';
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
import { diceText } from './keyed-panel.tsx';
import { kindsWithSeveral, listTitle } from './list-sets.ts';
import { protectedThreads } from './tracks-panel.tsx';

export type ElementChoice = 'none' | 'important' | 'irrelevant';

/** Progreso de un marcador ganado en la escena: avances de 2 puntos y si hubo Punto crítico. */
export interface TrackDraft {
  progress: number;
  flashpoint: boolean;
}

export interface SceneCloseDraft {
  summary: string;
  choices: Record<string, ElementChoice>;
  newThreads: string;
  newCharacters: string;
  /** Solo en aventuras preparadas. */
  newFeatures?: string;
  pcInControl: boolean | null;
  tracks?: Record<string, TrackDraft>;
  /** Cambio del contador de cada escena programada (+1 si su condición pasó en la escena). */
  keyed?: Record<string, number>;
}

const MAX_ADVANCES = 3;
const MAX_KEYED_DELTA = 5;

type KeyedSceneT = AdventureState['keyedScenes'][number];

/** Escenas programadas que el cierre comprueba: armadas y con contador o tirada. */
export const checkableKeyed = (state: AdventureState): KeyedSceneT[] =>
  state.keyedScenes.filter(
    (k) => k.status === 'armed' && (k.counter !== null || k.diceCheck !== null),
  );

/** Contador tras el cierre (con el +1 de las que cuentan cada escena) y si ya llega. */
export function previewKeyed(scene: KeyedSceneT, delta: number) {
  if (!scene.counter) return null;
  const after = Math.max(0, scene.counter.value + delta + (scene.everyScene ? 1 : 0));
  return {
    before: scene.counter.value,
    after,
    threshold: scene.counter.threshold,
    reached: after >= scene.counter.threshold,
  };
}

/** Cambios de un marcador en el orden en que se anotan: el Punto crítico marca antes su fase. */
export function trackChanges(trackId: string, draft: TrackDraft) {
  return [
    ...(draft.flashpoint ? [{ trackId, kind: 'flashpoint' as const, points: 2 }] : []),
    ...Array.from({ length: draft.progress }, () => ({
      trackId,
      kind: 'progress' as const,
      points: 2,
    })),
  ];
}

/**
 * Lo que dejaría el cierre en un marcador: puntos y lo que provoca en la escena siguiente. `changes`
 * son los cambios que caben: los que siguen al final del marcador no cuentan.
 */
export function previewTrack(track: AdventureState['tracks'][number], draft: TrackDraft) {
  let current: ProgressTrack = track;
  let flashpoints = 0;
  let concluded = false;
  const changes: ReturnType<typeof trackChanges> = [];
  for (const change of trackChanges(track.id, draft)) {
    if (current.status === 'concluded') break;
    changes.push(change);
    const update = addProgress(current, change).value;
    current = update.track;
    flashpoints += update.triggeredFlashpointPhases.length;
    concluded ||= update.concluded;
  }
  return { points: current.points, flashpoints, concluded, changes };
}

/** Lo que no cuenta la historia: el comienzo de la escena y cómo se organiza la mesa. */
const NOT_IN_SUMMARY: ReadonlySet<OracleEvent['kind']> = new Set([
  'sceneTest',
  'firstScene',
  'listSet',
  'playSession',
  'backtrack',
  'gmCorrection',
]);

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
  create('features', draft.newFeatures ?? '');

  const trackProgress = Object.entries(draft.tracks ?? {}).flatMap(([trackId, change]) => {
    const track = state.tracks.find((tr) => tr.id === trackId);
    return track ? previewTrack(track, change).changes : [];
  });

  const keyedCounters = Object.entries(draft.keyed ?? {})
    .filter(
      ([keyedId, delta]) =>
        delta !== 0 &&
        state.keyedScenes.some(
          (k) => k.id === keyedId && k.status === 'armed' && k.counter !== null,
        ),
    )
    .map(([keyedId, delta]) => ({ keyedId, delta }));

  const body: EndSceneBody = { summary: draft.summary.trim(), listUpdates };
  if (trackProgress.length > 0) body.trackProgress = trackProgress;
  if (keyedCounters.length > 0) body.keyedCounters = keyedCounters;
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
  guarded,
}: {
  name: string;
  value: ElementChoice;
  onChange: (choice: ElementChoice) => void;
  maxed: boolean;
  /** Hilo con marcador abierto: no se tacha antes de su Conclusión. */
  guarded: boolean;
}) {
  const { t } = useTranslation();
  const options: { id: ElementChoice; label: string; disabled?: boolean }[] = [
    { id: 'none', label: t('sceneClose.noChange') },
    {
      id: 'important',
      label: maxed ? t('sceneClose.maxed') : t('sceneClose.important'),
      disabled: maxed,
    },
    {
      id: 'irrelevant',
      label: guarded ? t('sceneClose.guarded') : t('sceneClose.irrelevant'),
      disabled: guarded,
    },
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

  const prepared = state.ruleSettings.preparedAdventure.enabled;
  const others = useMemo(
    () =>
      [
        ...liveElements(state.lists.threads),
        ...liveElements(state.lists.characters),
        ...liveElements(state.lists.features),
      ].filter((id) => !appeared.includes(id)),
    [state, appeared],
  );

  const [draft, setDraft] = useState<SceneCloseDraft>(() => ({
    summary: events
      .filter((e) => !NOT_IN_SUMMARY.has(e.kind))
      .map((e) => cardTitle(e, t, locale, elementName))
      .join('; ')
      .slice(0, 5000),
    choices: {},
    newThreads: '',
    newCharacters: '',
    pcInControl: null,
    tracks: {},
    keyed: {},
  }));
  const [error, setError] = useState<string | null>(null);
  const guarded = useMemo(() => protectedThreads(state), [state]);
  const several = kindsWithSeveral(state);
  const activeTracks = state.tracks.filter((tr) => tr.status === 'active');
  const trackDraft = (id: string): TrackDraft =>
    draft.tracks?.[id] ?? { progress: 0, flashpoint: false };
  const setTrack = (id: string, change: Partial<TrackDraft>) => {
    setDraft((d) => ({
      ...d,
      tracks: { ...d.tracks, [id]: { ...trackDraft(id), ...change } },
    }));
  };

  const keyedScenes = checkableKeyed(state);
  const keyedDelta = (id: string) => draft.keyed?.[id] ?? 0;
  const setKeyed = (id: string, delta: number) => {
    setDraft((d) => ({ ...d, keyed: { ...d.keyed, [id]: delta } }));
  };
  const keyedStep = 3 + (activeTracks.length > 0 ? 1 : 0);
  const controlStep = keyedStep + (keyedScenes.length > 0 ? 1 : 0);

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
          guarded={list === 'threads' && guarded.has(id)}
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
        {several.length > 0 ? (
          <p className="text-sm">
            {t('listSets.closing', {
              lists: several
                .map((kind) => {
                  const list = state.allLists.find((l) => l.kind === kind && l.inUse);
                  return `${t(`table.lists.${kind}`)} «${list ? listTitle(list, t) : ''}»`;
                })
                .join(', '),
            })}
          </p>
        ) : null}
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
          {prepared ? (
            <TextArea
              className="sm:col-span-2"
              label={t('sceneClose.newFeature')}
              placeholder={t('sceneClose.newPlaceholder')}
              value={draft.newFeatures ?? ''}
              onChange={(e) => {
                setDraft((d) => ({ ...d, newFeatures: e.target.value }));
              }}
            />
          ) : null}
        </div>
      </section>

      {activeTracks.length > 0 ? (
        <section className="flex flex-col gap-2">
          {sectionTitle(3, t('sceneClose.steps.tracks'))}
          <p className="text-sm text-muted">{t('sceneClose.tracksHint')}</p>
          <ul>
            {activeTracks.map((track) => {
              const name = elementName(track.threadId) ?? t('table.cards.unknownElement');
              const change = trackDraft(track.id);
              const preview = previewTrack(track, change);
              const changed = change.progress > 0 || change.flashpoint;
              const phase = Math.min(
                Math.floor(track.points / PHASE_SIZE) + 1,
                track.length / PHASE_SIZE,
              );
              return (
                <li
                  key={track.id}
                  className="flex flex-col gap-1.5 border-b border-line py-2 last:border-b-0"
                >
                  <span className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium">{name}</span>
                    <span className="font-mono text-xs text-muted">
                      {t('tracks.points', { points: track.points, length: track.length })}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1 text-sm">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t('sceneClose.trackLess', { name })}
                        disabled={change.progress === 0}
                        onClick={() => {
                          setTrack(track.id, { progress: change.progress - 1 });
                        }}
                      >
                        −
                      </Button>
                      <span aria-live="polite" className="min-w-24 text-center">
                        {t('sceneClose.trackAdvances', {
                          count: change.progress,
                          points: change.progress * 2,
                        })}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t('sceneClose.trackMore', { name })}
                        disabled={change.progress >= MAX_ADVANCES}
                        onClick={() => {
                          setTrack(track.id, { progress: change.progress + 1 });
                        }}
                      >
                        +
                      </Button>
                    </span>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={change.flashpoint}
                      onClick={() => {
                        setTrack(track.id, { flashpoint: !change.flashpoint });
                      }}
                      className={cx(
                        'rounded-md border px-2 py-1 text-xs',
                        change.flashpoint
                          ? 'border-accent bg-raised text-ink'
                          : 'border-line text-muted hover:text-ink',
                      )}
                    >
                      <span aria-hidden="true">◆ </span>
                      {t('sceneClose.trackFlashpoint', { phase })}
                    </button>
                  </div>
                  {changed ? (
                    <p className="text-xs text-muted" aria-live="polite">
                      {t('sceneClose.trackPreview', {
                        points: preview.points,
                        length: track.length,
                      })}
                      {preview.flashpoints > 0
                        ? ` ${t('sceneClose.trackPreviewFlashpoint', { count: preview.flashpoints })}`
                        : ''}
                      {preview.concluded ? ` ${t('sceneClose.trackPreviewConclusion')}` : ''}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {keyedScenes.length > 0 ? (
        <section className="flex flex-col gap-2">
          {sectionTitle(keyedStep, t('sceneClose.steps.keyed'))}
          <p className="text-sm text-muted">{t('sceneClose.keyedHint')}</p>
          <ul>
            {keyedScenes.map((scene) => {
              const delta = keyedDelta(scene.id);
              const preview = previewKeyed(scene, delta);
              const dice = scene.diceCheck ? diceText(t, scene.diceCheck) : null;
              return (
                <li
                  key={scene.id}
                  className="flex flex-col gap-1.5 border-b border-line py-2 last:border-b-0"
                >
                  <span className="text-sm font-medium">{scene.event}</span>
                  <span className="text-xs text-muted">{scene.trigger}</span>
                  {scene.counter ? (
                    <span className="flex items-center gap-1 text-sm">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t('sceneClose.keyedLess', { name: scene.event })}
                        disabled={delta <= -MAX_KEYED_DELTA}
                        onClick={() => {
                          setKeyed(scene.id, delta - 1);
                        }}
                      >
                        −
                      </Button>
                      <span aria-live="polite" className="min-w-24 text-center">
                        {delta === 0
                          ? t('sceneClose.keyedNoChange')
                          : t('sceneClose.keyedDelta', {
                              delta: delta > 0 ? `+${String(delta)}` : `−${String(-delta)}`,
                            })}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t('sceneClose.keyedMore', { name: scene.event })}
                        disabled={delta >= MAX_KEYED_DELTA}
                        onClick={() => {
                          setKeyed(scene.id, delta + 1);
                        }}
                      >
                        +
                      </Button>
                    </span>
                  ) : null}
                  <p className="text-xs text-muted" aria-live="polite">
                    {preview
                      ? t('sceneClose.keyedPreview', {
                          before: preview.before,
                          after: preview.after,
                          threshold: preview.threshold,
                        })
                      : null}
                    {preview && scene.everyScene ? ` ${t('sceneClose.keyedEveryScene')}` : ''}
                    {preview?.reached
                      ? ` ${dice ? t('sceneClose.keyedReachedDice', { dice }) : t('sceneClose.keyedReached')}`
                      : ''}
                    {!preview && dice ? t('sceneClose.keyedDiceOnly', { dice }) : ''}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        {sectionTitle(controlStep, t('sceneClose.steps.control'))}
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
