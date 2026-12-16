/**
 * Onboarding de una campaña, aventura o one-shot en 5 pasos (docs/03 §3.3). Se puede saltar desde
 * el paso 2 con los valores por defecto. Al terminar crea la campaña y abre la primera escena.
 */
import { GENRES, label, type Locale, ruleText, settingText, SYSTEMS } from '@gme/content';
import { presetSettings, RULE_PRESETS, type RuleId, type RulePreset } from '@gme/engine';
import { useMutation, useQuery } from '@tanstack/react-query';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  RuleSettingsEditor,
  SettingExplain,
  settingValueLabel,
} from '../components/rule-settings-editor.tsx';
import { Explain } from '../components/explain.tsx';
import { DiminisherField, NOT_PREPARED } from '../components/prepared-fields.tsx';
import { useToast } from '../components/toast.tsx';
import { Badge, Button, Checkbox, cx, TextArea, TextField } from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { api } from '../lib/api.ts';
import { lines } from '../lib/format.ts';
import { meaningTablesQuery } from '../lib/queries.ts';
import type {
  CampaignKind,
  CreateCampaignRequest,
  FirstSceneStrategy,
  PreparedAdventure,
  RuleSettings,
  Ruleset,
  StartFirstSceneBody,
} from '../lib/types.ts';

/** Nombre del sistema que se guarda en las campañas de The One Ring. */
export const TOR_SYSTEM_NAME = 'The One Ring';
/** Lo que escribe alguien que busca The One Ring en el campo de sistema. */
const TOR_QUERY = /one\s*ring|anillo|strider|tor\b|tolkien|tierra media|middle.?earth/i;

export const STEPS = ['kind', 'system', 'characters', 'style', 'firstScene'] as const;
const KINDS: readonly CampaignKind[] = ['oneShot', 'adventure', 'campaign'];
const STRATEGIES: readonly FirstSceneStrategy[] = ['idea', 'randomEvent', 'meaning', 'fourW'];
const SETTING_ROWS = [
  'fateMethod',
  'chaosFlavor',
  'chaosAdjustment',
  'eventFocusPolicy',
  'perilPoints',
  'startingChaosFactor',
] as const;

export interface OnboardingDraft {
  kind: CampaignKind;
  title: string;
  rpgSystem: string;
  genres: string[];
  playMode: 'solo' | 'group';
  /** `tor-strider`: The One Ring con el modo Strider (creador de héroes y tiradas del juego). */
  ruleset: Ruleset;
  characters: { name: string; concept: string }[];
  preset: RulePreset;
  /** Ajustes completos si el usuario eligió "Personalizar". */
  customSettings: RuleSettings | null;
  strategy: FirstSceneStrategy;
  idea: string;
  meaningTableIds: string[];
  seedThreads: string;
  seedCharacters: string;
  /** La historia sale de una aventura ya escrita (p. 156). */
  prepared: PreparedAdventure;
  seedFeatures: string;
}

export const initialDraft = (): OnboardingDraft => ({
  kind: 'adventure',
  title: '',
  rpgSystem: '',
  genres: [],
  playMode: 'solo',
  ruleset: 'generic',
  characters: [{ name: '', concept: '' }],
  preset: 'classic',
  customSettings: null,
  strategy: 'randomEvent',
  idea: '',
  meaningTableIds: [],
  seedThreads: '',
  seedCharacters: '',
  prepared: NOT_PREPARED,
  seedFeatures: '',
});

