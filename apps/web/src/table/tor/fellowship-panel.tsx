/**
 * Experiencia de The One Ring en la Mesa (docs/07 §Experiencia): el formulario de hitos y el panel
 * «Comunidad», que guía la Fase de Comunidad paso a paso: empezarla (normal o Yule), quitar Sombra,
 * gastar los puntos de cada héroe, elegir empresas y volver a la aventura.
 *
 * Las reglas se comprueban en el cliente con las mismas funciones del motor (costes, Recompensas,
 * Virtudes y empresas) para avisar antes de enviar; la API vuelve a comprobarlo todo.
 */
import { pointsText } from '@gme/content';
import {
  levelCost,
  rewardProblem,
  TOR_ATTRIBUTES,
  TOR_CULTURAL_VIRTUES,
  TOR_FEATURES,
  TOR_FELLOWSHIP_MAX_DAYS,
  TOR_FELLOWSHIP_MIN_DAYS,
  TOR_GENERAL_VIRTUES,
  TOR_HEAL_SCARS_COST,
  TOR_HEIR_MAX,
  TOR_HEIR_STEP,
  TOR_MAX_LEVEL,
  TOR_MILESTONE_DATA,
  TOR_MILESTONES,
  TOR_PATRONS,
  TOR_PROFICIENCIES,
  TOR_REWARDS,
  TOR_SKILLS,
  TOR_SONG_KINDS,
  TOR_UNDERTAKING_DATA,
  TOR_UNDERTAKINGS,
  TOR_YULE_DAYS,
  undertakingProblem,
  virtueProblem,
  type TorMilestone,
  type TorUndertaking,
} from '@gme/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, Checkbox, cx, Dialog, SelectField, TextField } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { api } from '../../lib/api.ts';
import { safeExplain } from '../../lib/plain-safe.ts';
import { keys } from '../../lib/queries.ts';
import type { TorCompany, TorHero } from '../../lib/types.ts';
import { rewardTargets } from '../../tor/build.ts';
import { OptionCard, Stepper, useProblemText, useTorNames } from '../../tor/ui.tsx';
import { HeroPicker, type TorRun } from './tor-tools.tsx';

const ignore = () => undefined;

type Phase = NonNullable<TorCompany['fellowshipPhase']>;
type Skill = (typeof TOR_SKILLS)[number];
type Proficiency = (typeof TOR_PROFICIENCIES)[number];
type Reward = (typeof TOR_REWARDS)[number];
type Attribute = (typeof TOR_ATTRIBUTES)[number];
type Virtue = TorHero['advancement']['virtues'][number]['virtue'];
type Target = TorHero['build']['rewardTarget'];
type Feature = (typeof TOR_FEATURES)[number];
type Patron = (typeof TOR_PATRONS)[number];
type SongKind = (typeof TOR_SONG_KINDS)[number];

interface PlayProps {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}

function Section({
  title,
  explain,
  current = false,
  children,
}: {
  title: string;
  explain?: string;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cx(
        'flex flex-col gap-3 rounded-lg border px-3 py-3',
        current ? 'border-accent bg-accent/5' : 'border-line',
      )}
    >
      <h3 className="font-display text-base font-semibold">{title}</h3>
      {explain ? <p className="-mt-2 text-xs text-muted">{explain}</p> : null}
      {children}
    </section>
  );
}

function Problem({ code }: { code: string | null }) {
  const text = useProblemText();
  if (!code) return null;
  return <p className="text-sm text-no">{text({ field: '', code })}</p>;
}

// ── Hitos ──────────────────────────────────────────────────────────────────

