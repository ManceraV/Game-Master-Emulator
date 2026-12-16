/**
 * Consejos de The One Ring en la Mesa (docs/07 §Consejos): el panel «Consejo» y su aviso. Empezar
 * (qué piden, Resistencia y actitud; si la mesa duda, dos opciones y la Tabla de Respuestas), la
 * Presentación del portavoz, las tiradas de Interacción con su contador de éxitos y tiempo, y el
 * final: si se acaba el tiempo con algún éxito, la mesa elige fracaso o éxito con pesar.
 *
 * Cada tirada deja su tarjeta en el registro; el éxito y el desastre cierran el consejo solos.
 */
import {
  ATTITUDE_DICE,
  COUNCIL_INTERACTION_SKILLS,
  COUNCIL_INTRODUCTION_SKILLS,
  skillRoll,
  TOR_ATTITUDES,
  TOR_RESISTANCES,
  TOR_SKILLS,
  type TorAttitude,
  type TorResistance,
} from '@gme/engine';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, cx, Dialog, SelectField, TextField } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { safeExplain } from '../../lib/plain-safe.ts';
import type { TorCompany } from '../../lib/types.ts';
import { OptionCard, useTorNames } from '../../tor/ui.tsx';
import { SongList } from './fellowship-panel.tsx';
import { HeroPicker, type TorRun } from './tor-tools.tsx';

const ignore = () => undefined;

type Council = NonNullable<TorCompany['council']>;
type Skill = (typeof TOR_SKILLS)[number];

interface PlayProps {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}

/** Se acabó el tiempo sin llegar a la Resistencia: la mesa elige cómo termina. */
const timeUp = (c: Council) =>
  c.timeLimit !== null && c.attempts >= c.timeLimit && c.successes < c.resistance;

// ── Aviso en la Mesa ───────────────────────────────────────────────────────

export function CouncilBanner({ company, onOpen }: { company: TorCompany; onOpen: () => void }) {
  const { t } = useTranslation();
  const c = company.council;
  if (!c) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/60 bg-accent/5 px-3 py-2">
      <p className="text-sm font-semibold">
        <span aria-hidden="true" className="mr-1.5 text-accent">
          ⚜
        </span>
        {c.timeLimit === null
          ? t('tor.council.bannerIntro', { goal: c.goal })
          : timeUp(c)
            ? t('tor.council.bannerTimeUp', { goal: c.goal })
            : t('tor.council.banner', {
                goal: c.goal,
                successes: c.successes,
                resistance: c.resistance,
              })}
      </p>
      <Button size="sm" variant="primary" aria-haspopup="dialog" onClick={onOpen}>
        {t('tor.council.open')}
      </Button>
    </div>
  );
}

// ── Diálogo ────────────────────────────────────────────────────────────────

