/**
 * Creador de héroes de The One Ring, paso a paso en el orden del libro, con la hoja en vivo al lado
 * (en el móvil, debajo). Cada paso explica en una frase qué supone la elección y muestra, en
 * lenguaje llano, lo que aún no encaja con las reglas.
 */
import {
  gearRewards,
  heirloomsFor,
  MAX_CREATION_PROFICIENCY,
  MAX_CREATION_SKILL,
  ownsGear,
  TOR_ARMOUR_DATA,
  TOR_ARMOURS,
  TOR_ATTRIBUTES,
  TOR_CALLINGS,
  TOR_CULTURE_DATA,
  TOR_CULTURES,
  TOR_ENEMY_TYPES,
  TOR_GENERAL_VIRTUES,
  TOR_PROFICIENCIES,
  TOR_REWARDS,
  TOR_SHIELD_DATA,
  TOR_SHIELDS,
  TOR_SKILLS,
  TOR_STANDARD_DATA,
  TOR_WEAPON_DATA,
  torModeFor,
  type TorRulesMode,
} from '@gme/engine';
import { useMutation } from '@tanstack/react-query';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Checkbox, cx, SelectField, TextField } from '../components/ui.tsx';
import { api, isApiClientError } from '../lib/api.ts';
import type { TorBuildProblem, TorCompany, TorHero, TorHeroBuild } from '../lib/types.ts';
import {
  armourAllowed,
  callingData,
  CREATOR_STEPS,
  type CreatorStep,
  defaultBuild,
  evaluate,
  nextProficiencyCost,
  nextSkillCost,
  problemsForStep,
  rewardTargets,
  shieldAllowed,
  weaponsFor,
  withCalling,
  withCulture,
  withReward,
  withValidRewardTarget,
} from './build.ts';
import { CultureInGlossary } from './glossary-text.tsx';
import { OptionCard, ProblemList, SheetView, useTorNames } from './ui.tsx';

type Sheet = TorHero['sheet'];

interface StepProps {
  build: TorHeroBuild;
  set: (patch: Partial<TorHeroBuild>) => void;
  replace: (build: TorHeroBuild) => void;
  sheet: Sheet;
  mode: TorRulesMode;
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="text-sm font-medium">{label}</p>
      {children}
    </div>
  );
}

function CultureStep({ build, replace }: StepProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  return (
    <div
      role="radiogroup"
      aria-label={t('tor.creator.steps.culture')}
      className="grid gap-2 sm:grid-cols-2"
    >
      {TOR_CULTURES.map((culture) => {
        const data = TOR_CULTURE_DATA[culture];
        return (
          <OptionCard
            key={culture}
            selected={build.culture === culture}
            onSelect={() => {
              replace(withCulture(build, culture));
            }}
            title={name('cultures', culture)}
          >
            {description('cultures', culture)}
            <span className="mt-1 block">
              {t('tor.creator.blessing', { name: name('blessings', data.blessing) })} ·{' '}
              {t('tor.creator.standard', { name: name('standards', data.standard) })}
            </span>
          </OptionCard>
        );
      })}
    </div>
  );
}

