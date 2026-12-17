/**
 * Hoja completa de un héroe con los contadores que cambian en juego (Aguante, Esperanza, Sombra,
 * Fatiga, herida, Foco de Comunidad y notas). Las condiciones (Agotado, Desdichado…) se
 * recalculan al momento.
 */
import { rewardText } from '@gme/content';
import {
  heroRewards,
  heroVirtues,
  TOR_HEIR_READY,
  TOR_VIRTUES,
  torConditions,
  type TorVirtue,
} from '@gme/engine';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Checkbox, SelectField, TextArea, TextField } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import type { TorCompany, TorHero } from '../lib/types.ts';
import { PortraitButton } from '../portraits/portrait.tsx';
import { ConditionBadges, ProblemList, SheetView, Stepper, useTorNames } from './ui.tsx';

type Trackers = Pick<
  TorHero['state'],
  | 'endurance'
  | 'hope'
  | 'shadow'
  | 'shadowScars'
  | 'fatigue'
  | 'wounded'
  | 'fellowshipFocus'
  | 'notes'
>;

const trackersOf = (hero: TorHero): Trackers => ({
  endurance: hero.state.endurance,
  hope: hero.state.hope,
  shadow: hero.state.shadow,
  shadowScars: hero.state.shadowScars,
  fatigue: hero.state.fatigue,
  wounded: hero.state.wounded,
  fellowshipFocus: hero.state.fellowshipFocus,
  notes: hero.state.notes,
});

