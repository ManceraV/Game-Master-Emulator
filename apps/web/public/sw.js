// @ts-check
/// <reference lib="webworker" />
/**
 * Service worker de la app instalada (D34, docs/12). Hace tres cosas y ninguna más:
 * 1. Si no hay conexión al abrir una página, muestra una que lo dice.
 * 2. Muestra los avisos que manda el servidor.
 * 3. Al tocar un aviso, abre (o trae al frente) la Mesa de esa aventura.
 * No guarda nada en caché: así nunca sirve una versión vieja tras un despliegue ni respuestas de
 * la API. Tampoco usa la precarga de navegación: repetiría peticiones que solo valen una vez (la
 * vuelta del login con Google o Discord).
 */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

/** Lo que no es una página de la app: lo atiende el servidor sin pasar por aquí. */
const SERVER_PATHS = [
  '/api/',
  '/mcp',
  '/oauth/authorize',
  '/oauth/token',
  '/oauth/register',
  '/.well-known/',
];
/** Avisos seguidos de la misma aventura: se reemplazan, pero solo suenan uno cada tanto. */
const QUIET_MS = 2 * 60 * 1000;

const OFFLINE = {
  es: {
    title: 'Sin conexión',
    body: 'No se pudo abrir la página: este dispositivo no tiene conexión a internet. Lo que ya jugaste está guardado en el servidor.',
    retry: 'Volver a intentar',
  },
  en: {
    title: 'You are offline',
    body: 'The page could not be opened: this device is not connected to the internet. Everything you played is saved on the server.',
    retry: 'Try again',
  },
};

worker.addEventListener('install', () => {
  // La versión nueva entra sin esperar a que se cierren las pestañas: no guarda nada que se mezcle.
  void worker.skipWaiting();
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(worker.clients.claim());
});

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const { pathname } = new URL(request.url);
  if (SERVER_PATHS.some((path) => pathname.startsWith(path))) return;
  event.respondWith(fetch(request).catch(offlinePage));
});

function offlinePage() {
  const lang = worker.navigator.language.startsWith('es') ? 'es' : 'en';
  const text = OFFLINE[lang];
  const html = `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title>${text.title}</title>
<style>
  :root { color-scheme: dark light; background: #0e1318; color: #ebe5d8; }
  @media (prefers-color-scheme: light) { :root { background: #f5efe3; color: #29231d; } }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; font: 1rem/1.5 system-ui, sans-serif;
    padding: max(1.5rem, env(safe-area-inset-top)) max(1.5rem, env(safe-area-inset-right))
      max(1.5rem, env(safe-area-inset-bottom)) max(1.5rem, env(safe-area-inset-left)); box-sizing: border-box; }
  main { max-width: 26rem; text-align: center; }
  .logo { font-size: 3rem; color: #d9a441; line-height: 1; }
  h1 { font: 600 1.6rem/1.2 Georgia, serif; margin: 0.75rem 0; }
  a { display: inline-block; margin-top: 1.25rem; padding: 0.6rem 1.1rem; border-radius: 0.5rem;
    background: #d9a441; color: #1b1306; font-weight: 600; text-decoration: none; }
</style>
<main>
  <div class="logo" aria-hidden="true">⬡</div>
  <h1>${text.title}</h1>
  <p>${text.body}</p>
  <a href="">${text.retry}</a>
</main>
</html>`;
  return new Response(html, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      // Sin scripts: solo el estilo de esta página.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'",
    },
  });
}

/**
 * @typedef {{ title: string, body: string, tag: string, url: string, lang: string }} Notice
 * Lo que manda el servidor (`PushNotice` en @gme/contracts).
 */

worker.addEventListener('push', (event) => {
  // Cada aviso tiene que verse: si no, Safari y Chrome quitan el permiso.
  event.waitUntil(show(event.data));
});

/** @param {PushMessageData | null} data */
async function show(data) {
  /** @type {Notice} */
  let notice;
  try {
    notice = /** @type {Notice} */ (data?.json());
    if (typeof notice.title !== 'string' || typeof notice.url !== 'string') throw new TypeError();
  } catch {
    notice = { title: 'Game Master Emulator', body: '', tag: 'gme', url: '/', lang: '' };
  }
  const now = Date.now();
  const [before] = await worker.registration.getNotifications({ tag: notice.tag });
  /** @type {{ at?: unknown } | undefined} */
  const previous = before?.data;
  const lastAlert = typeof previous?.at === 'number' ? previous.at : 0;
  // El nuevo reemplaza al de antes; si el de antes es de hace poco, sin volver a sonar.
  const quiet = now - lastAlert < QUIET_MS;
  await worker.registration.showNotification(notice.title, {
    body: notice.body,
    tag: notice.tag,
    lang: notice.lang,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    // `renotify` y `timestamp` aún no están en los tipos de TypeScript.
    .../** @type {NotificationOptions} */ ({ renotify: !quiet, timestamp: now }),
    data: { url: notice.url, at: quiet ? lastAlert : now },
  });
}

worker.addEventListener('notificationclick', (event) => {
  event.notification.close();
  /** @type {{ url?: unknown } | undefined} */
  const data = event.notification.data;
  event.waitUntil(openPage(typeof data?.url === 'string' ? data.url : '/'));
});

/**
 * Trae al frente la ventana que ya tiene esa página o abre una. Si la sesión caducó, la app manda
 * al login y, al entrar, vuelve aquí.
 * @param {string} path
 */
async function openPage(path) {
  const url = new URL(path, worker.location.origin);
  // Solo páginas de la app: el aviso no puede mandar a otro sitio.
  if (url.origin !== worker.location.origin) url.href = worker.location.origin;
  const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const open = windows.find((client) => new URL(client.url).pathname === url.pathname);
  if (open) {
    await open.focus();
    return;
  }
  await worker.clients.openWindow(url.href);
}

worker.addEventListener('pushsubscriptionchange', (event) => {
  // El navegador renovó la suscripción por su cuenta: el servidor tiene que saber la nueva.
  const change =
    /** @type {ExtendableEvent & { oldSubscription?: PushSubscription | null, newSubscription?: PushSubscription | null }} */ (
      event
    );
  event.waitUntil(renew(change.oldSubscription ?? null, change.newSubscription ?? null));
});

/**
 * @param {PushSubscription | null} old
 * @param {PushSubscription | null} renewed
 */
async function renew(old, renewed) {
  const subscription =
    renewed ?? (old ? await worker.registration.pushManager.subscribe(old.options) : null);
  if (!subscription) return;
  await fetch('/api/v1/push/device', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(subscription.toJSON()),
  });
}