function AttributesStep({ build, set }: StepProps) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const [rolled, setRolled] = useState<number | null>(null);
  const rows = TOR_CULTURE_DATA[build.culture].attributeSets;
  return (
    <div className="flex flex-col gap-3">
      <div
        role="radiogroup"
        aria-label={t('tor.creator.steps.attributes')}
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        {rows.map((row, index) => (
          <OptionCard
            key={index}
            selected={build.attributeRow === index + 1}
            onSelect={() => {
              set({ attributeRow: index + 1 });
            }}
            title={t('tor.creator.attributes.row', { row: index + 1 })}
          >
            {TOR_ATTRIBUTES.map((a) => `${name('attributes', a)} ${String(row[a])}`).join(' · ')}
          </OptionCard>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => {
            const value = 1 + Math.floor(Math.random() * 6);
            setRolled(value);
            set({ attributeRow: value });
          }}
        >
          <span aria-hidden="true">🎲</span> {t('tor.creator.attributes.roll')}
        </Button>
        {rolled ? (
          <p aria-live="polite" className="text-sm text-muted">
            {t('tor.creator.attributes.rolled', { value: rolled })}
          </p>
        ) : null}
      </div>
      {build.culture === 'rangers-of-the-north' ? (
        <SelectField
          label={t('tor.creator.attributes.kingsOfMen')}
          value={build.kingsOfMen ?? ''}
          onChange={(e) => {
            const next = TOR_ATTRIBUTES.find((a) => a === e.target.value);
            set({ kingsOfMen: next ?? null });
          }}
        >
          {TOR_ATTRIBUTES.map((a) => (
            <option key={a} value={a}>
              {name('attributes', a)}
            </option>
          ))}
        </SelectField>
      ) : null}
    </div>
  );
}

function FavouredStep({ build, set }: StepProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  return (
    <div
      role="radiogroup"
      aria-label={t('tor.creator.steps.favoured')}
      className="grid gap-2 sm:grid-cols-2"
    >
      {TOR_CULTURE_DATA[build.culture].favouredOptions.map((skill) => (
        <OptionCard
          key={skill}
          selected={build.cultureFavoured === skill}
          onSelect={() => {
            set({ cultureFavoured: skill });
          }}
          title={name('skills', skill)}
        >
          {description('skills', skill)}
        </OptionCard>
      ))}
    </div>
  );
}

function CombatStep({ build, set }: StepProps) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  return (
    <div className="flex flex-col gap-4">
      <Group label={t('tor.creator.combat.primary')}>
        <div role="radiogroup" className="grid grid-cols-2 gap-2">
          {TOR_CULTURE_DATA[build.culture].combatOptions.map((p) => (
            <OptionCard
              key={p}
              selected={build.combatPrimary === p}
              onSelect={() => {
                set({
                  combatPrimary: p,
                  ...(build.combatSecondary === p
                    ? {
                        combatSecondary:
                          TOR_CULTURE_DATA[build.culture].combatOptions.find((x) => x !== p) ??
                          'axes',
                      }
                    : {}),
                });
              }}
              title={name('proficiencies', p)}
            />
          ))}
        </div>
      </Group>
      <Group label={t('tor.creator.combat.secondary')}>
        <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TOR_PROFICIENCIES.map((p) => (
            <OptionCard
              key={p}
              disabled={p === build.combatPrimary}
              selected={build.combatSecondary === p}
              onSelect={() => {
                set({ combatSecondary: p });
              }}
              title={name('proficiencies', p)}
            />
          ))}
        </div>
      </Group>
    </div>
  );
}

function FeaturesStep({ build, set }: StepProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const toggle = (feature: TorHeroBuild['features'][number]) => {
    const has = build.features.includes(feature);
    const next = has
      ? build.features.filter((f) => f !== feature)
      : [...build.features, feature].slice(-2);
    set({ features: next });
  };
  return (
    <Group label={t('tor.creator.features.pick', { count: build.features.length })}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOR_CULTURE_DATA[build.culture].features.map((f) => (
          <OptionCard
            key={f}
            role="checkbox"
            selected={build.features.includes(f)}
            onSelect={() => {
              toggle(f);
            }}
            title={name('features', f)}
          >
            {description('features', f)}
          </OptionCard>
        ))}
      </div>
    </Group>
  );
}