export function CouncilDialog({
  open,
  onClose,
  ...props
}: PlayProps & { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { run } = props;
  const [last, setLast] = useState<readonly string[]>([]);
  /** Cada paso deja su resultado a la vista; al terminar el consejo, el panel se cierra. */
  const act = useCallback<TorRun>(
    async (name, args) => {
      const response = await run(name, args);
      setLast(response.events.map((e) => safeExplain(e, locale)));
      if (name !== 'torCouncilStart' && !response.company.council) {
        setLast([]);
        onClose();
      }
      return response;
    },
    [run, locale, onClose],
  );
  const council = props.company.council;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      placement="side"
      title={council ? t('tor.council.title') : t('tor.council.startTitle')}
    >
      <div className="flex flex-col gap-4">
        {last.length > 0 && council ? (
          <div aria-live="polite" className="rounded-lg border border-line bg-raised px-3 py-2">
            {last.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </div>
        ) : null}
        {council ? (
          <CouncilPanel {...props} run={act} council={council} />
        ) : (
          <StartForm {...props} run={act} />
        )}
      </div>
    </Dialog>
  );
}

// ── Empezar ────────────────────────────────────────────────────────────────

/** Una opción o, si la mesa duda, la probable y la otra (la Tabla de Respuestas decide). */
function Choice<T extends string | number>({
  label,
  options,
  value,
  other,
  unsure,
  onValue,
  onOther,
  onUnsure,
  title,
  hint,
}: {
  label: string;
  options: readonly T[];
  value: T;
  other: T;
  unsure: boolean;
  onValue: (v: T) => void;
  onOther: (v: T) => void;
  onUnsure: (on: boolean) => void;
  title: (v: T) => ReactNode;
  hint: (v: T) => ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div
        role="radiogroup"
        aria-label={unsure ? `${label} · ${t('tor.council.likely')}` : label}
        className="grid gap-2 sm:grid-cols-3"
      >
        {options.map((o) => (
          <OptionCard
            key={String(o)}
            selected={value === o}
            onSelect={() => {
              onValue(o);
              if (o === other) onOther(options.find((x) => x !== o) ?? o);
            }}
            title={title(o)}
          >
            {hint(o)}
          </OptionCard>
        ))}
      </div>
      <Checkbox
        label={t('tor.council.unsure')}
        hint={t('tor.council.unsureHint')}
        checked={unsure}
        onChange={(e) => {
          onUnsure(e.target.checked);
        }}
      />
      {unsure ? (
        <div
          role="radiogroup"
          aria-label={`${label} · ${t('tor.council.other')}`}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="text-sm text-muted">{t('tor.council.other')}</span>
          {options
            .filter((o) => o !== value)
            .map((o) => (
              <button
                key={String(o)}
                type="button"
                role="radio"
                aria-checked={other === o}
                onClick={() => {
                  onOther(o);
                }}
                className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
              >
                {title(o)}
              </button>
            ))}
        </div>
      ) : null}
    </fieldset>
  );
}

function StartForm({ company, adventureId, run, pending }: PlayProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const [goal, setGoal] = useState('');
  const [audience, setAudience] = useState('');
  const [resistance, setResistance] = useState<TorResistance>(3);
  const [otherResistance, setOtherResistance] = useState<TorResistance>(6);
  const [resistanceUnsure, setResistanceUnsure] = useState(false);
  const [attitude, setAttitude] = useState<TorAttitude>('open');
  const [otherAttitude, setOtherAttitude] = useState<TorAttitude>('reluctant');
  const [attitudeUnsure, setAttitudeUnsure] = useState(false);
  const blocked = company.combat
    ? t('tor.council.inCombat')
    : company.fellowshipPhase || company.phase === 'fellowship'
      ? t('tor.council.inFellowship')
      : company.heroes.length === 0
        ? t('tor.roll.noHeroes')
        : null;
  // Si la opción «otra» coincide con la elegida, se toma la siguiente.
  const pick = <T,>(options: readonly T[], value: T, other: T): T =>
    other === value ? (options.find((o) => o !== value) ?? other) : other;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torCouncilStart', {
          params: { adventureId },
          body: {
            goal: goal.trim(),
            ...(audience.trim() ? { audience: audience.trim() } : {}),
            resistance: resistanceUnsure
              ? {
                  likely: resistance,
                  other: pick(TOR_RESISTANCES, resistance, otherResistance),
                }
              : resistance,
            attitude: attitudeUnsure
              ? { likely: attitude, other: pick(TOR_ATTITUDES, attitude, otherAttitude) }
              : attitude,
          },
        }).then(ignore, ignore);
      }}
    >
      <p className="text-sm text-muted">{t('tor.council.explain')}</p>
      <TextField
        label={t('tor.council.goal')}
        placeholder={t('tor.council.goalPlaceholder')}
        value={goal}
        maxLength={300}
        required
        onChange={(e) => {
          setGoal(e.target.value);
        }}
      />
      <TextField
        label={t('tor.council.audience')}
        placeholder={t('tor.council.audiencePlaceholder')}
        value={audience}
        maxLength={120}
        onChange={(e) => {
          setAudience(e.target.value);
        }}
      />
      <Choice
        label={t('tor.council.resistance')}
        options={TOR_RESISTANCES}
        value={resistance}
        other={otherResistance}
        unsure={resistanceUnsure}
        onValue={setResistance}
        onOther={setOtherResistance}
        onUnsure={setResistanceUnsure}
        title={(r) => `${name('councilResistances', String(r))} · ${String(r)}`}
        hint={(r) => description('councilResistances', String(r))}
      />
      <Choice
        label={t('tor.council.attitude')}
        options={TOR_ATTITUDES}
        value={attitude}
        other={otherAttitude}
        unsure={attitudeUnsure}
        onValue={setAttitude}
        onOther={setOtherAttitude}
        onUnsure={setAttitudeUnsure}
        title={(a) => name('councilAttitudes', a)}
        hint={(a) => description('councilAttitudes', a)}
      />
      {blocked ? <p className="text-sm text-no">{blocked}</p> : null}
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || blocked !== null || goal.trim() === ''}
      >
        {t('tor.council.start')}
      </Button>
    </form>
  );
}