/** Petición de creación a partir del borrador (los vacíos toman el valor por defecto). */
export function buildCreateCampaign(
  draft: OnboardingDraft,
  defaults: { title: string; system: string },
): CreateCampaignRequest {
  const tor = draft.ruleset === 'tor-strider';
  return {
    kind: draft.kind,
    title: draft.title.trim() || defaults.title,
    rpgSystem: draft.rpgSystem.trim() || (tor ? TOR_SYSTEM_NAME : defaults.system),
    genres: draft.genres,
    playMode: draft.playMode,
    ruleset: draft.ruleset,
    // En The One Ring los héroes salen del creador, después de crear la campaña.
    characters: tor
      ? []
      : draft.characters
          .filter((c) => c.name.trim())
          .map((c) => ({ name: c.name.trim(), concept: c.concept.trim() })),
    preset: draft.preset,
    ...(draft.customSettings ? { ruleSettings: draft.customSettings } : {}),
    suggestedMeaningTables: [],
    firstAdventure: {
      threads: lines(draft.seedThreads),
      characters: lines(draft.seedCharacters),
      ...(draft.prepared.enabled
        ? {
            features: lines(draft.seedFeatures),
            preparedAdventure: {
              enabled: true,
              diminisher: draft.prepared.diminisher?.trim() || null,
            },
          }
        : {}),
    },
  };
}

export function buildFirstScene(draft: OnboardingDraft): StartFirstSceneBody {
  const body: StartFirstSceneBody = { strategy: draft.strategy };
  if (draft.strategy === 'idea' && draft.idea.trim()) body.idea = draft.idea.trim();
  if (draft.strategy === 'meaning' && draft.meaningTableIds.length > 0) {
    body.meaningTableIds = draft.meaningTableIds.slice(0, 4);
  }
  return body;
}