export function HeroSheet({
  hero,
  company,
  onSaved,
  onDeleted,
}: {
  hero: TorHero;
  company: TorCompany;
  onSaved: (company: TorCompany) => void;
  onDeleted: (company: TorCompany) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { name, description } = useTorNames();
  const [draft, setDraft] = useState<Trackers>(() => trackersOf(hero));
  const [playerName, setPlayerName] = useState(hero.playerName);
  const set = (patch: Partial<Trackers>) => {
    setDraft((d) => ({ ...d, ...patch }));
  };
  const conditions = torConditions(hero.sheet, { ...hero.state, ...draft });
  const sheet = hero.sheet;
  const dirty =
    playerName !== hero.playerName ||
    (Object.keys(draft) as (keyof Trackers)[]).some((k) => draft[k] !== hero.state[k]);

  const save = useMutation({
    mutationFn: () =>
      api('updateTorHero', {
        params: { campaignId: hero.campaignId, heroId: hero.id },
        body: { playerName: playerName.trim(), state: draft },
      }),
    onSuccess: (company) => {
      toast.notify(t('tor.sheet.saved'));
      onSaved(company);
    },
    onError: toast.fail,
  });
  const remove = useMutation({
    mutationFn: () =>
      api('deleteTorHero', { params: { campaignId: hero.campaignId, heroId: hero.id } }),
    onSuccess: onDeleted,
    onError: toast.fail,
  });

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="gme-card flex min-w-0 flex-col gap-3 px-4 py-4">
        <div className="flex items-center gap-4">
          <PortraitButton
            campaignId={hero.campaignId}
            character={{
              id: hero.id,
              name: hero.name,
              hint: `${name('cultures', hero.build.culture)}, ${name('callings', hero.build.calling)}`,
            }}
            size="lg"
          />
          <p className="text-sm text-muted">
            {name('cultures', hero.build.culture)} · {name('callings', hero.build.calling)}
            {hero.build.age ? ` · ${String(hero.build.age)}` : ''} · {name('modes', sheet.mode)}
          </p>
        </div>
        <ProblemList problems={hero.problems} title={t('tor.sheet.problems')} />
        <SheetView sheet={sheet} build={hero.build} />
        <section className="flex flex-col gap-1 text-sm">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
            {t('tor.sheet.gear')}
          </h3>
          <p>
            {[
              ...hero.build.weapons.map((w) => name('weapons', w)),
              hero.build.armour ? name('armour', hero.build.armour) : null,
              hero.build.helm ? t('tor.creator.gear.helm') : null,
              hero.build.shield ? name('shields', hero.build.shield) : null,
            ]
              .filter(Boolean)
              .join(' · ') || '—'}
          </p>
        </section>
        {hero.state.flaws.length > 0 ? (
          <section className="flex flex-col gap-1">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">
              {t('tor.sheet.flaws')}
            </h3>
            <ul className="flex flex-col gap-1 text-sm">
              {hero.state.flaws.map((flaw) => (
                <li key={flaw}>
                  <span className="font-medium">{name('flaws', flaw)}</span>
                  <span className="text-muted"> · {description('flaws', flaw)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <Progress hero={hero} />
        <Link
          to="/campaigns/$campaignId/heroes/$heroId/edit"
          params={{ campaignId: hero.campaignId, heroId: hero.id }}
          className="self-start text-sm text-accent underline"
        >
          {t('tor.sheet.edit')}
        </Link>
      </section>

      <section
        aria-labelledby="trackers-title"
        className="gme-card flex h-fit flex-col gap-3 px-4 py-4"
      >
        <h2 id="trackers-title" className="font-display text-xl font-semibold">
          {t('tor.sheet.trackers')}
        </h2>
        <p className="text-xs text-muted">{t('tor.sheet.trackersHint')}</p>
        <ConditionBadges conditions={conditions} />
        {conditions.illFavouredAll ? (
          <p className="rounded-lg border border-no/60 bg-no/5 px-3 py-2 text-sm">
            {t('tor.sheet.atEdge')}
          </p>
        ) : null}
        <Stepper
          label={t('tor.sheet.endurance')}
          value={draft.endurance}
          max={sheet.maxEndurance}
          suffix={t('tor.sheet.max', { max: sheet.maxEndurance })}
          onChange={(endurance) => {
            set({ endurance });
          }}
        />
        <Stepper
          label={t('tor.sheet.hope')}
          value={draft.hope}
          max={sheet.maxHope}
          suffix={t('tor.sheet.max', { max: sheet.maxHope })}
          onChange={(hope) => {
            set({ hope });
          }}
        />
        <Stepper
          label={t('tor.company.shadow')}
          value={draft.shadow}
          max={sheet.maxHope}
          onChange={(shadow) => {
            set({ shadow });
          }}
        />
        <Stepper
          label={t('tor.sheet.shadowScars')}
          value={draft.shadowScars}
          max={sheet.maxHope}
          onChange={(shadowScars) => {
            set({ shadowScars });
          }}
        />
        <Stepper
          label={t('tor.sheet.fatigue')}
          value={draft.fatigue}
          max={99}
          onChange={(fatigue) => {
            set({ fatigue });
          }}
        />
        <Checkbox
          label={t('tor.sheet.wounded')}
          checked={draft.wounded}
          onChange={(e) => {
            set({ wounded: e.target.checked });
          }}
        />
        <FocusField hero={hero} company={company} value={draft.fellowshipFocus} onChange={set} />
        <TextField
          label={t('tor.creator.identity.player')}
          value={playerName}
          maxLength={60}
          onChange={(e) => {
            setPlayerName(e.target.value);
          }}
        />
        <TextArea
          label={t('tor.sheet.notes')}
          value={draft.notes}
          maxLength={4000}
          onChange={(e) => {
            set({ notes: e.target.value });
          }}
        />
        <Button
          variant="primary"
          disabled={!dirty || save.isPending}
          onClick={() => {
            save.mutate();
          }}
        >
          {t('tor.sheet.save')}
        </Button>
        <Button
          variant="ghost"
          className="self-start text-danger"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm(t('tor.sheet.deleteConfirm', { name: hero.name }))) remove.mutate();
          }}
        >
          {t('tor.sheet.delete')}
        </Button>
      </section>
    </div>
  );
}

/**
 * Foco de Comunidad (p. 55): otro héroe de la Compañía. En solitario no hay (Strider Mode p. 5);
 * se ve también quién lo tiene a él como Foco.
 */
function FocusField({
  hero,
  company,
  value,
  onChange,
}: {
  hero: TorHero;
  company: TorCompany;
  value: string | null;
  onChange: (patch: Partial<Trackers>) => void;
}) {
  const { t } = useTranslation();
  const others = company.heroes.filter((h) => h.id !== hero.id);
  if (company.mode === 'solo' || others.length === 0) return null;
  const watchers = others.filter((h) => h.state.fellowshipFocus === hero.id).map((h) => h.name);
  const current = others.some((h) => h.id === value) ? (value ?? '') : '';
  return (
    <div className="flex flex-col gap-1">
      <SelectField
        label={t('tor.sheet.focus')}
        hint={t('tor.sheet.focusHint')}
        value={current}
        onChange={(e) => {
          onChange({ fellowshipFocus: e.target.value || null });
        }}
      >
        <option value="">{t('tor.sheet.focusNone')}</option>
        {others.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </SelectField>
      {watchers.length > 0 ? (
        <p className="text-xs text-muted">
          {t('tor.sheet.focusOf', { name: hero.name, list: watchers.join(', ') })}
        </p>
      ) : null}
    </div>
  );
}

/** Cuánto queda de una Virtud que se gasta, o qué habilidades tiene marcadas. */
function VirtueUses({ hero, virtue }: { hero: TorHero; virtue: TorVirtue }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const { state, advancement } = hero;
  const text =
    virtue === 'elbereth-gilthoniel'
      ? t('tor.virtue.usesLeft', {
          count: Math.max(0, state.wisdom - (state.virtueUses[virtue] ?? 0)),
        })
      : virtue === 'broken-spells'
        ? state.brokenSpells.length > 0
          ? t('tor.virtue.marked', {
              list: state.brokenSpells.map((s) => name('skills', s)).join(', '),
            })
          : t('tor.virtue.unmarked')
        : virtue === 'high-destiny' && advancement.highDestiny
          ? t('tor.virtue.destinyDone')
          : virtue === 'strange-as-news-from-bree' && (state.virtueUses[virtue] ?? 0) > 0
            ? t('tor.virtue.rumourDone')
            : null;
  return text ? <span className="block text-xs font-medium">{text}</span> : null;
}

/** Lo ganado con la experiencia: puntos por gastar, Virtudes, Recompensas y heredero. */
function Progress({ hero }: { hero: TorHero }) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const { build, state, advancement } = hero;
  const heir = advancement.heir;
  return (
    <section aria-labelledby={`progress-${hero.id}`} className="flex flex-col gap-2 text-sm">
      <h3
        id={`progress-${hero.id}`}
        className="text-xs font-semibold tracking-wide text-muted uppercase"
      >
        {t('tor.sheet.progress')}
      </h3>
      <p className="text-xs text-muted">{t('tor.sheet.progressHint')}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted">{t('tor.sheet.skillPoints')}</dt>
        <dd className="font-mono">{state.skillPoints}</dd>
        <dt className="text-muted">{t('tor.sheet.adventurePoints')}</dt>
        <dd className="font-mono">{state.adventurePoints}</dd>
        <dt className="text-muted">{t('tor.sheet.valour')}</dt>
        <dd className="font-mono">{state.valour}</dd>
        <dt className="text-muted">{t('tor.sheet.wisdom')}</dt>
        <dd className="font-mono">{state.wisdom}</dd>
      </dl>
      <h4 className="mt-1 font-semibold">{t('tor.sheet.virtues')}</h4>
      <ul className="flex flex-col gap-1">
        {heroVirtues(build, advancement).map((v, i) => (
          <li key={`${v.virtue}-${String(i)}`}>
            <span className="font-medium">{name('virtues', v.virtue)}</span>
            {v.prowess ? ` (${name('attributes', v.prowess)})` : ''}
            {v.mastery && v.mastery.length > 0
              ? ` (${v.mastery.map((s) => name('skills', s)).join(', ')})`
              : ''}
            <span className="block text-xs text-muted">{description('virtues', v.virtue)}</span>
            <VirtueUses hero={hero} virtue={v.virtue} />
          </li>
        ))}
        {TOR_VIRTUES.filter((v) => state.extraVirtues.includes(v)).map((v) => (
          <li key={v}>
            <span className="font-medium">{name('virtues', v)}</span>
            <span className="block text-xs text-muted">{description('virtues', v)}</span>
            <VirtueUses hero={hero} virtue={v} />
          </li>
        ))}
      </ul>
      <h4 className="mt-1 font-semibold">{t('tor.sheet.rewards')}</h4>
      <ul className="flex flex-col gap-1">
        {heroRewards(build, advancement).map((r) => (
          <li key={`${r.reward}-${r.target}`}>
            <span className="font-medium">{rewardText(r, locale)}</span>
            <span className="block text-xs text-muted">{description('rewards', r.reward)}</span>
          </li>
        ))}
      </ul>
      {build.heir ? (
        <p className="text-xs text-muted">
          {t('tor.sheet.heirOf', {
            name: build.heir.parentName,
            skill: name('skills', build.heir.heritage),
          })}
        </p>
      ) : null}
      {heir ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
          <p>
            {heir.reserve >= TOR_HEIR_READY
              ? t('tor.heir.ready', { name: heir.name, reserve: heir.reserve })
              : t('tor.heir.growing', { name: heir.name, reserve: heir.reserve })}
          </p>
          {heir.reserve >= TOR_HEIR_READY ? (
            <Link
              to="/campaigns/$campaignId/heroes/new"
              params={{ campaignId: hero.campaignId }}
              search={{ heirOf: hero.id }}
              className="text-sm text-accent underline"
            >
              {t('tor.heir.create')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
