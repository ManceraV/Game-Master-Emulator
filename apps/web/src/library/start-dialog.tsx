/**
 * Empezar una aventura de la biblioteca (D35): en una campaña nueva o en una que ya tienen, con los
 * héroes del libro que elijan. La aventura trae su título, sus listas y sus reglas.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toast.tsx';
import { Button, Checkbox, Dialog, SelectField, TextField } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { campaignsQuery, keys } from '../lib/queries.ts';
import type { BookSummary } from '../lib/types.ts';

/** La Compañía de The One Ring tiene 4 héroes como mucho. */
const MAX_PREGENS = 4;
const TOR_SYSTEM = 'The One Ring 2e';

export function HeroesFor({ book }: { book: Pick<BookSummary, 'heroes'> }) {
  const { t } = useTranslation();
  const { min, max } = book.heroes;
  return (
    <>
      {min === max
        ? t('library.forHeroesExact', { count: min })
        : t('library.forHeroes', { min, max })}
    </>
  );
}

export function BookStartDialog({
  book,
  open,
  onClose,
  campaignId,
}: {
  book: BookSummary;
  open: boolean;
  onClose: () => void;
  /** Desde una campaña: la aventura va en ella. */
  campaignId?: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const campaigns = useQuery({ ...campaignsQuery, enabled: open && campaignId === undefined });
  const fits = (campaigns.data?.campaigns ?? []).filter(
    (c) => c.ruleset === book.ruleset && c.archivedAt === null && c.role !== 'viewer',
  );
  const [where, setWhere] = useState<'new' | 'existing'>(campaignId ? 'existing' : 'new');
  const [chosen, setChosen] = useState('');
  const [title, setTitle] = useState(book.title);
  const [pregens, setPregens] = useState<string[]>([]);
  const tor = book.ruleset === 'tor-strider';
  const target = campaignId ?? (chosen || fits[0]?.id);

  const start = useMutation({
    mutationFn: async () => {
      const bookStart = { bookId: book.id, pregens };
      if (where === 'existing' && target) {
        const state = await api('createAdventure', {
          params: { campaignId: target },
          body: { book: bookStart },
        });
        return state.adventure.id;
      }
      const created = await api('createCampaign', {
        body: {
          kind: 'adventure',
          title: title.trim() || book.title,
          rpgSystem: book.system || (tor ? TOR_SYSTEM : book.title.slice(0, 80)),
          genres: tor ? ['fantasy'] : [],
          ruleset: book.ruleset,
          firstAdventure: { book: bookStart },
        },
      });
      return created.adventureId;
    },
    onSuccess: async (adventureId) => {
      void queryClient.invalidateQueries({ queryKey: keys.campaigns });
      void queryClient.invalidateQueries({ queryKey: keys.library });
      onClose();
      await navigate({ to: '/adventures/$adventureId', params: { adventureId } });
    },
    onError: toast.fail,
  });

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    start.mutate();
  };
  const toggle = (key: string, on: boolean) => {
    setPregens((list) => (on ? [...list, key] : list.filter((k) => k !== key)));
  };

  return (
    <Dialog open={open} onClose={onClose} title={t('library.start.title', { title: book.title })}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        {campaignId === undefined ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t('library.start.where')}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="where"
                checked={where === 'new'}
                onChange={() => {
                  setWhere('new');
                }}
              />
              {t('library.start.newCampaign')}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="where"
                checked={where === 'existing'}
                disabled={fits.length === 0}
                onChange={() => {
                  setWhere('existing');
                }}
              />
              {t('library.start.existing')}
              {campaigns.isSuccess && fits.length === 0 ? (
                <span className="text-xs text-muted">({t('library.start.noCampaigns')})</span>
              ) : null}
            </label>
          </fieldset>
        ) : null}
        {where === 'new' ? (
          <TextField
            label={t('library.start.campaignTitle')}
            value={title}
            maxLength={120}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
        ) : campaignId === undefined ? (
          <SelectField
            label={t('library.start.campaign')}
            value={target ?? ''}
            onChange={(e) => {
              setChosen(e.target.value);
            }}
          >
            {fits.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </SelectField>
        ) : null}
        {book.pregens.length > 0 ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t('library.pregens')}</legend>
            <p className="text-xs text-muted">
              {t('library.start.pregensHint')}
              {tor ? ` ${t('library.start.pregensTor', { count: MAX_PREGENS })}` : ''}
            </p>
            {book.pregens.map((hero) => (
              <Checkbox
                key={hero.key}
                label={hero.name}
                hint={hero.concept}
                checked={pregens.includes(hero.key)}
                disabled={!pregens.includes(hero.key) && pregens.length >= MAX_PREGENS}
                onChange={(e) => {
                  toggle(hero.key, e.target.checked);
                }}
              />
            ))}
          </fieldset>
        ) : null}
        <p className="text-xs text-muted">
          <HeroesFor book={book} />. {t('library.start.smallTable', { min: book.heroes.min })}
        </p>
        <Button
          type="submit"
          variant="primary"
          disabled={start.isPending || (where === 'existing' && !target)}
          className="self-end"
        >
          {t('library.start.start')}
        </Button>
      </form>
    </Dialog>
  );
}
