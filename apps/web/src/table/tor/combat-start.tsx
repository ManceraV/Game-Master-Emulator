/**
 * Empezar un combate de The One Ring: los adversarios del libro (cuántos, con nombre propio o con
 * «Odio» a un pueblo), los propios de la mesa, qué pasa, las condiciones del lugar y la postura
 * inicial de cada héroe. Es la petición `torCombatStart`.
 */
import {
  TOR_ADVERSARIES,
  TOR_ADVERSARY_DATA,
  TOR_CULTURES,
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
  canHate,
  type FoeCounts,
  type FoeDetails,
  type FoeDetailsMap,
  foeSpecs,
  isStrider,
  MAX_FOE_GROUPS,
  stanceProblem,
  totalFoes,
} from './combat-state.ts';
import { StanceGuide, stancesFor } from './combat-stance.tsx';
import { newOwnFoe, type OwnFoeDraft } from './own-foe.ts';
import { OwnFoeForm } from './own-foe-form.tsx';
import type { TorRun } from './tor-tools.tsx';

const NO_DETAILS: FoeDetails = { name: '', hatred: '' };

function AdversaryRow({
  adversary,
  count,
  canAdd,
  disabled,
  details,
  onChange,
  onDetails,
}: {
  adversary: TorAdversary;
  count: number;
  canAdd: boolean;
  disabled: boolean;
  details: FoeDetails;
  onChange: (count: number) => void;
  onDetails: (details: FoeDetails) => void;
}) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const data = TOR_ADVERSARY_DATA[adversary];
  const label = name('adversaries', adversary);
  return (
    <li
      className={
        count > 0
          ? 'flex flex-wrap items-start justify-between gap-3 rounded-lg border border-accent bg-raised px-3 py-2'
          : 'flex flex-wrap items-start justify-between gap-3 rounded-lg border border-line px-3 py-2'
      }
    >
      <div className="min-w-0 flex-1">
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
      {count > 0 ? (
        <details className="w-full">
          <summary className="cursor-pointer text-xs font-medium">
            {canHate(adversary)
              ? t('tor.combat.start.detailsHatred')
              : t('tor.combat.start.details')}
          </summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <TextField
              label={t('tor.combat.start.ownName')}
              placeholder={label}
              value={details.name}
              maxLength={60}
              autoComplete="off"
              onChange={(e) => {
                onDetails({ ...details, name: e.target.value });
              }}
            />
            {canHate(adversary) ? (
              <SelectField
                label={t('tor.combat.own.hatred')}
                hint={t('tor.combat.own.hatredHint')}
                value={details.hatred}
                onChange={(e) => {
                  onDetails({
                    ...details,
                    hatred: TOR_CULTURES.find((c) => c === e.target.value) ?? '',
                  });
                }}
              >
                <option value="">
                  {data.hatred ? name('cultures', data.hatred) : t('tor.combat.own.hatredNone')}
                </option>
                {TOR_CULTURES.filter((c) => c !== data.hatred).map((culture) => (
                  <option key={culture} value={culture}>
                    {name('cultures', culture)}
                  </option>
                ))}
              </SelectField>
            ) : null}
          </div>
        </details>
      ) : null}
    </li>
  );
}

/** Los adversarios propios de este combate, con su formulario. */
function OwnFoes({
  own,
  canAdd,
  room,
  disabled,
  onChange,
  editing,
  onEditing,
}: {
  own: readonly OwnFoeDraft[];
  canAdd: boolean;
  /** Cuántos enemigos caben aún. */
  room: number;
  disabled: boolean;
  onChange: (own: readonly OwnFoeDraft[]) => void;
  /** Posición del que se edita; `own.length`, uno nuevo; `null`, ninguno. */
  editing: number | null;
  onEditing: (index: number | null) => void;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const current = editing === null ? null : (own[editing] ?? newOwnFoe());
  return (
    <div role="group" aria-label={t('tor.combat.own.group')}>
      <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
        {t('tor.combat.own.group')}
      </p>
      {own.length > 0 ? (
        <ul className="mb-2 flex flex-col gap-1.5">
          {own.map((draft, index) => (
            <li
              key={`${String(index)}-${draft.name}`}
              className="flex items-start justify-between gap-3 rounded-lg border border-accent bg-raised px-3 py-2"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {draft.name.trim()}
                  {draft.count > 1 ? ` ×${String(draft.count)}` : ''}
                </p>
                <p className="text-xs">
                  {t('tor.combat.start.stats', {
                    endurance: draft.endurance,
                    pool: name('foePools', draft.pool),
                    poolMax: draft.poolMax,
                    parry: draft.parry,
                    armour: draft.armour,
                  })}
                </p>
              </div>
              <span className="flex shrink-0 gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled || editing !== null}
                  aria-label={t('tor.combat.own.edit', { name: draft.name })}
                  onClick={() => {
                    onEditing(index);
                  }}
                >
                  ✎
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled || editing !== null}
                  aria-label={t('tor.combat.start.remove', { name: draft.name })}
                  onClick={() => {
                    onChange(own.filter((_, i) => i !== index));
                  }}
                >
                  ✕
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {current !== null && editing !== null ? (
        <OwnFoeForm
          initial={current}
          editing={editing < own.length}
          maxCount={room + (own[editing]?.count ?? 0)}
          onSave={(draft) => {
            onChange(
              editing < own.length
                ? own.map((d, i) => (i === editing ? draft : d))
                : [...own, draft],
            );
            onEditing(null);
          }}
          onCancel={() => {
            onEditing(null);
          }}
        />
      ) : (
        <Button
          size="sm"
          disabled={disabled || !canAdd}
          onClick={() => {
            onEditing(own.length);
          }}
        >
          {t('tor.combat.own.open')}
        </Button>
      )}
    </div>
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
  const { name, locale } = useTorNames();
  const foesTitleId = useId();
  const [counts, setCounts] = useState<FoeCounts>({});
  const [details, setDetails] = useState<FoeDetailsMap>({});
  const [own, setOwn] = useState<readonly OwnFoeDraft[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [darkness, setDarkness] = useState(false);
  const [sunlight, setSunlight] = useState(false);
  const [fire, setFire] = useState(false);
  const [stances, setStances] = useState<Readonly<Record<string, TorStance>>>({});
  const strider = isStrider(company);
  const groups = foeSpecs(counts, details, own, locale);
  const total = totalFoes(counts, own);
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
    if (groups.length === 0 || problem !== null || editing !== null) return;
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
                `${g.name ?? ('adversary' in g ? name('adversaries', g.adversary) : '')}${g.count > 1 ? ` ×${String(g.count)}` : ''}`,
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
                    details={details[a] ?? NO_DETAILS}
                    onChange={(next) => {
                      setCounts((current) => ({ ...current, [a]: Math.max(0, next) }));
                    }}
                    onDetails={(next) => {
                      setDetails((current) => ({ ...current, [a]: next }));
                    }}
                  />
                );
              })}
            </ul>
          </div>
        ))}
        <OwnFoes
          own={own}
          canAdd={total < TOR_MAX_FOES && groups.length < MAX_FOE_GROUPS}
          room={TOR_MAX_FOES - total}
          disabled={pending}
          onChange={setOwn}
          editing={editing}
          onEditing={setEditing}
        />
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
          {editing === null ? summary : t('tor.combat.own.unfinished')}
        </p>
        <Button
          type="submit"
          variant="primary"
          className="self-end"
          disabled={pending || groups.length === 0 || problem !== null || editing !== null}
        >
          {t('tor.combat.start.submit')}
        </Button>
      </div>
    </form>
  );
}
