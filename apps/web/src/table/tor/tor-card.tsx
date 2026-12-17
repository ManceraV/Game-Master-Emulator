/**
 * Tarjetas de las tiradas de The One Ring (eventos `systemRoll`). Como las de Mythic: primero qué
 * pasa en la historia (titular y pista de @gme/content); los dados, en «Ver tiradas». Una tirada de
 * habilidad dice además qué hacer con el resultado: las ventajas que compran los iconos, el giro
 * de Fortuna que viene y, si falla, la opción de intentarlo de otra forma.
 */
import {
  type PlainStory,
  pointsText,
  recoveredText,
  TOR_SPECIAL_SUCCESSES,
  virtueNames,
} from '@gme/content';
import { TOR_MILESTONE_DATA, type TorJourneyRole, type TorMilestone } from '@gme/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, cx } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { keys } from '../../lib/queries.ts';
import { GlossaryText } from '../../tor/glossary-text.tsx';
import type { SystemRollEventT, TorCompany } from '../../lib/types.ts';
import { useTorNames } from '../../tor/ui.tsx';

type Face = number | 'eye' | 'rune';

function useFace() {
  const { t } = useTranslation();
  return (face: Face) =>
    face === 'eye' ? t('tor.faces.eye') : face === 'rune' ? t('tor.faces.rune') : String(face);
}

