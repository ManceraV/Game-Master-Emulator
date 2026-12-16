/**
 * Herramientas de The One Ring en la Mesa: la pregunta al destino (Tabla de Respuestas, con sus 5
 * probabilidades en lugar de las 9 de Mythic) y la barra con tirada de habilidad, Tabla del Saber,
 * viaje, Ojo y Caza, Fortuna y Combate. Cada herramienta abre un diálogo que explica qué hace; el
 * viaje y el combate tienen su propio panel (journey-panel.tsx y combat-panel.tsx).
 */
import {
  HUNT_MODIFIERS,
  LORE_COLUMNS,
  skillRoll,
  TELLING_CHANCES,
  TELLING_THRESHOLD,
  TOR_ATTRIBUTES,
  TOR_REGIONS,
  TOR_SKILL_ATTRIBUTE,
  TOR_SKILLS,
  type TellingChance,
} from '@gme/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../components/toast.tsx';
import { Button, Checkbox, cx, Dialog, SelectField, TextField } from '../../components/ui.tsx';
import type { CallArgs } from '../../lib/api.ts';
import { api } from '../../lib/api.ts';
import { keys } from '../../lib/queries.ts';
import type { TorCompany, TorPlayResponse, TorRisk } from '../../lib/types.ts';
import { OptionCard, useTorNames } from '../../tor/ui.tsx';

export type TorPlayName =
  | 'torRoll'
  | 'torTelling'
  | 'torLore'
  | 'torFortune'
  | 'torJourneyEvent'
  | 'torEye'
  | 'torRevelation'
  | 'torCombatStart'
  | 'torCombatStance'
  | 'torCombatAttack'
  | 'torCombatFoes'
  | 'torCombatTask'
  | 'torCombatRound'
  | 'torCombatEnd'
  | 'torMilestone'
  | 'torFellowshipStart'
  | 'torFellowshipShadow'
  | 'torAdvance'
  | 'torUndertaking'
  | 'torFellowshipEnd'
  | 'torCouncilStart'
  | 'torCouncilEnd'
  | 'torMadness'
  | 'torHardenWill'
  | 'torQuestStart'
  | 'torQuestEnd'
  | 'torFocusHarm';

export type TorRun = <N extends TorPlayName>(
  name: N,
  args: CallArgs<N>,
) => Promise<TorPlayResponse>;

// ── Pregunta al destino ────────────────────────────────────────────────────

export function TellingBar({
  adventureId,
  run,
  pending,
  inputRef,
}: {
  adventureId: string;
  run: TorRun;
  pending: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const [question, setQuestion] = useState('');
  const [chance, setChance] = useState<TellingChance>('middling');
  const inputId = useId();
  const hintId = useId();

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const text = question.trim();
    void run('torTelling', {
      params: { adventureId },
      body: { chance, ...(text ? { question: text } : {}) },
    }).then(
      () => {
        setQuestion('');
      },
      () => undefined,
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {t('tor.telling.label')}
        </label>
        <input
          id={inputId}
          ref={inputRef}
          value={question}
          maxLength={300}
          placeholder={t('tor.telling.placeholder')}
          aria-describedby={hintId}
          onChange={(e) => {
            setQuestion(e.target.value);
          }}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <Button type="submit" variant="primary" disabled={pending}>
          {t('tor.telling.ask')}
        </Button>
      </div>
      <div
        role="radiogroup"
        aria-label={t('tor.telling.chance')}
        className="flex gap-1 overflow-x-auto pb-0.5"
      >
        {TELLING_CHANCES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={chance === c}
            onClick={() => {
              setChance(c);
            }}
            className={cx(
              'flex shrink-0 flex-col items-center rounded-lg border px-2.5 py-1 text-sm leading-tight transition-colors',
              chance === c
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-line hover:border-accent',
            )}
          >
            <span className="font-medium">{name('tellingChances', c)}</span>
            <span className={cx('text-[0.7rem]', chance === c ? '' : 'text-muted')}>
              {t('tor.telling.yesFrom', { n: TELLING_THRESHOLD[c] })}
            </span>
          </button>
        ))}
      </div>
      <p id={hintId} className="text-xs text-muted max-sm:hidden">
        {t('tor.telling.hint')}
      </p>
    </form>
  );
}

