import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useErrorText } from '../components/toast.tsx';
import { Button } from '../components/ui.tsx';

export function QueryError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  const text = useErrorText()(error);
  return (
    <div role="alert" className="gme-card flex flex-col items-start gap-3 border-danger px-5 py-4">
      <p className="font-semibold">{t('errors.title')}</p>
      <p className="text-sm text-muted">
        {text.title}
        {text.description ? ` — ${text.description}` : ''}
      </p>
      <div className="flex gap-2">
        {onRetry ? <Button onClick={onRetry}>{t('app.retry')}</Button> : null}
        <Link to="/" className="rounded-lg px-3.5 py-2 text-sm text-accent underline">
          {t('app.goHome')}
        </Link>
      </div>
    </div>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="font-display text-2xl">{t('app.notFound')}</p>
      <Link to="/" className="mt-4 inline-block text-accent underline">
        {t('app.goHome')}
      </Link>
    </div>
  );
}