function ChoiceCard({
  selected,
  onSelect,
  title,
  children,
  badge,
}: {
  selected: boolean;
  onSelect: () => void;
  title: ReactNode;
  children?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cx(
        'gme-card flex flex-col items-start gap-2 px-5 py-4 text-left transition-colors hover:border-accent',
        selected && 'border-accent bg-raised ring-1 ring-accent',
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="font-display text-lg font-semibold">{title}</span>
        {badge}
      </span>
      {children ? <span className="text-sm text-muted">{children}</span> : null}
    </button>
  );
}

function KindStep({ draft, set }: StepProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { prepared } = draft;
  return (
    <div className="flex flex-col gap-8">
      <div
        role="radiogroup"
        aria-label={t('onboarding.steps.kind')}
        className="grid gap-4 md:grid-cols-3"
      >
        {KINDS.map((kind) => (
          <ChoiceCard
            key={kind}
            selected={draft.kind === kind}
            onSelect={() => {
              set({ kind });
            }}
            title={label('campaignKind', kind, locale)}
          >
            {t(`onboarding.kinds.${kind}`)}
          </ChoiceCard>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <h2 id="story-source" className="font-display text-xl font-semibold">
          {t('onboarding.source.title')}
        </h2>
        <div role="radiogroup" aria-labelledby="story-source" className="grid gap-4 md:grid-cols-2">
          <ChoiceCard
            selected={!prepared.enabled}
            onSelect={() => {
              set({
                prepared: NOT_PREPARED,
                ...(draft.strategy === 'idea' && !draft.idea
                  ? { strategy: initialDraft().strategy }
                  : {}),
              });
            }}
            title={t('onboarding.source.improvised')}
          >
            {t('onboarding.source.improvisedHint')}
          </ChoiceCard>
          <ChoiceCard
            selected={prepared.enabled}
            onSelect={() => {
              // El libro ya dice cómo empieza: la primera escena parte de ahí (p. 159).
              set({ prepared: { ...prepared, enabled: true }, strategy: 'idea' });
            }}
            title={t('onboarding.source.prepared')}
          >
            {t('onboarding.source.preparedHint')}
          </ChoiceCard>
        </div>
        {prepared.enabled ? (
          <div className="max-w-md">
            <DiminisherField
              value={prepared.diminisher}
              onChange={(diminisher) => {
                set({ prepared: { ...prepared, diminisher } });
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SystemStep({ draft, set }: StepProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [customGenre, setCustomGenre] = useState('');
  const query = draft.rpgSystem.trim().toLowerCase();
  const matches = SYSTEMS.filter((s) => !query || s.name.toLowerCase().includes(query)).slice(0, 8);
  const exact = SYSTEMS.some((s) => s.name.toLowerCase() === query);
  const toggleGenre = (id: string) => {
    set({
      genres: draft.genres.includes(id)
        ? draft.genres.filter((g) => g !== id)
        : [...draft.genres, id],
    });
  };
  const genreLabel = (id: string) => GENRES.find((g) => g.id === id)?.labels[locale] ?? id;
  const tor = draft.ruleset === 'tor-strider';
  const chooseTor = () => {
    set({
      ruleset: 'tor-strider',
      rpgSystem: TOR_SYSTEM_NAME,
      genres: draft.genres.length > 0 ? draft.genres : ['fantasy'],
    });
  };
  const chooseGeneric = () => {
    set({
      ruleset: 'generic',
      ...(draft.rpgSystem === TOR_SYSTEM_NAME ? { rpgSystem: '' } : {}),
    });
  };
  const torMatches = !tor && query !== '' && TOR_QUERY.test(query);

  return (
    <div className="flex flex-col gap-6">
      <div
        role="radiogroup"
        aria-label={t('tor.system.label')}
        className="grid gap-3 md:grid-cols-2"
      >
        <ChoiceCard
          selected={tor}
          onSelect={chooseTor}
          title={t('tor.system.tor')}
          badge={<Badge className="border-accent">{t('tor.system.rulesIncluded')}</Badge>}
        >
          {t('tor.system.torHint')}
        </ChoiceCard>
        <ChoiceCard selected={!tor} onSelect={chooseGeneric} title={t('tor.system.generic')}>
          {t('tor.system.genericHint')}
        </ChoiceCard>
      </div>
      <TextField
        label={t('onboarding.system.title')}
        placeholder={t('onboarding.system.titlePlaceholder')}
        value={draft.title}
        maxLength={120}
        onChange={(e) => {
          set({ title: e.target.value });
        }}
      />
      <div className="flex flex-col gap-2">
        <TextField
          label={t('onboarding.system.search')}
          placeholder={t('onboarding.system.searchPlaceholder')}
          hint={tor ? t('tor.system.includedHint') : t('onboarding.system.hint')}
          value={draft.rpgSystem}
          maxLength={80}
          onChange={(e) => {
            set({ rpgSystem: e.target.value });
          }}
        />
        <div className="flex flex-wrap gap-2">
          {torMatches ? (
            <button
              type="button"
              onClick={chooseTor}
              className="rounded-full border border-accent bg-raised px-3 py-1 text-sm font-medium hover:bg-accent hover:text-accent-ink"
            >
              {t('tor.system.tor')}
            </button>
          ) : null}
          {matches.map((system) => (
            <button
              key={system.id}
              type="button"
              aria-pressed={draft.rpgSystem === system.name}
              onClick={() => {
                set({
                  rpgSystem: system.name,
                  genres: draft.genres.length > 0 ? draft.genres : system.genres,
                });
              }}
              className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent aria-pressed:border-accent aria-pressed:bg-raised"
            >
              {system.name}
            </button>
          ))}
          {query && !exact && !tor ? (
            <Badge className="border-accent text-ink">
              {t('onboarding.system.useCustom', { name: draft.rpgSystem.trim() })}
            </Badge>
          ) : null}
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('onboarding.system.genres')}</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ...GENRES.map((g) => g.id),
            ...draft.genres.filter((g) => !GENRES.some((x) => x.id === g)),
          ].map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={draft.genres.includes(id)}
              onClick={() => {
                toggleGenre(id);
              }}
              className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink"
            >
              {genreLabel(id)}
            </button>
          ))}
        </div>
        <form
          className="mt-1 flex max-w-sm gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = customGenre.trim();
            if (value && !draft.genres.includes(value)) set({ genres: [...draft.genres, value] });
            setCustomGenre('');
          }}
        >
          <input
            aria-label={`${t('onboarding.system.genres')} (${t('app.add')})`}
            value={customGenre}
            maxLength={40}
            onChange={(e) => {
              setCustomGenre(e.target.value);
            }}
            className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
          />
          <Button type="submit" size="sm" disabled={!customGenre.trim()}>
            {t('app.add')}
          </Button>
        </form>
      </fieldset>
    </div>
  );
}

function CharactersStep({ draft, set }: StepProps) {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<{ name: string; concept: string }>) => {
    set({ characters: draft.characters.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
  };
  if (draft.ruleset === 'tor-strider') {
    return (
      <p className="gme-card border-accent px-5 py-4 text-sm leading-relaxed">
        {t('tor.system.characters')}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col gap-3">
        {draft.characters.map((character, index) => (
          <li
            key={index}
            className="gme-card grid items-end gap-3 px-4 py-4 sm:grid-cols-[1fr_2fr_auto]"
          >
            <TextField
              label={t('onboarding.characters.name')}
              value={character.name}
              maxLength={100}
              onChange={(e) => {
                update(index, { name: e.target.value });
              }}
            />
            <TextField
              label={t('onboarding.characters.concept')}
              placeholder={t('onboarding.characters.conceptPlaceholder')}
              value={character.concept}
              maxLength={300}
              onChange={(e) => {
                update(index, { concept: e.target.value });
              }}
            />
            <Button
              variant="ghost"
              aria-label={t('onboarding.characters.remove', { name: character.name || index + 1 })}
              onClick={() => {
                set({ characters: draft.characters.filter((_, i) => i !== index) });
              }}
            >
              ✕
            </Button>
          </li>
        ))}
      </ul>
      <Button
        className="self-start"
        disabled={draft.characters.length >= 10}
        onClick={() => {
          set({ characters: [...draft.characters, { name: '', concept: '' }] });
        }}
      >
        {t('onboarding.characters.add')}
      </Button>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t('onboarding.characters.playMode')}</legend>
        <div role="radiogroup" className="flex gap-2">
          {(['solo', 'group'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={draft.playMode === mode}
              onClick={() => {
                set({ playMode: mode });
              }}
              className="rounded-lg border border-line px-4 py-2 text-sm hover:border-accent aria-checked:border-accent aria-checked:bg-raised"
            >
              {t(`onboarding.characters.${mode}`)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{t('onboarding.characters.playModeHint')}</p>
      </fieldset>
    </div>
  );
}

function PresetSettingsTable({ preset, locale }: { preset: RulePreset; locale: Locale }) {
  const settings = presetSettings(preset);
  return (
    <table className="mt-3 w-full text-left text-xs">
      <tbody>
        {SETTING_ROWS.map((key) => (
          <tr key={key} className="border-t border-line">
            <th scope="row" className="py-1.5 pr-3 align-top font-normal text-muted">
              {settingText(key, locale).title}
            </th>
            <td className="py-1.5 align-top">{settingValueLabel(settings, key, locale)}</td>
            <td className="py-1.5 text-right align-top">
              <SettingExplain setting={key} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StyleStep({ draft, set }: StepProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [expanded, setExpanded] = useState<RulePreset | null>(null);
  return (
    <div className="flex flex-col gap-6">
      <div
        role="radiogroup"
        aria-label={t('onboarding.steps.style')}
        className="grid gap-4 md:grid-cols-3"
      >
        {RULE_PRESETS.map((preset) => (
          <div key={preset} className="flex flex-col">
            <ChoiceCard
              selected={draft.preset === preset && draft.customSettings === null}
              onSelect={() => {
                set({ preset, customSettings: null });
              }}
              title={t(`onboarding.style.presets.${preset}.name`)}
              badge={
                preset === 'classic' ? (
                  <Badge className="border-accent">{t('onboarding.style.recommended')}</Badge>
                ) : null
              }
            >
              {t(`onboarding.style.presets.${preset}.audience`)}
            </ChoiceCard>
            <button
              type="button"
              className="mt-2 self-start text-xs text-accent underline"
              aria-expanded={expanded === preset}
              onClick={() => {
                setExpanded(expanded === preset ? null : preset);
              }}
            >
              {expanded === preset
                ? t('onboarding.style.hideSettings')
                : t('onboarding.style.showSettings')}
            </button>
            {expanded === preset ? <PresetSettingsTable preset={preset} locale={locale} /> : null}
          </div>
        ))}
      </div>
      <div>
        <Button
          aria-pressed={draft.customSettings !== null}
          onClick={() => {
            set({ customSettings: draft.customSettings ? null : presetSettings(draft.preset) });
          }}
        >
          {t('onboarding.style.customize')}
        </Button>
      </div>
      {draft.customSettings ? (
        <RuleSettingsEditor
          value={draft.customSettings}
          onChange={(customSettings) => {
            set({ customSettings });
          }}
        />
      ) : null}
    </div>
  );
}

/** Regla que explica cada estrategia de primera escena. */
const STRATEGY_RULE: Readonly<Record<FirstSceneStrategy, RuleId | null>> = {
  idea: null,
  randomEvent: 'EVENT.FOCUS.ROLL',
  meaning: 'MEANING.ROLL',
  fourW: 'MEANING.4W',
};

function FirstSceneStep({ draft, set }: StepProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const tables = useQuery({ ...meaningTablesQuery, enabled: draft.strategy === 'meaning' });
  const toggleTable = (id: string) => {
    set({
      meaningTableIds: draft.meaningTableIds.includes(id)
        ? draft.meaningTableIds.filter((x) => x !== id)
        : [...draft.meaningTableIds, id].slice(0, 4),
    });
  };
  const prepared = draft.prepared.enabled;
  return (
    <div className="flex flex-col gap-6">
      {prepared ? <p className="text-sm text-muted">{t('prepared.firstSceneIntro')}</p> : null}
      <div
        role="radiogroup"
        aria-label={t('onboarding.steps.firstScene')}
        className="grid gap-4 sm:grid-cols-2"
      >
        {STRATEGIES.map((strategy) => {
          const rule = STRATEGY_RULE[strategy];
          const text = rule ? ruleText(rule, locale) : null;
          return (
            <div key={strategy} className="flex flex-col gap-1">
              <ChoiceCard
                selected={draft.strategy === strategy}
                onSelect={() => {
                  set({ strategy });
                }}
                title={t(`onboarding.firstScene.strategies.${strategy}.name`)}
              >
                {t(`onboarding.firstScene.strategies.${strategy}.description`)}
              </ChoiceCard>
              {text ? (
                <Explain title={text.title} explanation={text.explanation} page={text.page} />
              ) : null}
            </div>
          );
        })}
      </div>
      {draft.strategy === 'idea' ? (
        <TextArea
          label={t('onboarding.firstScene.idea')}
          placeholder={t('onboarding.firstScene.ideaPlaceholder')}
          value={draft.idea}
          maxLength={2000}
          onChange={(e) => {
            set({ idea: e.target.value });
          }}
        />
      ) : null}
      {draft.strategy === 'meaning' && tables.data ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t('onboarding.firstScene.tables')}</legend>
          <div className="grid max-h-60 gap-1 overflow-y-auto sm:grid-cols-2">
            {tables.data.tables.map((table) => (
              <Checkbox
                key={table.id}
                label={table.name}
                checked={draft.meaningTableIds.includes(table.id)}
                onChange={() => {
                  toggleTable(table.id);
                }}
              />
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextArea
          label={t('onboarding.firstScene.seedThreads')}
          placeholder={t('onboarding.firstScene.seedPlaceholder')}
          hint={t('onboarding.firstScene.seedHint')}
          value={draft.seedThreads}
          onChange={(e) => {
            set({ seedThreads: e.target.value });
          }}
        />
        <TextArea
          label={t('onboarding.firstScene.seedCharacters')}
          placeholder={t('onboarding.firstScene.seedPlaceholder')}
          value={draft.seedCharacters}
          onChange={(e) => {
            set({ seedCharacters: e.target.value });
          }}
        />
        {prepared ? (
          <TextArea
            className="sm:col-span-2"
            label={t('onboarding.firstScene.seedFeatures')}
            placeholder={t('onboarding.firstScene.seedFeaturesPlaceholder')}
            hint={t('onboarding.firstScene.seedFeaturesHint')}
            value={draft.seedFeatures}
            onChange={(e) => {
              set({ seedFeatures: e.target.value });
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

interface StepProps {
  draft: OnboardingDraft;
  set: (patch: Partial<OnboardingDraft>) => void;
}

const STEP_COMPONENTS = {
  kind: KindStep,
  system: SystemStep,
  characters: CharactersStep,
  style: StyleStep,
  firstScene: FirstSceneStep,
} as const;

export function OnboardingWizard({
  onDone,
  onTorDone,
}: {
  onDone: (adventureId: string) => void;
  /** Campañas de The One Ring: tras crearla se pasa al creador de héroes. */
  onTorDone?: (created: { campaignId: string; adventureId: string }) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const headingId = useId();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(initialDraft);
  const set = (patch: Partial<OnboardingDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
  };

  const submit = useMutation({
    mutationFn: async (final: OnboardingDraft) => {
      const created = await api('createCampaign', {
        body: buildCreateCampaign(final, {
          title:
            final.ruleset === 'tor-strider'
              ? t('tor.system.defaultTitle')
              : t('onboarding.system.defaultTitle'),
          system: t('onboarding.system.defaultSystem'),
        }),
      });
      try {
        await api('startFirstScene', {
          params: { adventureId: created.adventureId },
          body: buildFirstScene(final),
        });
      } catch (error) {
        // La campaña ya existe: la Mesa mostrará el panel de primera escena.
        toast.fail(error);
      }
      return { campaignId: created.campaign.id, adventureId: created.adventureId, final };
    },
    onSuccess: ({ campaignId, adventureId, final }) => {
      if (final.ruleset === 'tor-strider' && onTorDone) onTorDone({ campaignId, adventureId });
      else onDone(adventureId);
    },
    onError: toast.fail,
  });

  const current = STEPS[step] ?? 'kind';
  const StepComponent = STEP_COMPONENTS[current];
  const last = step === STEPS.length - 1;

  return (
    <section aria-labelledby={headingId} className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <p className="text-sm text-muted">
          {t('onboarding.stepOf', { current: step + 1, total: STEPS.length })}
        </p>
        <div
          role="progressbar"
          aria-label={t('onboarding.title')}
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${String(((step + 1) / STEPS.length) * 100)}%` }}
          />
        </div>
        <h1 id={headingId} className="mt-6 font-display text-3xl font-semibold">
          {t(`onboarding.steps.${current}`)}
        </h1>
      </div>

      <StepComponent draft={draft} set={set} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <div className="flex gap-2">
          {step > 0 ? (
            <Button
              onClick={() => {
                setStep(step - 1);
              }}
            >
              {t('app.back')}
            </Button>
          ) : null}
          {step >= 1 && !last ? (
            <Button
              variant="ghost"
              disabled={submit.isPending}
              onClick={() => {
                submit.mutate(draft);
              }}
            >
              {t('onboarding.skip')}
            </Button>
          ) : null}
        </div>
        {last ? (
          <Button
            variant="primary"
            size="lg"
            disabled={submit.isPending}
            onClick={() => {
              submit.mutate(draft);
            }}
          >
            {submit.isPending ? t('onboarding.creating') : t('onboarding.finish')}
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              setStep(step + 1);
            }}
          >
            {t('app.next')}
          </Button>
        )}
      </div>
    </section>
  );
}