// ── Barra de herramientas ──────────────────────────────────────────────────

export type TorTool =
  | 'skill'
  | 'lore'
  | 'journey'
  | 'council'
  | 'quest'
  | 'shadow'
  | 'eye'
  | 'fortune'
  | 'milestone'
  | 'fellowship';
const TOOLS: readonly { id: TorTool; icon: string }[] = [
  { id: 'skill', icon: '🎲' },
  { id: 'lore', icon: '✦' },
  { id: 'journey', icon: '⛰' },
  { id: 'council', icon: '⚜' },
  { id: 'quest', icon: '⚑' },
  { id: 'shadow', icon: '☾' },
  { id: 'eye', icon: '👁' },
  { id: 'fortune', icon: '☘' },
  { id: 'milestone', icon: '★' },
  { id: 'fellowship', icon: '❦' },
];
/** Herramientas con panel propio (viaje, consejo, misión, Sombra, hitos, Comunidad): no pasan por `TorDialogs`. */
export const OWN_PANEL: ReadonlySet<TorTool> = new Set([
  'journey',
  'council',
  'quest',
  'shadow',
  'milestone',
  'fellowship',
]);

function ToolButton({
  tool,
  icon,
  onClick,
  wide = false,
}: {
  tool: TorTool | 'combat';
  icon: string;
  onClick: () => void;
  wide?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      title={t(`tor.tools.${tool}Hint`)}
      className={cx(
        'flex min-w-0 items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-left text-sm font-semibold transition-colors hover:border-accent hover:bg-raised',
        wide && 'flex-col items-start py-3',
      )}
    >
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className="text-accent">
          {icon}
        </span>
        {t(`tor.tools.${tool}`)}
      </span>
      {wide ? (
        <span className="text-xs font-normal text-muted">{t(`tor.tools.${tool}Hint`)}</span>
      ) : null}
    </button>
  );
}

const COMBAT_ICON = '⚔';

export function TorToolbar({
  onOpen,
  onCombat,
}: {
  onOpen: (tool: TorTool) => void;
  /** Abre el combate: el panel si hay uno en curso o el formulario para empezarlo. */
  onCombat: () => void;
}) {
  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <div role="group" aria-label={t('tor.tools.label')} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 sm:hidden">
        <Button
          size="sm"
          aria-haspopup="dialog"
          onClick={() => {
            setSheetOpen(true);
          }}
        >
          <span aria-hidden="true" className="text-accent">
            💍
          </span>
          {t('tor.tools.more')}
        </Button>
        <Button
          size="sm"
          onClick={() => {
            onOpen('skill');
          }}
        >
          <span aria-hidden="true" className="text-accent">
            🎲
          </span>
          {t('tor.tools.skill')}
        </Button>
        <Button size="sm" aria-haspopup="dialog" onClick={onCombat}>
          <span aria-hidden="true" className="text-accent">
            {COMBAT_ICON}
          </span>
          {t('tor.tools.combat')}
        </Button>
      </div>
      <div className="hidden flex-wrap items-center gap-2 sm:flex">
        <span className="text-xs text-muted">{t('tor.tools.intro')}</span>
        {TOOLS.map(({ id, icon }) => (
          <ToolButton
            key={id}
            tool={id}
            icon={icon}
            onClick={() => {
              onOpen(id);
            }}
          />
        ))}
        <ToolButton tool="combat" icon={COMBAT_ICON} onClick={onCombat} />
      </div>
      <Dialog
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
        }}
        title={t('tor.tools.label')}
        placement="bottom"
      >
        <div className="grid grid-cols-1 gap-2">
          {TOOLS.map(({ id, icon }) => (
            <ToolButton
              key={id}
              tool={id}
              icon={icon}
              wide
              onClick={() => {
                setSheetOpen(false);
                onOpen(id);
              }}
            />
          ))}
        </div>
      </Dialog>
    </div>
  );
}

