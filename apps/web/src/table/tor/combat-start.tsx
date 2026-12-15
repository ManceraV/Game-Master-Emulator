/**
 * Empezar un combate de The One Ring: los adversarios del libro (con cuántos de cada uno), qué pasa,
 * las condiciones del lugar y la postura inicial de cada héroe. Es la petición `torCombatStart`.
 */
import {
  TOR_ADVERSARIES,
  TOR_ADVERSARY_DATA,
  TOR_FOE_FAMILIES,
  TOR_MAX_FOES,
  TOR_STANCES,
  type TorAdversary,
  type TorStance,
} from '@gme/engine';
import { type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, SelectField, TextField } from '../../components/ui.tsx';
import type { TorCompany } from '../../lib/types.ts';
import { useTorNames } from '../../tor/ui.tsx';
import {
  type FoeCounts,
  foeSpecs,
  isStrider,
  MAX_FOE_GROUPS,
  stanceProblem,
  totalFoes,
} from './combat-state.ts';
import { StanceGuide, stancesFor } from './combat-stance.tsx';
import type { TorRun } from './tor-tools.tsx';

function AdversaryRow({
  adversary,
  count,
  canAdd,
  disabled,
  onChange,
}: {
  adversary: TorAdversary;
  count: number;
  canAdd: boolean;
  disabled: boolean;
  onChange: (count: number) => void;
}) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const data = TOR_ADVERSARY_DATA[adversary];
  const label = name('adversaries', adversary);
  return (
    <li
      className={
        count > 0
          ? 'flex items-start justify-between gap-3 rounded-lg border border-accent bg-raised px-3 py-2'
          : 'flex items-start justify-between gap-3 rounded-lg border border-line px-3 py-2'
      }
    >
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        <p className="text-xs text-muted">{description('adversaries', adversary)}</p>
        <p className="mt-0.5 text-xs">
          {t('tor.combat.start.stats', {
            endurance: data.endurance,
            pool: name('foePools', data.pool),
            poolMax: data.poolMax,
            parry: data.parry,
            armour: data.armour,
          })}
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('tor.combat.start.remove', { name: label })}
          disabled={disabled || count <= 0}
          onClick={() => {
            onChange(count - 1);
          }}
        >
          −
        </Button>
        <output
          aria-label={t('tor.combat.start.count', { name: label })}
          className="min-w-6 text-center font-mono text-sm"
        >
          {count}
        </output>
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('tor.combat.start.add', { name: label })}
          disabled={disabled || !canAdd}
          onClick={() => {
            onChange(count + 1);
          }}
        >
          +
        </Button>
      </span>
    </li>
  );
}

