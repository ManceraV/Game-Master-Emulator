/**
 * Tarjetas del feed (docs/03 §3.4). Tres capas: primero qué significa para tu historia, en lenguaje
 * llano (`storyOf`); el porqué va en el panel «¿Por qué?»; las tiradas, focos y tablas quedan
 * plegados en «Ver tiradas». Resultado con icono y texto (nunca solo color), sello de verificado,
 * marca de dados físicos y retcon.
 */
import { internalLabel, label, type Locale } from '@gme/content';
import { isRetconnable } from '@gme/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionsMenu, Badge, Button, cx } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { formatDate } from '../lib/format.ts';
import { safeExplain, safeStory } from '../lib/plain-safe.ts';
import type { JournalEntry, MeaningResult, OracleEvent, SystemRollEventT } from '../lib/types.ts';
import type { ElementName } from './event-helpers.ts';
import { ListCitation } from './list-citation.tsx';
import {
  TorDiceDetails,
  TorEventBody,
  torBorder,
  type TorMilestoneHandle,
} from './tor/tor-card.tsx';
import { NarrationBody } from './voice/voice-ui.tsx';

type FateQuestionResult = Extract<OracleEvent, { kind: 'fateQuestion' }>['value'];

type FateAnswer = 'exceptionalYes' | 'yes' | 'no' | 'exceptionalNo';

const ANSWER_ICON: Record<FateAnswer, string> = {
  exceptionalYes: '✔✔',
  yes: '✔',
  no: '✖',
  exceptionalNo: '✖✖',
};

const ANSWER_CLASS: Record<FateAnswer, string> = {
  exceptionalYes: 'text-yes-strong',
  yes: 'text-yes',
  no: 'text-no',
  exceptionalNo: 'text-no-strong',
};

/** Icono de los Eventos Aleatorios que provoca una regla avanzada. */
const CAUSE_ICONS = { flashpoint: '◆', conclusion: '★', keyedScene: '🔑' } as const;

const ANSWER_BORDER: Record<FateAnswer, string> = {
  exceptionalYes: 'border-yes-strong gme-exceptional',
  yes: 'border-l-4 border-l-yes',
  no: 'border-l-4 border-l-no',
  exceptionalNo: 'border-no-strong gme-exceptional',
};

export function Answer({ answer }: { answer: FateAnswer }) {
  const { t } = useTranslation();
  return (
    <p className={cx('font-display text-3xl font-semibold tracking-tight', ANSWER_CLASS[answer])}>
      <span aria-hidden="true" className="mr-2">
        {ANSWER_ICON[answer]}
      </span>
      {t(`table.answers.${answer}`)}
    </p>
  );
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-sm text-muted">{children}</span>;
}

/** Etiqueta pequeña sobre el contenido de una tarjeta. */
function Tag({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'event' }) {
  return (
    <p
      className={cx(
        'text-xs font-semibold tracking-wide uppercase',
        tone === 'event' ? 'text-event' : 'text-muted',
      )}
    >
      {children}
    </p>
  );
}

/** Cómo usar el resultado: la ayuda de la capa 1, siempre visible. */
function Hint({ children, label: title }: { children: ReactNode; label?: string }) {
  if (!children) return null;
  return (
    <p className="text-sm leading-relaxed text-ink/85">
      {title ? <strong className="font-semibold">{title}: </strong> : null}
      {children}
    </p>
  );
}

function Words({ meaning }: { meaning: MeaningResult }) {
  const { t } = useTranslation();
  return (
    <div>
      <p className="text-xs text-muted">{t('table.cards.inspiration')}</p>
      <p className="font-display text-2xl">
        {meaning.words[0]} <span className="text-muted">·</span> {meaning.words[1]}
      </p>
      {meaning.doubled ? (
        <p className="text-sm font-semibold text-event">{t('table.cards.doubled')}</p>
      ) : null}
    </div>
  );
}

