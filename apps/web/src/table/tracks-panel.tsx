/**
 * Marcadores de progreso (docs/02 §2.9): llevan un hilo importante hasta su desenlace. Barra por
 * fases de 5 puntos con su Punto crítico, avances a mano y la prueba de descubrimiento.
 */
import { label } from '@gme/content';
import { fateProbabilities, ODDS, type Odds, PHASE_SIZE } from '@gme/engine';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, cx, Dialog, SelectField } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { formatPercent } from '../lib/format.ts';
import type { AdventureState, Track } from '../lib/types.ts';
import { type ElementName, liveElements } from './event-helpers.ts';
import { listsOfKind } from './list-sets.ts';

export type TrackLength = 10 | 15 | 20;
export const TRACK_LENGTHS: readonly TrackLength[] = [10, 15, 20];
const LENGTH_HINTS = {
  10: 'tracks.lengths.10',
  15: 'tracks.lengths.15',
  20: 'tracks.lengths.20',
} as const;
/** Probabilidades válidas para descubrir: nunca menos de 50/50 (p. 136). */
export const DISCOVERY_ODDS: readonly Odds[] = ODDS.slice(ODDS.indexOf('fiftyFifty'));

export interface TrackActions {
  onCreate: (threadId: string, length: TrackLength) => Promise<unknown>;
  onProgress: (trackId: string, kind: 'progress' | 'flashpoint') => void;
  onDiscover: (trackId: string, odds: Odds) => Promise<unknown>;
  onRemove: (trackId: string) => void;
}

const CHIP =
  'rounded-md border border-line px-1.5 py-0.5 text-xs text-muted hover:border-accent hover:text-ink disabled:opacity-40';

/** Hilos que un marcador protege: no se tachan antes de su Conclusión. */
export const protectedThreads = (state: AdventureState): ReadonlySet<string> =>
  new Set(
    state.tracks
      .filter((tr) => tr.status === 'active' || tr.pendingConclusion)
      .map((tr) => tr.threadId),
  );

