import { useTranslation } from 'react-i18next';
import { toggleTheme, useTheme } from '../lib/theme.ts';
import { Button } from './ui.tsx';

export function ThemeToggle() {
  const { t } = useTranslation();
  const theme = useTheme();
  const next = theme === 'dark' ? t('theme.light') : t('theme.dark');
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      aria-label={`${t('theme.toggle')}: ${next}`}
      title={next}
    >
      <span aria-hidden="true">{theme === 'dark' ? '☾' : '☀'}</span>
    </Button>
  );
}