/** Capa 3: tiradas, focos y tablas, plegado por defecto. */
function TechDetails({
  event,
  explanation,
  tableName,
}: {
  event: OracleEvent;
  explanation: string;
  tableName: (id: string) => string;
}) {
  const { t } = useTranslation();
  const tableId =
    event.kind === 'meaning'
      ? event.value.tableId
      : event.kind === 'randomEvent'
        ? (event.value.meaning?.tableId ?? null)
        : null;
  return (
    <details className="group text-sm text-muted">
      <summary className="w-fit cursor-pointer list-none rounded text-xs underline decoration-dotted underline-offset-2 hover:text-ink">
        <span
          aria-hidden="true"
          className="mr-1 inline-block transition-transform group-open:rotate-90"
        >
          ▸
        </span>
        {t('table.feed.details')}
      </summary>
      <div className="mt-1.5 flex flex-col gap-1 border-l-2 border-line pl-3">
        <p>{explanation}</p>
        {tableId ? (
          <p className="text-xs">{t('table.cards.table', { table: tableName(tableId) })}</p>
        ) : null}
        {event.kind === 'systemRoll' ? <TorDiceDetails event={event} /> : null}
        {event.rolls.length > 0 ? (
          <Mono>
            {event.rolls.map((r) => `d${String(r.sides)} = ${String(r.result)}`).join(' · ')}
          </Mono>
        ) : null}
      </div>
    </details>
  );
}

function FateBody({
  question,
  fate,
  hint,
  asRpgRule,
  locale,
}: {
  question: string;
  fate: FateQuestionResult;
  hint: string | null;
  asRpgRule: boolean;
  locale: Locale;
}) {
  const { t } = useTranslation();
  return (
    <>
      <p className="font-display text-lg">{question}</p>
      <Answer answer={fate.answer} />
      <Hint>{hint}</Hint>
      <p className="text-xs text-muted">
        {t('table.cards.questionMeta', {
          odds: label('odds', fate.odds, locale),
          chaos: fate.effectiveChaosFactor,
        })}
        {asRpgRule ? ` · ${t('table.cards.rpgRule')}` : ''}
      </p>
    </>
  );
}