/** Diálogo «Hito»: el hito, quién lo gana y un aviso si la escena ya tuvo uno. */
export function MilestoneForm({
  company,
  adventureId,
  run,
  pending,
  onDone,
  sceneMilestone = false,
}: PlayProps & { onDone: () => void; sceneMilestone?: boolean }) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const [milestone, setMilestone] = useState<TorMilestone>('noteworthy-encounter');
  const [heroIds, setHeroIds] = useState<string[]>(() => company.heroes.map((h) => h.id));
  const [note, setNote] = useState('');
  const personal = TOR_MILESTONE_DATA[milestone].personal;
  const chosen = personal ? heroIds.slice(0, 1) : heroIds;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torMilestone', {
          params: { adventureId },
          body: { milestone, heroIds: chosen, ...(note.trim() ? { note: note.trim() } : {}) },
        }).then(onDone, ignore);
      }}
    >
      <p className="text-sm text-muted">{t('tor.milestone.explain')}</p>
      {sceneMilestone ? (
        <p role="alert" className="rounded-lg border border-no/50 px-3 py-2 text-sm">
          {t('tor.milestone.sceneWarning')}
        </p>
      ) : null}
      <div role="radiogroup" aria-label={t('tor.milestone.which')} className="grid gap-2">
        {TOR_MILESTONES.map((m) => (
          <OptionCard
            key={m}
            selected={milestone === m}
            onSelect={() => {
              setMilestone(m);
            }}
            title={name('milestones', m)}
            aside={pointsText(
              TOR_MILESTONE_DATA[m].skillPoints,
              TOR_MILESTONE_DATA[m].adventurePoints,
              locale,
            )}
          >
            {description('milestones', m)}
          </OptionCard>
        ))}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">
          {personal ? t('tor.milestone.personal') : t('tor.milestone.heroes')}
        </legend>
        {personal ? (
          <HeroPicker
            company={company}
            value={chosen[0] ?? ''}
            onChange={(id) => {
              setHeroIds([id]);
            }}
          />
        ) : (
          company.heroes.map((hero) => (
            <Checkbox
              key={hero.id}
              label={hero.name}
              checked={heroIds.includes(hero.id)}
              onChange={() => {
                setHeroIds((ids) =>
                  ids.includes(hero.id) ? ids.filter((id) => id !== hero.id) : [...ids, hero.id],
                );
              }}
            />
          ))
        )}
      </fieldset>
      <TextField
        label={t('tor.milestone.note')}
        placeholder={t('tor.milestone.notePlaceholder')}
        value={note}
        maxLength={200}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || chosen.length === 0}
      >
        {t('tor.milestone.submit')}
      </Button>
    </form>
  );
}

export function MilestoneDialog({
  open,
  onClose,
  ...props
}: PlayProps & { open: boolean; onClose: () => void; sceneMilestone: boolean }) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} title={t('tor.milestone.title')} placement="side">
      <MilestoneForm {...props} onDone={onClose} />
    </Dialog>
  );
}

// ── Aviso en la Mesa ───────────────────────────────────────────────────────

