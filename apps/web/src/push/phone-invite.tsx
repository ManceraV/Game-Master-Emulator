/**
 * Invitación discreta en la Mesa (D34): en una pantalla táctil, si juega Claude o la mesa es
 * compartida, propone los avisos una vez. Lleva a Ajustes; cerrarla es para siempre.
 */
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui.tsx';
import { activatedHere } from './device.ts';
import { useNoticesState } from './phone-settings.tsx';

const DISMISSED_KEY = 'gme-phone-invite';

const touchScreen = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

/** `worthIt`: hay alguien más jugando (Claude u otra persona), así que un aviso sirve de algo. */
export function PhoneInvite({ worthIt }: { worthIt: boolean }) {
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) !== null);
  const wanted = worthIt && !dismissed && touchScreen() && !activatedHere();
  const { state } = useNoticesState(wanted);
  if (!wanted || (state !== 'off' && state !== 'install')) return null;
  return (
    <aside
      aria-label={t('phone.title')}
      className="flex flex-wrap items-center gap-2 border-b border-line bg-surface/80 px-4 py-2 text-sm"
      data-testid="phone-invite"
    >
      {/* En el celular, la pregunta arriba y los botones debajo: así se lee de un tirón. */}
      <span className="w-full sm:w-auto sm:min-w-0 sm:flex-1">{t('phone.invite')}</span>
      <Link
        to="/settings"
        hash="celular"
        className="rounded-lg bg-accent px-2.5 py-1 font-medium text-accent-ink hover:brightness-110"
      >
        {t('phone.inviteOpen')}
      </Link>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          localStorage.setItem(DISMISSED_KEY, 'no');
          setDismissed(true);
        }}
      >
        {t('phone.inviteClose')}
      </Button>
    </aside>
  );
}
