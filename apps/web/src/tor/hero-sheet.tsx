/**
 * Hoja completa de un héroe con los contadores que cambian en juego (Aguante, Esperanza, Sombra,
 * Fatiga, herida y notas). Las condiciones (Agotado, Desdichado…) se recalculan al momento.
 */
import { torConditions } from '@gme/engine';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Checkbox, TextArea, TextField } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import type { TorCompany, TorHero } from '../lib/types.ts';
import { ConditionBadges, ProblemList, SheetView, Stepper, useTorNames } from './ui.tsx';

type Trackers = Pick<
  TorHero['state'],
  'endurance' | 'hope' | 'shadow' | 'shadowScars' | 'fatigue' | 'wounded' | 'notes'
>;

const trackersOf = (hero: TorHero): Trackers => ({
  endurance: hero.state.endurance,
  hope: hero.state.hope,
  shadow: hero.state.shadow,
  shadowScars: hero.state.shadowScars,
  fatigue: hero.state.fatigue,
  wounded: hero.state.wounded,
  notes: hero.state.notes,
});

export function HeroSheet({
  hero,
  onSaved,
  onDeleted,
}: {
  hero: TorHero;
  onSaved: (company: TorCompany) => void;
  onDeleted: (company: TorCompany) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { name } = useTorNames();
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
        <p className="text-sm text-muted">
          {name('cultures', hero.build.culture)} · {name('callings', hero.build.calling)}
          {hero.build.age ? ` · ${String(hero.build.age)}` : ''} · {name('modes', sheet.mode)}
        </p>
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
