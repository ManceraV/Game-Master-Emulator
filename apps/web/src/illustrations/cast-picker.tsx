/**
 * «Quién sale» (D29): los personajes con retrato, marcados los que nombra la descripción. Es la misma
 * cuenta que hace el servidor cuando nadie elige; aquí además se ve antes de pintar y se corrige.
 */
import { namesCharacter } from '@gme/content';
import { ILLUSTRATION_PORTRAITS_MAX } from '@gme/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../components/ui.tsx';
import type { Portrait } from '../lib/types.ts';
import { PortraitAvatar } from '../portraits/portrait.tsx';
import { portraitsQuery } from '../portraits/queries.ts';

interface Cast {
  portraits: readonly Portrait[];
  /** Ids de los retratos que acompañarán a la ilustración. */
  chosen: string[];
  toggle: (portraitId: string, on: boolean) => void;
}

export function useCast(campaignId: string, description: string): Cast {
  const portraits = useQuery(portraitsQuery(campaignId)).data?.portraits ?? [];
  /** Lo que se marcó o desmarcó a mano; lo demás sigue a la descripción. */
  const [byHand, setByHand] = useState<Record<string, boolean>>({});
  const chosen = portraits
    .filter((p) => byHand[p.id] ?? namesCharacter(description, p.characterName))
    .slice(0, ILLUSTRATION_PORTRAITS_MAX)
    .map((p) => p.id);
  return {
    portraits,
    chosen,
    toggle: (portraitId, on) => {
      setByHand((before) => ({ ...before, [portraitId]: on }));
    },
  };
}

export function CastPicker({
  cast: { portraits, chosen, toggle },
  describedOnly,
}: {
  cast: Cast;
  /** El servicio elegido no acepta imágenes de referencia. */
  describedOnly: boolean;
}) {
  const { t } = useTranslation();
  if (portraits.length === 0) return null;
  const full = chosen.length >= ILLUSTRATION_PORTRAITS_MAX;
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{t('illustrations.cast')}</legend>
      <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto p-0.5">
        {portraits.map((portrait) => {
          const on = chosen.includes(portrait.id);
          return (
            <label
              key={portrait.id}
              className={cx(
                'inline-flex max-w-full cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm has-focus-visible:outline-2 has-focus-visible:outline-accent',
                on ? 'border-accent bg-raised' : 'border-line text-muted',
                !on && full && 'cursor-not-allowed opacity-50',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                disabled={!on && full}
                onChange={(e) => {
                  toggle(portrait.id, e.target.checked);
                }}
              />
              <PortraitAvatar name={portrait.characterName} portrait={portrait} />
              <span className="truncate">{portrait.characterName}</span>
              {on ? <span aria-hidden="true">✓</span> : null}
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        {t(describedOnly ? 'illustrations.castDescribedOnly' : 'illustrations.castHint', {
          max: ILLUSTRATION_PORTRAITS_MAX,
        })}
      </p>
    </fieldset>
  );
}