function CallingStep({ build, set, replace }: StepProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const data = callingData(build.calling);
  const toggle = (skill: TorHeroBuild['callingFavoured'][number]) => {
    const has = build.callingFavoured.includes(skill);
    set({
      callingFavoured: has
        ? build.callingFavoured.filter((s) => s !== skill)
        : [...build.callingFavoured, skill].slice(-2),
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label={t('tor.creator.steps.calling')}
        className="grid gap-2 sm:grid-cols-3"
      >
        {TOR_CALLINGS.map((calling) => (
          <OptionCard
            key={calling}
            selected={build.calling === calling}
            onSelect={() => {
              replace(withCalling(build, calling));
            }}
            title={name('callings', calling)}
          >
            {description('callings', calling)}
          </OptionCard>
        ))}
      </div>
      <Group label={t('tor.creator.calling.favoured')}>
        <div className="grid grid-cols-3 gap-2">
          {data.favouredOptions.map((skill) => (
            <OptionCard
              key={skill}
              role="checkbox"
              selected={build.callingFavoured.includes(skill)}
              onSelect={() => {
                toggle(skill);
              }}
              title={name('skills', skill)}
            />
          ))}
        </div>
      </Group>
      <p className="text-sm">
        {t('tor.creator.calling.feature', { name: name('features', data.feature) })}
        <br />
        {t('tor.creator.calling.shadowPath', { name: name('shadowPaths', data.shadowPath) })}
      </p>
      {build.calling === 'champion' ? (
        <SelectField
          label={t('tor.creator.calling.enemyLore')}
          value={build.enemyLore ?? ''}
          onChange={(e) => {
            set({ enemyLore: TOR_ENEMY_TYPES.find((x) => x === e.target.value) ?? null });
          }}
        >
          {TOR_ENEMY_TYPES.map((x) => (
            <option key={x} value={x}>
              {name('enemyTypes', x)}
            </option>
          ))}
        </SelectField>
      ) : null}
    </div>
  );
}

function ExperienceRow({
  label,
  rank,
  max,
  bought,
  cost,
  favoured,
  onChange,
}: {
  label: string;
  rank: number;
  max: number;
  bought: number;
  cost: number | null;
  favoured?: boolean;
  onChange: (bought: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center justify-between gap-2 text-sm">
      <span className={cx('min-w-0 truncate', favoured && 'font-semibold')}>
        {favoured ? <span className="mr-1 text-accent">◆</span> : null}
        {label}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <span className="hidden text-xs text-muted sm:inline">
          {rank >= max || cost === null
            ? t('tor.creator.experience.max')
            : t('tor.creator.experience.cost', { cost })}
        </span>
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('tor.creator.experience.remove', { name: label })}
          disabled={bought <= 0}
          onClick={() => {
            onChange(bought - 1);
          }}
        >
          −
        </Button>
        <span className={cx('w-5 text-center font-mono', bought > 0 && 'text-accent')}>{rank}</span>
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('tor.creator.experience.add', { name: label })}
          disabled={rank >= max || cost === null}
          onClick={() => {
            onChange(bought + 1);
          }}
        >
          +
        </Button>
      </span>
    </li>
  );
}

function ExperienceStep({ build, set, sheet }: StepProps) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const left = sheet.experienceBudget - sheet.experienceSpent;
  const setSkill = (skill: (typeof TOR_SKILLS)[number], value: number) => {
    const rest = Object.fromEntries(
      Object.entries(build.experienceSkills).filter(([key]) => key !== skill),
    );
    set({ experienceSkills: value > 0 ? { ...rest, [skill]: value } : rest });
  };
  const setProf = (prof: (typeof TOR_PROFICIENCIES)[number], value: number) => {
    const rest = Object.fromEntries(
      Object.entries(build.experienceProficiencies).filter(([key]) => key !== prof),
    );
    set({ experienceProficiencies: value > 0 ? { ...rest, [prof]: value } : rest });
  };
  return (
    <div className="flex flex-col gap-4">
      <p
        aria-live="polite"
        className={cx(
          'rounded-lg border px-3 py-2 font-semibold',
          left < 0 ? 'border-danger text-danger' : 'border-accent',
        )}
      >
        {left < 0
          ? t('tor.creator.experience.over', { over: -left })
          : t('tor.creator.experience.left', { left, budget: sheet.experienceBudget })}
      </p>
      <p className="text-xs text-muted">{t('tor.creator.experience.costs')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Group label={t('tor.creator.experience.skills')}>
          <ul className="flex flex-col">
            {TOR_SKILLS.map((skill) => {
              const line = sheet.skills[skill];
              return (
                <ExperienceRow
                  key={skill}
                  label={name('skills', skill)}
                  rank={line.rank}
                  max={MAX_CREATION_SKILL}
                  bought={build.experienceSkills[skill] ?? 0}
                  cost={nextSkillCost(line.rank)}
                  favoured={line.favoured}
                  onChange={(v) => {
                    setSkill(skill, v);
                  }}
                />
              );
            })}
          </ul>
        </Group>
        <Group label={t('tor.creator.experience.proficiencies')}>
          <ul className="flex flex-col">
            {TOR_PROFICIENCIES.map((p) => (
              <ExperienceRow
                key={p}
                label={name('proficiencies', p)}
                rank={sheet.proficiencies[p]}
                max={MAX_CREATION_PROFICIENCY}
                bought={build.experienceProficiencies[p] ?? 0}
                cost={nextProficiencyCost(sheet.proficiencies[p])}
                onChange={(v) => {
                  setProf(p, v);
                }}
              />
            ))}
          </ul>
        </Group>
      </div>
    </div>
  );
}

function GearStep({ build, set, sheet }: StepProps) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  // El de la hoja: un heredero tiene el nivel de vida de quien sucede.
  const standard = sheet.standard;
  const toggleWeapon = (weapon: TorHeroBuild['weapons'][number]) => {
    set({
      weapons: build.weapons.includes(weapon)
        ? build.weapons.filter((w) => w !== weapon)
        : [...build.weapons, weapon],
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        {t('tor.creator.gear.standard', {
          standard: name('standards', standard),
          treasure: TOR_STANDARD_DATA[standard].startingTreasure,
        })}
      </p>
      <Group label={t('tor.creator.gear.weapons')}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {weaponsFor(build.culture).map((w) => {
            const data = TOR_WEAPON_DATA[w];
            const usable =
              data.proficiency === 'brawling' || sheet.proficiencies[data.proficiency] > 0;
            return (
              <OptionCard
                key={w}
                role="checkbox"
                disabled={!usable && !build.weapons.includes(w)}
                selected={build.weapons.includes(w)}
                onSelect={() => {
                  toggleWeapon(w);
                }}
                title={name('weapons', w)}
                aside={usable ? null : t('tor.creator.gear.noProficiency')}
              >
                {t('tor.creator.gear.weaponStats', {
                  damage: data.damage,
                  injury: data.injury,
                  load: data.load,
                })}
              </OptionCard>
            );
          })}
        </div>
      </Group>
      <Group label={t('tor.creator.gear.armour')}>
        <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <OptionCard
            selected={build.armour === null}
            onSelect={() => {
              set({ armour: null });
            }}
            title={t('tor.creator.gear.noArmour')}
          />
          {TOR_ARMOURS.map((a) => {
            const data = TOR_ARMOUR_DATA[a];
            const ok = armourAllowed(build.culture, a, standard);
            return (
              <OptionCard
                key={a}
                disabled={!ok}
                selected={build.armour === a}
                onSelect={() => {
                  set({ armour: a });
                }}
                title={name('armour', a)}
                aside={
                  ok || !data.minimumStandard
                    ? null
                    : t('tor.creator.gear.needsStandard', {
                        standard: name('standards', data.minimumStandard),
                      })
                }
              >
                {t('tor.creator.gear.armourStats', {
                  protection: data.protection,
                  load: data.load,
                })}
              </OptionCard>
            );
          })}
        </div>
      </Group>
      <div className="grid gap-4 sm:grid-cols-[1fr_3fr]">
        <Group label={t('tor.creator.gear.helm')}>
          <OptionCard
            role="checkbox"
            selected={build.helm}
            onSelect={() => {
              set({ helm: !build.helm });
            }}
            title={t('tor.creator.gear.helm')}
          >
            {t('tor.creator.gear.helmStats')}
          </OptionCard>
        </Group>
        <Group label={t('tor.creator.gear.shield')}>
          <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <OptionCard
              selected={build.shield === null}
              onSelect={() => {
                set({ shield: null });
              }}
              title={t('tor.creator.gear.noShield')}
            />
            {TOR_SHIELDS.map((s) => {
              const data = TOR_SHIELD_DATA[s];
              const ok = shieldAllowed(build.culture, s, standard);
              return (
                <OptionCard
                  key={s}
                  disabled={!ok}
                  selected={build.shield === s}
                  onSelect={() => {
                    set({ shield: s });
                  }}
                  title={name('shields', s)}
                  aside={ok ? null : t('tor.creator.gear.notForCulture')}
                >
                  {t('tor.creator.gear.shieldStats', { parry: data.parry, load: data.load })}
                </OptionCard>
              );
            })}
          </div>
        </Group>
      </div>
      <p className="rounded-lg border border-line px-3 py-2 text-sm">
        <strong>{t('tor.creator.gear.load', { load: sheet.load })}</strong>
        <br />
        <span className="text-muted">{t('tor.creator.gear.loadHint')}</span>
      </p>
    </div>
  );
}

function VirtueStep({ build, set, replace }: StepProps) {
  const { t } = useTranslation();
  const { name, description } = useTorNames();
  const targets = rewardTargets(build, build.reward);
  const targetLabel = (target: TorHeroBuild['rewardTarget']) =>
    target === 'armour' || target === 'helm' || target === 'shield'
      ? t(`tor.creator.virtue.${target}`)
      : name('weapons', target);
  const favoured = new Set([build.cultureFavoured, ...build.callingFavoured]);
  const mastery = build.mastery ?? [];
  return (
    <div className="flex flex-col gap-4">
      <Group label={t('tor.creator.virtue.virtue')}>
        <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TOR_GENERAL_VIRTUES.map((v) => (
            <OptionCard
              key={v}
              selected={build.virtue === v}
              onSelect={() => {
                set({
                  virtue: v,
                  prowess: v === 'prowess' ? (build.prowess ?? 'strength') : null,
                  mastery: v === 'mastery' ? (build.mastery ?? []) : null,
                });
              }}
              title={name('virtues', v)}
            >
              {description('virtues', v)}
            </OptionCard>
          ))}
        </div>
      </Group>
      {build.virtue === 'prowess' ? (
        <SelectField
          label={t('tor.creator.virtue.prowess')}
          value={build.prowess ?? ''}
          onChange={(e) => {
            set({ prowess: TOR_ATTRIBUTES.find((a) => a === e.target.value) ?? null });
          }}
        >
          {TOR_ATTRIBUTES.map((a) => (
            <option key={a} value={a}>
              {name('attributes', a)}
            </option>
          ))}
        </SelectField>
      ) : null}
      {build.virtue === 'mastery' ? (
        <Group label={t('tor.creator.virtue.mastery', { count: mastery.length })}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TOR_SKILLS.filter((s) => !favoured.has(s)).map((s) => (
              <OptionCard
                key={s}
                role="checkbox"
                selected={mastery.includes(s)}
                onSelect={() => {
                  set({
                    mastery: mastery.includes(s)
                      ? mastery.filter((x) => x !== s)
                      : [...mastery, s].slice(-2),
                  });
                }}
                title={name('skills', s)}
              />
            ))}
          </div>
        </Group>
      ) : null}
      <Group label={t('tor.creator.virtue.reward')}>
        <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TOR_REWARDS.map((r) => (
            <OptionCard
              key={r}
              selected={build.reward === r}
              onSelect={() => {
                replace(withReward(build, r));
              }}
              title={name('rewards', r)}
            >
              {description('rewards', r)}
            </OptionCard>
          ))}
        </div>
      </Group>
      {targets.length > 0 ? (
        <SelectField
          label={t('tor.creator.virtue.target')}
          value={build.rewardTarget}
          onChange={(e) => {
            const next = targets.find((x) => x === e.target.value);
            if (next) set({ rewardTarget: next });
          }}
        >
          {targets.map((target) => (
            <option key={target} value={target}>
              {targetLabel(target)}
            </option>
          ))}
        </SelectField>
      ) : (
        <p className="text-sm text-muted">{t('tor.creator.virtue.noTarget')}</p>
      )}
    </div>
  );
}