/** Durante la Fase, un aviso para volver al panel; entre escenas, la opción de empezarla. */
export function FellowshipBanner({
  company,
  offerStart,
  onOpen,
}: {
  company: TorCompany;
  offerStart: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const phase = company.fellowshipPhase;
  if (!phase && (!offerStart || company.combat || company.heroes.length === 0)) return null;
  return (
    <div
      className={cx(
        'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2',
        phase ? 'border-accent/60 bg-accent/5' : 'border-line',
      )}
    >
      <p className="text-sm font-semibold">
        <span aria-hidden="true" className="mr-1.5 text-accent">
          ❦
        </span>
        {phase
          ? phase.yule
            ? t('tor.fellowship.bannerYule', { days: phase.days })
            : company.safeHaven
              ? t('tor.fellowship.bannerHaven', { days: phase.days, haven: company.safeHaven })
              : t('tor.fellowship.banner', { days: phase.days })
          : t('tor.fellowship.offer')}
      </p>
      <Button
        size="sm"
        variant={phase ? 'primary' : 'secondary'}
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        {phase ? t('tor.fellowship.open') : t('tor.fellowship.title')}
      </Button>
    </div>
  );
}

// ── Diálogo ────────────────────────────────────────────────────────────────

export function FellowshipDialog({
  open,
  onClose,
  ...props
}: PlayProps & { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { run } = props;
  const [last, setLast] = useState<readonly string[]>([]);
  /** Cada paso deja su resultado a la vista dentro del panel. */
  const act = useCallback<TorRun>(
    async (name, args) => {
      const response = await run(name, args);
      setLast(response.events.map((e) => safeExplain(e, locale)));
      return response;
    },
    [run, locale],
  );
  const phase = props.company.fellowshipPhase;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      placement="side"
      title={
        phase?.yule
          ? t('tor.fellowship.titleYule')
          : phase
            ? t('tor.fellowship.title')
            : t('tor.fellowship.startTitle')
      }
    >
      <div className="flex flex-col gap-4">
        {last.length > 0 ? (
          <div aria-live="polite" className="rounded-lg border border-line bg-raised px-3 py-2">
            {last.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </div>
        ) : null}
        {phase ? (
          <PhasePanel {...props} run={act} phase={phase} onEnded={onClose} />
        ) : (
          <StartForm {...props} run={act} />
        )}
      </div>
    </Dialog>
  );
}

function StartForm({ company, adventureId, run, pending }: PlayProps) {
  const { t } = useTranslation();
  const [yule, setYule] = useState(false);
  const [days, setDays] = useState(String(TOR_FELLOWSHIP_MIN_DAYS));
  const [haven, setHaven] = useState(company.safeHaven);
  const count = Number.parseInt(days, 10);
  const valid =
    yule ||
    (Number.isInteger(count) &&
      count >= TOR_FELLOWSHIP_MIN_DAYS &&
      count <= TOR_FELLOWSHIP_MAX_DAYS);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torFellowshipStart', {
          params: { adventureId },
          body: {
            yule,
            days: yule ? TOR_YULE_DAYS : count,
            ...(haven.trim() ? { haven: haven.trim() } : {}),
          },
        }).then(ignore, ignore);
      }}
    >
      <p className="text-sm text-muted">{t('tor.fellowship.explain')}</p>
      <div
        role="radiogroup"
        aria-label={t('tor.fellowship.kind')}
        className="grid grid-cols-2 gap-2"
      >
        <OptionCard
          selected={!yule}
          onSelect={() => {
            setYule(false);
          }}
          title={t('tor.fellowship.normal')}
        >
          {t('tor.fellowship.normalHint')}
        </OptionCard>
        <OptionCard
          selected={yule}
          onSelect={() => {
            setYule(true);
          }}
          title={t('tor.fellowship.yule')}
        >
          {t('tor.fellowship.yuleHint')}
        </OptionCard>
      </div>
      <TextField
        label={t('tor.fellowship.days')}
        hint={t('tor.fellowship.daysHint')}
        type="number"
        inputMode="numeric"
        min={TOR_FELLOWSHIP_MIN_DAYS}
        max={TOR_FELLOWSHIP_MAX_DAYS}
        disabled={yule}
        value={yule ? String(TOR_YULE_DAYS) : days}
        onChange={(e) => {
          setDays(e.target.value);
        }}
      />
      <TextField
        label={t('tor.fellowship.haven')}
        placeholder={t('tor.fellowship.havenPlaceholder')}
        value={haven}
        maxLength={120}
        onChange={(e) => {
          setHaven(e.target.value);
        }}
      />
      {company.combat ? <p className="text-sm text-no">{t('tor.fellowship.inCombat')}</p> : null}
      {company.heroes
        .filter((h) => h.conditions.illFavouredAll)
        .map((h) => (
          <p key={h.id} className="rounded-lg border border-no/60 bg-no/5 px-3 py-2 text-sm">
            {t('tor.fellowship.atEdge', { name: h.name })}
          </p>
        ))}
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || !valid || company.combat !== null || company.heroes.length === 0}
      >
        {t('tor.fellowship.start')}
      </Button>
    </form>
  );
}

function PhasePanel({
  company,
  adventureId,
  run,
  pending,
  phase,
  onEnded,
}: PlayProps & { phase: Phase; onEnded: () => void }) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const props = { company, adventureId, run, pending, phase };
  return (
    <>
      <p className="text-sm text-muted">
        {phase.yule ? t('tor.fellowship.nowYule') : t('tor.fellowship.now')}
      </p>
      <ShadowSection {...props} />
      <AdvanceSection {...props} />
      <UndertakingSection {...props} />
      <SongList company={company} />
      <Section title={t('tor.fellowship.endTitle')} explain={t('tor.fellowship.endHint')}>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm">{t('tor.fellowship.endConfirm')}</p>
            <Button
              size="sm"
              variant="primary"
              disabled={pending}
              onClick={() => {
                void run('torFellowshipEnd', { params: { adventureId }, body: {} }).then(
                  onEnded,
                  ignore,
                );
              }}
            >
              {t('tor.fellowship.end')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setConfirming(false);
              }}
            >
              {t('app.cancel')}
            </Button>
          </div>
        ) : (
          <Button
            className="self-start"
            onClick={() => {
              setConfirming(true);
            }}
          >
            {t('tor.fellowship.end')}
          </Button>
        )}
      </Section>
    </>
  );
}