// ── Diálogos ───────────────────────────────────────────────────────────────

interface DialogProps {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
  onDone: () => void;
}

/** «Intentarlo de otra forma» tras un fallo: mismo héroe y mismo objetivo, otra habilidad. */
export interface SkillPreset {
  heroId: string;
  intent?: string;
  triedSkill?: (typeof TOR_SKILLS)[number];
  risk?: TorRisk;
}

const RISKS: readonly TorRisk[] = ['standard', 'hazardous', 'foolish'];

export function HeroPicker({
  company,
  value,
  onChange,
  optional = false,
}: {
  company: TorCompany;
  value: string;
  onChange: (id: string) => void;
  optional?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('tor.roll.hero')} className="grid grid-cols-2 gap-2">
      {optional ? (
        <OptionCard
          selected={value === ''}
          onSelect={() => {
            onChange('');
          }}
          title={t('tor.journey.auto')}
        />
      ) : null}
      {company.heroes.map((hero) => (
        <OptionCard
          key={hero.id}
          selected={value === hero.id}
          onSelect={() => {
            onChange(hero.id);
          }}
          title={hero.name}
        >
          {hero.playerName}
        </OptionCard>
      ))}
    </div>
  );
}

type RollKind = 'skill' | 'valour' | 'wisdom';