function IdentityStep({
  build,
  set,
  playerName,
  setPlayerName,
}: StepProps & { playerName: string; setPlayerName: (v: string) => void }) {
  const { t } = useTranslation();
  const age = TOR_CULTURE_DATA[build.culture].typicalAge;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label={t('tor.creator.identity.name')}
        value={build.name}
        maxLength={80}
        onChange={(e) => {
          set({ name: e.target.value });
        }}
      />
      <TextField
        label={t('tor.creator.identity.age')}
        type="number"
        min={10}
        max={500}
        inputMode="numeric"
        {...(age.min !== null && age.max !== null
          ? { hint: t('tor.creator.identity.ageHint', { min: age.min, max: age.max }) }
          : {})}
        value={build.age ?? ''}
        onChange={(e) => {
          const value = Number.parseInt(e.target.value, 10);
          set({ age: Number.isFinite(value) ? value : null });
        }}
      />
      <TextField
        label={t('tor.creator.identity.player')}
        hint={t('tor.creator.identity.playerHint')}
        value={playerName}
        maxLength={60}
        onChange={(e) => {
          setPlayerName(e.target.value);
        }}
      />
    </div>
  );
}

const STEP_COMPONENTS: Record<
  Exclude<CreatorStep, 'identity' | 'review'>,
  (props: StepProps) => React.ReactNode
