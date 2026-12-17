import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider } from './components/toast.tsx';
import { detectLocale, initI18n } from './i18n/index.ts';
import { queryClient } from './lib/query-client-instance.ts';
import { watchSessionLoss } from './lib/session-lost.ts';
import { applyTheme, getTheme } from './lib/theme.ts';
import { registerWorker } from './push/device.ts';
import { watchInstall } from './push/install.ts';
import { router } from './router.tsx';

initI18n(detectLocale());
applyTheme(getTheme());
watchInstall();
watchSessionLoss(queryClient, () => void router.invalidate());
// El service worker solo muestra una página si no hay conexión y los avisos (D34): no guarda nada.
window.addEventListener('load', () => {
  registerWorker().catch(() => undefined);
});
// Con la app instalada no hay botón de recargar: si tras un despliegue falta un trozo de la versión
// anterior (los dados 3D, por ejemplo), se recarga una vez para traer la nueva.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('gme-reloaded-at'));
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem('gme-reloaded-at', String(Date.now()));
  window.location.reload();
});

const root = document.getElementById('root');
if (!root) throw new Error('Falta #root en index.html');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