function SkillRollForm({
  company,
  adventureId,
  run,
  pending,
  onDone,
  preset,
}: DialogProps & { preset?: SkillPreset | null }) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const [heroId, setHeroId] = useState(preset?.heroId ?? company.heroes[0]?.id ?? '');
  const [kind, setKind] = useState<RollKind>('skill');
  const [skill, setSkill] = useState<(typeof TOR_SKILLS)[number]>(
    preset?.triedSkill === 'awareness' ? 'insight' : 'awareness',
  );
  const [risk, setRisk] = useState<TorRisk>(preset?.risk ?? 'standard');
  const [spendHope, setSpendHope] = useState(false);
  const [journey, setJourney] = useState(false);
  const [intent, setIntent] = useState(preset?.intent ?? '');
  const [flaw, setFlaw] = useState('');
  const [supportBy, setSupportBy] = useState('');
  const hero = company.heroes.find((h) => h.id === heroId) ?? company.heroes[0];

  if (!hero) return <p className="text-sm text-muted">{t('tor.roll.noHeroes')}</p>;
  const roll = skillRoll(hero.sheet, skill);
  const conditions = (['weary', 'miserable', 'wounded', 'illFavouredAll'] as const).filter(
    (c) => hero.conditions[c],
  );
  // El Defecto elegido es de este héroe (al cambiar de héroe, se olvida).
  const flawOn = hero.state.flaws.includes(flaw) ? flaw : '';
  // Apoyo (p. 20-21): otro héroe con Esperanza; (2d) si quien tira es su Foco (p. 55).
  const helpers = company.heroes.filter((h) => h.id !== hero.id);
  const helper = helpers.find((h) => h.id === supportBy && h.state.hope > 0) ?? null;

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    void run('torRoll', {
      params: { adventureId },
      body: {
        heroId: hero.id,
        kind,
        ...(kind === 'skill' ? { skill, risk } : {}),
        spendHope,
        journey,
        ...(flawOn ? { flaw: flawOn } : {}),
        ...(kind === 'skill' && helper ? { supportBy: helper.id } : {}),
        ...(intent.trim() ? { intent: intent.trim() } : {}),
      },
    }).then(onDone, () => undefined);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {preset?.triedSkill ? (
        <p className="rounded-lg border border-line bg-raised px-3 py-2 text-sm">
          {t('tor.roll.retryFrom', { skill: name('skills', preset.triedSkill) })}
        </p>
      ) : (
        <p className="text-sm text-muted">{t('tor.roll.whenToRoll')}</p>
      )}
      <HeroPicker company={company} value={hero.id} onChange={setHeroId} />
      <div role="radiogroup" aria-label={t('tor.roll.kind')} className="flex flex-wrap gap-2">
        {(['skill', 'valour', 'wisdom'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k);
            }}
            className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
          >
            {name('rollKinds', k)}
          </button>
        ))}
      </div>
      {kind === 'skill' ? (
        <>
          <SelectField
            label={t('tor.roll.skill')}
            value={skill}
            onChange={(e) => {
              const next = TOR_SKILLS.find((s) => s === e.target.value);
              if (next) setSkill(next);
            }}
          >
            {TOR_ATTRIBUTES.map((attribute) => (
              <optgroup key={attribute} label={name('attributes', attribute)}>
                {TOR_SKILLS.filter((s) => TOR_SKILL_ATTRIBUTE[s] === attribute).map((s) => {
                  const line = hero.sheet.skills[s];
                  return (
                    <option key={s} value={s}>
                      {`${line.favoured ? '◆ ' : ''}${name('skills', s)} (${String(line.rank)})`}
                    </option>
                  );
                })}
              </optgroup>
            ))}
          </SelectField>
          <div className="rounded-lg border border-accent/50 bg-accent/5 px-3 py-2 text-sm">
            <p className="font-semibold">
              {t('tor.roll.summary', {
                attribute: name('attributes', roll.attribute),
                tn: roll.tn,
                dice: roll.dice,
              })}
            </p>
            {roll.favoured ? <p>{t('tor.roll.favoured')}</p> : null}
            <p className="mt-1 text-xs text-muted">{t('tor.roll.howItWorks')}</p>
          </div>
        </>
      ) : null}
      <TextField
        label={t('tor.roll.intent')}
        placeholder={t('tor.roll.intentPlaceholder')}
        hint={t('tor.roll.intentHint')}
        value={intent}
        maxLength={300}
        onChange={(e) => {
          setIntent(e.target.value);
        }}
      />
      {kind === 'skill' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{t('tor.roll.risk')}</legend>
          <div role="radiogroup" aria-label={t('tor.roll.risk')} className="flex flex-wrap gap-2">
            {RISKS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={risk === r}
                onClick={() => {
                  setRisk(r);
                }}
                className="rounded-lg border border-line px-3 py-1.5 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
              >
                {name('risks', r)}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">{description('risks', risk)}</p>
        </fieldset>
      ) : null}
      {conditions.length > 0 ? (
        <p className="text-sm text-no">
          {t('tor.roll.conditions', {
            list: conditions.map((c) => t(`tor.conditions.${c}`)).join(', '),
          })}
        </p>
      ) : null}
      {hero.state.flaws.length > 0 ? (
        <SelectField
          label={t('tor.roll.flaw')}
          hint={flawOn ? description('flaws', flawOn) : t('tor.roll.flawHint', { name: hero.name })}
          value={flawOn}
          onChange={(e) => {
            setFlaw(e.target.value);
          }}
        >
          <option value="">{t('tor.roll.flawNone')}</option>
          {hero.state.flaws.map((f) => (
            <option key={f} value={f}>
              {name('flaws', f)}
            </option>
          ))}
        </SelectField>
      ) : null}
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
      {kind === 'skill' && helpers.length > 0 ? (
        <SelectField
          label={t('tor.roll.support')}
          hint={
            helper
              ? helper.state.fellowshipFocus === hero.id
                ? t('tor.roll.supportFocus', { helper: helper.name, name: hero.name })
                : t('tor.roll.supportOne', { helper: helper.name })
              : t('tor.roll.supportHint')
          }
          value={helper?.id ?? ''}
          onChange={(e) => {
            setSupportBy(e.target.value);
          }}
        >
          <option value="">{t('tor.roll.supportNone')}</option>
          {helpers.map((h) => (
            <option key={h.id} value={h.id} disabled={h.state.hope <= 0}>
              {h.state.hope > 0
                ? t('tor.roll.supportOption', {
                    name: h.name,
                    hope: h.state.hope,
                    focus: h.state.fellowshipFocus === hero.id ? t('tor.roll.supportIsFocus') : '',
                  })
                : t('tor.roll.supportNoHope', { name: h.name })}
            </option>
          ))}
        </SelectField>
      ) : null}
      <Checkbox
        label={t('tor.roll.journey')}
        {...(hero.sheet.strider ? { hint: t('tor.roll.journeyHint') } : {})}
        checked={journey}
        onChange={(e) => {
          setJourney(e.target.checked);
        }}
      />
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {t('tor.roll.submit')}
      </Button>
    </form>
  );
}