/** Barra del marcador: una casilla por punto, separadas por fases, con su Punto crítico. */
function TrackBar({ track, name }: { track: Track; name: string }) {
  const { t } = useTranslation();
  const phases = track.length / PHASE_SIZE;
  return (
    <div className="flex flex-col gap-1">
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={track.length}
        aria-valuenow={track.points}
        aria-label={t('tracks.meter', { name, points: track.points, length: track.length })}
        className="flex gap-1.5"
      >
        {Array.from({ length: phases }, (_, phase) => (
          <span key={phase} className="flex flex-1 gap-px">
            {Array.from({ length: PHASE_SIZE }, (_, i) => {
              const point = phase * PHASE_SIZE + i;
              return (
                <span
                  key={i}
                  className={cx(
                    'h-2.5 flex-1 first:rounded-l-sm last:rounded-r-sm',
                    point < track.points ? 'bg-accent' : 'bg-raised',
                  )}
                />
              );
            })}
          </span>
        ))}
      </div>
      <ul className="flex gap-1.5 text-[0.65rem] text-muted">
        {Array.from({ length: phases }, (_, phase) => {
          const last = phase === phases - 1;
          const happened = track.flashpointInPhase[phase] === true;
          const text = last
            ? t('tracks.conclusionPhase')
            : happened
              ? t('tracks.phaseDone', { phase: phase + 1 })
              : t('tracks.phasePending', { phase: phase + 1 });
          return (
            <li key={phase} className="flex flex-1 justify-end" title={text}>
              <span aria-hidden="true" className={happened ? 'text-event' : ''}>
                {last ? '★' : happened ? '◆' : '◇'}
              </span>
              <span className="sr-only">{text}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TrackRow({
  track,
  name,
  readOnly,
  inScene,
  pending,
  actions,
  onDiscover,
}: {
  track: Track;
  name: string;
  readOnly: boolean;
  inScene: boolean;
  pending: boolean;
  actions: TrackActions;
  onDiscover: () => void;
}) {
  const { t } = useTranslation();
  const active = track.status === 'active';
  const flashpoints = track.pendingFlashpoints.length;
  return (
    <li className="flex flex-col gap-1.5 rounded-lg border border-line px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
        <span className="font-mono text-xs text-muted">
          {t('tracks.points', { points: track.points, length: track.length })}
        </span>
      </div>
      <TrackBar track={track} name={name} />
      <div className="flex flex-wrap gap-1">
        {!active ? <Badge>{t('tracks.concluded')}</Badge> : null}
        {track.pendingConclusion ? <Badge>{t('tracks.pendingConclusion')}</Badge> : null}
        {flashpoints > 0 ? (
          <Badge>{t('tracks.pendingFlashpoints', { count: flashpoints })}</Badge>
        ) : null}
        {active && track.discoveryBlockedThisScene ? (
          <Badge>{t('tracks.discoveryBlocked')}</Badge>
        ) : null}
      </div>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-1">
          {active ? (
            <>
              <button
                type="button"
                className={CHIP}
                disabled={pending}
                aria-label={`${t('tracks.progress')}: ${name}`}
                title={t('tracks.progressHint')}
                onClick={() => {
                  actions.onProgress(track.id, 'progress');
                }}
              >
                {t('tracks.progress')}
              </button>
              <button
                type="button"
                className={CHIP}
                disabled={pending}
                aria-label={`${t('tracks.flashpoint')}: ${name}`}
                title={t('tracks.flashpointHint')}
                onClick={() => {
                  actions.onProgress(track.id, 'flashpoint');
                }}
              >
                <span aria-hidden="true">◆ </span>
                {t('tracks.flashpoint')}
              </button>
              {inScene ? (
                <button
                  type="button"
                  className={CHIP}
                  disabled={pending || track.discoveryBlockedThisScene}
                  aria-label={`${t('tracks.discover')}: ${name}`}
                  title={t('tracks.discoverHint')}
                  onClick={onDiscover}
                >
                  <span aria-hidden="true">🔍 </span>
                  {t('tracks.discover')}
                </button>
              ) : null}
            </>
          ) : null}
          <button
            type="button"
            className="ml-auto rounded px-1 text-xs text-muted hover:text-no"
            aria-label={`${t('tracks.remove')}: ${name}`}
            title={t('tracks.remove')}
            onClick={() => {
              if (window.confirm(t('tracks.removeConfirm', { name }))) actions.onRemove(track.id);
            }}
          >
            ✕
          </button>
        </div>
      ) : null}
    </li>
  );
}

export function TracksPanel({
  state,
  elementName,
  actions,
  pending = false,
}: {
  state: AdventureState;
  elementName: ElementName;
  actions: TrackActions;
  pending?: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const readOnly = state.phase === 'completed';
  const inScene = state.phase === 'inScene';
  const taken = protectedThreads(state);
  // De cualquier lista de hilos (p. 169), primero los de la que está en uso.
  const free = [
    ...new Set(
      [state.lists.threads, ...listsOfKind(state, 'threads')].flatMap((list) => liveElements(list)),
    ),
  ].filter((id) => !taken.has(id));
  const [creating, setCreating] = useState(false);
  const [threadId, setThreadId] = useState('');
  const [length, setLength] = useState<TrackLength>(15);
  const [discovering, setDiscovering] = useState<Track | null>(null);
  const [odds, setOdds] = useState<Odds>('fiftyFifty');
  const name = (id: string) => elementName(id) ?? t('table.cards.unknownElement');

  if (state.tracks.length === 0 && (readOnly || free.length === 0)) return null;

  const create = (event: SubmitEvent) => {
    event.preventDefault();
    const chosen = threadId || free[0];
    if (!chosen) return;
    void actions.onCreate(chosen, length).then(
      () => {
        setCreating(false);
        setThreadId('');
      },
      () => undefined,
    );
  };

  const discover = (event: SubmitEvent) => {
    event.preventDefault();
    if (!discovering) return;
    void actions.onDiscover(discovering.id, odds).then(
      () => {
        setDiscovering(null);
      },
      () => undefined,
    );
  };

  return (
    <section aria-labelledby="tracks-title" className="flex flex-col gap-2">
      <h2 id="tracks-title" className="text-xs font-semibold tracking-wide text-muted uppercase">
        {t('tracks.title')}
      </h2>
      {state.tracks.length === 0 ? (
        <p className="text-sm leading-snug text-muted">{t('tracks.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.tracks.map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              name={name(track.threadId)}
              readOnly={readOnly}
              inScene={inScene}
              pending={pending}
              actions={actions}
              onDiscover={() => {
                setOdds('fiftyFifty');
                setDiscovering(track);
              }}
            />
          ))}
        </ul>
      )}
      {!readOnly && free.length > 0 ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => {
            setThreadId(free[0] ?? '');
            setCreating(true);
          }}
        >
          + {t('tracks.add')}
        </Button>
      ) : null}

      <Dialog
        open={creating}
        onClose={() => {
          setCreating(false);
        }}
        title={t('tracks.createTitle')}
      >
        <form onSubmit={create} className="flex flex-col gap-4">
          <p className="text-sm text-muted">{t('tracks.createHint')}</p>
          <SelectField
            label={t('tracks.thread')}
            value={threadId}
            onChange={(e) => {
              setThreadId(e.target.value);
            }}
          >
            {free.map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
          </SelectField>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">{t('tracks.length')}</legend>
            <div role="radiogroup" className="flex flex-col gap-1.5 sm:flex-row">
              {TRACK_LENGTHS.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={length === n}
                  onClick={() => {
                    setLength(n);
                  }}
                  className={cx(
                    'flex flex-1 flex-col rounded-lg border px-3 py-2 text-left text-sm',
                    length === n ? 'border-accent bg-raised' : 'border-line hover:border-accent',
                  )}
                >
                  <span className="font-medium">
                    {t('tracks.points', { points: n, length: n })}
                  </span>
                  <span className="text-xs text-muted">{t(LENGTH_HINTS[n])}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <Button type="submit" variant="primary" className="self-end" disabled={pending}>
            {t('tracks.create')}
          </Button>
        </form>
      </Dialog>

      <Dialog
        open={discovering !== null}
        onClose={() => {
          setDiscovering(null);
        }}
        title={t('tracks.discoverTitle', {
          name: discovering ? name(discovering.threadId) : '',
        })}
      >
        <form onSubmit={discover} className="flex flex-col gap-4">
          <p className="text-sm text-muted">{t('tracks.discoverExplain')}</p>
          <SelectField
            label={t('tracks.odds')}
            value={odds}
            onChange={(e) => {
              setOdds(e.target.value as Odds);
            }}
          >
            {DISCOVERY_ODDS.map((o) => {
              const p = fateProbabilities({
                odds: o,
                chaosFactor: state.adventure.chaosFactor,
                method: state.ruleSettings.fateMethod,
                chaosFlavor: state.ruleSettings.chaosFlavor,
              });
              return (
                <option key={o} value={o}>
                  {`${label('odds', o, locale)} (${t('table.question.chance', { percent: formatPercent(p.yes, locale) })})`}
                </option>
              );
            })}
          </SelectField>
          <Button type="submit" variant="primary" className="self-end" disabled={pending}>
            {t('tracks.discoverSubmit')}
          </Button>
        </form>
      </Dialog>
    </section>
  );
}
