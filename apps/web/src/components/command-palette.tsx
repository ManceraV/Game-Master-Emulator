import { type KeyboardEvent, useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx, Dialog } from './ui.tsx';

export interface Command {
  id: string;
  label: string;
  /** Palabras extra para la búsqueda ("evento", "random"). */
  keywords?: string;
  run: () => void;
}

const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Abre la paleta con Ctrl/⌘K desde cualquier sitio de la página. */
export function usePaletteHotkey(open: () => void): void {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
}

export function CommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: readonly Command[];
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();

  const results = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return commands.filter((c) => {
      const haystack = normalize(`${c.label} ${c.keywords ?? ''}`);
      return words.every((w) => haystack.includes(w));
    });
  }, [commands, query]);

  const close = () => {
    setQuery('');
    setActive(0);
    onClose();
  };

  const execute = (command: Command | undefined) => {
    if (!command) return;
    close();
    command.run();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      execute(results[active]);
    }
  };

  const activeCommand = results[active];

  return (
    <Dialog open={open} onClose={close} title={t('palette.title')}>
      <input
        data-autofocus
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={activeCommand ? `${listId}-${activeCommand.id}` : undefined}
        aria-label={t('palette.placeholder')}
        placeholder={t('palette.placeholder')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className="w-full rounded-lg border border-line bg-bg px-3 py-2.5 text-ink focus:border-accent focus:outline-none"
      />
      <ul
        id={listId}
        role="listbox"
        className="mt-3 flex max-h-80 flex-col gap-0.5 overflow-y-auto"
      >
        {results.length === 0 ? (
          <li className="px-3 py-2 text-sm text-muted">{t('palette.empty')}</li>
        ) : (
          results.map((command, index) => (
            <li
              key={command.id}
              id={`${listId}-${command.id}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => {
                setActive(index);
              }}
              onClick={() => {
                execute(command);
              }}
              className={cx(
                'cursor-pointer rounded-md px-3 py-2 text-sm',
                index === active ? 'bg-raised text-ink' : 'text-muted',
              )}
            >
              {command.label}
            </li>
          ))
        )}
      </ul>
      <p className="mt-3 text-xs text-muted">{t('palette.hint')}</p>
    </Dialog>
  );
}
