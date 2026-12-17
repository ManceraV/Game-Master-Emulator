import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isApiClientError } from '../lib/api.ts';
import { cx } from './ui.tsx';

interface Toast {
  id: number;
  title: string;
  description?: string;
  tone: 'info' | 'error';
}

interface ToastApi {
  notify: (title: string, description?: string) => void;
  /** Muestra un error de la API (o cualquier otro) con su mensaje traducido. */
  fail: (error: unknown) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

// Códigos cuyo mensaje del servidor aporta detalle útil al jugador.
const SHOW_SERVER_MESSAGE = new Set(['RULE_VIOLATION', 'INVALID_ROLL', 'BAD_REQUEST', 'CONFLICT']);

export function useErrorText(): (error: unknown) => { title: string; description?: string } {
  const { t } = useTranslation();
  return useCallback(
    (error: unknown) => {
      if (isApiClientError(error)) {
        const title = t(`errors.${error.code}`);
        return SHOW_SERVER_MESSAGE.has(error.code) && error.message
          ? { title, description: error.message }
          : { title };
      }
      return { title: t('errors.generic') };
    },
    [t],
  );
}

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId++;
      setToasts((list) => [...list.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 6000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      notify: (title, description) => {
        push(
          description === undefined
            ? { title, tone: 'info' }
            : { title, description, tone: 'info' },
        );
      },
      fail: (error) => {
        push({ ...errorText(error), tone: 'error' });
      },
    }),
    [push, errorText],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 print:hidden"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cx(
              'gme-card gme-reveal pointer-events-auto flex w-full max-w-md items-start gap-3 px-4 py-3 shadow-xl',
              toast.tone === 'error' && 'border-danger',
            )}
          >
            <div className="flex-1">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.description ? <p className="text-sm text-muted">{toast.description}</p> : null}
            </div>
            <button
              type="button"
              className="text-muted hover:text-ink"
              aria-label={t('app.close')}
              onClick={() => {
                dismiss(toast.id);
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast fuera de ToastProvider');
  return context;
}