function LoreForm({ adventureId, run, pending, onDone }: DialogProps) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const [context, setContext] = useState('');
  const [columns, setColumns] = useState<(typeof LORE_COLUMNS)[number][]>([...LORE_COLUMNS]);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torLore', {
          params: { adventureId },
          body: { columns, ...(context.trim() ? { context: context.trim() } : {}) },
        }).then(onDone, () => undefined);
      }}
    >
      <p className="text-sm text-muted">{t('tor.lore.explain')}</p>
      <TextField
        label={t('tor.lore.context')}
        placeholder={t('tor.lore.contextPlaceholder')}
        value={context}
        maxLength={300}
        onChange={(e) => {
          setContext(e.target.value);
        }}
      />
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1 text-sm font-medium">{t('tor.lore.columns')}</legend>
        {LORE_COLUMNS.map((column) => (
          <Checkbox
            key={column}
            label={name('loreColumns', column)}
            checked={columns.includes(column)}
            onChange={() => {
              setColumns((current) =>
                current.includes(column)
                  ? current.filter((c) => c !== column)
                  : LORE_COLUMNS.filter((c) => c === column || current.includes(c)),
              );
            }}
          />
        ))}
      </fieldset>
      <Button
        type="submit"
        variant="primary"
        className="self-end"
        disabled={pending || columns.length === 0}
      >
        {t('tor.lore.submit')}
      </Button>
    </form>
  );
}

function EyeForm({ company, adventureId, run, pending, onDone }: DialogProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const toast = useToast();
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: (body: {
      region?: TorCompany['region'];
      huntModifiers?: TorCompany['huntModifiers'];
    }) => api('updateTorCompany', { params: { campaignId: company.campaignId }, body }),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.torCompany(company.campaignId), next);
    },
    onError: toast.fail,
  });
  const params = { adventureId };
  const eye = (body: { delta?: number; reset?: boolean }) => {
    void run('torEye', { params, body }).then(
      () => undefined,
      () => undefined,
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('tor.eye.explain')}</p>
      <p className="font-display text-2xl">
        {t('tor.eye.current', { current: company.eye.current, threshold: company.eye.threshold })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending}
          onClick={() => {
            eye({ delta: 1 });
          }}
        >
          {t('tor.eye.up')}
        </Button>
        <Button
          disabled={pending || company.eye.current <= 0}
          onClick={() => {
            eye({ delta: -1 });
          }}
        >
          {t('tor.eye.down')}
        </Button>
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => {
            eye({ reset: true });
          }}
        >
          {t('tor.eye.reset', { starting: company.eye.starting })}
        </Button>
      </div>
      <SelectField
        label={t('tor.eye.region')}
        value={company.region}
        disabled={update.isPending}
        onChange={(e) => {
          const region = TOR_REGIONS.find((r) => r === e.target.value);
          if (region) update.mutate({ region });
        }}
      >
        {TOR_REGIONS.map((r) => (
          <option key={r} value={r}>
            {name('regions', r)}
          </option>
        ))}
      </SelectField>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">{t('tor.eye.modifiers')}</legend>
        {HUNT_MODIFIERS.map((m) => (
          <Checkbox
            key={m}
            label={name('huntModifiers', m)}
            hint={description('huntModifiers', m)}
            disabled={update.isPending}
            checked={company.huntModifiers.includes(m)}
            onChange={() => {
              update.mutate({
                huntModifiers: company.huntModifiers.includes(m)
                  ? company.huntModifiers.filter((x) => x !== m)
                  : [...company.huntModifiers, m],
              });
            }}
          />
        ))}
      </fieldset>
      <Button
        variant="primary"
        className="self-end"
        disabled={pending}
        onClick={() => {
          void run('torRevelation', { params, body: {} }).then(onDone, () => undefined);
        }}
      >
        {t('tor.eye.revelation')}
      </Button>
    </div>
  );
}

