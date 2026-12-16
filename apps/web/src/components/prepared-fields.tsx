/**
 * Campos de una aventura preparada (docs/02 §2.12, p. 156–165): si la historia sale de un libro y
 * cuánto se reducen sus retos. Los usan el asistente, «Nueva aventura», los ajustes y la Mesa.
 */
import { DIMINISHERS, parseDiminisher } from '@gme/engine';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PreparedAdventure } from '../lib/types.ts';
import { Checkbox, SelectField, TextField } from './ui.tsx';

export const NOT_PREPARED: PreparedAdventure = { enabled: false, diminisher: null };

const OTHER = 'other';
const isListed = (value: string | null) =>
  value === null || (DIMINISHERS as readonly string[]).includes(value);

/** Disminuidor: las fracciones del libro o una propia. */
export function DiminisherField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation();
  const [custom, setCustom] = useState(!isListed(value));
  return (
    <div className="flex flex-col gap-2">
      <SelectField
        label={t('prepared.diminisher')}
        hint={t('prepared.diminisherHint')}
        value={custom ? OTHER : (value ?? '')}
        onChange={(e) => {
          const next = e.target.value;
          setCustom(next === OTHER);
          onChange(next === OTHER || next === '' ? null : next);
        }}
      >
        <option value="">{t('prepared.full')}</option>
        {DIMINISHERS.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
        <option value={OTHER}>{t('prepared.other')}</option>
      </SelectField>
      {custom ? (
        <TextField
          label={t('prepared.otherLabel')}
          placeholder="2/3"
          maxLength={20}
          value={value ?? ''}
          error={value && parseDiminisher(value) === null ? t('prepared.otherInvalid') : undefined}
          onChange={(e) => {
            onChange(e.target.value.trim() ? e.target.value : null);
          }}
        />
      ) : null}
    </div>
  );
}

/** Casilla «Aventura preparada» con su Disminuidor. */
export function PreparedFields({
  value,
  onChange,
}: {
  value: PreparedAdventure;
  onChange: (value: PreparedAdventure) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <Checkbox
        label={t('prepared.enabled')}
        hint={t('prepared.enabledHint')}
        checked={value.enabled}
        onChange={(e) => {
          onChange({ ...value, enabled: e.target.checked });
        }}
      />
      {value.enabled ? (
        <DiminisherField
          value={value.diminisher}
          onChange={(diminisher) => {
            onChange({ ...value, diminisher });
          }}
        />
      ) : null}
    </div>
  );
}
