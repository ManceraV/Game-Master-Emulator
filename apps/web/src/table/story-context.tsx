/**
 * Lo que el GM tiene en cuenta, junto a la pregunta: los hilos y personajes activos de las listas
 * (de ahí eligen los eventos aleatorios) y un recordatorio de que la probabilidad la decide lo que
 * ya sabes de la historia. El oráculo no lee las notas: el contexto entra por aquí.
 */
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useIsDesktop } from '../lib/media.ts';
import type { AdventureState } from '../lib/types.ts';
import { type ElementName, liveElements } from './event-helpers.ts';

const SHOWN = 3;

function Names({ ids, elementName }: { ids: string[]; elementName: ElementName }) {
  const { t } = useTranslation();
  const names = ids.map((id) => elementName(id)).filter((n): n is string => Boolean(n));
  if (names.length === 0) return <span className="text-muted">{t('table.context.none')}</span>;
  const rest = names.length - SHOWN;
  return (
    <span className="min-w-0">
      {names.slice(0, SHOWN).join(' · ')}
      {rest > 0 ? (
        <span className="text-muted"> {t('table.context.more', { count: rest })}</span>
      ) : null}
    </span>
  );
}

export function StoryContext({
  state,
  elementName,
}: {
  state: AdventureState;
  elementName: ElementName;
}) {
  const { t } = useTranslation();
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState<boolean | null>(null);
  const threads = liveElements(state.lists.threads);
  const characters = liveElements(state.lists.characters);
  const features = liveElements(state.lists.features);
  const showFeatures = state.ruleSettings.preparedAdventure.enabled || features.length > 0;
  const empty = threads.length === 0 && characters.length === 0 && features.length === 0;

  return (
    <details
      open={open ?? isDesktop}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
      }}
      className="group rounded-lg border border-line bg-bg/60 px-3 py-1.5 text-sm"
    >
      <summary className="cursor-pointer list-none text-xs text-muted hover:text-ink">
        <span
          aria-hidden="true"
          className="mr-1 inline-block transition-transform group-open:rotate-90"
        >
          ▸
        </span>
        {t('table.context.title', { threads: threads.length, characters: characters.length })}
        {showFeatures ? t('table.context.features', { count: features.length }) : null}
      </summary>
      <div className="mt-1 flex min-w-0 flex-col gap-1 break-words">
        {empty ? (
          <p className="text-xs text-muted">{t('table.context.empty')}</p>
        ) : (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5">
            <dt className="text-xs text-muted">{t('table.lists.threads')}</dt>
            <dd>
              <Names ids={threads} elementName={elementName} />
            </dd>
            <dt className="text-xs text-muted">{t('table.lists.characters')}</dt>
            <dd>
              <Names ids={characters} elementName={elementName} />
            </dd>
            {showFeatures ? (
              <>
                <dt className="text-xs text-muted">{t('table.lists.features')}</dt>
                <dd>
                  <Names ids={features} elementName={elementName} />
                </dd>
              </>
            ) : null}
          </dl>
        )}
        <p className="text-xs text-muted">
          <Trans i18nKey="table.context.tip" components={{ b: <strong /> }} />
        </p>
      </div>
    </details>
  );
}