// ── Recuperación espiritual ────────────────────────────────────────────────

const AMOUNTS = [0, 1, 2, 3] as const;

function ShadowSection({ adventureId, run, pending, phase }: PlayProps & { phase: Phase }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState<(typeof AMOUNTS)[number]>(1);
  if (phase.shadowDone) {
    return (
      <Section title={t('tor.fellowship.shadow.title')}>
        <p className="text-sm text-muted">{t('tor.fellowship.shadow.done')}</p>
      </Section>
    );
  }
  return (
    <Section
      title={t('tor.fellowship.shadow.title')}
      explain={t('tor.fellowship.shadow.explain')}
      current
    >
      <div role="radiogroup" aria-label={t('tor.fellowship.shadow.title')} className="grid gap-2">
        {AMOUNTS.map((n) => (
          <OptionCard
            key={n}
            selected={amount === n}
            onSelect={() => {
              setAmount(n);
            }}
            title={t(`tor.fellowship.shadow.amount${n}`)}
            aside={`−${String(n)}`}
          />
        ))}
      </div>
      <Button
        variant="primary"
        className="self-end"
        disabled={pending}
        onClick={() => {
          void run('torFellowshipShadow', { params: { adventureId }, body: { amount } }).then(
            ignore,
            ignore,
          );
        }}
      >
        {t('tor.fellowship.shadow.submit')}
      </Button>
    </Section>
  );
}

// ── Mejoras ────────────────────────────────────────────────────────────────

const toggle = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

function AdvanceSection(props: PlayProps & { phase: Phase }) {
  const { t } = useTranslation();
  const [heroId, setHeroId] = useState(props.company.heroes[0]?.id ?? '');
  const hero = props.company.heroes.find((h) => h.id === heroId) ?? props.company.heroes[0];
  if (!hero) return null;
  return (
    <Section
      title={t('tor.fellowship.advance.title')}
      explain={t('tor.fellowship.advance.explain')}
    >
      {props.company.heroes.length > 1 ? (
        <HeroPicker company={props.company} value={hero.id} onChange={setHeroId} />
      ) : null}
      {/* Cada héroe con su propio formulario: al cambiar de héroe, se empieza de cero. */}
      <AdvanceForm key={hero.id} {...props} hero={hero} />
    </Section>
  );
}