function Tag({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold tracking-wide text-muted uppercase">{children}</p>;
}

function Hint({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="text-sm leading-relaxed text-ink/85">
      {typeof children === 'string' ? <GlossaryText text={children} /> : children}
    </p>
  );
}

function Outcome({ success, children }: { success: boolean; children: React.ReactNode }) {
  return (
    <p
      className={cx(
        'font-display text-2xl font-semibold tracking-tight sm:text-3xl',
        success ? 'text-yes' : 'text-no',
      )}
    >
      <span aria-hidden="true" className="mr-2">
        {success ? '✔' : '✖'}
      </span>
      {children}
    </p>
  );
}

/**
 * A qué papel le tocó el suceso y quiénes lo tienen. Los nombres salen de la Compañía ya cargada en
 * la Mesa.
 */
function JourneyRoleLine({
  role,
  die,
  targets,
}: {
  role: TorJourneyRole;
  die: number | null;
  targets: readonly string[];
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const queryClient = useQueryClient();
  const names = new Map(
    queryClient
      .getQueriesData<TorCompany>({ queryKey: ['torCompany'] })
      .flatMap(([, c]) => (c ? c.heroes.map((h) => [h.id, h.name] as const) : [])),
  );
  return (
    <p className="text-sm">
      {t('tor.cards.journeyRole', {
        role: name('journeyRoles', role),
        die: die ?? '',
        heroes: targets
          .map((id) => names.get(id) ?? '')
          .filter(Boolean)
          .join(', '),
      })}
    </p>
  );
}

/**
 * El suceso de viaje y la marcha forzada dicen cuánta Fatiga gana el héroe, pero no la aplican: este
 * botón la suma a su hoja. En grupo, a todos los de la Compañía, menos lo que les quite una Virtud
 * (`reliefs`). Los héroes se buscan en la Compañía ya cargada en la Mesa.
 */
function ApplyFatigue({
  heroId,
  fatigue,
  reliefs = [],
  everyone = false,
}: {
  heroId: string;
  fatigue: number;
  reliefs?: readonly { heroId: string; fatigue: number }[];
  everyone?: boolean;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [done, setDone] = useState(false);
  const company = queryClient
    .getQueriesData<TorCompany>({ queryKey: ['torCompany'] })
    .map(([, c]) => c)
    .find((c) => c?.heroes.some((h) => h.id === heroId));
  const found = company?.heroes.find((hero) => hero.id === heroId);
  const gained = (id: string) => reliefs.find((r) => r.heroId === id)?.fatigue ?? fatigue;
  const targets = (everyone ? (company?.heroes ?? []) : found ? [found] : []).filter(
    (h) => gained(h.id) > 0,
  );
  // Si una Virtud se la quita a alguien, la cifra ya no es la misma para todos.
  const uneven = everyone && reliefs.length > 0;
  const doneText = uneven
    ? t('tor.cards.fatigueAppliedEach')
    : everyone
      ? t('tor.cards.fatigueAppliedAll', { count: fatigue })
      : t('tor.cards.fatigueApplied', { hero: found?.name ?? '', count: gained(heroId) });
  const apply = useMutation({
    mutationFn: async () => {
      let last: TorCompany | null = null;
      for (const hero of targets) {
        last = await api('updateTorHero', {
          params: { campaignId: hero.campaignId, heroId: hero.id },
          body: { state: { fatigue: hero.state.fatigue + gained(hero.id) } },
        });
      }
      if (!last) throw new Error('hero not loaded');
      return last;
    },
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(next.campaignId), next);
      setDone(true);
      toast.notify(doneText);
    },
    onError: toast.fail,
  });
  if (!found || targets.length === 0) return null;
  const label = done
    ? doneText
    : uneven
      ? t('tor.cards.applyFatigueEach')
      : everyone
        ? t('tor.cards.applyFatigueAll', { count: fatigue })
        : t('tor.cards.applyFatigue', { hero: found.name, count: gained(found.id) });
  return (
    <Button
      size="sm"
      className="self-start"
      disabled={done || apply.isPending}
      onClick={() => {
        apply.mutate();
      }}
    >
      {label}
    </Button>
  );
}

/** La Compañía del héroe, si ya está cargada en la Mesa. */
function useCachedCompany(heroId: string): TorCompany | undefined {
  const queryClient = useQueryClient();
  return queryClient
    .getQueriesData<TorCompany>({ queryKey: ['torCompany'] })
    .map(([, company]) => company)
    .find((company) => company?.heroes.some((hero) => hero.id === heroId));
}

/** Si la tirada trae detrás una tarjeta de Fortuna o de Mala Fortuna (la misma regla que la API). */
function fortuneFollows(
  event: SystemRollEventT,
  enabled: boolean,
): 'fortune' | 'illFortune' | null {
  const v = event.value;
  if (!enabled || v.action !== 'roll' || !v.feat) return null;
  if (event.input.action === 'roll' && event.input.magical) return null;
  if (v.success && v.feat.kept === 'rune') return 'fortune';
  if (!v.success && v.feat.kept === 'eye') return 'illFortune';
  return null;
}

/** Aviso de la tarjeta de Fortuna o Mala Fortuna que viene detrás, si la Compañía las usa. */
function FortuneNext({ event, heroId }: { event: SystemRollEventT; heroId: string }) {
  const { t } = useTranslation();
  const company = useCachedCompany(heroId);
  const follows = fortuneFollows(event, company?.useFortuneTables ?? false);
  if (!follows) return null;
  return (
    <p className="text-sm font-medium">
      {follows === 'fortune' ? t('tor.cards.fortuneNext') : t('tor.cards.illFortuneNext')}
    </p>
  );
}

/**
 * Una ventaja por icono (reglas básicas, p. 19): se eligen al narrar, no se apuntan. Con un solo
 * héroe no hay compañero al que cubrir.
 */
function Advantages({ count, heroId }: { count: number; heroId: string }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const company = useCachedCompany(heroId);
  const ids =
    company && company.heroes.length < 2
      ? TOR_SPECIAL_SUCCESSES.filter((id) => id !== 'rescue')
      : TOR_SPECIAL_SUCCESSES;
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-yes/40 bg-yes/5 px-3 py-2">
      <p className="text-sm font-semibold">{t('tor.cards.advantages', { count })}</p>
      <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {ids.map((id) => (
          <li key={id}>
            <span className="font-medium">{name('specialSuccesses', id)}</span>
            {': '}
            <span className="text-ink/75">{description('specialSuccesses', id)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Borde de la tarjeta según el resultado (nunca solo color: el texto lo dice). */
export function torBorder(event: SystemRollEventT): string {
  const v = event.value;
  switch (v.action) {
    case 'roll':
      return v.success ? 'border-l-4 border-l-yes' : 'border-l-4 border-l-no';
    case 'telling':
      return v.extreme
        ? v.answer === 'yes'
          ? 'border-yes-strong gme-exceptional'
          : 'border-no-strong gme-exceptional'
        : v.answer === 'yes'
          ? 'border-l-4 border-l-yes'
          : 'border-l-4 border-l-no';
    case 'eye':
    case 'revelation':
      return 'border-l-4 border-l-event';
    case 'madness':
    case 'focusShadow':
      return 'border-l-4 border-l-no';
    case 'harm':
      return v.unharmed ? 'border-l-4 border-l-yes' : 'border-l-4 border-l-no';
    default:
      return 'border-l-4 border-l-accent';
  }
}

/** Hitos en la Mesa: qué tarjetas ya dieron el suyo, qué escenas tienen uno y cómo darlo. */
export interface TorMilestoneHandle {
  /** Tarjetas (ids) que ya dieron su hito. */
  awarded: ReadonlySet<string>;
  /** Escenas que ya tienen un hito (es uno por escena o desafío: se avisa, no se impide). */
  scenes: ReadonlySet<string>;
  pending: boolean;
  award: (event: SystemRollEventT, milestone: TorMilestone) => void;
}

/** El hito que encaja con lo que cuenta la tarjeta (o `null`). */
export function suggestedMilestone(event: SystemRollEventT): TorMilestone | null {
  const v = event.value;
  switch (v.action) {
    case 'roll':
      return v.march?.finished ? 'complete-meaningful-journey' : null;
    case 'journeyEvent':
      return v.skill === null ? 'noteworthy-encounter' : null;
    case 'combatEnd':
      return 'survive-dangerous-combat';
    case 'councilEnd':
      return 'participate-in-council';
    case 'revelation':
      return 'face-revelation-episode';
    case 'questStart':
      return 'accept-patron-mission';
    case 'questEnd':
      return v.outcome === 'completed' ? 'complete-patron-mission' : null;
    default:
      return null;
  }
}

function MilestoneSuggestion({
  event,
  handle,
}: {
  event: SystemRollEventT;
  handle: TorMilestoneHandle | undefined;
}) {
  const { t } = useTranslation();
  const { name, locale } = useTorNames();
  const milestone = suggestedMilestone(event);
  if (!milestone || !handle) return null;
  const data = TOR_MILESTONE_DATA[milestone];
  const awarded = handle.awarded.has(event.id);
  const sceneUsed = event.sceneId !== null && handle.scenes.has(event.sceneId);
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-accent/50 bg-accent/5 px-3 py-2">
      <p className="text-sm">
        <span aria-hidden="true" className="mr-1 text-accent">
          ★
        </span>
        {t('tor.milestone.suggest', {
          name: name('milestones', milestone),
          points: pointsText(data.skillPoints, data.adventurePoints, locale),
        })}
      </p>
      {awarded ? (
        <p className="text-sm font-medium text-yes">{t('tor.milestone.awarded')}</p>
      ) : (
        <>
          {sceneUsed ? (
            <p className="text-xs text-muted">{t('tor.milestone.sceneWarning')}</p>
          ) : null}
          <Button
            size="sm"
            className="self-start"
            disabled={handle.pending}
            onClick={() => {
              handle.award(event, milestone);
            }}
          >
            {t('tor.milestone.award')}
          </Button>
        </>
      )}
    </div>
  );
}

export function TorEventBody({
  milestones,
  ...props
}: {
  event: SystemRollEventT;
  story: PlainStory;
  /** «Intentarlo de otra forma» tras fallar una tirada de habilidad. */
  onRetry?: (event: SystemRollEventT) => void;
  /** «Pedir una misión» tras visitar a un Mecenas: abre el panel «Misión». */
  onQuest?: () => void;
  /** Hitos sugeridos por la tarjeta (llegar al final de un viaje, un combate, una Revelación…). */
  milestones?: TorMilestoneHandle | undefined;
}) {
  return (
    <>
      <TorEventContent {...props} />
      <MilestoneSuggestion event={props.event} handle={milestones} />
    </>
  );
}

const FELLOWSHIP_TAGS = {
  milestone: 'tor.cards.milestone',
  fellowshipStart: 'tor.cards.fellowshipStart',
  fellowshipShadow: 'tor.cards.fellowshipShadow',
  advance: 'tor.cards.advance',
  undertaking: 'tor.cards.undertaking',
  fellowshipEnd: 'tor.cards.fellowshipEnd',
} as const;

function TorEventContent({
  event,
  story,
  onRetry,
  onQuest,
}: {
  event: SystemRollEventT;
  story: PlainStory;
  onRetry?: (event: SystemRollEventT) => void;
  onQuest?: () => void;
}) {
  const { t } = useTranslation();
  const { name, locale } = useTorNames();
  const v = event.value;
  const input = event.input;

  switch (v.action) {
    case 'roll': {
      const what =
        input.action === 'roll' && input.kind === 'skill' && input.skill
          ? name('skills', input.skill)
          : name('rollKinds', v.kind);
      const degree = v.success
        ? v.degree === 'extraordinary'
          ? t('tor.cards.extraordinary', { count: v.icons })
          : v.degree === 'great'
            ? t('tor.cards.great')
            : t('tor.cards.success')
        : t('tor.cards.failure');
      const notes = [
        v.automatic === 'rune'
          ? t('tor.cards.automaticRune')
          : v.automatic === 'eyeMiserable'
            ? t('tor.cards.automaticEye')
            : v.automatic === 'magical'
              ? t('tor.cards.automaticMagical')
              : null,
        v.hopeSpent > 0 ? t('tor.cards.hopeSpent', { count: v.hopeSpent }) : null,
        v.virtues.length > 0
          ? t('tor.cards.virtues', {
              count: v.virtues.length,
              list: virtueNames(v.virtues, locale),
            })
          : null,
        v.virtueShadow > 0 ? t('tor.cards.virtueShadow', { count: v.virtueShadow }) : null,
        v.support
          ? v.support.focus
            ? t('tor.cards.supportFocus', { hero: v.support.heroName, count: v.support.dice })
            : t('tor.cards.support', { hero: v.support.heroName, count: v.support.dice })
          : null,
        input.action === 'roll' && input.flaw
          ? t('tor.cards.flaw', { flaw: name('flaws', input.flaw) })
          : null,
        v.weary ? t('tor.cards.weary') : null,
        v.shadowGained ? t('tor.cards.shadowGained', { count: v.shadowGained }) : null,
        v.eye && v.eye.to !== v.eye.from
          ? t('tor.cards.eyeUp', { from: v.eye.from, to: v.eye.to, threshold: v.eye.threshold })
          : null,
        v.eye?.hunt ? t('tor.cards.hunt') : null,
      ].filter(Boolean);
      // La Tirada de Marcha gasta sus iconos en avanzar, la del consejo en éxitos y la de un suceso de
      // viaje tiene su propia consecuencia: ni ventajas ni «intentarlo de otra forma».
      const skillRoll = v.kind === 'skill' && !v.march && !v.council && !v.journeyEvent;
      return (
        <>
          <Tag>
            {v.march
              ? t('tor.cards.march', { hero: v.heroName })
              : t('tor.cards.roll', { hero: v.heroName, what })}
          </Tag>
          {input.action === 'roll' && input.intent ? (
            <p className="font-display text-lg">
              {t('tor.cards.intent', { intent: input.intent })}
            </p>
          ) : null}
          <Outcome success={v.success}>{degree}</Outcome>
          {v.council ? (
            <p className="font-display text-lg">
              {v.council.stage === 'introduction'
                ? t('tor.cards.councilIntroduction', { count: v.council.timeLimit })
                : t('tor.cards.councilInteraction', {
                    successes: v.council.successes,
                    resistance: v.council.resistance,
                    attempts: v.council.attempts,
                    timeLimit: v.council.timeLimit,
                  })}
            </p>
          ) : null}
          {v.march ? (
            <p className="font-display text-lg">
              {t('tor.cards.marchLine', {
                count: v.march.to - v.march.from,
                to: v.march.to,
                hexes: v.march.hexes,
              })}
            </p>
          ) : null}
          <Hint>{story.hint}</Hint>
          {skillRoll && v.success && v.icons > 0 ? (
            <Advantages count={v.icons} heroId={v.heroId} />
          ) : null}
          {notes.length > 0 ? (
            <ul className="flex flex-col gap-0.5 text-sm">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
          {v.march?.forced && v.march.fatigue > 0 ? (
            <ApplyFatigue
              heroId={v.heroId}
              fatigue={v.march.fatigue}
              reliefs={v.march.reliefs}
              everyone
            />
          ) : null}
          <FortuneNext event={event} heroId={v.heroId} />
          <p className="text-xs text-muted">{t('tor.cards.total', { total: v.total, tn: v.tn })}</p>
          {skillRoll && !v.success && onRetry ? (
            <Button
              size="sm"
              className="self-start"
              onClick={() => {
                onRetry(event);
              }}
            >
              {t('tor.cards.retry')}
            </Button>
          ) : null}
        </>
      );
    }
    case 'telling': {
      const answer = v.extreme
        ? v.answer === 'yes'
          ? t('tor.cards.extremeYes')
          : t('tor.cards.extremeNo')
        : v.answer === 'yes'
          ? t('tor.cards.yes')
          : t('tor.cards.no');
      return (
        <>
          <Tag>{t('tor.cards.telling', { chance: name('tellingChances', v.chance) })}</Tag>
          {input.action === 'telling' && input.question ? (
            <p className="font-display text-lg">
              <GlossaryText text={input.question} />
            </p>
          ) : null}
          <Outcome success={v.answer === 'yes'}>{answer}</Outcome>
          <Hint>{story.hint}</Hint>
        </>
      );
    }
    case 'lore':
      return (
        <>
          <Tag>{t('tor.cards.lore')}</Tag>
          {input.action === 'lore' && input.context ? (
            <p className="font-display text-lg">
              <GlossaryText text={input.context} />
            </p>
          ) : null}
          <p className="font-display text-2xl">{story.headline}</p>
          <p className="text-xs text-muted">
            {v.entries.map((e) => name('loreColumns', e.column)).join(' · ')}
          </p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'fortune':
      return (
        <>
          <Tag>{v.table === 'fortune' ? t('tor.cards.fortune') : t('tor.cards.illFortune')}</Tag>
          {input.action === 'fortune' && input.automatic ? (
            <p className="text-sm text-muted">
              {v.table === 'fortune' ? t('tor.cards.fortuneAuto') : t('tor.cards.illFortuneAuto')}
            </p>
          ) : null}
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'journeyEvent':
      return (
        <>
          <Tag>
            {t('tor.cards.journey')} · {name('regions', v.region)}
            {v.hex !== null ? ` · ${t('tor.cards.journeyAt', { hex: v.hex })}` : ''}
          </Tag>
          <p className="font-display text-xl">{story.headline}</p>
          {v.role ? <JourneyRoleLine role={v.role} die={v.targetDie} targets={v.targets} /> : null}
          <Hint>{story.hint}</Hint>
          {v.fatigue > 0 ? (
            <p className="text-xs text-muted">
              {v.group
                ? t('tor.cards.journeyFatigueAll', { count: v.fatigue })
                : t('tor.cards.journeyFatigue', { count: v.fatigue })}
            </p>
          ) : null}
          {v.fatigue > 0 && v.heroId ? (
            <ApplyFatigue
              heroId={v.heroId}
              fatigue={v.fatigue}
              reliefs={v.reliefs}
              everyone={v.group}
            />
          ) : null}
        </>
      );
    case 'eye':
      return (
        <>
          <Tag>{t('tor.cards.eyeTitle')}</Tag>
          <p className="font-display text-xl">
            {v.reset
              ? t('tor.cards.eyeReset')
              : t('tor.cards.eyeChange', {
                  from: v.eye.from,
                  to: v.eye.to,
                  threshold: v.eye.threshold,
                })}
          </p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'revelation':
      return (
        <>
          <Tag>{t('tor.cards.revelation')}</Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
          <p className="text-xs text-muted">
            {t('tor.cards.revelationAfter', { value: v.eyeAfter })}
          </p>
        </>
      );
    case 'milestone':
    case 'fellowshipStart':
    case 'fellowshipShadow':
    case 'advance':
    case 'undertaking':
    case 'fellowshipEnd':
      return (
        <>
          <Tag>
            {v.action === 'fellowshipStart' && v.yule
              ? t('tor.cards.yule')
              : t(FELLOWSHIP_TAGS[v.action])}
          </Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
          {v.action === 'milestone' && input.action === 'milestone' && input.note ? (
            <p className="text-sm text-muted">{input.note}</p>
          ) : null}
          {v.action === 'undertaking' && v.undertaking === 'meet-patron' && onQuest ? (
            <Button size="sm" className="self-start" onClick={onQuest}>
              {t('tor.quest.fromCard')}
            </Button>
          ) : null}
        </>
      );
    case 'rest':
      return (
        <>
          <Tag>{t('tor.cards.rest')}</Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
          <ul className="flex flex-col gap-0.5 text-sm">
            {v.heroes.map((h) => (
              <li key={h.heroId}>
                {h.heroName}: {recoveredText(h, locale)}
              </li>
            ))}
          </ul>
          {v.fellowship > 0 ? (
            <p className="text-xs text-muted">
              {t('tor.cards.restFellowship', { count: v.fellowship, left: v.fellowshipLeft })}
            </p>
          ) : null}
        </>
      );
    case 'harm':
      return (
        <>
          <Tag>
            {t('tor.cards.harm')} · {name('harmSources', v.source)} ({name('harmLevels', v.level)})
          </Tag>
          {input.action === 'harm' && input.note ? (
            <p className="font-display text-lg">
              <GlossaryText text={input.note} />
            </p>
          ) : null}
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'councilStart':
    case 'councilEnd':
      return (
        <>
          <Tag>
            {v.action === 'councilStart' ? t('tor.cards.councilStart') : t('tor.cards.councilEnd')}
            {v.audience ? ` · ${v.audience}` : ''}
          </Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'questStart':
    case 'questEnd':
      return (
        <>
          <Tag>
            {v.action === 'questStart'
              ? t('tor.cards.questStart', { patron: name('patrons', v.patron) })
              : t('tor.cards.questEnd')}
          </Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
          {input.action === 'questEnd' && input.note ? (
            <p className="text-sm">{t('tor.cards.questNote', { note: input.note })}</p>
          ) : null}
        </>
      );
    case 'madness':
    case 'hardenWill':
      return (
        <>
          <Tag>{v.action === 'madness' ? t('tor.cards.madness') : t('tor.cards.hardenWill')}</Tag>
          <p className="font-display text-xl">{story.headline}</p>
          {input.action === 'madness' && input.description ? (
            <p className="text-sm">{t('tor.cards.madnessWhat', { what: input.description })}</p>
          ) : null}
          <Hint>{story.hint}</Hint>
        </>
      );
    case 'focusShadow':
      return (
        <>
          <Tag>{t('tor.cards.focusShadow')}</Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
          <ul className="flex flex-col gap-0.5 text-sm">
            {v.heroes.map((h) => (
              <li key={h.heroId}>
                {t('tor.cards.focusShadowLine', {
                  hero: h.heroName,
                  from: h.shadow.from,
                  to: h.shadow.to,
                })}
              </li>
            ))}
          </ul>
          {input.action === 'focusShadow' && input.note ? (
            <p className="text-sm">{t('tor.cards.questNote', { note: input.note })}</p>
          ) : null}
          {v.eye && v.eye.to !== v.eye.from ? (
            <p className="text-xs text-muted">
              {t('tor.cards.eyeUp', { from: v.eye.from, to: v.eye.to, threshold: v.eye.threshold })}
            </p>
          ) : null}
        </>
      );
    default:
      // Acción de una versión más nueva del motor (p. ej. combate): titular y pista genéricos.
      return (
        <>
          <Tag>{t('tor.cards.system')}</Tag>
          <p className="font-display text-xl">{story.headline}</p>
          <Hint>{story.hint}</Hint>
        </>
      );
  }
}

/** Capa 3 («Ver tiradas»): dados de Proeza y de Éxito, y la cara que salió en las tablas. */
export function TorDiceDetails({ event }: { event: SystemRollEventT }) {
  const { t } = useTranslation();
  const face = useFace();
  const v = event.value;
  if (v.action === 'roll') {
    return (
      <p className="font-mono text-xs">
        {v.feat
          ? t('tor.cards.feat', {
              rolled: v.feat.rolled.map(face).join(', '),
              kept: face(v.feat.kept),
            })
          : null}
        {' · '}
        {v.successDice.length > 0
          ? t('tor.cards.successDice', { dice: v.successDice.join(', ') })
          : t('tor.cards.noSuccessDice')}
      </p>
    );
  }
  if (v.action === 'harm') {
    return (
      <p className="font-mono text-xs">
        {t('tor.cards.feat', {
          rolled: v.feat.rolled.map(face).join(', '),
          kept: face(v.feat.kept),
        })}
      </p>
    );
  }
  if (v.action === 'telling') {
    return (
      <p className="font-mono text-xs">
        {t('tor.cards.tellingMeta', { threshold: v.threshold, face: face(v.face) })}
      </p>
    );
  }
  if (v.action === 'lore') {
    return (
      <p className="font-mono text-xs">
        {v.entries.map((e) => `${face(e.face)}/${String(e.row)}`).join(' · ')}
      </p>
    );
  }
  if (v.action === 'fortune' || v.action === 'journeyEvent' || v.action === 'revelation') {
    return <p className="font-mono text-xs">{t('tor.cards.entry', { face: face(v.face) })}</p>;
  }
  return null;
}
