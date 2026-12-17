/**
 * Panel de combate de The One Ring en la Mesa (docs/07 §9). Sin combate, el formulario para empezar
 * uno; con combate, qué toca ahora, el escenario 2D y los controles: postura de cada héroe, ataque,
 * tarea de su postura o huida, turno de los enemigos (todos o uno), ronda siguiente y final.
 *
 * Cada acción es una jugada que pasa por `runTor`, así que el feed y la Compañía se actualizan como
 * con el resto de tiradas. Cada control lleva una frase llana de lo que hace, para quien no conoce
 * las reglas; las reglas exactas siguen a un clic.
 */
import {
  skillRoll,
  TOR_COMBAT_OUTCOMES,
  TOR_COMBAT_TASKS,
  TOR_STANCE_DATA,
  TOR_TASK_SKILLS,
  TOR_WEAPON_DATA,
  type TorCombatOutcome,
  type TorCombatTask,
  type TorHeroSpecial,
  type TorSkill,
  type TorStance,
} from '@gme/engine';
import { type ReactNode, type SubmitEvent, useCallback, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Checkbox, cx, Dialog, SelectField } from '../../components/ui.tsx';
import { useLocale } from '../../i18n/index.ts';
import { safeExplain } from '../../lib/plain-safe.ts';
import type { OracleEvent, TorCompany, TorHero } from '../../lib/types.ts';
import { CombatStageView } from '../../three/combat/combat-board.tsx';
import { foeName } from '../../tor/names.ts';
import { ConditionBadges, useTorNames } from '../../tor/ui.tsx';
import { StanceGuide, StancePicker } from './combat-stance.tsx';
import { CombatStartForm } from './combat-start.tsx';
import {
  type AttackWeapon,
  attackSpecials,
  attackTn,
  attackWeapons,
  type CombatFoe,
  type CombatHeroStatus,
  type CombatStep,
  canEscape,
  combatStageState,
  combatStep,
  defaultTarget,
  hasRangedWeapon,
  hasShield,
  heroFightState,
  isRangedStance,
  isRecovering,
  isStanding,
  isStrider,
  isVersatile,
  roundProgress,
  stanceChangeProblem,
  stanceTasks,
  suggestedOutcome,
  type TorCombat,
  weaponInjury,
} from './combat-state.ts';
import { Bar } from './company-panel.tsx';
import { RollHelp, useRollHelp } from './roll-help.tsx';
import type { TorRun } from './tor-tools.tsx';
import { secondaryVirtue } from './virtue-state.ts';

const ignore = () => undefined;

/** Lo que comparten todas las piezas del panel. */
interface Ctx {
  company: TorCompany;
  combat: TorCombat;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}

/** Defensa elegida para el turno de los enemigos: quién retrocede y quién gasta Esperanza. */
interface Defense {
  knockback: readonly string[];
  protectionHope: readonly string[];
}

// ── Diálogo y aviso en la Mesa ─────────────────────────────────────────────

const NOTHING_VEILED: ReadonlySet<string> = new Set();

export function CombatDialog({
  open,
  onClose,
  company,
  events,
  veiled = NOTHING_VEILED,
  adventureId,
  run,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  company: TorCompany;
  /** Registro de la aventura: dice quién ha actuado ya en esta ronda. */
  events: readonly OracleEvent[];
  /** Eventos cuyos dados 3D aún ruedan (docs/09): su resultado no se adelanta. */
  veiled?: ReadonlySet<string>;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [last, setLast] = useState<{ ids: readonly string[]; lines: readonly string[] }>({
    ids: [],
    lines: [],
  });
  /** Cada jugada, además, deja su resultado a la vista dentro del panel. */
  const act = useCallback<TorRun>(
    async (name, args) => {
      const response = await run(name, args);
      setLast({
        ids: response.events.map((e) => e.id),
        lines: response.events.map((e) => safeExplain(e, locale)),
      });
      return response;
    },
    [run, locale],
  );
  const combat = company.combat;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      placement="side"
      title={combat ? t('tor.combat.titleRound', { round: combat.round }) : t('tor.combat.title')}
    >
      {combat ? (
        <CombatPanel
          ctx={{ company, combat, adventureId, run: act, pending }}
          events={events}
          veiled={veiled}
          last={last.lines}
          rolling={last.ids.some((id) => veiled.has(id))}
          onEnded={onClose}
        />
      ) : (
        <CombatStartForm company={company} adventureId={adventureId} run={act} pending={pending} />
      )}
    </Dialog>
  );
}

/** Aviso en la Mesa mientras hay un combate en curso. */
export function CombatBanner({ company, onOpen }: { company: TorCompany; onOpen: () => void }) {
  const { t } = useTranslation();
  const combat = company.combat;
  if (!combat) return null;
  const count = combat.foes.filter((f) => f.status === 'active').length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-no/60 bg-no/5 px-3 py-2">
      <p className="text-sm font-semibold">
        <span aria-hidden="true" className="mr-1.5 text-no">
          ⚔
        </span>
        {t('tor.combat.banner', { round: combat.round, count })}
      </p>
      <Button size="sm" variant="primary" aria-haspopup="dialog" onClick={onOpen}>
        {t('tor.combat.open')}
      </Button>
    </div>
  );
}

// ── Piezas comunes ─────────────────────────────────────────────────────────

/** Botón de acción con su frase: el nombre accesible es solo el título. */
function ActionButton({
  icon,
  title,
  hint,
  expanded,
  disabled = false,
  onClick,
}: {
  icon?: string;
  title: string;
  hint: string;
  expanded: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      aria-label={title}
      aria-describedby={hintId}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'gme-card flex min-w-0 flex-col items-start gap-0.5 px-3 py-2 text-left transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line',
        expanded && 'border-accent bg-raised ring-1 ring-accent',
      )}
    >
      <span className="font-semibold">
        {icon ? (
          <span aria-hidden="true" className="mr-1.5 text-accent">
            {icon}
          </span>
        ) : null}
        {title}
      </span>
      <span id={hintId} className="text-xs leading-snug text-muted">
        {hint}
      </span>
    </button>
  );
}