function AdvanceForm({
  adventureId,
  run,
  pending,
  phase,
  hero,
}: PlayProps & { phase: Phase; hero: TorHero }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const problemText = useProblemText();
  const raised = phase.raised[hero.id] ?? { skills: [], proficiencies: [], trait: null };
  const [skills, setSkills] = useState<Skill[]>([]);
  const [proficiencies, setProficiencies] = useState<Proficiency[]>([]);
  const [trait, setTrait] = useState<'none' | 'valour' | 'wisdom'>('none');
  const [reward, setReward] = useState<Reward>('keen');
  const [target, setTarget] = useState<Target | ''>('');
  const [virtue, setVirtue] = useState<Virtue>('confidence');
  const [prowess, setProwess] = useState<Attribute>('strength');
  const [mastery, setMastery] = useState<Skill[]>([]);
  const { sheet, state, build, advancement } = hero;
  const gear = {
    armour: t('tor.fellowship.gear.armour'),
    helm: t('tor.fellowship.gear.helm'),
    shield: t('tor.fellowship.gear.shield'),
  };

  const skillCost = skills.reduce((sum, s) => sum + levelCost(sheet.skills[s].rank + 1), 0);
  const traitCost =
    trait === 'valour'
      ? levelCost(Math.min(TOR_MAX_LEVEL, state.valour + 1))
      : trait === 'wisdom'
        ? levelCost(Math.min(TOR_MAX_LEVEL, state.wisdom + 1))
        : 0;
  const adventureCost =
    proficiencies.reduce((sum, p) => sum + levelCost(sheet.proficiencies[p] + 1), 0) + traitCost;
  const targets = rewardTargets(build, reward);
  const chosenTarget = target && targets.includes(target) ? target : (targets[0] ?? null);
  const rewardCode =
    trait === 'valour'
      ? chosenTarget
        ? rewardProblem(build, advancement, { reward, target: chosenTarget })
        : 'rewardTargetNotOwned'
      : null;
  const virtueChoice = {
    virtue,
    ...(virtue === 'prowess' ? { prowess } : {}),
    ...(virtue === 'mastery' ? { mastery } : {}),
  };
  const virtueCode =
    trait === 'wisdom'
      ? virtueProblem(build, sheet, advancement, virtueChoice, state.wisdom + 1)
      : null;
  const virtues: Virtue[] = [...TOR_GENERAL_VIRTUES, ...TOR_CULTURAL_VIRTUES[build.culture]];
  const short = skillCost > state.skillPoints || adventureCost > state.adventurePoints;
  const nothing = skills.length + proficiencies.length === 0 && trait === 'none';

  const step = (from: number) =>
    from >= TOR_MAX_LEVEL
      ? t('tor.fellowship.advance.max')
      : t('tor.fellowship.advance.step', { from, to: from + 1, cost: levelCost(from + 1) });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torAdvance', {
          params: { adventureId },
          body: {
            heroId: hero.id,
            skills,
            proficiencies,
            ...(trait === 'valour' && chosenTarget
              ? { valour: { reward, target: chosenTarget } }
              : {}),
            ...(trait === 'wisdom' ? { wisdom: virtueChoice } : {}),
          },
        }).then(() => {
          setSkills([]);
          setProficiencies([]);
          setTrait('none');
        }, ignore);
      }}
    >
      <p className="text-sm font-medium">
        {t('tor.fellowship.advance.points', {
          skill: state.skillPoints,
          adventure: state.adventurePoints,
        })}
      </p>
      <details className="rounded-lg border border-line px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">
          {t('tor.fellowship.advance.skills', { count: skills.length })}
        </summary>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {TOR_SKILLS.map((s) => {
            const rank = sheet.skills[s].rank;
            const done = raised.skills.includes(s);
            return (
              <Checkbox
                key={s}
                label={name('skills', s)}
                hint={done ? t('tor.fellowship.advance.raised') : step(rank)}
                disabled={done || rank >= TOR_MAX_LEVEL}
                checked={skills.includes(s)}
                onChange={() => {
                  setSkills((list) => toggle(list, s));
                }}
              />
            );
          })}
        </div>
      </details>
      <details className="rounded-lg border border-line px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">
          {t('tor.fellowship.advance.proficiencies', { count: proficiencies.length })}
        </summary>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {TOR_PROFICIENCIES.map((p) => {
            const rank = sheet.proficiencies[p];
            const done = raised.proficiencies.includes(p);
            return (
              <Checkbox
                key={p}
                label={name('proficiencies', p)}
                hint={done ? t('tor.fellowship.advance.raised') : step(rank)}
                disabled={done || rank >= TOR_MAX_LEVEL}
                checked={proficiencies.includes(p)}
                onChange={() => {
                  setProficiencies((list) => toggle(list, p));
                }}
              />
            );
          })}
        </div>
      </details>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('tor.fellowship.advance.trait')}</legend>
        {raised.trait ? (
          <p className="text-sm text-muted">
            {t('tor.fellowship.advance.traitDone', { trait: name('rollKinds', raised.trait) })}
          </p>
        ) : (
          <div
            role="radiogroup"
            aria-label={t('tor.fellowship.advance.trait')}
            className="grid gap-2"
          >
            <OptionCard
              selected={trait === 'none'}
              onSelect={() => {
                setTrait('none');
              }}
              title={t('tor.fellowship.advance.none')}
            />
            {(['valour', 'wisdom'] as const).map((k) => {
              const from = state[k];
              return (
                <OptionCard
                  key={k}
                  selected={trait === k}
                  disabled={from >= TOR_MAX_LEVEL}
                  onSelect={() => {
                    setTrait(k);
                  }}
                  title={`${name('rollKinds', k)} ${String(from)} → ${String(from + 1)}`}
                  aside={from < TOR_MAX_LEVEL ? String(levelCost(from + 1)) : '—'}
                >
                  {t(`tor.fellowship.advance.${k}Hint`)}
                </OptionCard>
              );
            })}
          </div>
        )}
      </fieldset>
      {trait === 'valour' ? (
        <div className="flex flex-col gap-2">
          <SelectField
            label={t('tor.fellowship.advance.reward')}
            value={reward}
            onChange={(e) => {
              const next = TOR_REWARDS.find((r) => r === e.target.value);
              if (next) setReward(next);
            }}
          >
            {TOR_REWARDS.map((r) => (
              <option key={r} value={r}>
                {name('rewards', r)}
              </option>
            ))}
          </SelectField>
          <p className="text-xs text-muted">{description('rewards', reward)}</p>
          <SelectField
            label={t('tor.fellowship.advance.target')}
            value={chosenTarget ?? ''}
            disabled={targets.length === 0}
            onChange={(e) => {
              const next = targets.find((x) => x === e.target.value);
              if (next) setTarget(next);
            }}
          >
            {targets.map((x) => (
              <option key={x} value={x}>
                {targetName(x, name, gear)}
              </option>
            ))}
          </SelectField>
          {rewardCode ? (
            <p className="text-sm text-no">{problemText({ field: 'reward', code: rewardCode })}</p>
          ) : null}
        </div>
      ) : null}
      {trait === 'wisdom' ? (
        <div className="flex flex-col gap-2">
          <SelectField
            label={t('tor.fellowship.advance.virtue')}
            value={virtue}
            onChange={(e) => {
              const next = virtues.find((v) => v === e.target.value);
              if (next) setVirtue(next);
            }}
          >
            {virtues.map((v) => (
              <option key={v} value={v}>
                {name('virtues', v)}
              </option>
            ))}
          </SelectField>
          <p className="text-xs text-muted">{description('virtues', virtue)}</p>
          {virtue === 'prowess' ? (
            <SelectField
              label={t('tor.fellowship.advance.prowess')}
              value={prowess}
              onChange={(e) => {
                const next = TOR_ATTRIBUTES.find((a) => a === e.target.value);
                if (next) setProwess(next);
              }}
            >
              {TOR_ATTRIBUTES.map((a) => (
                <option key={a} value={a}>
                  {name('attributes', a)}
                </option>
              ))}
            </SelectField>
          ) : null}
          {virtue === 'mastery' ? (
            <fieldset className="grid gap-1 sm:grid-cols-2">
              <legend className="mb-1 text-sm font-medium">
                {t('tor.fellowship.advance.mastery')}
              </legend>
              {TOR_SKILLS.filter((s) => !sheet.skills[s].favoured).map((s) => (
                <Checkbox
                  key={s}
                  label={name('skills', s)}
                  checked={mastery.includes(s)}
                  disabled={!mastery.includes(s) && mastery.length >= 2}
                  onChange={() => {
                    setMastery((list) => toggle(list, s));
                  }}
                />
              ))}
            </fieldset>
          ) : null}
          {virtueCode ? (
            <p className="text-sm text-no">{problemText({ field: 'virtue', code: virtueCode })}</p>
          ) : null}
        </div>
      ) : null}
      <p className={cx('text-sm', short ? 'text-no' : 'text-muted')}>
        {short
          ? t('tor.fellowship.advance.short')
          : t('tor.fellowship.advance.cost', { skill: skillCost, adventure: adventureCost })}
      </p>
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || nothing || short || rewardCode !== null || virtueCode !== null}
      >
        {t('tor.fellowship.advance.submit')}
      </Button>
    </form>
  );
}

