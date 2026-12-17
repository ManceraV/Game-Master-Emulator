import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../i18n/index.ts';
import { toggleTheme } from '../lib/theme.ts';
import { type Command, CommandPalette, usePaletteHotkey } from './command-palette.tsx';
import { explainCommands } from './glossary-commands.ts';
import { ThemeToggle } from './theme-toggle.tsx';
import { Button } from './ui.tsx';

export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a
      href="#main"
      className="sr-only rounded-md bg-accent px-3 py-2 text-accent-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70]"
    >
      {t('app.skipToContent')}
    </a>
  );
}

export function Brand() {
  const { t } = useTranslation();
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2 font-display text-lg font-semibold">
      <span aria-hidden="true" className="text-accent">
        ⬡
      </span>
      {/* En el móvil solo cabe el logo; el nombre sigue ahí para los lectores de pantalla. */}
      <span className="sr-only sm:not-sr-only">{t('app.name')}</span>
    </Link>
  );
}

const navClass =
  'rounded-md px-2 py-1.5 text-sm sm:px-2.5 text-muted hover:text-ink data-[status=active]:text-ink data-[status=active]:bg-raised';

/** Comandos que existen en cualquier página. */
export function useGlobalCommands(): Command[] {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  return useMemo(
    () => [
      { id: 'home', label: t('palette.commands.home'), run: () => void navigate({ to: '/' }) },
      {
        id: 'new-campaign',
        label: t('palette.commands.newCampaign'),
        run: () => void navigate({ to: '/campaigns/new' }),
      },
      {
        id: 'library',
        label: t('palette.commands.library'),
        run: () => void navigate({ to: '/library' }),
      },
      {
        id: 'glossary',
        label: t('palette.commands.glossary'),
        run: () => void navigate({ to: '/glossary' }),
      },
      {
        id: 'settings',
        label: t('palette.commands.settings'),
        run: () => void navigate({ to: '/settings' }),
      },
      { id: 'theme', label: t('palette.commands.theme'), run: toggleTheme },
      ...explainCommands(t, locale, (id) => void navigate({ to: '/glossary', hash: id })),
    ],
    [t, locale, navigate],
  );
}

export function AppShell() {
  const { t } = useTranslation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);
  usePaletteHotkey(openPalette);
  const commands = useGlobalCommands();

  return (
    <div className="gme-paper gme-safe-x gme-safe-bottom min-h-dvh">
      <SkipLink />
      <header className="gme-safe-top sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-4">
          <Brand />
          <nav aria-label={t('nav.main')} className="ml-auto flex min-w-0 items-center sm:gap-1">
            <Link to="/" className={navClass} activeOptions={{ exact: true }}>
              {t('nav.campaigns')}
            </Link>
            <Link to="/library" className={navClass}>
              {t('nav.library')}
            </Link>
            <Link to="/glossary" className={navClass}>
              {t('nav.glossary')}
            </Link>
            <Link to="/settings" className={navClass}>
              {t('nav.settings')}
            </Link>
          </nav>
          <Button
            variant="ghost"
            size="sm"
            onClick={openPalette}
            aria-label={t('palette.title')}
            className="font-mono max-sm:hidden"
          >
            ⌘K
          </Button>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 print:max-w-none print:p-0">
        <Outlet />
      </main>
      <CommandPalette
        open={paletteOpen}
        onClose={() => {
          setPaletteOpen(false);
        }}
        commands={commands}
      />
    </div>
  );
}