> = {
  culture: CultureStep,
  attributes: AttributesStep,
  favoured: FavouredStep,
  combat: CombatStep,
  features: FeaturesStep,
  calling: CallingStep,
  experience: ExperienceStep,
  gear: GearStep,
  virtue: VirtueStep,
};

/** Bonito para enviar: sin edad vacía ni campos opcionales a `null` que no aplican. */
function cleanBuild(build: TorHeroBuild): TorHeroBuild {
  return { ...build, name: build.name.trim() };
}

type GearTarget = TorHeroBuild['rewardTarget'];

/** Habilidades Favorecidas del héroe que se retira: una será la herencia. */
const favouredOf = (parent: TorHero) => TOR_SKILLS.filter((s) => parent.sheet.skills[s].favoured);

/** Piezas del héroe que se retira con alguna Recompensa: las reliquias posibles. */
const heirloomOptions = (parent: TorHero): GearTarget[] =>
  (['armour', 'helm', 'shield', ...parent.build.weapons] as GearTarget[]).filter(
    (target) => gearRewards(parent.build, parent.advancement, target).length > 0,
  );

/** Heredero: la cultura del héroe que se retira, su nivel de vida y su reserva como presupuesto. */
function heirStart(parent: TorHero): TorHeroBuild {
  return {
    ...defaultBuild(parent.build.culture),
    name: parent.advancement.heir?.name ?? '',
    heir: {
      parentName: parent.name,
      heritage: favouredOf(parent)[0] ?? 'lore',
      standard: parent.sheet.standard,
      budget: parent.advancement.heir?.reserve ?? 0,
    },
  };
}

