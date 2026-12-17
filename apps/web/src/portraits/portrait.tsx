/** El retrato de un personaje junto a su nombre (D29): al tocarlo se ve grande y se cambia. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../components/ui.tsx';
import type { Portrait } from '../lib/types.ts';
import { PortraitDialog, type PortraitCharacter } from './portrait-dialog.tsx';
import { portraitImageUrl, portraitsQuery } from './queries.ts';

type Size = 'sm' | 'md' | 'lg';

const SIZES: Record<Size, string> = {
  sm: 'size-7 text-[0.625rem]',
  md: 'size-11 text-sm',
  lg: 'size-20 text-xl',
};

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter((word) => /^\p{Lu}/u.test(word))
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('') || name.trim().charAt(0).toLocaleUpperCase();

/** Adorno: el nombre siempre está al lado. Sin imagen, las iniciales. */
export function PortraitAvatar({
  name,
  portrait,
  size = 'sm',
}: {
  name: string;
  portrait: Portrait | undefined;
  size?: Size;
}) {
  const url = portrait ? portraitImageUrl(portrait) : null;
  const painting = portrait?.status === 'pending';
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border bg-raised font-display font-semibold text-muted',
        url ? 'border-line' : 'border-dashed border-line',
        painting && 'border-accent motion-safe:animate-pulse',
        SIZES[size],
      )}
    >
      {url ? (
        // Los retratos son de cintura para arriba: en pequeño se acerca a la cara.
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className={cx(
            'size-full object-cover object-top',
            size !== 'lg' && 'origin-[50%_20%] scale-140',
          )}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}

export function PortraitButton({
  campaignId,
  character,
  size = 'sm',
}: {
  campaignId: string;
  character: PortraitCharacter;
  size?: Size;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const portrait = useQuery(portraitsQuery(campaignId)).data?.portraits.find(
    (p) => p.characterId === character.id,
  );
  const label = portrait
    ? t('portraits.open', { name: character.name })
    : t('portraits.add', { name: character.name });
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        className="inline-flex shrink-0 rounded-full transition-shadow hover:shadow-[0_0_0_2px_var(--gme-accent)]"
        onClick={() => {
          setOpen(true);
        }}
      >
        <PortraitAvatar name={character.name} portrait={portrait} size={size} />
      </button>
      <PortraitDialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        campaignId={campaignId}
        character={character}
        portrait={portrait}
      />
    </>
  );
}
