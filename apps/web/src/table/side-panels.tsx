import { CHAOS_MAX } from '@gme/engine';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cx, Dialog, SelectField, TextField, WeightDots } from '../components/ui.tsx';
import type { AdventureState, ListKind } from '../lib/types.ts';
import { type ElementName, entryCount, liveElements } from './event-helpers.ts';
import { type KeyedActions, KeyedPanel } from './keyed-panel.tsx';
import { isOnOtherLists, kindsWithSeveral } from './list-sets.ts';
import { ListPicker } from './list-sets-ui.tsx';
import { type PerilActions, PerilPanel } from './peril-panel.tsx';
import { PreparedPanel } from './prepared-panel.tsx';
import { protectedThreads, type TrackActions, TracksPanel } from './tracks-panel.tsx';

const CHAOS_COLORS = [
  'bg-chaos-1',
  'bg-chaos-2',
  'bg-chaos-3',
  'bg-chaos-4',
  'bg-chaos-5',
  'bg-chaos-6',
  'bg-chaos-7',
  'bg-chaos-8',
  'bg-chaos-9',
] as const;

/** Medidor del Factor de Caos 1–9 con degradado frío → cálido. */
export function ChaosMeter({
  value,
  onOverride,
}: {
  value: number;
  onOverride?: (chaosFactor: number, reason: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState(value);
  const [reason, setReason] = useState('');

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!onOverride || !reason.trim()) return;
    void onOverride(next, reason.trim()).then(
      () => {
        setOpen(false);
        setReason('');
      },
      () => undefined,
    );
  };

  return (
    <section aria-labelledby="chaos-title" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2 id="chaos-title" className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t('table.chaosFactor')}
        </h2>
        <span className="font-display text-3xl font-semibold" aria-hidden="true">
          {value}
        </span>
      </div>
      <div
        role="meter"
        aria-valuemin={1}
        aria-valuemax={CHAOS_MAX}
        aria-valuenow={value}
        aria-label={t('table.chaosValue', { value })}
        className="flex gap-1"
      >
        {CHAOS_COLORS.map((color, i) => (
          <span
            key={color}
            className={cx('h-3 flex-1 rounded-sm', i < value ? color : 'bg-raised')}
          />
        ))}
      </div>
      <p className="text-xs leading-snug text-muted">{t('table.chaosHint')}</p>
      {onOverride ? (
        <button
          type="button"
          className="self-start text-xs text-muted underline decoration-dotted hover:text-ink"
          onClick={() => {
            setNext(value);
            setOpen(true);
          }}
        >
          {t('table.chaosOverride.open')}
        </button>
      ) : null}
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={t('table.chaosOverride.title')}
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <SelectField
            label={t('table.chaosOverride.value')}
            value={next}
            onChange={(e) => {
              setNext(Number(e.target.value));
            }}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('table.chaosOverride.reason')}
            placeholder={t('table.chaosOverride.reasonPlaceholder')}
            value={reason}
            maxLength={300}
            required
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
          <Button type="submit" variant="primary" className="self-end" disabled={!reason.trim()}>
            {t('table.chaosOverride.submit')}
          </Button>
        </form>
      </Dialog>
    </section>
  );
}

export interface ListActions {
  onAdd: (list: ListKind) => void;
  onReinforce: (list: ListKind, elementId: string) => void;
  /** `everywhere`: de todas las listas de su tipo, no solo de la que está en uso (p. 169). */
  onRemove: (list: ListKind, elementId: string, everywhere?: boolean) => void;
  onRoll: (list: ListKind) => void;
  /** Listas múltiples: poner otras en uso y gestionarlas. */
  onUseLists?: (listIds: string[]) => void;
  onManageLists?: () => void;
}

/** El retrato de un personaje de la lista, delante de su nombre (D29). */
type PortraitOf = (elementId: string, name: string) => ReactNode;