function HeirPanel({
  parent,
  build,
  set,
  heirlooms,
  setHeirlooms,
}: {
  parent: TorHero;
  build: TorHeroBuild;
  set: (patch: Partial<TorHeroBuild>) => void;
  heirlooms: readonly GearTarget[];
  setHeirlooms: (next: GearTarget[]) => void;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const reserve = parent.advancement.heir?.reserve ?? 0;
  const allowed = heirloomsFor(reserve);
  const options = heirloomOptions(parent);
  const gearName = (target: GearTarget) =>
    target === 'armour'
      ? t('tor.fellowship.gear.armour')
      : target === 'helm'
        ? t('tor.fellowship.gear.helm')
        : target === 'shield'
          ? t('tor.fellowship.gear.shield')
          : name('weapons', target);
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-accent/60 bg-accent/5 px-4 py-3">
      <p className="text-sm">{t('tor.heir.explain', { name: parent.name, reserve })}</p>
      <SelectField
        label={t('tor.heir.heritage')}
        value={build.heir?.heritage ?? ''}
        onChange={(e) => {
          const heritage = favouredOf(parent).find((s) => s === e.target.value);
          if (heritage && build.heir) set({ heir: { ...build.heir, heritage } });
        }}
      >
        {favouredOf(parent).map((s) => (
          <option key={s} value={s}>
            {name('skills', s)}
          </option>
        ))}
      </SelectField>
      {allowed === 0 || options.length === 0 ? (
        <p className="text-xs text-muted">{t('tor.heir.heirloomsNone')}</p>
      ) : (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-medium">
            {t('tor.heir.heirlooms', { count: allowed })}
          </legend>
          {options.map((target) => {
            const checked = heirlooms.includes(target);
            return (
              <Checkbox
                key={target}
                label={`${gearName(target)}: ${gearRewards(parent.build, parent.advancement, target)
                  .map((r) => name('rewards', r))
                  .join(', ')}`}
                {...(checked && !ownsGear(build, target)
                  ? { hint: t('tor.heir.heirloomHint') }
                  : {})}
                checked={checked}
                disabled={!checked && heirlooms.length >= allowed}
                onChange={() => {
                  setHeirlooms(
                    checked ? heirlooms.filter((x) => x !== target) : [...heirlooms, target],
                  );
                }}
              />
            );
          })}
        </fieldset>
      )}
    </section>
  );
}

