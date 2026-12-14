import { label, type LabelGroup, type SettingKey, settingText } from '@gme/content';
import {
  CHAOS_ADJUSTMENT_MODES,
  CHAOS_FLAVORS,
  EVENT_FOCUS_POLICIES,
  FATE_METHODS,
} from '@gme/engine';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../i18n/index.ts';
import type { RuleSettings } from '../lib/types.ts';
import { Explain } from './explain.tsx';
import { Checkbox, SelectField, TextField } from './ui.tsx';

type EnumKey =
  | 'fateMethod'
  | 'chaosFlavor'
  | 'chaosAdjustment'
  | 'eventFocusPolicy'
  | 'onEmptyListLine'
  | 'sceneBoundaries';

/** Cada ajuste con enumeración: sus valores y el grupo de etiquetas de @gme/content. */
export const ENUM_SETTINGS: readonly {
  key: EnumKey;
  group: LabelGroup;
  values: readonly string[];
}[] = [
  { key: 'fateMethod', group: 'fateMethod', values: FATE_METHODS },
  { key: 'chaosFlavor', group: 'chaosFlavor', values: CHAOS_FLAVORS },
  { key: 'chaosAdjustment', group: 'chaosAdjustment', values: CHAOS_ADJUSTMENT_MODES },
  { key: 'eventFocusPolicy', group: 'focusPolicy', values: EVENT_FOCUS_POLICIES },
  { key: 'onEmptyListLine', group: 'emptyLinePolicy', values: ['ask', 'reroll'] },
  {
    key: 'sceneBoundaries',
    group: 'sceneBoundaries',
    values: ['interest', 'timeOrLocation', 'narrativeShift', 'mood'],
  },
];

export function SettingExplain({ setting }: { setting: SettingKey }) {
  const locale = useLocale();
  const text = settingText(setting, locale);
  return <Explain title={text.title} explanation={text.explanation} page={text.page} />;
}

/** Valor legible de un ajuste (para la tabla de preajustes del onboarding). */
export function settingValueLabel(
  settings: RuleSettings,
  key: SettingKey,
  locale: 'es' | 'en',
): string {
  const enumSetting = ENUM_SETTINGS.find((s) => s.key === key);
  if (enumSetting) return label(enumSetting.group, settings[enumSetting.key], locale);
  if (key === 'perilPoints') {
    return settings.perilPoints.enabled ? String(settings.perilPoints.quantity) : '—';
  }
  if (key === 'preparedAdventure') return settings.preparedAdventure.enabled ? '✓' : '—';
  return String(settings.startingChaosFactor);
}

export function RuleSettingsEditor({
  value,
  onChange,
}: {
  value: RuleSettings;
  onChange: (next: RuleSettings) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {ENUM_SETTINGS.map(({ key, group, values }) => (
          <SelectField
            key={key}
            label={settingText(key, locale).title}
            aside={<SettingExplain setting={key} />}
            value={value[key]}
            onChange={(e) => {
              onChange({ ...value, [key]: e.target.value });
            }}
          >
            {values.map((v) => (
              <option key={v} value={v}>
                {label(group, v, locale)}
              </option>
            ))}
          </SelectField>
        ))}
        <SelectField
          label={settingText('startingChaosFactor', locale).title}
          aside={<SettingExplain setting="startingChaosFactor" />}
          value={value.startingChaosFactor}
          onChange={(e) => {
            onChange({
              ...value,
              startingChaosFactor: Number(e.target.value) as RuleSettings['startingChaosFactor'],
            });
          }}
        >
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </SelectField>
      </div>

      <details className="gme-card px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">
          {t('settingsEditor.advanced')}
        </summary>
        <p className="mt-2 text-xs text-muted">{t('settingsEditor.phase3')}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <Checkbox
                label={t('settingsEditor.perilEnabled')}
                checked={value.perilPoints.enabled}
                onChange={(e) => {
                  onChange({
                    ...value,
                    perilPoints: { ...value.perilPoints, enabled: e.target.checked },
                  });
                }}
              />
              <SettingExplain setting="perilPoints" />
            </div>
            {value.perilPoints.enabled ? (
              <>
                <TextField
                  label={t('settingsEditor.perilQuantity')}
                  type="number"
                  min={0}
                  max={10}
                  value={value.perilPoints.quantity}
                  onChange={(e) => {
                    const quantity = Math.max(
                      0,
                      Math.min(10, Math.trunc(Number(e.target.value) || 0)),
                    );
                    onChange({ ...value, perilPoints: { ...value.perilPoints, quantity } });
                  }}
                />
                <Checkbox
                  label={t('settingsEditor.perilReplenish')}
                  checked={value.perilPoints.replenishEachSession}
                  onChange={(e) => {
                    onChange({
                      ...value,
                      perilPoints: { ...value.perilPoints, replenishEachSession: e.target.checked },
                    });
                  }}
                />
              </>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <Checkbox
                label={t('settingsEditor.preparedEnabled')}
                checked={value.preparedAdventure.enabled}
                onChange={(e) => {
                  onChange({
                    ...value,
                    preparedAdventure: { ...value.preparedAdventure, enabled: e.target.checked },
                  });
                }}
              />
              <SettingExplain setting="preparedAdventure" />
            </div>
            {value.preparedAdventure.enabled ? (
              <TextField
                label={t('settingsEditor.preparedDiminisher')}
                maxLength={20}
                value={value.preparedAdventure.diminisher ?? ''}
                onChange={(e) => {
                  onChange({
                    ...value,
                    preparedAdventure: {
                      ...value.preparedAdventure,
                      diminisher: e.target.value || null,
                    },
                  });
                }}
              />
            ) : null}
          </div>
        </div>
      </details>
    </div>
  );
}