function FormBox({
  onSubmit,
  children,
}: {
  onSubmit: (event: SubmitEvent) => void;
  children: ReactNode;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-lg border border-line bg-bg/50 px-3 py-3"
    >
      {children}
    </form>
  );
}

function FormButtons({
  submit,
  disabled,
  onCancel,
}: {
  submit: string;
  disabled: boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" onClick={onCancel}>
        {t('tor.combat.cancel')}
      </Button>
      <Button type="submit" variant="primary" disabled={disabled}>
        {submit}
      </Button>
    </div>
  );
}

/** Casilla de gastar Esperanza: explica por qué no se puede, si no se puede. */
function HopeCheckbox({
  label,
  hero,
  status,
  checked,
  onChange,
}: {
  label: string;
  hero: TorHero;
  status: CombatHeroStatus;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation();
  const blocked = status.daunted
    ? t('tor.combat.attack.daunted')
    : hero.state.hope <= 0
      ? t('tor.combat.attack.noHope')
      : null;
  return (
    <Checkbox
      label={label}
      hint={
        blocked ??
        `${t('tor.company.hope')} ${String(hero.state.hope)}/${String(hero.sheet.maxHope)}`
      }
      disabled={blocked !== null}
      checked={checked && blocked === null}
      onChange={(e) => {
        onChange(e.target.checked);
      }}
    />
  );
}

const canSpendHope = (hero: TorHero, status: CombatHeroStatus) =>
  !status.daunted && hero.state.hope > 0;

/** La Virtud y la Esperanza de un ataque o de una tarea de combate. */
function useCombatHelp(
  combat: TorCombat,
  hero: TorHero,
  status: CombatHeroStatus,
  skill: TorSkill | null,
) {
  const { t } = useTranslation();
  return useRollHelp({
    hero,
    kind: skill === null ? 'combat' : 'skill',
    dark: combat.darkness,
    moment: {
      attack: skill === null,
      skill,
      scene: 'combat',
      phase: 'adventuring',
      forward: status.stance === 'forward',
      round: combat.round,
      cramped: combat.cramped,
    },
    inspired: combat.inspiredRound === combat.round ? t('tor.virtue.companyInspired') : null,
    blocked: status.daunted ? t('tor.combat.attack.daunted') : null,
  });
}

// ── Qué toca ahora y lo último que pasó ────────────────────────────────────

function NowBox({
  ctx,
  step,
  onFoesTurn,
  onNextRound,
  onEnd,
}: {
  ctx: Ctx;
  step: CombatStep | null;
  onFoesTurn: () => void;
  onNextRound: () => void;
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const { company, combat, pending } = ctx;
  if (!step) return null;
  let text: string;
  let action: { label: string; run: () => void } | null = null;
  switch (step.step) {
    case 'hero': {
      const hero = company.heroes.find((h) => h.id === step.heroId);
      const stance = combat.heroes.find((s) => s.heroId === step.heroId)?.stance ?? 'open';
      text = step.first
        ? t('tor.combat.now.start', { round: combat.round })
        : t('tor.combat.now.hero', { hero: hero?.name ?? '', stance: name('stances', stance) });
      break;
    }
    case 'foes':
      text = t('tor.combat.now.foes');
      action = { label: t('tor.combat.foes.turn'), run: onFoesTurn };
      break;
    case 'round':
      text = t('tor.combat.now.round');
      action = { label: t('tor.combat.next.round'), run: onNextRound };
      break;
    case 'victory':
    case 'fallen':
      text = t(`tor.combat.now.${step.step}`);
      action = { label: t('tor.combat.next.end'), run: onEnd };
      break;
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-accent/60 bg-accent/5 px-3 py-2.5">
      <p className="text-sm font-semibold">
        <span aria-hidden="true" className="mr-1.5 text-accent">
          ▶
        </span>
        {text}
      </p>
      {action ? (
        <Button
          variant="primary"
          size="sm"
          className="self-start"
          disabled={pending}
          onClick={action.run}
        >
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}

function LastResult({ lines, rolling }: { lines: readonly string[]; rolling: boolean }) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cx(
        'rounded-lg border border-line bg-raised/60 px-3 py-2',
        lines.length === 0 && 'sr-only',
      )}
    >
      <p id={titleId} className="text-xs font-semibold tracking-wide text-muted uppercase">
        {t('tor.combat.last')}
      </p>
      {rolling ? (
        <p aria-hidden="true" className="mt-1 text-sm text-muted">
          {t('dice.rolling')}
        </p>
      ) : null}
      {/* Mientras ruedan los dados, el texto solo se oculta a la vista: el lector lo anuncia. */}
      <div role="status" className={cx(rolling && 'sr-only')}>
        <ul className="mt-1 flex flex-col gap-0.5 text-sm">
          {lines.map((line, index) => (
            // Un mismo texto puede repetirse (dos ataques iguales): la posición lo distingue.
            <li key={`${String(index)}-${line}`}>{line}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ── Héroes ─────────────────────────────────────────────────────────────────

type HeroMode = 'stance' | 'attack' | 'escape' | TorCombatTask;

const isTask = (mode: HeroMode | null): mode is TorCombatTask =>
  TOR_COMBAT_TASKS.some((task) => task === mode);

/** Iconos que se pueden ordenar; a partir del cuarto decide la app. */
const MAX_ICON_PICKS = 3;

/**
 * En qué gastar los iconos del ataque, por orden. Se elige antes de tirar, así la tirada se resuelve
 * de una vez; con «automático», la app busca el Golpe Perforante o, si no, el que más daño hace.
 */
function IconPicker({
  options,
  picks,
  onChange,
}: {
  options: readonly TorHeroSpecial[];
  picks: readonly TorHeroSpecial[];
  onChange: (picks: TorHeroSpecial[]) => void;
}) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const slots = Math.min(MAX_ICON_PICKS, picks.length + 1);
  return (
    <details className="rounded-lg border border-line px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">
        {t('tor.combat.attack.icons')}
        <span className="font-normal text-muted">
          {' · '}
          {picks.length === 0
            ? t('tor.combat.attack.iconsAuto')
            : picks.map((p) => name('combatSpecials', p)).join(', ')}
        </span>
      </summary>
      <p className="mt-2 text-xs text-muted">{t('tor.combat.attack.iconsHint')}</p>
      <div className="mt-2 flex flex-col gap-2">
        {Array.from({ length: slots }, (_, i) => {
          const pick = picks[i];
          return (
            <SelectField
              key={i}
              label={t('tor.combat.attack.icon', { n: i + 1 })}
              {...(pick ? { hint: description('combatSpecials', pick) } : {})}
              value={pick ?? ''}
              onChange={(e) => {
                const next = options.find((o) => o === e.target.value);
                // Quitar uno quita también los que iban después.
                onChange([...picks.slice(0, i), ...(next ? [next, ...picks.slice(i + 1)] : [])]);
              }}
            >
              <option value="">{t('tor.combat.attack.iconsAuto')}</option>
              {options.map((o) => (
                <option key={o} value={o}>
                  {name('combatSpecials', o)}
                </option>
              ))}
            </SelectField>
          );
        })}
      </div>
    </details>
  );
}

function AttackForm({
  ctx,
  hero,
  status,
  onDone,
}: {
  ctx: Ctx;
  hero: TorHero;
  status: CombatHeroStatus;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { name, locale } = useTorNames();
  const { company, combat, adventureId, run, pending } = ctx;
  const active = combat.foes.filter((f) => f.status === 'active');
  const [foeId, setFoeId] = useState(() => defaultTarget(combat, hero.id)?.id ?? '');
  const [weapon, setWeapon] = useState<AttackWeapon | ''>('');
  const [volley, setVolley] = useState(false);
  const help = useCombatHelp(combat, hero, status, null);
  const [oneHanded, setOneHanded] = useState(false);
  const [icons, setIcons] = useState<readonly TorHeroSpecial[]>([]);
  const seized = status.seizedBy !== null;
  const canVolley =
    combat.round === 1 && !isRangedStance(status.stance) && !seized && hasRangedWeapon(hero);
  const weapons = attackWeapons(hero, status.stance, { volley: volley && canVolley, seized });
  const foe = active.find((f) => f.id === foeId) ?? defaultTarget(combat, hero.id);
  const heroName = (id: string) => company.heroes.find((h) => h.id === id)?.name ?? '';
  // A dos manos, si el arma lo admite y no lleva escudo (p. 47).
  const inUse = weapon === '' ? weapons : [weapon];
  const versatile = inUse.some(isVersatile);
  const shield = hasShield(hero, status);
  const twoHanded = !shield && !oneHanded;
  const ranged = isRangedStance(status.stance) || (volley && canVolley);
  const options = foe ? attackSpecials(hero, status, foe, inUse, { ranged, twoHanded }) : [];
  const picks = icons.filter((p) => options.includes(p));

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!foe) return;
    void run('torCombatAttack', {
      params: { adventureId },
      body: {
        heroId: hero.id,
        foeId: foe.id,
        ...(weapon === '' ? {} : { weapon }),
        ...(versatile ? { twoHanded } : {}),
        ...(picks.length > 0 ? { specials: picks } : {}),
        ...help.body,
        volley: volley && canVolley,
      },
    }).then(onDone, ignore);
  };

  return (
    <FormBox onSubmit={onSubmit}>
      <SelectField
        label={t('tor.combat.attack.target')}
        value={foe?.id ?? ''}
        onChange={(e) => {
          setFoeId(e.target.value);
        }}
      >
        {active.map((f) => (
          <option key={f.id} value={f.id}>
            {t('tor.combat.attack.targetLine', {
              name: foeName(f, locale),
              endurance: f.endurance,
              max: f.stats.endurance,
            })}
            {f.engagedWith === null
              ? ''
              : f.engagedWith === hero.id
                ? ` (${t('tor.combat.attack.engagedWithHim')})`
                : ` (${t('tor.combat.foes.engaged', { hero: heroName(f.engagedWith) })})`}
          </option>
        ))}
      </SelectField>
      {canVolley ? (
        <Checkbox
          label={t('tor.combat.attack.volley')}
          hint={t('tor.combat.attack.volleyHint')}
          checked={volley}
          onChange={(e) => {
            setVolley(e.target.checked);
            setWeapon('');
          }}
        />
      ) : null}
      {weapons.length > 0 ? (
        <SelectField
          label={t('tor.combat.attack.weapon')}
          value={weapon}
          onChange={(e) => {
            setWeapon(weapons.find((w) => w === e.target.value) ?? '');
          }}
        >
          <option value="">{t('tor.combat.attack.auto')}</option>
          {weapons.map((w) => (
            <option key={w} value={w}>
              {w === 'unarmed'
                ? t('tor.combat.attack.unarmed')
                : t('tor.combat.attack.weaponLine', {
                    name: name('weapons', w),
                    damage: TOR_WEAPON_DATA[w].damage,
                    injury: weaponInjury(w, twoHanded),
                  })}
            </option>
          ))}
        </SelectField>
      ) : (
        <p role="alert" className="text-sm text-no">
          {t('tor.combat.attack.noWeapons')}
        </p>
      )}
      {versatile ? (
        <Checkbox
          label={t('tor.combat.attack.twoHanded')}
          hint={
            shield ? t('tor.combat.attack.twoHandedShield') : t('tor.combat.attack.twoHandedHint')
          }
          disabled={shield}
          checked={twoHanded}
          onChange={(e) => {
            setOneHanded(!e.target.checked);
          }}
        />
      ) : null}
      <RollHelp fields={help.fields} />
      {weapons.length > 0 ? (
        <IconPicker options={options} picks={picks} onChange={setIcons} />
      ) : null}
      {foe ? (
        <p className="text-sm font-semibold">
          {t('tor.combat.attack.tn', {
            tn: attackTn(hero, foe),
            strength: hero.sheet.tn.strength,
            parry: foe.stats.parry,
          })}
        </p>
      ) : null}
      <p className="text-xs text-muted">{t('tor.combat.attack.howItWorks')}</p>
      <FormButtons
        submit={t('tor.combat.attack.submit')}
        disabled={pending || !foe || weapons.length === 0}
        onCancel={onDone}
      />
    </FormBox>
  );
}

function TaskForm({
  ctx,
  hero,
  status,
  task,
  onDone,
}: {
  ctx: Ctx;
  hero: TorHero;
  status: CombatHeroStatus;
  task: TorCombatTask;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const { company, combat, adventureId, run, pending } = ctx;
  const skills = TOR_TASK_SKILLS[task];
  const [skill, setSkill] = useState<TorSkill>(skills[0]);
  const help = useCombatHelp(combat, hero, status, skill);
  const [extra, setExtra] = useState<boolean | null>(null);
  const companions = company.heroes.filter((h) => {
    const s = combat.heroes.find((x) => x.heroId === h.id);
    return (
      h.id !== hero.id &&
      s !== undefined &&
      TOR_STANCE_DATA[s.stance].kind === 'close' &&
      isStanding(company, h.id)
    );
  });
  const trolls = combat.foes.filter(
    (f) => f.status === 'active' && f.stats.abilities.includes('dull-witted'),
  );
  const [targetId, setTargetId] = useState(companions[0]?.id ?? '');
  const [trollId, setTrollId] = useState(trolls[0]?.id ?? '');
  const line = skillRoll(hero.sheet, skill);
  const rallyUsed = task === 'rally-comrades' && combat.rallyUsedRound === combat.round;
  const noCompanion = task === 'protect-companion' && companions.length === 0;
  // Una Virtud puede dejarle hacerla además de atacar; si solo vale una vez por combate, lo decide él.
  const allows = secondaryVirtue(
    company,
    hero.id,
    task,
    task === 'protect-companion' ? targetId : undefined,
  );
  const onceOnly = allows === 'baruk-khazad' || allows === 'royalty-revealed';
  const secondary = allows !== null && (extra ?? !onceOnly);

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void run('torCombatTask', {
      params: { adventureId },
      body: {
        heroId: hero.id,
        task,
        skill,
        ...help.body,
        secondary,
        ...(task === 'protect-companion' && targetId ? { targetHeroId: targetId } : {}),
        ...(task === 'dull-witted' && trollId ? { foeId: trollId } : {}),
      },
    }).then(onDone, ignore);
  };

  return (
    <FormBox onSubmit={onSubmit}>
      <p className="text-xs text-muted">{description('combatTasks', task)}</p>
      {skills.length > 1 ? (
        <SelectField
          label={t('tor.combat.task.skill')}
          value={skill}
          onChange={(e) => {
            const next = skills.find((s) => s === e.target.value);
            if (next) setSkill(next);
          }}
        >
          {skills.map((s) => (
            <option key={s} value={s}>
              {name('skills', s)}
            </option>
          ))}
        </SelectField>
      ) : null}
      <p className="text-sm font-semibold">
        {t('tor.combat.task.roll', {
          skill: name('skills', skill),
          tn: line.tn,
          count: line.dice,
        })}
      </p>
      {task === 'protect-companion' ? (
        companions.length > 0 ? (
          <SelectField
            label={t('tor.combat.task.companion')}
            value={targetId}
            onChange={(e) => {
              setTargetId(e.target.value);
            }}
          >
            {companions.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </SelectField>
        ) : (
          <p role="alert" className="text-sm text-no">
            {t('tor.combat.task.noCompanion')}
          </p>
        )
      ) : null}
      {task === 'dull-witted' && trolls.length > 1 ? (
        <SelectField
          label={t('tor.combat.task.troll')}
          value={trollId}
          onChange={(e) => {
            setTrollId(e.target.value);
          }}
        >
          {trolls.map((f) => (
            <option key={f.id} value={f.id}>
              {foeName(f, locale)}
            </option>
          ))}
        </SelectField>
      ) : null}
      {rallyUsed ? (
        <p role="alert" className="text-sm text-no">
          {t('tor.combat.task.rallyUsed')}
        </p>
      ) : null}
      {allows ? (
        <Checkbox
          label={t('tor.combat.task.secondary')}
          hint={
            allows === 'royalty-revealed'
              ? t('tor.combat.task.secondaryRoyalty', { virtue: name('virtues', allows) })
              : onceOnly
                ? t('tor.combat.task.secondaryOnce', { virtue: name('virtues', allows) })
                : t('tor.combat.task.secondaryHint', { virtue: name('virtues', allows) })
          }
          checked={secondary}
          onChange={(e) => {
            setExtra(e.target.checked);
          }}
        />
      ) : null}
      <RollHelp fields={help.fields} />
      <FormButtons
        submit={t('tor.combat.task.submit')}
        disabled={pending || rallyUsed || noCompanion}
        onCancel={onDone}
      />
    </FormBox>
  );
}

function EscapeForm({
  ctx,
  hero,
  status,
  onDone,
}: {
  ctx: Ctx;
  hero: TorHero;
  status: CombatHeroStatus;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { adventureId, run, pending } = ctx;
  const [hope, setHope] = useState(false);
  const rearward = status.stance === 'rearward';
  return (
    <FormBox
      onSubmit={(event) => {
        event.preventDefault();
        void run('torCombatAttack', {
          params: { adventureId },
          body: {
            heroId: hero.id,
            escape: true,
            spendHope: !rearward && hope && canSpendHope(hero, status),
          },
        }).then(onDone, ignore);
      }}
    >
      <p className="text-sm">
        {rearward ? t('tor.combat.actions.escapeRearward') : t('tor.combat.actions.escapeHint')}
      </p>
      {rearward ? null : (
        <HopeCheckbox
          label={t('tor.combat.attack.spendHope')}
          hero={hero}
          status={status}
          checked={hope}
          onChange={setHope}
        />
      )}
      <FormButtons
        submit={t('tor.combat.actions.escapeSubmit')}
        disabled={pending}
        onCancel={onDone}
      />
    </FormBox>
  );
}

function StanceChooser({
  ctx,
  hero,
  status,
  onDone,
}: {
  ctx: Ctx;
  hero: TorHero;
  status: CombatHeroStatus;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { company, adventureId, run, pending } = ctx;
  const [needsForce, setNeedsForce] = useState<TorStance | null>(null);
  const seized = status.seizedBy !== null;
  const send = (stance: TorStance, force: boolean) => {
    void run('torCombatStance', {
      params: { adventureId },
      body: { stances: { [hero.id]: stance }, force },
    }).then(onDone, ignore);
  };
  const problem = needsForce ? stanceChangeProblem(company, hero.id, needsForce) : null;
  return (
    <div className="flex flex-col gap-2">
      <StancePicker
        label={t('tor.combat.hero.stanceOf', { hero: hero.name })}
        value={needsForce ?? status.stance}
        strider={isStrider(company)}
        disabled={pending}
        isBlocked={(stance) => seized && stance !== 'forward'}
        onSelect={(stance) => {
          if (stance === status.stance) {
            setNeedsForce(null);
            return;
          }
          const issue = stanceChangeProblem(company, hero.id, stance);
          if (issue === 'rearwardCover' || issue === 'rearwardOutnumbered') {
            setNeedsForce(stance);
            return;
          }
          setNeedsForce(null);
          if (issue === null) send(stance, false);
        }}
      />
      {seized ? <p className="text-sm text-no">{t('tor.combat.stanceProblems.seized')}</p> : null}
      {needsForce && problem ? (
        <div role="alert" className="rounded-lg border border-no/60 bg-no/5 px-3 py-2 text-sm">
          <p>{t(`tor.combat.stanceProblems.${problem}`)}</p>
          <Button
            size="sm"
            className="mt-2"
            disabled={pending}
            onClick={() => {
              send(needsForce, true);
            }}
          >
            {t('tor.combat.force')}
          </Button>
          <p className="mt-1 text-xs text-muted">{t('tor.combat.forceHint')}</p>
        </div>
      ) : null}
    </div>
  );
}

function HeroCard({
  ctx,
  hero,
  status,
  order,
  acted,
  next,
}: {
  ctx: Ctx;
  hero: TorHero;
  status: CombatHeroStatus;
  /** Posición en el orden de actuación (desde 1), o `null` si ya no lucha. */
  order: number | null;
  acted: boolean;
  next: boolean;
}) {
  const { t } = useTranslation();
  const { name, locale } = useTorNames();
  const titleId = useId();
  const { company, combat } = ctx;
  const [mode, setMode] = useState<HeroMode | null>(null);
  const toggle = (m: HeroMode) => {
    setMode((current) => (current === m ? null : m));
  };
  const close = () => {
    setMode(null);
  };
  const state = heroFightState(status, hero);
  const recovering = isRecovering(company, hero.id);
  const able = state === 'fighting' && !recovering;
  const foeLabel = (id: string) => {
    const foe = combat.foes.find((f) => f.id === id);
    return foe ? foeName(foe, locale) : id;
  };
  const engaged = combat.foes.filter((f) => f.status === 'active' && f.engagedWith === hero.id);
  const notes = [
    engaged.length > 0
      ? t('tor.combat.hero.engaged', { list: engaged.map((f) => foeName(f, locale)).join(', ') })
      : null,
    status.seizedBy !== null
      ? t('tor.combat.hero.seized', { foe: foeLabel(status.seizedBy) })
      : null,
    status.shieldBroken ? t('tor.combat.hero.shieldBroken') : null,
    status.daunted ? t('tor.combat.hero.daunted') : null,
    status.fendOff > 0 ? t('tor.combat.hero.fendOff', { count: status.fendOff }) : null,
    status.protectDice > 0 ? t('tor.combat.hero.protected', { count: status.protectDice }) : null,
    status.shotDice > 0 ? t('tor.combat.hero.shot', { count: status.shotDice }) : null,
    combat.inspiredRound === combat.round ? t('tor.combat.hero.inspired') : null,
  ].filter((x) => x !== null);

  return (
    <section
      id={`combat-hero-${hero.id}`}
      aria-labelledby={titleId}
      className={cx('gme-card flex flex-col gap-3 px-3 py-3', next && 'ring-2 ring-accent')}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={titleId} className="font-display text-base font-semibold">
          {hero.name}
        </h4>
        <span className="flex flex-wrap gap-1">
          {state === 'fighting' && order !== null ? (
            <Badge>{t('tor.combat.hero.order', { n: order })}</Badge>
          ) : (
            <Badge className="border-no/60 text-no">{t(`tor.combat.hero.states.${state}`)}</Badge>
          )}
          {acted ? (
            <Badge className="border-yes/60 text-yes">✓ {t('tor.combat.hero.acted')}</Badge>
          ) : next ? (
            <Badge className="border-accent text-ink">▶ {t('tor.combat.hero.next')}</Badge>
          ) : null}
        </span>
      </header>

      <div className="flex flex-col gap-1">
        <Bar
          label={t('tor.company.endurance')}
          value={hero.state.endurance}
          max={hero.sheet.maxEndurance}
          tone="yes"
        />
        <Bar
          label={t('tor.company.hope')}
          value={hero.state.hope}
          max={hero.sheet.maxHope}
          tone="accent"
        />
        <ConditionBadges conditions={hero.conditions} />
        {notes.length > 0 ? (
          <ul className="flex flex-col gap-0.5 text-xs">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            {t('tor.combat.hero.stance', { stance: name('stances', status.stance) })}
          </p>
          {state === 'fighting' ? (
            <Button
              size="sm"
              variant="ghost"
              className="border border-line"
              aria-expanded={mode === 'stance'}
              onClick={() => {
                toggle('stance');
              }}
            >
              {t('tor.combat.hero.changeStance')}
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted">{t(`tor.combat.stanceHints.${status.stance}`)}</p>
        {mode === 'stance' ? (
          <StanceChooser ctx={ctx} hero={hero} status={status} onDone={close} />
        ) : null}
      </div>

      {able ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ActionButton
              icon="⚔"
              title={t('tor.combat.actions.attack')}
              hint={t('tor.combat.actions.attackHint')}
              expanded={mode === 'attack'}
              onClick={() => {
                toggle('attack');
              }}
            />
            {stanceTasks(status.stance, combat).map((task) => (
              <ActionButton
                key={task}
                icon="✦"
                title={name('combatTasks', task)}
                hint={t(`tor.combat.taskHints.${task}`)}
                expanded={mode === task}
                onClick={() => {
                  toggle(task);
                }}
              />
            ))}
            {canEscape(status.stance) ? (
              <ActionButton
                icon="↩"
                title={t('tor.combat.actions.escape')}
                hint={
                  status.stance === 'rearward'
                    ? t('tor.combat.actions.escapeRearward')
                    : t('tor.combat.actions.escapeHint')
                }
                expanded={mode === 'escape'}
                onClick={() => {
                  toggle('escape');
                }}
              />
            ) : null}
          </div>
          {mode === 'attack' ? (
            <AttackForm ctx={ctx} hero={hero} status={status} onDone={close} />
          ) : null}
          {isTask(mode) ? (
            <TaskForm key={mode} ctx={ctx} hero={hero} status={status} task={mode} onDone={close} />
          ) : null}
          {mode === 'escape' ? (
            <EscapeForm ctx={ctx} hero={hero} status={status} onDone={close} />
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted">
          {recovering ? t('tor.combat.hero.recovering') : t(`tor.combat.hero.states.${state}`)}
        </p>
      )}
    </section>
  );
}

// ── Enemigos ───────────────────────────────────────────────────────────────

function FoeAttackForm({
  ctx,
  foe,
  defense,
  onDone,
}: {
  ctx: Ctx;
  foe: CombatFoe;
  defense: Defense;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const { company, adventureId, run, pending } = ctx;
  const standing = company.heroes.filter((h) => isStanding(company, h.id));
  const [heroId, setHeroId] = useState('');
  const [attack, setAttack] = useState('');
  return (
    <FormBox
      onSubmit={(event) => {
        event.preventDefault();
        void run('torCombatFoes', {
          params: { adventureId },
          body: {
            foeId: foe.id,
            ...(heroId ? { heroId } : {}),
            ...(attack ? { attack } : {}),
            knockback: [...defense.knockback],
            protectionHope: [...defense.protectionHope],
          },
        }).then(onDone, ignore);
      }}
    >
      <SelectField
        label={t('tor.combat.foes.target')}
        value={heroId}
        onChange={(e) => {
          setHeroId(e.target.value);
        }}
      >
        <option value="">{t('tor.combat.foes.targetAuto')}</option>
        {standing.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={t('tor.combat.foes.attack')}
        value={attack}
        onChange={(e) => {
          setAttack(e.target.value);
        }}
      >
        <option value="">{t('tor.combat.foes.attackAuto')}</option>
        {foe.stats.attacks.map((a) => (
          <option key={a.id} value={a.id}>
            {name('foeAttacks', a.id)}
            {a.ranged ? ` (${t('tor.combat.foes.ranged')})` : ''}
          </option>
        ))}
      </SelectField>
      <FormButtons submit={t('tor.combat.foes.submit')} disabled={pending} onCancel={onDone} />
    </FormBox>
  );
}

function FoeCard({ ctx, foe, defense }: { ctx: Ctx; foe: CombatFoe; defense: Defense }) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const engagedHero = foe.engagedWith
    ? ctx.company.heroes.find((h) => h.id === foe.engagedWith)?.name
    : undefined;
  const flags = [
    engagedHero ? t('tor.combat.foes.engaged', { hero: engagedHero }) : t('tor.combat.foes.loose'),
    foe.weary ? t('tor.combat.foes.weary') : null,
    foe.intimidated ? t('tor.combat.foes.intimidated') : null,
  ].filter((x) => x !== null);
  return (
    <section aria-labelledby={titleId} className="gme-card flex flex-col gap-2 px-3 py-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={titleId} className="font-display text-base font-semibold">
          {foeName(foe, locale)}
        </h4>
        <Badge className="border-no/60">{t(`tor.combat.foes.status.${foe.status}`)}</Badge>
      </header>
      <div className="flex flex-col gap-1">
        <Bar
          label={t('tor.company.endurance')}
          value={foe.endurance}
          max={foe.stats.endurance}
          tone="no"
        />
        <Bar
          label={name('foePools', foe.stats.pool)}
          value={foe.pool}
          max={foe.stats.poolMax}
          tone="accent"
        />
        <p className="text-xs" title={t('tor.combat.foes.woundsHint')}>
          {t('tor.combat.foes.wounds', { wounds: foe.wounds, might: foe.stats.might })} ·{' '}
          {t('tor.combat.foes.stats', {
            parry: foe.stats.parry,
            armour: foe.stats.armour,
            might: foe.stats.might,
          })}
        </p>
        <p className="text-xs text-muted">{flags.join(' · ')}</p>
      </div>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer text-xs text-muted underline decoration-dotted underline-offset-2 hover:text-ink">
          {t('tor.combat.foes.details')}
        </summary>
        <ul className="mt-1 flex flex-col gap-0.5 text-xs">
          {foe.stats.attacks.map((a) => (
            <li key={a.id}>
              {t('tor.combat.foes.attackLine', {
                name: name('foeAttacks', a.id),
                rating: a.rating,
                damage: a.damage,
                injury: a.injury,
              })}
              {a.ranged ? ` · ${t('tor.combat.foes.ranged')}` : ''}
              {a.specials.length > 0
                ? ` · ${a.specials.map((s) => name('combatSpecials', s)).join(', ')}`
                : ''}
            </li>
          ))}
        </ul>
        {foe.stats.abilities.length > 0 ? (
          <dl className="mt-2 flex flex-col gap-1 text-xs">
            {foe.stats.abilities.map((a) => (
              <div key={a}>
                <dt className="font-semibold">{name('fellAbilities', a)}</dt>
                <dd className="text-muted">{description('fellAbilities', a)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </details>
      {foe.status === 'active' ? (
        <>
          <ActionButton
            title={t('tor.combat.foes.act')}
            hint={t('tor.combat.foes.actHint')}
            expanded={open}
            onClick={() => {
              setOpen((v) => !v);
            }}
          />
          {open ? (
            <FoeAttackForm
              ctx={ctx}
              foe={foe}
              defense={defense}
              onDone={() => {
                setOpen(false);
              }}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function DefenseOptions({
  company,
  defense,
  onChange,
}: {
  company: TorCompany;
  defense: Defense;
  onChange: (next: Defense) => void;
}) {
  const { t } = useTranslation();
  const combat = company.combat;
  const standing = company.heroes.filter((h) => isStanding(company, h.id));
  if (!combat || standing.length === 0) return null;
  const toggle = (list: readonly string[], id: string, on: boolean) =>
    on ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id);
  return (
    <details className="gme-card px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">{t('tor.combat.foes.defense')}</summary>
      <div className="mt-2 flex flex-col gap-3">
        {standing.map((hero) => {
          const status = combat.heroes.find((s) => s.heroId === hero.id);
          const hopeOk = status !== undefined && canSpendHope(hero, status);
          return (
            <fieldset key={hero.id} className="flex flex-col gap-1.5">
              <legend className="font-semibold">{hero.name}</legend>
              <Checkbox
                label={t('tor.combat.foes.knockback')}
                hint={t('tor.combat.foes.knockbackHint')}
                checked={defense.knockback.includes(hero.id)}
                onChange={(e) => {
                  onChange({
                    ...defense,
                    knockback: toggle(defense.knockback, hero.id, e.target.checked),
                  });
                }}
              />
              <Checkbox
                label={t('tor.combat.foes.protectionHope')}
                hint={
                  hopeOk
                    ? t('tor.combat.foes.protectionHopeHint')
                    : status?.daunted
                      ? t('tor.combat.attack.daunted')
                      : t('tor.combat.attack.noHope')
                }
                disabled={!hopeOk}
                checked={hopeOk && defense.protectionHope.includes(hero.id)}
                onChange={(e) => {
                  onChange({
                    ...defense,
                    protectionHope: toggle(defense.protectionHope, hero.id, e.target.checked),
                  });
                }}
              />
            </fieldset>
          );
        })}
      </div>
    </details>
  );
}

// ── Ronda y final ──────────────────────────────────────────────────────────

function NextAndEnd({
  ctx,
  onNextRound,
  onEnd,
}: {
  ctx: Ctx;
  onNextRound: () => void;
  onEnd: (outcome: TorCombatOutcome | null) => void;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const { company, pending } = ctx;
  const [outcome, setOutcome] = useState<TorCombatOutcome | ''>('');
  const suggested = suggestedOutcome(company);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Button className="self-start" disabled={pending} onClick={onNextRound}>
          {t('tor.combat.next.round')}
        </Button>
        <p className="text-xs text-muted">{t('tor.combat.next.roundHint')}</p>
      </div>
      <div className="flex flex-col gap-2">
        <SelectField
          label={t('tor.combat.next.outcome')}
          hint={
            outcome === ''
              ? `${t('tor.combat.next.autoHint')}${
                  suggested
                    ? ` ${t('tor.combat.next.suggested', { outcome: name('combatOutcomes', suggested) })}`
                    : ''
                }`
              : t('tor.combat.next.healHint')
          }
          value={outcome}
          onChange={(e) => {
            setOutcome(TOR_COMBAT_OUTCOMES.find((o) => o === e.target.value) ?? '');
          }}
        >
          <option value="">{t('tor.combat.next.auto')}</option>
          {TOR_COMBAT_OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {name('combatOutcomes', o)}
            </option>
          ))}
        </SelectField>
        <Button
          className="self-start"
          disabled={pending}
          onClick={() => {
            onEnd(outcome === '' ? null : outcome);
          }}
        >
          {t('tor.combat.next.end')}
        </Button>
      </div>
    </div>
  );
}

// ── Panel ──────────────────────────────────────────────────────────────────

function CombatPanel({
  ctx,
  events,
  veiled,
  last,
  rolling,
  onEnded,
}: {
  ctx: Ctx;
  events: readonly OracleEvent[];
  veiled: ReadonlySet<string>;
  last: readonly string[];
  rolling: boolean;
  onEnded: () => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const heroesId = useId();
  const foesId = useId();
  const nextId = useId();
  const { company, combat, adventureId, run, pending } = ctx;
  const progress = useMemo(() => roundProgress(events), [events]);
  const step = combatStep(company, progress);
  const stage = useMemo(() => combatStageState(company, locale), [company, locale]);
  const [defense, setDefense] = useState<Defense>({ knockback: [], protectionHope: [] });
  const params = { adventureId };

  const foesTurn = () => {
    void run('torCombatFoes', {
      params,
      body: { knockback: [...defense.knockback], protectionHope: [...defense.protectionHope] },
    }).then(() => {
      setDefense({ knockback: [], protectionHope: [] });
    }, ignore);
  };
  const nextRound = () => {
    void run('torCombatRound', { params, body: {} }).then(ignore, ignore);
  };
  const end = (outcome: TorCombatOutcome | null) => {
    void run('torCombatEnd', { params, body: outcome ? { outcome } : {} }).then(onEnded, ignore);
  };

  // Héroes en orden de actuación; los que ya no luchan, al final.
  const order = stage?.heroes.map((h) => h.id) ?? [];
  const fighting = order.filter((id) => isStanding(company, id));
  const heroes = order.flatMap((id) => {
    const hero = company.heroes.find((h) => h.id === id);
    const status = combat.heroes.find((s) => s.heroId === id);
    return hero && status ? [{ hero, status }] : [];
  });
  const active = combat.foes.filter((f) => f.status === 'active');
  const gone = combat.foes.filter((f) => f.status !== 'active');

  return (
    <div className="flex flex-col gap-5">
      <NowBox
        ctx={ctx}
        step={step}
        onFoesTurn={foesTurn}
        onNextRound={nextRound}
        onEnd={() => {
          end(null);
        }}
      />
      <LastResult lines={last} rolling={rolling} />
      {stage ? <CombatStageView state={stage} events={events} veiled={veiled} /> : null}

      <section aria-labelledby={heroesId} className="flex flex-col gap-3">
        <h3 id={heroesId} className="font-display text-lg font-semibold">
          {t('tor.combat.heroesTitle')}
        </h3>
        {heroes.map(({ hero, status }) => {
          const position = fighting.indexOf(hero.id);
          return (
            <HeroCard
              key={hero.id}
              ctx={ctx}
              hero={hero}
              status={status}
              order={position >= 0 ? position + 1 : null}
              acted={progress.acted.has(hero.id)}
              next={step?.step === 'hero' && step.heroId === hero.id}
            />
          );
        })}
        <StanceGuide strider={isStrider(company)} />
      </section>

      <section aria-labelledby={foesId} className="flex flex-col gap-3">
        <h3 id={foesId} className="font-display text-lg font-semibold">
          {t('tor.combat.foes.title')}
        </h3>
        {combat.fit ? (
          <FitNotice
            fit={combat.fit}
            pending={pending}
            onUndo={() => {
              void run('torCombatUnadjust', { params }).then(ignore, ignore);
            }}
          />
        ) : null}
        {[...active, ...gone].map((foe) => (
          <FoeCard key={foe.id} ctx={ctx} foe={foe} defense={defense} />
        ))}
        <DefenseOptions company={company} defense={defense} onChange={setDefense} />
        <div className="flex flex-col gap-1">
          <Button
            variant="primary"
            className="self-start"
            disabled={pending || active.length === 0}
            onClick={foesTurn}
          >
            {t('tor.combat.foes.turn')}
          </Button>
          <p className="text-xs text-muted">{t('tor.combat.foes.turnHint')}</p>
        </div>
      </section>

      <section aria-labelledby={nextId} className="flex flex-col gap-3">
        <h3 id={nextId} className="font-display text-lg font-semibold">
          {t('tor.combat.next.title')}
        </h3>
        <NextAndEnd ctx={ctx} onNextRound={nextRound} onEnd={end} />
      </section>
    </div>
  );
}

/**
 * Combate de una aventura de la biblioteca ajustado a una mesa pequeña (D35): cuántos quedaron
 * fuera y cuántos se debilitaron, sin decir quiénes. Se puede quitar en cualquier momento.
 */
function FitNotice({
  fit,
  pending,
  onUndo,
}: {
  fit: NonNullable<NonNullable<TorCompany['combat']>['fit']>;
  pending: boolean;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const parts = [
    fit.missing > 0 ? t('tor.combat.fit.missing', { count: fit.missing }) : '',
    fit.weakened > 0 ? t('tor.combat.fit.weakened', { count: fit.weakened }) : '',
  ].filter(Boolean);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/60 bg-accent/5 px-3 py-2 text-sm">
      <p className="min-w-0 flex-1 basis-56">
        {t('tor.combat.fit.text', { count: fit.heroes, table: fit.table })}
        {parts.length > 0 ? ` ${parts.join(' · ')}` : ''}
      </p>
      <Button
        size="sm"
        variant="ghost"
        className="border border-line"
        disabled={pending}
        onClick={onUndo}
      >
        {t('tor.combat.fit.undo')}
      </Button>
    </div>
  );
}