export function ListPanel({
  kind,
  state,
  elementName,
  actions,
  portraitOf,
  readOnly,
}: {
  kind: ListKind;
  state: AdventureState;
  elementName: ElementName;
  actions: ListActions;
  portraitOf?: PortraitOf | undefined;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const list = state.lists[kind];
  const ids = liveElements(list);
  const guarded = kind === 'threads' ? protectedThreads(state) : new Set<string>();
  const listName = t(`table.lists.${kind}`);
  const headingId = `list-${kind}`;
  /** Elemento que está en varias listas: antes de quitarlo se pregunta de cuáles. */
  const [removing, setRemoving] = useState<string | null>(null);
  const remove = (everywhere: boolean) => {
    if (removing === null) return;
    if (everywhere) actions.onRemove(kind, removing, true);
    else actions.onRemove(kind, removing);
    setRemoving(null);
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-xs font-semibold tracking-wide text-muted uppercase">
          {listName}
        </h2>
        {!readOnly && ids.length > 0 ? (
          <button
            type="button"
            className="text-xs text-accent hover:underline"
            aria-label={`${t('table.rollList')}: ${listName}`}
            onClick={() => {
              actions.onRoll(kind);
            }}
          >
            <span aria-hidden="true">🎲 </span>
            {t('table.rollList')}
          </button>
        ) : null}
      </div>
      {actions.onUseLists ? (
        <ListPicker state={state} kind={kind} onUse={actions.onUseLists} disabled={readOnly} />
      ) : null}
      {ids.length === 0 ? (
        <p className="text-sm leading-snug text-muted">{t(`table.listEmptyHint.${kind}`)}</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {ids.map((id) => {
            const count = entryCount(list, id);
            const name = elementName(id) ?? t('table.cards.unknownElement');
            return (
              <li
                key={id}
                className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-raised"
              >
                {portraitOf?.(id, name)}
                <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                <WeightDots count={count} label={t('table.entries', { count })} />
                {!readOnly ? (
                  <span className="flex gap-0.5 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
                    <button
                      type="button"
                      disabled={count >= 3}
                      className="rounded px-1 text-xs text-muted hover:text-ink disabled:opacity-30"
                      aria-label={`${t('table.reinforce')}: ${name}`}
                      title={t('table.reinforce')}
                      onClick={() => {
                        actions.onReinforce(kind, id);
                      }}
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      disabled={guarded.has(id)}
                      className="rounded px-1 text-xs text-muted hover:text-no disabled:opacity-30"
                      aria-label={`${t('table.removeFromList')}: ${name}`}
                      title={guarded.has(id) ? t('tracks.protected') : t('table.removeFromList')}
                      onClick={() => {
                        if (isOnOtherLists(state, kind, id)) setRemoving(id);
                        else actions.onRemove(kind, id);
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {!readOnly ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => {
            actions.onAdd(kind);
          }}
        >
          + {t('table.addElement', { list: listName })}
        </Button>
      ) : null}
      <Dialog
        open={removing !== null}
        onClose={() => {
          setRemoving(null);
        }}
        title={t('listSets.removeElementTitle', {
          name: (removing && elementName(removing)) ?? t('table.cards.unknownElement'),
        })}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">{t('listSets.removeElementText')}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              onClick={() => {
                remove(false);
              }}
            >
              {t('listSets.removeHere')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                remove(true);
              }}
            >
              {t('listSets.removeEverywhere')}
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}

/** Columna izquierda de la Mesa (o su hoja inferior en móvil). */
export function StatePanel({
  state,
  elementName,
  actions,
  portraitOf,
  trackActions,
  keyedActions,
  perilActions,
  onEditPrepared,
  pending = false,
  onOverrideChaos,
}: {
  state: AdventureState;
  elementName: ElementName;
  actions: ListActions;
  portraitOf?: PortraitOf;
  /** Marcadores de progreso (reglas avanzadas de Mythic). */
  trackActions?: TrackActions;
  /** Escenas programadas (reglas avanzadas de Mythic). */
  keyedActions?: KeyedActions;
  /** Puntos de Peligro y sesión de juego (si están activados en los ajustes). */
  perilActions?: PerilActions;
  /** Ajustar las reglas de aventura preparada de esta aventura. */
  onEditPrepared?: () => void;
  pending?: boolean;
  onOverrideChaos: (chaosFactor: number, reason: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const readOnly = state.phase === 'completed';
  const showFeatures =
    state.ruleSettings.preparedAdventure.enabled || liveElements(state.lists.features).length > 0;
  return (
    <div className="flex flex-col gap-6">
      <ChaosMeter
        value={state.adventure.chaosFactor}
        {...(readOnly ? {} : { onOverride: onOverrideChaos })}
      />
      <PreparedPanel
        state={state}
        {...(readOnly || !onEditPrepared ? {} : { onEdit: onEditPrepared })}
      />
      {perilActions ? <PerilPanel state={state} actions={perilActions} pending={pending} /> : null}
      <ListPanel
        kind="threads"
        state={state}
        elementName={elementName}
        actions={actions}
        readOnly={readOnly}
      />
      {trackActions ? (
        <TracksPanel
          state={state}
          elementName={elementName}
          actions={trackActions}
          pending={pending}
        />
      ) : null}
      <ListPanel
        kind="characters"
        state={state}
        elementName={elementName}
        actions={actions}
        portraitOf={portraitOf}
        readOnly={readOnly}
      />
      {showFeatures ? (
        <ListPanel
          kind="features"
          state={state}
          elementName={elementName}
          actions={actions}
          readOnly={readOnly}
        />
      ) : null}
      {!readOnly && actions.onManageLists ? (
        <button
          type="button"
          className="-mt-3 self-start text-xs text-muted underline decoration-dotted hover:text-ink"
          onClick={actions.onManageLists}
        >
          {kindsWithSeveral(state).length > 0 ? t('listSets.manage') : t('listSets.open')}
        </button>
      ) : null}
      {keyedActions ? <KeyedPanel state={state} actions={keyedActions} pending={pending} /> : null}
    </div>
  );
}