// ── En curso ───────────────────────────────────────────────────────────────

function Meter({ council }: { council: Council }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const percent = Math.min(100, Math.round((council.successes / council.resistance) * 100));
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-accent/50 bg-accent/5 px-3 py-3">
      <h3 className="font-display text-lg font-semibold">{council.goal}</h3>
      <p className="-mt-1 text-sm text-muted">
        {council.audience
          ? t('tor.council.before', {
              audience: council.audience,
              attitude: name('councilAttitudes', council.attitude).toLowerCase(),
            })
          : t('tor.council.attitudeOnly', {
              attitude: name('councilAttitudes', council.attitude).toLowerCase(),
            })}
      </p>
      <div
        role="meter"
        aria-label={t('tor.council.successes')}
        aria-valuemin={0}
        aria-valuemax={council.resistance}
        aria-valuenow={Math.min(council.successes, council.resistance)}
        aria-valuetext={t('tor.council.meter', {
          successes: council.successes,
          resistance: council.resistance,
        })}
        className="h-2 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full bg-accent" style={{ width: `${String(percent)}%` }} />
      </div>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <span className="font-semibold">
          {t('tor.council.meter', {
            successes: council.successes,
            resistance: council.resistance,
          })}
        </span>
        <span className="text-muted">
          {council.timeLimit === null
            ? t('tor.council.timePending')
            : t('tor.council.time', { attempts: council.attempts, timeLimit: council.timeLimit })}
        </span>
      </p>
      {council.introductionFailed ? (
        <p className="text-sm text-no">{t('tor.council.failedIntro')}</p>
      ) : null}
    </section>
  );
}

function CouncilPanel({ council, ...props }: PlayProps & { council: Council }) {
  const { t } = useTranslation();
  const over = timeUp(council);
  return (
    <>
      <Meter council={council} />
      {over ? (
        <TimeUpForm {...props} council={council} />
      ) : (
        // Al pasar de la Presentación a la Interacción cambian las habilidades sugeridas.
        <RollForm
          key={council.timeLimit === null ? 'introduction' : 'interaction'}
          {...props}
          council={council}
        />
      )}
      <SongList company={props.company} compact />
      {over ? null : <Withdraw {...props} />}
      <p className="text-xs text-muted">{t('tor.council.milestoneHint')}</p>
    </>
  );
}

const BONUSES = [0, 1, 2] as const;

