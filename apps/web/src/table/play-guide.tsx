/**
 * Guía "Cómo se juega" de la Mesa: cuatro pasos para quien nunca ha usado un emulador de GM. Se
 * abre sola la primera vez (localStorage) y después desde el botón de la cabecera.
 */
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog } from '../components/ui.tsx';
import { useIsDesktop } from '../lib/media.ts';

const SEEN_KEY = 'gme.playGuide.seen.v1';
const STEPS = ['imagine', 'ask', 'interpret', 'close'] as const;

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    // Sin almacenamiento (modo privado estricto): no molestamos más de una vez por visita.
    return false;
  }
}

function markSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Ignorado: la guía volverá a salir en la próxima visita, nada más.
  }
}

/** Estado de la guía: abierta la primera vez; `show` la reabre desde la cabecera. */
export function usePlayGuide(): { open: boolean; show: () => void; close: () => void } {
  const [open, setOpen] = useState(() => !readSeen());
  const show = useCallback(() => {
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    markSeen();
    setOpen(false);
  }, []);
  return { open, show, close };
}

export function PlayGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const isDesktop = useIsDesktop();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('table.guide.title')}
      placement={isDesktop ? 'center' : 'bottom'}
      footer={
        <Button data-autofocus variant="primary" onClick={onClose}>
          {t('table.guide.start')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">{t('table.guide.intro')}</p>
        <ol className="flex flex-col gap-3">
          {STEPS.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-ink"
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{t(`table.guide.steps.${step}.title`)}</p>
                <p className="text-sm leading-relaxed">{t(`table.guide.steps.${step}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <ul className="flex flex-col gap-2 rounded-lg border border-line bg-raised/40 px-3 py-2.5 text-sm">
          <li>
            <span aria-hidden="true" className="mr-1.5 text-event">
              ⚡
            </span>
            {t('table.guide.stuck')}
          </li>
          <li>
            <span aria-hidden="true" className="mr-1.5 text-accent">
              ◆
            </span>
            {t('table.guide.chaos')}
          </li>
          <li>
            <span aria-hidden="true" className="mr-1.5 text-accent">
              ?
            </span>
            {t('table.guide.why')}
          </li>
        </ul>
      </div>
    </Dialog>
  );
}