/** Nombre de una pieza de equipo: arma, armadura, yelmo o escudo. */
function targetName(
  target: Target,
  name: ReturnType<typeof useTorNames>['name'],
  gear: Readonly<Record<'armour' | 'helm' | 'shield', string>>,
): string {
  if (target === 'armour' || target === 'helm' || target === 'shield') return gear[target];
  return name('weapons', target);
}

// ── Empresas ───────────────────────────────────────────────────────────────

function UndertakingSection({
  company,
  adventureId,
  run,
  pending,
  phase,
}: PlayProps & { phase: Phase }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const [undertaking, setUndertaking] = useState<TorUndertaking>('gather-rumours');
  const [free, setFree] = useState(false);
  const [heroId, setHeroId] = useState(company.heroes[0]?.id ?? '');
  const [patron, setPatron] = useState<Patron>(company.patron ?? 'gandalf');
  const [heirName, setHeirName] = useState('');
  const [amount, setAmount] = useState(TOR_HEIR_STEP);
  const [featureFrom, setFeatureFrom] = useState<Feature | ''>('');
  const [featureTo, setFeatureTo] = useState<Feature | ''>('');
  const [songKind, setSongKind] = useState<SongKind>('walking');
  const [songTitle, setSongTitle] = useState('');

  const data = TOR_UNDERTAKING_DATA[undertaking];
  const callings = company.heroes.map((h) => h.build.calling);
  const freeAvailable = data.free !== null && callings.includes(data.free);
  const isFree = free && freeAvailable;
  const needsHero = data.hero || (phase.yule && !isFree);
  const hero = needsHero ? company.heroes.find((h) => h.id === heroId) : undefined;
  const pick = { undertaking, heroId: hero?.id ?? null, free: isFree };
  const context = { yule: phase.yule, picks: phase.undertakings, callings };
  const code = undertakingProblem(context, pick);
  const from = featureFrom || hero?.sheet.features[0] || '';
  const featureOptions = TOR_FEATURES.filter((f) => !hero?.sheet.features.includes(f));
  const to = featureTo || featureOptions[0] || '';
  const reserve = hero?.advancement.heir?.reserve ?? 0;
  const knownHeir = hero?.advancement.heir?.name ?? '';

  const missing =
    (undertaking === 'raise-heir' && !heirName.trim() && !knownHeir) ||
    (undertaking === 'write-a-song' && !songTitle.trim()) ||
    (undertaking === 'recount-story' && (!from || !to)) ||
    (undertaking === 'heal-scars' &&
      (!hero || hero.state.shadowScars < 1 || hero.state.adventurePoints < TOR_HEAL_SCARS_COST));

  const chosen = phase.undertakings.map((p) => {
    const who = p.heroId ? company.heroes.find((h) => h.id === p.heroId)?.name : null;
    return `${name('undertakings', p.undertaking)}${who ? ` (${who})` : ''}${p.free ? ` · ${t('tor.fellowship.undertaking.freeShort')}` : ''}`;
  });

  return (
    <Section
      title={t('tor.fellowship.undertaking.title')}
      explain={
        phase.yule
          ? t('tor.fellowship.undertaking.explainYule')
          : t('tor.fellowship.undertaking.explain')
      }
    >
      <p className="text-sm">
        {chosen.length > 0
          ? t('tor.fellowship.undertaking.chosen', { list: chosen.join(' · ') })
          : t('tor.fellowship.undertaking.none')}
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run('torUndertaking', {
            params: { adventureId },
            body: {
              undertaking,
              free: isFree,
              ...(hero ? { heroId: hero.id } : {}),
              ...(undertaking === 'meet-patron' ? { patron } : {}),
              ...(undertaking === 'raise-heir'
                ? { amount, ...(heirName.trim() ? { heirName: heirName.trim() } : {}) }
                : {}),
              ...(undertaking === 'recount-story' && from && to
                ? { featureFrom: from, featureTo: to }
                : {}),
              ...(undertaking === 'write-a-song' ? { songKind, songTitle: songTitle.trim() } : {}),
            },
          }).then(() => {
            setFree(false);
            setSongTitle('');
          }, ignore);
        }}
      >
        <SelectField
          label={t('tor.fellowship.undertaking.which')}
          value={undertaking}
          onChange={(e) => {
            const next = TOR_UNDERTAKINGS.find((u) => u === e.target.value);
            if (next) setUndertaking(next);
          }}
        >
          {TOR_UNDERTAKINGS.map((u) => (
            <option key={u} value={u}>
              {name('undertakings', u)}
              {TOR_UNDERTAKING_DATA[u].yule ? ` · ${t('tor.fellowship.undertaking.yuleOnly')}` : ''}
            </option>
          ))}
        </SelectField>
        <p className="text-xs text-muted">{description('undertakings', undertaking)}</p>
        {freeAvailable && data.free ? (
          <Checkbox
            label={t('tor.fellowship.undertaking.free', { calling: name('callings', data.free) })}
            checked={free}
            onChange={(e) => {
              setFree(e.target.checked);
            }}
          />
        ) : null}
        {needsHero ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{t('tor.fellowship.undertaking.hero')}</p>
            <HeroPicker company={company} value={hero?.id ?? ''} onChange={setHeroId} />
          </div>
        ) : null}
        {undertaking === 'meet-patron' ? (
          <SelectField
            label={t('tor.fellowship.undertaking.patron')}
            value={patron}
            onChange={(e) => {
              const next = TOR_PATRONS.find((p) => p === e.target.value);
              if (next) setPatron(next);
            }}
          >
            {TOR_PATRONS.map((p) => (
              <option key={p} value={p}>
                {name('patrons', p)}
              </option>
            ))}
          </SelectField>
        ) : null}
        {undertaking === 'raise-heir' && hero ? (
          <>
            <TextField
              label={t('tor.fellowship.undertaking.heirName')}
              placeholder={knownHeir}
              value={heirName}
              maxLength={80}
              onChange={(e) => {
                setHeirName(e.target.value);
              }}
            />
            <Stepper
              label={t('tor.fellowship.undertaking.amount')}
              value={amount}
              min={1}
              max={TOR_HEIR_STEP}
              onChange={setAmount}
            />
            <p className="text-xs text-muted">
              {t('tor.fellowship.undertaking.reserve', {
                reserve,
                max: TOR_HEIR_MAX,
                treasure: hero.state.treasure,
                adventure: hero.state.adventurePoints,
              })}
            </p>
          </>
        ) : null}
        {undertaking === 'recount-story' && hero ? (
          <>
            <SelectField
              label={t('tor.fellowship.undertaking.featureFrom')}
              value={from}
              onChange={(e) => {
                const next = hero.sheet.features.find((f) => f === e.target.value);
                if (next) setFeatureFrom(next);
              }}
            >
              {hero.sheet.features.map((f) => (
                <option key={f} value={f}>
                  {name('features', f)}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={t('tor.fellowship.undertaking.featureTo')}
              value={to}
              onChange={(e) => {
                const next = featureOptions.find((f) => f === e.target.value);
                if (next) setFeatureTo(next);
              }}
            >
              {featureOptions.map((f) => (
                <option key={f} value={f}>
                  {name('features', f)}
                </option>
              ))}
            </SelectField>
          </>
        ) : null}
        {undertaking === 'heal-scars' && hero ? (
          <p className="text-xs text-muted">
            {t('tor.fellowship.undertaking.scars', {
              count: hero.state.shadowScars,
              cost: TOR_HEAL_SCARS_COST,
              adventure: hero.state.adventurePoints,
            })}
          </p>
        ) : null}
        {undertaking === 'write-a-song' ? (
          <>
            <SelectField
              label={t('tor.fellowship.undertaking.songKind')}
              value={songKind}
              onChange={(e) => {
                const next = TOR_SONG_KINDS.find((k) => k === e.target.value);
                if (next) setSongKind(next);
              }}
            >
              {TOR_SONG_KINDS.map((k) => (
                <option key={k} value={k}>
                  {name('songKinds', k)}
                </option>
              ))}
            </SelectField>
            <p className="text-xs text-muted">{description('songKinds', songKind)}</p>
            <TextField
              label={t('tor.fellowship.undertaking.songTitle')}
              value={songTitle}
              maxLength={80}
              onChange={(e) => {
                setSongTitle(e.target.value);
              }}
            />
          </>
        ) : null}
        <Problem code={code} />
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          disabled={pending || code !== null || missing}
        >
          {t('tor.fellowship.undertaking.submit')}
        </Button>
      </form>
    </Section>
  );
}

// ── Canciones ──────────────────────────────────────────────────────────────

/** Canciones de la Compañía: cada una se canta una vez por aventura (tirada de CANTAR). */
export function SongList({ company, compact = false }: { company: TorCompany; compact?: boolean }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const toast = useToast();
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: (songs: TorCompany['songs']) =>
      api('updateTorCompany', { params: { campaignId: company.campaignId }, body: { songs } }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
    },
    onError: toast.fail,
  });
  if (compact && company.songs.length === 0) return null;
  const list = (
    <>
      {company.songs.length === 0 ? (
        <p className="text-sm text-muted">{t('tor.songs.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {company.songs.map((song, index) => (
            <li
              key={`${song.kind}-${song.title}`}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className={cx('min-w-0', song.used && 'text-muted line-through')}>
                «{song.title}»{' '}
                <span className="text-xs text-muted">{name('songKinds', song.kind)}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={update.isPending}
                aria-pressed={song.used}
                onClick={() => {
                  update.mutate(
                    company.songs.map((s, i) => (i === index ? { ...s, used: !s.used } : s)),
                  );
                }}
              >
                {song.used ? t('tor.songs.sung') : t('tor.songs.sing')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">{t('tor.songs.hint')}</p>
    </>
  );
  if (compact) {
    return (
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t('tor.songs.title')}
        </h3>
        {list}
      </div>
    );
  }
  return <Section title={t('tor.songs.title')}>{list}</Section>;
}
