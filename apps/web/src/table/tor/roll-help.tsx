/**
 * La ayuda de una tirada de The One Ring: la Virtud que el jugador elige usar y la Esperanza. Las dos
 * van juntas porque muchas Virtudes ya gastan la Esperanza. `useRollHelp` lleva lo elegido y dice qué
 * mandar a la API; `RollHelp` son los campos.
 */
import {
  rollVirtueEffect,
  type TorPassiveRoll,
  type TorRollVirtue,
  type TorVirtueMoment,
  virtueNeedsHope,
  virtueUseKey,
} from '@gme/engine';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, SelectField } from '../../components/ui.tsx';
import type { TorHero } from '../../lib/types.ts';
import { useTorNames } from '../../tor/ui.tsx';
import { inspiringVirtue, virtueChoices } from './virtue-state.ts';

interface RollHelpInput {
  hero: TorHero | null | undefined;
  moment: TorVirtueMoment;
  kind?: TorPassiveRoll['kind'];
  /** Es de noche o están bajo tierra. */
  dark?: boolean;
  /** Por qué está Inspirado, si no es por una Virtud suya. */
  inspired?: string | null;
  /** Por qué no puede gastar Esperanza, además de no tenerla. */
  blocked?: string | null;
}

export interface RollHelpFields {
  hero: TorHero;
  moment: TorVirtueMoment;
  choices: readonly TorRollVirtue[];
  virtue: TorRollVirtue | null;
  hope: boolean;
  inspired: string | null;
  blocked: string | null;
  onVirtue: (virtue: TorRollVirtue | null) => void;
  onHope: (hope: boolean) => void;
}

export function useRollHelp({
  hero,
  moment,
  kind = 'skill',
  dark = false,
  inspired = null,
  blocked = null,
}: RollHelpInput) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  const [picked, setPicked] = useState<TorRollVirtue | null>(null);
  const [hope, setHope] = useState(false);
  const choices = hero
    ? virtueChoices(hero, moment).filter((v) => blocked === null || !virtueNeedsHope(v))
    : [];
  // Si al cambiar de héroe o de habilidad la Virtud ya no sirve, no cuenta.
  const virtue = choices.find((v) => v === picked) ?? null;
  const effect = virtue ? rollVirtueEffect(virtue) : null;
  const included = virtue !== null && virtueNeedsHope(virtue);
  const own = hero ? inspiringVirtue(hero, { kind, dark }) : null;
  const why = inspired ?? (own ? t('tor.virtue.inspiredBy', { name: name('virtues', own) }) : null);
  const spendHope = !included && hope && blocked === null && (hero?.state.hope ?? 0) > 0;
  return {
    /** Lo que se manda a la API. */
    body: { spendHope, ...(virtue ? { virtue } : {}) },
    /** Dados de Éxito que suma la Esperanza. */
    hopeDice: effect?.inspired ? 2 : spendHope ? (why ? 2 : 1) : 0,
    magical: effect?.magical ?? false,
    friendly: effect?.friendly ?? false,
    reset: () => {
      setPicked(null);
      setHope(false);
    },
    fields: hero
      ? ({
          hero,
          moment,
          choices,
          virtue,
          hope,
          inspired: why,
          blocked,
          onVirtue: setPicked,
          onHope: setHope,
        } satisfies RollHelpFields)
      : null,
  };
}

export function RollHelp({ fields }: { fields: RollHelpFields | null }) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  if (!fields) return null;
  const { hero, moment, choices, virtue, hope, inspired, blocked, onVirtue, onHope } = fields;
  const included = virtue !== null && virtueNeedsHope(virtue);
  const reason = blocked ?? (hero.state.hope <= 0 ? t('tor.roll.noHope') : null);
  const left = `${t('tor.company.hope')} ${String(hero.state.hope)}/${String(hero.sheet.maxHope)}`;
  return (
    <>
      {choices.length > 0 ? (
        <SelectField
          label={t('tor.virtue.use')}
          hint={
            virtue ? (
              <VirtueHint hero={hero} virtue={virtue} moment={moment} />
            ) : (
              t('tor.virtue.hint')
            )
          }
          value={virtue ?? ''}
          onChange={(e) => {
            onVirtue(choices.find((v) => v === e.target.value) ?? null);
          }}
        >
          <option value="">{t('tor.virtue.none')}</option>
          {choices.map((v) => (
            <option key={v} value={v}>
              {name('virtues', v)}
            </option>
          ))}
        </SelectField>
      ) : null}
      <Checkbox
        label={t('tor.roll.spendHope')}
        hint={
          included
            ? `${t('tor.virtue.hopeIncluded')} ${left}`
            : (reason ?? (inspired ? `${inspired} ${left}` : left))
        }
        disabled={included || reason !== null}
        checked={included || (hope && reason === null)}
        onChange={(e) => {
          onHope(e.target.checked);
        }}
      />
    </>
  );
}

/** Qué hace la Virtud elegida en esta tirada y cuánto queda de ella. */
function VirtueHint({
  hero,
  virtue,
  moment,
}: {
  hero: TorHero;
  virtue: TorRollVirtue;
  moment: TorVirtueMoment;
}) {
  const { t } = useTranslation();
  const { name } = useTorNames();
  if (virtue === 'elbereth-gilthoniel') {
    const used = hero.state.virtueUses[virtueUseKey(virtue, moment.scene)] ?? 0;
    return (
      <>
        {t('tor.virtue.effects.elbereth-gilthoniel')}{' '}
        {t('tor.virtue.usesLeft', { count: hero.state.wisdom - used })}
      </>
    );
  }
  if (
    virtue === 'broken-spells' &&
    moment.skill &&
    !hero.state.brokenSpells.includes(moment.skill)
  ) {
    return (
      <>
        {t('tor.virtue.effects.broken-spells')}{' '}
        {t('tor.virtue.marks', { skill: name('skills', moment.skill) })}
      </>
    );
  }
  return <>{t(`tor.virtue.effects.${virtue}`)}</>;
}