function FortuneForm({ company, adventureId, run, pending, onDone }: DialogProps) {
  const { t } = useTranslation();
  const [table, setTable] = useState<'fortune' | 'illFortune'>('fortune');
  const [heroId, setHeroId] = useState('');
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run('torFortune', {
          params: { adventureId },
          body: { table, ...(heroId ? { heroId } : {}) },
        }).then(onDone, () => undefined);
      }}
    >
      <p className="text-sm text-muted">{t('tor.fortune.explain')}</p>
      <div role="radiogroup" aria-label={t('tor.fortune.table')} className="grid grid-cols-2 gap-2">
        {(['fortune', 'illFortune'] as const).map((x) => (
          <OptionCard
            key={x}
            selected={table === x}
            onSelect={() => {
              setTable(x);
            }}
            title={t(`tor.fortune.${x}`)}
          />
        ))}
      </div>
      <SelectField
        label={t('tor.fortune.hero')}
        value={heroId}
        onChange={(e) => {
          setHeroId(e.target.value);
        }}
      >
        <option value="">{t('tor.fortune.none')}</option>
        {company.heroes.map((hero) => (
          <option key={hero.id} value={hero.id}>
            {hero.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" variant="primary" className="self-end" disabled={pending}>
        {t('tor.fortune.submit')}
      </Button>
    </form>
  );
}

const TITLES: Record<
  TorTool,
  | 'tor.roll.title'
  | 'tor.lore.title'
  | 'tor.journey.title'
  | 'tor.council.title'
  | 'tor.quest.title'
  | 'tor.shadow.title'
  | 'tor.eye.title'
  | 'tor.fortune.title'
  | 'tor.milestone.title'
  | 'tor.fellowship.title'
> = {
  skill: 'tor.roll.title',
  lore: 'tor.lore.title',
  journey: 'tor.journey.title',
  council: 'tor.council.title',
  quest: 'tor.quest.title',
  shadow: 'tor.shadow.title',
  eye: 'tor.eye.title',
  fortune: 'tor.fortune.title',
  milestone: 'tor.milestone.title',
  fellowship: 'tor.fellowship.title',
};

export function TorDialogs({
  open,
  onClose,
  skillPreset = null,
  ...props
}: Omit<DialogProps, 'onDone'> & {
  open: TorTool | null;
  onClose: () => void;
  /** Tirada que abre «Intentarlo de otra forma». */
  skillPreset?: SkillPreset | null;
}) {
  const { t } = useTranslation();
  const formProps = { ...props, onDone: onClose };
  return (
    <Dialog
      open={open !== null && !OWN_PANEL.has(open)}
      onClose={onClose}
      title={open ? t(TITLES[open]) : ''}
      placement="side"
    >
      {open === 'skill' ? <SkillRollForm {...formProps} preset={skillPreset} /> : null}
      {open === 'lore' ? <LoreForm {...formProps} /> : null}
      {open === 'eye' ? <EyeForm {...formProps} /> : null}
      {open === 'fortune' ? <FortuneForm {...formProps} /> : null}
    </Dialog>
  );
}
