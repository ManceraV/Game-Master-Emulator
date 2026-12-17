/**
 * Formulario de un adversario propio de The One Ring. Lo más rápido es copiar los números de uno del
 * libro y retocarlos: por eso «Copiar los números de» va arriba, junto al nombre.
 */
import {
  TOR_ADVERSARIES,
  TOR_ADVERSARY_DATA,
  TOR_CULTURES,
  TOR_FELL_ABILITIES,
  TOR_FOE_FAMILIES,
  TOR_FOE_SPECIALS,
} from '@gme/engine';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, SelectField, TextField } from '../../components/ui.tsx';
import { useTorNames } from '../../tor/ui.tsx';
import {
  copyAdversary,
  FOE_LIMITS,
  type FoeNumber,
  MAX_OWN_ATTACKS,
  newAttack,
  type OwnAttackDraft,
  type OwnFoeDraft,
  ownFoeProblem,
} from './own-foe.ts';

/** Quita o pone un elemento de una lista, en el orden del libro. */
const toggled = <T,>(all: readonly T[], list: readonly T[], item: T): T[] =>
  all.filter((x) => (x === item ? !list.includes(x) : list.includes(x)));

function NumberField({
  field,
  label,
  value,
  onChange,
}: {
  field: FoeNumber;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [min, max] = FOE_LIMITS[field];
  return (
    <TextField
      label={label}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
}

function AttackFields({
  index,
  attack,
  onChange,
  onRemove,
}: {
  index: number;
  attack: OwnAttackDraft;
  onChange: (attack: OwnAttackDraft) => void;
  onRemove: (() => void) | null;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const title = t('tor.combat.own.attack', { n: index + 1 });
  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <TextField
        label={t('tor.combat.own.attackName')}
        placeholder={t('tor.combat.own.attackPlaceholder')}
        value={attack.name}
        maxLength={40}
        autoComplete="off"
        onChange={(e) => {
          onChange({ ...attack, name: e.target.value });
        }}
      />
      <div className="grid grid-cols-3 gap-2">
        {(['rating', 'damage', 'injury'] as const).map((field) => (
          <NumberField
            key={field}
            field={field}
            label={t(`tor.combat.own.${field}`)}
            value={attack[field]}
            onChange={(value) => {
              onChange({ ...attack, [field]: value });
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Checkbox
          label={t('tor.combat.own.ranged')}
          checked={attack.ranged}
          onChange={(e) => {
            onChange({ ...attack, ranged: e.target.checked });
          }}
        />
        {TOR_FOE_SPECIALS.map((special) => (
          <Checkbox
            key={special}
            label={name('combatSpecials', special)}
            checked={attack.specials.includes(special)}
            onChange={() => {
              onChange({
                ...attack,
                specials: toggled(TOR_FOE_SPECIALS, attack.specials, special),
              });
            }}
          />
        ))}
      </div>
      {onRemove ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-end"
          aria-label={t('tor.combat.own.removeAttack', { n: index + 1 })}
          onClick={onRemove}
        >
          {t('tor.combat.own.removeAttackShort')}
        </Button>
      ) : null}
    </fieldset>
  );
}

/** Las habilidades que se marcan: «Odio a un pueblo» sale de elegir el pueblo. */
const PICKABLE = TOR_FELL_ABILITIES.filter((a) => a !== 'hatred');

export function OwnFoeForm({
  initial,
  editing,
  maxCount,
  onSave,
  onCancel,
}: {
  initial: OwnFoeDraft;
  editing: boolean;
  /** Cuántos caben aún en el combate. */
  maxCount: number;
  onSave: (draft: OwnFoeDraft) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { name, description, locale } = useTorNames();
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<OwnFoeDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const problem = ownFoeProblem(draft);
  // No es un <form>: va dentro del de empezar el combate, y Enter no debe empezarlo.
  return (
    <div
      role="group"
      aria-label={t('tor.combat.own.title')}
      className="flex flex-col gap-3 rounded-lg border border-accent/60 bg-accent/5 px-3 py-3"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <TextField
        label={t('tor.combat.own.name')}
        placeholder={t('tor.combat.own.namePlaceholder')}
        value={draft.name}
        maxLength={60}
        autoComplete="off"
        onChange={(e) => {
          set({ name: e.target.value });
        }}
      />
      <SelectField
        label={t('tor.combat.own.copy')}
        hint={t('tor.combat.own.copyHint')}
        value=""
        onChange={(e) => {
          const from = TOR_ADVERSARIES.find((a) => a === e.target.value);
          if (from) setDraft((current) => copyAdversary(current, from, locale));
        }}
      >
        <option value="">{t('tor.combat.own.copyNone')}</option>
        {TOR_FOE_FAMILIES.map((family) => (
          <optgroup key={family} label={t(`tor.combat.families.${family}`)}>
            {TOR_ADVERSARIES.filter((a) => TOR_ADVERSARY_DATA[a].family === family).map((a) => (
              <option key={a} value={a}>
                {name('adversaries', a)}
              </option>
            ))}
          </optgroup>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <TextField
          label={t('tor.combat.own.count')}
          type="number"
          inputMode="numeric"
          min={1}
          max={maxCount}
          value={draft.count}
          onChange={(e) => {
            set({
              count: Math.min(maxCount, Math.max(1, Math.round(Number(e.target.value) || 1))),
            });
          }}
        />
        {(['attributeLevel', 'endurance', 'might', 'parry', 'armour'] as const).map((field) => (
          <NumberField
            key={field}
            field={field}
            label={t(`tor.combat.own.${field}`)}
            value={draft[field]}
            onChange={(value) => {
              set({ [field]: value });
            }}
          />
        ))}
        <SelectField
          label={t('tor.combat.own.pool')}
          value={draft.pool}
          onChange={(e) => {
            set({ pool: e.target.value === 'resolve' ? 'resolve' : 'hate' });
          }}
        >
          <option value="hate">{name('foePools', 'hate')}</option>
          <option value="resolve">{name('foePools', 'resolve')}</option>
        </SelectField>
        <NumberField
          field="poolMax"
          label={t('tor.combat.own.poolMax', { pool: name('foePools', draft.pool) })}
          value={draft.poolMax}
          onChange={(poolMax) => {
            set({ poolMax });
          }}
        />
        <SelectField
          label={t('tor.combat.own.family')}
          value={draft.family}
          onChange={(e) => {
            set({ family: TOR_FOE_FAMILIES.find((f) => f === e.target.value) ?? '' });
          }}
        >
          <option value="">{t('tor.combat.own.familyNone')}</option>
          {TOR_FOE_FAMILIES.map((family) => (
            <option key={family} value={family}>
              {t(`tor.combat.families.${family}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <Checkbox
        label={t('tor.combat.own.large')}
        hint={t('tor.combat.own.largeHint')}
        checked={draft.large}
        onChange={(e) => {
          set({ large: e.target.checked });
        }}
      />

      {draft.attacks.map((attack, index) => (
        <AttackFields
          // Los ataques no tienen otra identidad que su posición.
          key={index}
          index={index}
          attack={attack}
          onChange={(next) => {
            set({ attacks: draft.attacks.map((a, i) => (i === index ? next : a)) });
          }}
          onRemove={
            draft.attacks.length > 1
              ? () => {
                  set({ attacks: draft.attacks.filter((_, i) => i !== index) });
                }
              : null
          }
        />
      ))}
      {draft.attacks.length < MAX_OWN_ATTACKS ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          onClick={() => {
            set({ attacks: [...draft.attacks, newAttack()] });
          }}
        >
          {t('tor.combat.own.addAttack')}
        </Button>
      ) : null}

      <SelectField
        label={t('tor.combat.own.hatred')}
        hint={t('tor.combat.own.hatredHint')}
        value={draft.hatred}
        onChange={(e) => {
          set({ hatred: TOR_CULTURES.find((c) => c === e.target.value) ?? '' });
        }}
      >
        <option value="">{t('tor.combat.own.hatredNone')}</option>
        {TOR_CULTURES.map((culture) => (
          <option key={culture} value={culture}>
            {name('cultures', culture)}
          </option>
        ))}
      </SelectField>

      <details className="rounded-lg border border-line px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">
          {t('tor.combat.own.abilities')}
          {draft.abilities.length > 0 ? (
            <span className="text-muted"> · {draft.abilities.length}</span>
          ) : null}
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          {PICKABLE.map((ability) => (
            <Checkbox
              key={ability}
              label={name('fellAbilities', ability)}
              hint={description('fellAbilities', ability)}
              checked={draft.abilities.includes(ability)}
              onChange={() => {
                set({ abilities: toggled(PICKABLE, draft.abilities, ability) });
              }}
            />
          ))}
          {draft.abilities.includes('strike-fear') ? (
            <NumberField
              field="fearPoints"
              label={t('tor.combat.own.fearPoints')}
              value={draft.fearPoints}
              onChange={(fearPoints) => {
                set({ fearPoints });
              }}
            />
          ) : null}
        </div>
      </details>

      <Checkbox
        label={t('tor.combat.own.keep')}
        hint={t('tor.combat.own.keepHint')}
        checked={draft.keep}
        onChange={(e) => {
          set({ keep: e.target.checked });
        }}
      />

      {tried && problem !== null ? (
        <p role="alert" className="text-sm text-no">
          {t(`tor.combat.own.problems.${problem}`)}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          {t('tor.combat.cancel')}
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            setTried(true);
            if (problem === null) onSave(draft);
          }}
        >
          {editing ? t('tor.combat.own.save') : t('tor.combat.own.add')}
        </Button>
      </div>
    </div>
  );
}