export function CombatStartForm({
  company,
  adventureId,
  run,
  pending,
}: {
  company: TorCompany;
  adventureId: string;
  run: TorRun;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const foesTitleId = useId();
  const [counts, setCounts] = useState<FoeCounts>({});
  const [text, setText] = useState('');
  const [darkness, setDarkness] = useState(false);
  const [sunlight, setSunlight] = useState(false);
  const [fire, setFire] = useState(false);
  const [stances, setStances] = useState<Readonly<Record<string, TorStance>>>({});
  const strider = isStrider(company);
  const groups = foeSpecs(counts);
  const total = totalFoes(counts);
  const stanceOf = (heroId: string): TorStance => stances[heroId] ?? 'open';
  const problem = stanceProblem({
    strider,
    stances: company.heroes.filter((h) => h.state.endurance > 0).map((h) => stanceOf(h.id)),
    activeFoes: total,
  });

  if (company.heroes.length === 0) {
    return <p className="text-sm text-muted">{t('tor.combat.noHeroes')}</p>;
  }

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    if (groups.length === 0 || problem !== null) return;
    void run('torCombatStart', {
      params: { adventureId },
      body: {
        foes: groups,
        darkness,
        sunlight,
        fire,
        stances: Object.fromEntries(company.heroes.map((h) => [h.id, stanceOf(h.id)])),
        ...(text.trim() ? { description: text.trim() } : {}),
      },
    }).then(
      () => undefined,
      () => undefined,
    );
  };

  const summary =
    groups.length === 0
      ? t('tor.combat.start.none')
      : t('tor.combat.start.selected', {
          count: total,
          list: groups
            .map(
              (g) =>
                `${name('adversaries', g.adversary)}${g.count > 1 ? ` ×${String(g.count)}` : ''}`,
            )
            .join(', '),
        });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <p className="text-sm text-muted">{t('tor.combat.start.intro')}</p>

      <section className="flex flex-col gap-3" aria-labelledby={foesTitleId}>
        <h3 id={foesTitleId} className="font-display text-lg font-semibold">
          {t('tor.combat.start.foes')}
        </h3>
        {TOR_FOE_FAMILIES.map((family) => (
          <div key={family} role="group" aria-label={t(`tor.combat.families.${family}`)}>
            <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
              {t(`tor.combat.families.${family}`)}
            </p>
            <ul className="flex flex-col gap-1.5">
              {TOR_ADVERSARIES.filter((a) => TOR_ADVERSARY_DATA[a].family === family).map((a) => {
                const count = counts[a] ?? 0;
                return (
                  <AdversaryRow
                    key={a}
                    adversary={a}
                    count={count}
                    disabled={pending}
                    canAdd={total < TOR_MAX_FOES && (count > 0 || groups.length < MAX_FOE_GROUPS)}
                    onChange={(next) => {
                      setCounts((current) => ({ ...current, [a]: Math.max(0, next) }));
                    }}
                  />
                );
              })}
            </ul>
          </div>
        ))}
        <p className="text-xs text-muted">
          {t('tor.combat.start.max', { max: TOR_MAX_FOES, groups: MAX_FOE_GROUPS })}
        </p>
      </section>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-display text-lg font-semibold">
          {t('tor.combat.start.place')}
        </legend>
        <TextField
          label={t('tor.combat.start.description')}
          placeholder={t('tor.combat.start.descriptionPlaceholder')}
          value={text}
          maxLength={300}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <Checkbox
          label={t('tor.combat.start.darkness')}
          hint={t('tor.combat.start.darknessHint')}
          checked={darkness}
          onChange={(e) => {
            setDarkness(e.target.checked);
          }}
        />
        <Checkbox
          label={t('tor.combat.start.sunlight')}
          hint={t('tor.combat.start.sunlightHint')}
          checked={sunlight}
          onChange={(e) => {
            setSunlight(e.target.checked);
          }}
        />
        <Checkbox
          label={t('tor.combat.start.fire')}
          hint={t('tor.combat.start.fireHint')}
          checked={fire}
          onChange={(e) => {
            setFire(e.target.checked);
          }}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-display text-lg font-semibold">
          {t('tor.combat.start.stances')}
        </legend>
        <p className="text-xs text-muted">{t('tor.combat.start.stancesHint')}</p>
        {company.heroes.map((hero) => {
          const value = stanceOf(hero.id);
          return (
            <SelectField
              key={hero.id}
              label={hero.name}
              hint={t(`tor.combat.stanceHints.${value}`)}
              value={value}
              onChange={(e) => {
                const next = TOR_STANCES.find((s) => s === e.target.value);
                if (next) setStances((current) => ({ ...current, [hero.id]: next }));
              }}
            >
              {stancesFor(strider).map((s) => (
                <option key={s} value={s}>
                  {name('stances', s)}
                </option>
              ))}
            </SelectField>
          );
        })}
        {problem !== null ? (
          <p role="alert" className="text-sm text-no">
            {t(`tor.combat.stanceProblems.${problem}`)}
          </p>
        ) : null}
        <StanceGuide strider={strider} />
      </fieldset>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <p className="text-sm font-semibold" aria-live="polite">
          {summary}
        </p>
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          disabled={pending || groups.length === 0 || problem !== null}
        >
          {t('tor.combat.start.submit')}
        </Button>
      </div>
    </form>
  );
}