export function HeroCreator({
  campaignId,
  company,
  hero,
  heirOf,
  onSaved,
}: {
  campaignId: string;
  company: TorCompany;
  hero?: TorHero;
  /** Crear el heredero de este héroe (ocupa su lugar en la Compañía). */
  heirOf?: TorHero | undefined;
  onSaved: (company: TorCompany) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { name } = useTorNames();
  const headingId = useId();
  const heroCount = hero || heirOf ? company.heroes.length : company.heroes.length + 1;
  const mode = torModeFor(Math.max(1, Math.min(4, heroCount)));
  const [step, setStep] = useState(0);
  const [rawBuild, setBuild] = useState<TorHeroBuild>(
    () => hero?.build ?? (heirOf ? heirStart(heirOf) : defaultBuild()),
  );
  const [playerName, setPlayerName] = useState(hero?.playerName ?? heirOf?.playerName ?? '');
  const [heirlooms, setHeirlooms] = useState<GearTarget[]>([]);
  const [tried, setTried] = useState(false);
  /** Problemas que devolvió el servidor (422 RULE_VIOLATION), por si difiere de la vista previa. */
  const [serverProblems, setServerProblems] = useState<TorBuildProblem[]>([]);
  const build = useMemo(() => withValidRewardTarget(rawBuild), [rawBuild]);
  const { sheet, problems } = useMemo(() => evaluate(build, mode), [build, mode]);

  const current: CreatorStep = CREATOR_STEPS[step] ?? 'culture';
  const stepProblems = problemsForStep(current, problems);
  const last = step === CREATOR_STEPS.length - 1;

  const save = useMutation({
    mutationFn: () => {
      const body = { playerName: playerName.trim(), build: cleanBuild(build) };
      if (hero) return api('updateTorHero', { params: { campaignId, heroId: hero.id }, body });
      return api('createTorHero', {
        params: { campaignId },
        body: heirOf ? { ...body, heirOf: { parentId: heirOf.id, heirlooms } } : body,
      });
    },
    onSuccess: (next) => {
      toast.notify(t('tor.creator.saved'));
      onSaved(next);
    },
    onError: (error) => {
      const problems = isApiClientError(error) ? error.details?.['problems'] : undefined;
      if (Array.isArray(problems) && problems.length > 0) {
        setServerProblems(problems as TorBuildProblem[]);
        return;
      }
      toast.fail(error);
    },
  });

  const props: StepProps = {
    build,
    sheet,
    mode,
    set: (patch) => {
      setServerProblems([]);
      setBuild((b) => ({ ...b, ...patch }));
    },
    replace: (next) => {
      setServerProblems([]);
      setBuild(next);
    },
  };

  const goNext = () => {
    if (stepProblems.length > 0) {
      setTried(true);
      return;
    }
    setTried(false);
    setStep(step + 1);
  };

  let body: React.ReactNode;
  if (current === 'identity') {
    body = <IdentityStep {...props} playerName={playerName} setPlayerName={setPlayerName} />;
  } else if (current === 'review') {
    body = (
      <div className="flex flex-col gap-3">
        <ProblemList problems={serverProblems} title={t('tor.creator.review.problems')} />
        {problems.length === 0 && serverProblems.length === 0 ? (
          <p className="rounded-lg border border-yes/60 px-3 py-2 text-sm text-yes">
            {t('tor.creator.review.ready')}
          </p>
        ) : problems.length > 0 ? (
          <ProblemList problems={problems} title={t('tor.creator.review.problems')} />
        ) : null}
        <p className="font-display text-2xl">
          {build.name || '—'}{' '}
          <span className="text-base text-muted">
            {name('cultures', build.culture)} · {name('callings', build.calling)}
          </span>
        </p>
      </div>
    );
  } else {
    const Step = STEP_COMPONENTS[current];
    body = <Step {...props} />;
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-muted">
          {t('tor.creator.stepOf', { current: step + 1, total: CREATOR_STEPS.length })} ·{' '}
          {t('tor.creator.modeNote', { mode: name('modes', mode) })}
        </p>
        <div
          role="progressbar"
          aria-label={
            hero ? t('tor.creator.titleEdit', { name: hero.name }) : t('tor.creator.titleNew')
          }
          aria-valuemin={1}
          aria-valuemax={CREATOR_STEPS.length}
          aria-valuenow={step + 1}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${String(((step + 1) / CREATOR_STEPS.length) * 100)}%` }}
          />
        </div>
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 id={headingId} className="font-display text-2xl font-semibold">
              {t(`tor.creator.steps.${current}`)}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-ink/85">
              {t(`tor.creator.explain.${current}`)}
            </p>
          </div>
          {heirOf && step === 0 ? (
            <HeirPanel
              parent={heirOf}
              build={build}
              set={props.set}
              heirlooms={heirlooms}
              setHeirlooms={setHeirlooms}
            />
          ) : null}
          {body}
          {current === 'culture' ? (
            <CultureInGlossary culture={build.culture} name={name('cultures', build.culture)} />
          ) : null}
          {current !== 'review' && (tried || current === 'experience') ? (
            <ProblemList problems={stepProblems} />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div className="flex gap-2">
              {step > 0 ? (
                <Button
                  onClick={() => {
                    setTried(false);
                    setStep(step - 1);
                  }}
                >
                  {t('app.back')}
                </Button>
              ) : null}
            </div>
            {last ? (
              <Button
                variant="primary"
                size="lg"
                disabled={save.isPending || problems.length > 0}
                onClick={() => {
                  save.mutate();
                }}
              >
                {save.isPending
                  ? t('tor.creator.saving')
                  : hero
                    ? t('tor.creator.saveEdit')
                    : t('tor.creator.save')}
              </Button>
            ) : (
              <div className="flex items-center gap-3">
                {tried && stepProblems.length > 0 ? (
                  <p className="text-xs text-danger">{t('tor.creator.fixFirst')}</p>
                ) : null}
                <Button variant="primary" onClick={goNext}>
                  {t('app.next')}
                </Button>
              </div>
            )}
          </div>
        </div>
        <aside
          aria-label={t('tor.creator.preview')}
          className="gme-card h-fit min-w-0 px-4 py-4 lg:sticky lg:top-4"
        >
          <h2 className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">
            {t('tor.creator.preview')}
          </h2>
          <SheetView sheet={sheet} build={build} compact />
        </aside>
      </div>
    </section>
  );
}