/** Contenido específico de cada tipo de evento: primero la historia, en lenguaje llano. */
function EventBody({
  event,
  elementName,
  locale,
  eventSeq,
  tableName,
  onTorRetry,
  onTorQuest,
  torMilestones,
}: {
  event: OracleEvent;
  elementName: ElementName;
  locale: Locale;
  eventSeq: (id: string) => number | undefined;
  tableName: (id: string) => string;
  onTorRetry?: ((event: SystemRollEventT) => void) | undefined;
  onTorQuest?: (() => void) | undefined;
  torMilestones?: TorMilestoneHandle | undefined;
}) {
  const { t } = useTranslation();
  const name = (id: string) => elementName(id) ?? t('table.cards.unknownElement');
  const story = safeStory(event, locale, { elementName, tableName });

  switch (event.kind) {
    case 'fateQuestion': {
      const v = event.value;
      return (
        <>
          <FateBody
            question={event.input.question}
            fate={v}
            hint={story.hint}
            asRpgRule={event.input.asRpgRule === true}
            locale={locale}
          />
          {v.randomEvent.triggered && !v.randomEvent.suppressed ? (
            <p className="font-semibold text-event">
              <span aria-hidden="true">⚡ </span>
              {t('table.cards.randomEventTriggered')}
            </p>
          ) : null}
          {v.randomEvent.suppressed ? (
            <p className="text-sm text-muted">{t('table.cards.randomEventSuppressed')}</p>
          ) : null}
        </>
      );
    }
    case 'randomEvent': {
      const v = event.value;
      return (
        <>
          <Tag tone="event">
            <span aria-hidden="true">⚡ </span>
            {t('table.cards.randomEvent')}
          </Tag>
          {event.input.cause === 'flashpoint' ||
          event.input.cause === 'conclusion' ||
          event.input.cause === 'keyedScene' ? (
            <p className="text-sm font-semibold">
              <span aria-hidden="true">{CAUSE_ICONS[event.input.cause]} </span>
              {label('randomEventCause', event.input.cause, locale)}
            </p>
          ) : null}
          {event.input.context ? <p className="text-sm text-muted">{event.input.context}</p> : null}
          <p className="font-display text-xl leading-snug">{story.headline}</p>
          {v.listKind && v.listPick ? (
            <ListCitation list={v.listKind} pick={v.listPick} elementName={elementName} />
          ) : null}
          {v.meaning ? <Words meaning={v.meaning} /> : null}
          <Hint label={t('table.cards.howTo')}>{story.hint}</Hint>
        </>
      );
    }
    case 'meaning':
      return (
        <>
          <Tag>{t('table.cards.meaning')}</Tag>
          <p className="font-display text-2xl">
            {event.value.words[0]} <span className="text-muted">·</span> {event.value.words[1]}
          </p>
          {event.value.doubled ? (
            <p className="text-sm font-semibold text-event">{t('table.cards.doubled')}</p>
          ) : null}
          <Hint label={t('table.cards.howTo')}>{story.hint}</Hint>
        </>
      );
    case 'fourW':
      return (
        <>
          <Tag>{story.headline}</Tag>
          <dl className="grid grid-cols-2 gap-3">
            {(['who', 'what', 'where', 'why'] as const).map((k) => (
              <div key={k} className="rounded-lg border border-line px-3 py-2">
                <dt className="text-xs text-muted">{t(`table.cards.fourW.${k}`)}</dt>
                <dd className="font-display text-lg">{event.value[k].words.join(' · ')}</dd>
              </div>
            ))}
          </dl>
          <Hint label={t('table.cards.howTo')}>{story.hint}</Hint>
        </>
      );
    case 'firstScene':
      return (
        <>
          <p className="font-display text-xl">{story.headline}</p>
          {event.input.idea ? <p>{event.input.idea}</p> : null}
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'sceneTest':
      return (
        <>
          <p className="font-display text-xl">{story.headline}</p>
          <p className="text-sm text-muted">
            {t('table.cards.expected', { text: event.input.expectedScene })}
          </p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'sceneAdjustment':
      return (
        <>
          <Tag>{t('table.cards.sceneAdjustment')}</Tag>
          <ul className="ml-5 list-disc">
            {event.value.adjustments.map((a, i) => (
              <li key={i} className="font-display text-lg">
                {label('adjustment', a, locale)}
              </li>
            ))}
          </ul>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'sceneEnd':
      return (
        <>
          <p className="font-display text-xl">{story.headline}</p>
          <p>
            {t('table.cards.chaosChange', {
              before: event.value.chaos.before,
              after: event.value.chaos.after,
            })}
            <span className="text-muted"> · {story.hint}</span>
          </p>
          {event.input.summary ? <p className="text-sm text-muted">{event.input.summary}</p> : null}
          {event.value.listChanges.length > 0 ? (
            <ul className="text-sm text-muted">
              {event.value.listChanges.map((change, i) => {
                const subject = change.elementId ? name(change.elementId) : '';
                return (
                  <li key={i}>
                    {change.applied
                      ? t(`table.cards.listChange.${change.op}`, { name: subject })
                      : t('table.cards.listChange.notApplied', {
                          name: subject,
                          reason: change.reason ?? '',
                        })}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      );
    case 'chaosOverride':
      return (
        <>
          <Tag>{t('table.cards.chaosOverride')}</Tag>
          <p className="font-display text-xl">
            {t('table.cards.chaosChange', { before: event.value.before, after: event.value.after })}
          </p>
          <p className="text-sm text-muted">{event.input.reason}</p>
        </>
      );
    case 'listRoll':
      return (
        <>
          <Tag>{t('table.cards.listRoll', { list: label('list', event.input.list, locale) })}</Tag>
          <p className="font-display text-2xl">{story.headline}</p>
          <ListCitation list={event.input.list} pick={event.value} elementName={elementName} />
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'listUpdate': {
      const change = event.value;
      const subject =
        event.input.op === 'create'
          ? event.input.name
          : change.elementId
            ? name(change.elementId)
            : '';
      return (
        <>
          <Tag>{t('table.cards.listUpdate', { list: t(`table.lists.${change.list}`) })}</Tag>
          <p>
            {change.applied
              ? t(`table.cards.listChange.${change.op}`, { name: subject })
              : t('table.cards.listChange.notApplied', {
                  name: subject,
                  reason: change.reason ?? '',
                })}
          </p>
        </>
      );
    }
    case 'npcBehavior': {
      const v = event.value;
      return (
        <>
          <p className="font-display text-lg">
            {t('table.cards.npcBehavior', { action: event.input.expectedAction })}
          </p>
          {event.input.npcElementId ? (
            <p className="text-xs text-muted">{name(event.input.npcElementId)}</p>
          ) : null}
          <Answer answer={v.fate.answer} />
          <Hint>{story.hint}</Hint>
          <p className="text-xs text-muted">
            {t('table.cards.questionMeta', {
              odds: label('odds', v.fate.odds, locale),
              chaos: v.fate.effectiveChaosFactor,
            })}
          </p>
        </>
      );
    }
    case 'npcStatistic': {
      const v = event.value;
      return (
        <>
          <p className="font-display text-lg">
            {t('table.cards.npcStatistic', { statistic: event.input.statistic })}
          </p>
          <Answer answer={v.fate.answer} />
          <p className="font-semibold">
            {t('table.cards.suggested', { value: v.suggestedValue, multiplier: v.multiplier })}
          </p>
          {v.specialCondition ? (
            <p className="text-sm text-muted">{t('table.cards.specialCondition')}</p>
          ) : null}
        </>
      );
    }
    case 'dice':
      return (
        <>
          <Tag>
            {t('table.cards.dice')}
            {event.input.label ? ` · ${event.input.label}` : ''}
          </Tag>
          <p className="font-display text-3xl font-semibold">{event.value.total}</p>
          <Mono>
            {event.value.expression} ={' '}
            {event.value.terms
              .map((term) =>
                term.term.type === 'constant'
                  ? String(term.subtotal)
                  : `[${term.rolls.join(', ')}]${term.kept.length !== term.rolls.length ? `→${term.kept.join('+')}` : ''}`,
              )
              .join(' ')}
          </Mono>
        </>
      );
    case 'retcon': {
      const seq = eventSeq(event.input.targetEventId);
      return (
        <>
          <Tag>{t('table.cards.retcon')}</Tag>
          {seq !== undefined ? (
            <p className="text-sm">{t('table.cards.retconOf', { seq })}</p>
          ) : null}
          <p>{event.input.reason}</p>
        </>
      );
    }
    case 'backtrack':
      return (
        <>
          <Tag>
            <span aria-hidden="true">↶ </span>
            {t('table.cards.backtrack')}
          </Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          {event.input.reason ? <p>«{event.input.reason}»</p> : null}
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'gmCorrection': {
      const seq =
        event.input.op === 'add' && event.input.targetEventId
          ? eventSeq(event.input.targetEventId)
          : undefined;
      return (
        <>
          <Tag>
            <span aria-hidden="true">✎ </span>
            {event.input.op === 'add'
              ? t('table.cards.gmCorrection')
              : t('table.cards.gmCorrectionSettled')}
          </Tag>
          <p className="text-lg leading-snug">{event.value.text}</p>
          {seq !== undefined ? (
            <p className="text-sm text-muted">{t('table.cards.aboutCard', { seq })}</p>
          ) : null}
          <Hint>{story.hint}</Hint>
        </>
      );
    }
    case 'systemRoll':
      return (
        <TorEventBody
          event={event}
          story={story}
          milestones={torMilestones}
          {...(onTorRetry ? { onRetry: onTorRetry } : {})}
          {...(onTorQuest ? { onQuest: onTorQuest } : {})}
        />
      );
    case 'narration':
      return <NarrationBody event={event} />;
    case 'trackUpdate':
      return (
        <>
          <Tag>{t('table.cards.trackUpdate')}</Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'trackProgress':
      return (
        <>
          <Tag>
            {t('table.cards.trackProgress', {
              kind: internalLabel('progressKind', event.input.kind, locale),
              points: event.input.points,
            })}
          </Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'keyedUpdate':
      return (
        <>
          <Tag>
            <span aria-hidden="true">🔑 </span>
            {t('table.cards.keyedUpdate')}
          </Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'keyedTrigger': {
      const v = event.value;
      if (v.phase === 'occurs') {
        return (
          <>
            <Tag tone="event">
              <span aria-hidden="true">🔑 </span>
              {t('table.cards.keyedOccurs')}
            </Tag>
            <p className="font-display text-xl leading-snug">{story.headline}</p>
            <Hint label={t('table.cards.howTo')}>{story.hint}</Hint>
          </>
        );
      }
      return (
        <>
          <Tag>
            <span aria-hidden="true">🔑 </span>
            {t('table.cards.keyedCheck')}
          </Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          <ul className="text-sm">
            {v.checks.map((c) => (
              <li key={c.keyedId}>
                <span className="font-medium">{c.event}</span>
                {c.counter
                  ? ` · ${t('table.cards.keyedCounter', {
                      before: c.counter.before,
                      after: c.counter.after,
                      threshold: c.counter.threshold,
                    })}`
                  : ''}
                {c.dice
                  ? ` · ${t('table.cards.keyedDice', {
                      sides: c.dice.sides,
                      roll: c.dice.roll,
                      atMost: c.dice.atMost,
                    })}`
                  : ''}
                {' → '}
                <strong>
                  {c.triggered ? t('table.cards.keyedFires') : t('table.cards.keyedWaits')}
                </strong>
              </li>
            ))}
          </ul>
          <Hint>{story.hint}</Hint>
        </>
      );
    }
    case 'perilSpent':
      return (
        <>
          <Tag tone="event">
            <span aria-hidden="true">◆ </span>
            {t('table.cards.perilSpent', {
              remaining: event.value.remaining,
              quantity: event.value.quantity,
            })}
          </Tag>
          <p className="font-display text-xl leading-snug">{story.headline}</p>
          <Hint label={t('table.cards.howTo')}>{story.hint}</Hint>
        </>
      );
    case 'listSet':
      return (
        <>
          <Tag>{t('table.cards.listSet')}</Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'playSession':
      return (
        <>
          <Tag>{t('table.cards.playSession')}</Tag>
          <p className="font-display text-lg leading-snug">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'discoveryCheck': {
      const v = event.value;
      return (
        <>
          <Tag>
            <span aria-hidden="true">🔍 </span>
            {t('table.cards.discoveryCheck')}
          </Tag>
          <p className="font-display text-xl leading-snug">{story.headline}</p>
          <Answer answer={v.fate.answer} />
          {v.discoveries.length > 0 ? (
            <ul className="text-sm">
              {v.discoveries.map((d, i) => (
                <li key={i}>
                  {t('table.cards.discovery', {
                    roll: d.roll,
                    bonus: d.total - d.roll,
                    total: d.total,
                    kind: internalLabel('discoveryKind', d.kind, locale),
                    points: d.points,
                  })}
                </li>
              ))}
            </ul>
          ) : null}
          <Hint>{story.hint}</Hint>
          <p className="text-xs text-muted">
            {t('table.cards.questionMeta', {
              odds: label('odds', v.fate.odds, locale),
              chaos: v.fate.effectiveChaosFactor,
            })}
          </p>
        </>
      );
    }
  }
}

export interface EventCardProps {
  event: OracleEvent;
  elementName: ElementName;
  eventSeq?: (id: string) => number | undefined;
  tableName?: (id: string) => string;
  selected?: boolean;
  fresh?: boolean;
  onWhy?: (event: OracleEvent) => void;
  onRetcon?: (event: OracleEvent) => void;
  /** Corregir al GM (`note`) o volver a antes de esta tarjeta (`back`). */
  onCorrect?: (event: OracleEvent, way: 'note' | 'back') => void;
  onAddToJournal?: (event: OracleEvent) => void;
  /** Pintar el momento de esta tarjeta (D26). */
  onIllustrate?: (event: OracleEvent) => void;
  onCreateElement?: (event: OracleEvent, list: 'threads' | 'characters') => void;
  /** The One Ring: tras fallar una tirada de habilidad, abrir otra con otra habilidad. */
  onTorRetry?: (event: SystemRollEventT) => void;
  /** The One Ring: tras visitar a un Mecenas, abrir el panel «Misión». */
  onTorQuest?: () => void;
  /** The One Ring: el hito que sugiere la tarjeta y si ya se dio. */
  torMilestones?: TorMilestoneHandle | undefined;
}

const borderFor = (event: OracleEvent): string => {
  switch (event.kind) {
    case 'fateQuestion':
      return ANSWER_BORDER[event.value.answer];
    case 'npcBehavior':
    case 'npcStatistic':
    case 'discoveryCheck':
      return ANSWER_BORDER[event.value.fate.answer];
    case 'trackUpdate':
    case 'trackProgress':
    case 'keyedUpdate':
    case 'playSession':
      return 'border-l-4 border-l-accent';
    case 'perilSpent':
      return 'border-l-4 border-l-event';
    case 'keyedTrigger':
      return event.value.phase === 'occurs'
        ? 'border-l-4 border-l-event'
        : 'border-l-4 border-l-accent';
    case 'randomEvent':
      return 'border-l-4 border-l-event';
    case 'sceneTest':
    case 'firstScene':
    case 'sceneEnd':
      return 'border-l-4 border-l-accent';
    case 'systemRoll':
      return torBorder(event);
    case 'narration':
      return 'border-l-4 border-l-accent';
    case 'backtrack':
    case 'gmCorrection':
      return 'border-l-4 border-l-event';
    default:
      return '';
  }
};

/** Tarjetas sobre cómo va la mesa, no sobre la historia: no hay nada que corregirle al GM. */
const ABOUT_THE_TABLE: ReadonlySet<OracleEvent['kind']> = new Set([
  'retcon',
  'backtrack',
  'gmCorrection',
  'playSession',
  'listSet',
]);

export function EventCard({
  event,
  elementName,
  eventSeq = () => undefined,
  tableName = (id) => id,
  selected = false,
  fresh = false,
  onWhy,
  onRetcon,
  onCorrect,
  onAddToJournal,
  onIllustrate,
  onCreateElement,
  onTorRetry,
  onTorQuest,
  torMilestones,
}: EventCardProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const retconned = event.retconnedBy;
  const actions = [
    ...(onAddToJournal
      ? [
          {
            label: t('table.feed.addToJournal'),
            run: () => {
              onAddToJournal(event);
            },
          },
        ]
      : []),
    ...(onIllustrate && !retconned && !ABOUT_THE_TABLE.has(event.kind)
      ? [
          {
            label: t('illustrations.menu'),
            run: () => {
              onIllustrate(event);
            },
          },
        ]
      : []),
    ...(onCreateElement
      ? [
          {
            label: t('table.feed.createThread'),
            run: () => {
              onCreateElement(event, 'threads');
            },
          },
          {
            label: t('table.feed.createCharacter'),
            run: () => {
              onCreateElement(event, 'characters');
            },
          },
        ]
      : []),
    ...(onCorrect && !retconned && !ABOUT_THE_TABLE.has(event.kind)
      ? [
          {
            label: t('corrections.menuNote'),
            run: () => {
              onCorrect(event, 'note');
            },
          },
        ]
      : []),
    ...(onCorrect && !retconned
      ? [
          {
            label:
              event.kind === 'backtrack' ? t('corrections.menuRedo') : t('corrections.menuBack'),
            run: () => {
              onCorrect(event, 'back');
            },
          },
        ]
      : []),
    ...(onRetcon && !retconned && isRetconnable(event)
      ? [
          {
            label: t('table.feed.retcon'),
            run: () => {
              onRetcon(event);
            },
          },
        ]
      : []),
  ];

  return (
    <article
      aria-label={label('eventKind', event.kind, locale)}
      data-retconned={retconned ? 'true' : undefined}
      className={cx(
        'gme-card relative flex flex-col gap-2 px-4 py-3',
        borderFor(event),
        selected && 'ring-2 ring-accent',
        fresh && 'gme-reveal',
        retconned && 'opacity-60',
      )}
    >
      <div className={cx('flex flex-col gap-2', retconned && 'line-through decoration-2')}>
        <EventBody
          event={event}
          elementName={elementName}
          locale={locale}
          eventSeq={eventSeq}
          tableName={tableName}
          onTorRetry={retconned ? undefined : onTorRetry}
          onTorQuest={retconned ? undefined : onTorQuest}
          torMilestones={retconned ? undefined : torMilestones}
        />
        {event.kind === 'backtrack' || event.kind === 'gmCorrection' ? null : (
          <TechDetails
            event={event}
            explanation={safeExplain(event, locale, { elementName })}
            tableName={tableName}
          />
        )}
      </div>
      {retconned ? (
        <p className="text-sm font-medium text-no">
          {retconned.backtrack
            ? t('corrections.undone')
            : t('table.feed.retconned', { reason: retconned.reason })}
        </p>
      ) : null}
      <footer className="flex flex-wrap items-center gap-2 pt-1">
        <Mono>#{event.seq}</Mono>
        <span
          tabIndex={0}
          title={t('table.feed.verifiedTitle', { hash: event.hash })}
          aria-label={t('table.feed.verifiedTitle', { hash: event.hash })}
          className="rounded-full border border-yes/50 px-2 py-0.5 text-xs text-yes"
        >
          <span aria-hidden="true">✓ </span>
          {t('table.feed.verified')}
        </span>
        {event.rollSource === 'manual' ? (
          <Badge className="border-accent text-ink">
            <span aria-hidden="true">🎲</span>
            {t('table.feed.manual')}
          </Badge>
        ) : null}
        <time dateTime={event.createdAt} className="text-xs text-muted">
          {formatDate(event.createdAt, locale)}
        </time>
        <span className="ml-auto flex items-center gap-1">
          {onWhy ? (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={selected}
              onClick={() => {
                onWhy(event);
              }}
            >
              {t('table.feed.why')}
            </Button>
          ) : null}
          <ActionsMenu label={t('table.feed.actions')} actions={actions} />
        </span>
      </footer>
    </article>
  );
}

export function NoteCard({
  entry,
  onCreateElement,
}: {
  entry: JournalEntry;
  /** Lleva un nombre o una idea de la nota a una lista (de ahí eligen los eventos). */
  onCreateElement?: (text: string, list: 'threads' | 'characters') => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const firstLine = entry.body.split('\n')[0]?.trim().slice(0, 200) ?? '';
  return (
    <article
      aria-label={t('table.cards.note')}
      className="gme-card flex flex-col gap-1 border-dashed px-4 py-3"
    >
      <p className="text-xs tracking-wide text-muted uppercase">
        <span aria-hidden="true">✎ </span>
        {t('table.cards.note')}
      </p>
      <p className="whitespace-pre-wrap">{entry.body}</p>
      <footer className="flex flex-wrap items-center gap-2">
        <time dateTime={entry.createdAt} className="text-xs text-muted">
          {formatDate(entry.createdAt, locale)}
        </time>
        {onCreateElement ? (
          <span className="ml-auto flex gap-1" title={t('table.note.toLists')}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onCreateElement(firstLine, 'characters');
              }}
            >
              {t('table.note.addCharacter')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onCreateElement(firstLine, 'threads');
              }}
            >
              {t('table.note.addThread')}
            </Button>
          </span>
        ) : null}
      </footer>
    </article>
  );
}