function RollForm({
  company,
  adventureId,
  run,
  pending,
  council,
}: PlayProps & { council: Council }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const introduction = council.timeLimit === null;
  const suggested = introduction ? COUNCIL_INTRODUCTION_SKILLS : COUNCIL_INTERACTION_SKILLS;
  const [heroId, setHeroId] = useState(
    (introduction ? null : council.spokespersonId) ?? company.heroes[0]?.id ?? '',
  );
  const [skill, setSkill] = useState<Skill>(suggested[0] ?? 'persuade');
  const [bonus, setBonus] = useState<(typeof BONUSES)[number]>(0);
  const [spendHope, setSpendHope] = useState(false);
  const [intent, setIntent] = useState('');
  const hero = company.heroes.find((h) => h.id === heroId) ?? company.heroes[0];
  if (!hero) return <p className="text-sm text-muted">{t('tor.roll.noHeroes')}</p>;
  const roll = skillRoll(hero.sheet, skill);
  const attitudeDice = introduction ? 0 : ATTITUDE_DICE[council.attitude];
  const dice = Math.max(0, roll.dice + attitudeDice + bonus + (spendHope ? 1 : 0));
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torRoll', {
          params: { adventureId },
          body: {
            heroId: hero.id,
            kind: 'skill',
            skill,
            council: true,
            modifierDice: bonus,
            spendHope: spendHope && hero.state.hope > 0,
            ...(intent.trim() ? { intent: intent.trim() } : {}),
          },
        }).then(() => {
          setIntent('');
          setSpendHope(false);
          setBonus(0);
        }, ignore);
      }}
    >
      <section className="flex flex-col gap-1">
        <h3 className="font-display text-base font-semibold">
          {introduction ? t('tor.council.introductionTitle') : t('tor.council.interactionTitle')}
        </h3>
        <p className="text-xs text-muted">
          {introduction ? t('tor.council.introductionHint') : t('tor.council.interactionHint')}
        </p>
      </section>
      <HeroPicker company={company} value={hero.id} onChange={setHeroId} />
      <SelectField
        label={t('tor.council.skill')}
        value={skill}
        onChange={(e) => {
          const next = TOR_SKILLS.find((s) => s === e.target.value);
          if (next) setSkill(next);
        }}
      >
        <optgroup label={t('tor.council.suggested')}>
          {suggested.map((s) => (
            <option key={s} value={s}>
              {`${hero.sheet.skills[s].favoured ? '◆ ' : ''}${name('skills', s)} (${String(hero.sheet.skills[s].rank)})`}
            </option>
          ))}
        </optgroup>
        <optgroup label={t('tor.council.others')}>
          {TOR_SKILLS.filter((s) => !suggested.includes(s)).map((s) => (
            <option key={s} value={s}>
              {`${hero.sheet.skills[s].favoured ? '◆ ' : ''}${name('skills', s)} (${String(hero.sheet.skills[s].rank)})`}
            </option>
          ))}
        </optgroup>
      </SelectField>
      <TextField
        label={t('tor.council.speech')}
        placeholder={t('tor.council.speechPlaceholder')}
        value={intent}
        maxLength={300}
        onChange={(e) => {
          setIntent(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('tor.council.bonus')}</legend>
        <div role="radiogroup" aria-label={t('tor.council.bonus')} className="flex flex-wrap gap-2">
          {BONUSES.map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={bonus === b}
              onClick={() => {
                setBonus(b);
              }}
              className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
            >
              {t(`tor.council.bonus${String(b) as '0' | '1' | '2'}`)}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{t('tor.council.bonusHint')}</p>
      </fieldset>
      <Checkbox
        label={t('tor.roll.spendHope')}
        hint={
          hero.state.hope > 0
            ? `${t('tor.company.hope')} ${String(hero.state.hope)}/${String(hero.sheet.maxHope)}`
            : t('tor.roll.noHope')
        }
        disabled={hero.state.hope <= 0}
        checked={spendHope && hero.state.hope > 0}
        onChange={(e) => {
          setSpendHope(e.target.checked);
        }}
      />
      <div className="rounded-lg border border-line bg-raised px-3 py-2 text-sm">
        <p className="font-semibold">
          {t('tor.council.pool', { skill: name('skills', skill), dice, tn: roll.tn })}
        </p>
        {attitudeDice !== 0 ? (
          <p className="text-xs text-muted">
            {attitudeDice > 0 ? t('tor.council.friendlyDie') : t('tor.council.reluctantDie')}
          </p>
        ) : null}
      </div>
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {introduction ? t('tor.council.introduce') : t('tor.council.speak')}
      </Button>
    </form>
  );
}

function TimeUpForm({ adventureId, run, pending, council }: PlayProps & { council: Council }) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<'failure' | 'woe'>('failure');
  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-no/50 px-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torCouncilEnd', { params: { adventureId }, body: { choice } }).then(
          ignore,
          ignore,
        );
      }}
    >
      <h3 className="font-display text-base font-semibold">{t('tor.council.timeUpTitle')}</h3>
      <p className="-mt-1 text-sm">
        {t('tor.council.timeUpHint', {
          successes: council.successes,
          resistance: council.resistance,
        })}
      </p>
      <div
        role="radiogroup"
        aria-label={t('tor.council.timeUpTitle')}
        className="grid grid-cols-2 gap-2"
      >
        {(['failure', 'woe'] as const).map((c) => (
          <OptionCard
            key={c}
            selected={choice === c}
            onSelect={() => {
              setChoice(c);
            }}
            title={t(`tor.council.${c}`)}
          >
            {t(`tor.council.${c}Hint`)}
          </OptionCard>
        ))}
      </div>
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {t('tor.council.choose')}
      </Button>
    </form>
  );
}

function Withdraw({ adventureId, run, pending }: PlayProps) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className={cx('flex flex-col gap-2', confirming && 'rounded-lg border border-line p-3')}>
      {confirming ? (
        <>
          <p className="text-sm">{t('tor.council.withdrawConfirm')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={pending}
              onClick={() => {
                void run('torCouncilEnd', { params: { adventureId }, body: {} }).then(
                  ignore,
                  ignore,
                );
              }}
            >
              {t('tor.council.withdraw')}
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
        </>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          title={t('tor.council.withdrawHint')}
          onClick={() => {
            setConfirming(true);
          }}
        >
          {t('tor.council.withdraw')}
        </Button>
      )}
    </div>
  );
}
