/**
 * La app en el celular (D34): se puede instalar (manifest, iconos, service worker), sin conexión
 * dice que no la hay, los avisos se activan en Ajustes y llegan al service worker, la muesca y la
 * barra de abajo no tapan nada y, si la sesión caduca, el login devuelve a la Mesa.
 *
 * El navegador no se suscribe de verdad (eso hablaría con el servicio de avisos de Microsoft): la
 * suscripción es de mentira, con claves de verdad, y el servidor manda los avisos a `fake-push.ts`.
 * Lo que llega se descifra aquí y se entrega al service worker real por el protocolo de depuración.
 */
import { createDecipheriv, createECDH, hkdfSync, randomBytes, randomUUID } from 'node:crypto';
import {
  type BrowserContext,
  type CDPSession,
  expect,
  type Page,
  test,
  type TestInfo,
} from '@playwright/test';
import { devLogin, dismissPlayGuide, expectFitsScreen, watchErrors } from './helpers.ts';

const PUSH_URL = `http://127.0.0.1:${String(Number(process.env['E2E_PORT'] ?? 4173) + 2000)}`;

/** Un navegador suscrito, con sus claves de verdad: solo él abre lo que se le manda. */
function fakeDevice() {
  const ecdh = createECDH('prime256v1');
  const publicKey = ecdh.generateKeys();
  const auth = randomBytes(16);
  const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${randomUUID()}`;
  return {
    endpoint,
    keys: { p256dh: publicKey.toString('base64url'), auth: auth.toString('base64url') },
    /** Descifra un aviso `aes128gcm` (RFC 8291), como el navegador. */
    read(body: string): string {
      const sealed = Buffer.from(body, 'base64url');
      const salt = sealed.subarray(0, 16);
      const theirs = sealed.subarray(21, 21 + (sealed[20] ?? 0));
      const rest = sealed.subarray(21 + theirs.length);
      const derive = (secret: Buffer, from: Buffer, info: Buffer, length: number) =>
        Buffer.from(hkdfSync('sha256', secret, from, info, length));
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), publicKey, theirs]);
      const secret = derive(ecdh.computeSecret(theirs), auth, info, 32);
      const key = derive(secret, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
      const nonce = derive(secret, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
      const decipher = createDecipheriv('aes-128-gcm', key, nonce);
      decipher.setAuthTag(rest.subarray(-16));
      const plain = Buffer.concat([decipher.update(rest.subarray(0, -16)), decipher.final()]);
      return plain.subarray(0, -1).toString('utf8');
    },
  };
}
type FakeDevice = ReturnType<typeof fakeDevice>;

/**
 * El permiso de avisos, de mentira: Chromium sin ventana (el de CI) dice «denied» aunque se conceda,
 * y la app esconde los avisos cuando están bloqueados. Empieza sin decidir, pedirlo lo concede y se
 * guarda en `localStorage` para que siga al recargar.
 */
async function fakePermission(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const STORED = 'e2e-notification-permission';
    Object.defineProperty(Notification, 'permission', {
      configurable: true,
      get: () => (localStorage.getItem(STORED) === 'granted' ? 'granted' : 'default'),
    });
    Notification.requestPermission = () => {
      localStorage.setItem(STORED, 'granted');
      return Promise.resolve('granted');
    };
  });
}

/**
 * Sustituye la suscripción del navegador por la de mentira. Se guarda en `localStorage` para que
 * siga ahí al recargar, como la de verdad.
 */
async function fakeSubscription(context: BrowserContext, device: FakeDevice): Promise<void> {
  // El permiso de verdad también: el service worker lo necesita para mostrar el aviso.
  await context.grantPermissions(['notifications']);
  await fakePermission(context);
  await context.addInitScript(
    ({ endpoint, keys }) => {
      const STORED = 'e2e-push-subscription';
      const make = () => ({
        endpoint,
        expirationTime: null,
        options: { applicationServerKey: null, userVisibleOnly: true },
        toJSON: () => ({ endpoint, expirationTime: null, keys }),
        getKey: () => null,
        unsubscribe: () => {
          localStorage.removeItem(STORED);
          return Promise.resolve(true);
        },
      });
      PushManager.prototype.subscribe = function subscribe() {
        localStorage.setItem(STORED, '1');
        return Promise.resolve(make() as unknown as PushSubscription);
      };
      PushManager.prototype.getSubscription = function getSubscription() {
        return Promise.resolve(
          localStorage.getItem(STORED) ? (make() as unknown as PushSubscription) : null,
        );
      };
    },
    { endpoint: device.endpoint, keys: device.keys },
  );
}

/** Lo que el servicio de mentira recibió para ese dispositivo, ya descifrado. */
async function received(page: Page, device: FakeDevice) {
  const response = await page.request.get(`${PUSH_URL}/sent`);
  const sent = (await response.json()) as {
    endpoint: string;
    headers: Record<string, string>;
    body: string;
  }[];
  return sent
    .filter((s) => s.endpoint === device.endpoint)
    .map((s) => ({ headers: s.headers, notice: JSON.parse(device.read(s.body)) as Notice }));
}
interface Notice {
  title: string;
  body: string;
  tag: string;
  url: string;
  lang: string;
}

/** El id del service worker de la página, para entregarle avisos por el protocolo de depuración. */
async function workerRegistration(cdp: CDPSession): Promise<string> {
  const found = new Promise<string>((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const active = registrations.find((r) => !r.isDeleted);
      if (active) resolve(active.registrationId);
    });
  });
  await cdp.send('ServiceWorker.enable');
  return found;
}

async function campaignWithTable(page: Page, testInfo: TestInfo, title: string) {
  const response = await page.request.post('/api/v1/campaigns', {
    headers: { origin: testInfo.project.use.baseURL ?? '' },
    data: { kind: 'oneShot', title: `${title} ${testInfo.project.name}`, rpgSystem: 'Fate' },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { adventureId: string; campaign: { id: string } };
}

const settingsSection = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: 'En el celular' }) });

test('se puede instalar: manifest, iconos y service worker', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await page.goto('/login');
  const cdp = await page.context().newCDPSession(page);

  await test.step('el manifest que lee el navegador, sin errores', async () => {
    const manifest = await cdp.send('Page.getAppManifest');
    expect(manifest.errors).toEqual([]);
    expect(manifest.url).toMatch(/\/manifest\.webmanifest$/);
    const data = JSON.parse(manifest.data ?? '{}') as {
      name: string;
      short_name: string;
      display: string;
      start_url: string;
      icons: { src: string; sizes: string; purpose: string }[];
    };
    expect(data).toMatchObject({
      name: 'Game Master Emulator',
      short_name: 'Game Master',
      display: 'standalone',
      start_url: '/',
    });
    expect(data.short_name.length).toBeLessThanOrEqual(12);
    expect(data.icons.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);

    // Cada icono existe, es PNG y mide lo que dice; el de iOS y el de la barra de Android, también.
    const icons = [
      ...data.icons.map((i) => ({ src: i.src, size: Number(i.sizes.split('x')[0]) })),
      { src: '/icons/apple-touch-icon.png', size: 180 },
      { src: '/icons/badge-96.png', size: 96 },
    ];
    for (const { src, size } of icons) {
      const response = await page.request.get(src);
      expect(response.status(), src).toBe(200);
      expect(response.headers()['content-type'], src).toBe('image/png');
      const width = await page.evaluate(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }, src);
      expect(width, src).toEqual([size, size]);
    }
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      'href',
      '/icons/apple-touch-icon.png',
    );
  });

  await test.step('el service worker se registra y no se guarda en caché', async () => {
    const script = await page.evaluate(
      async () => (await navigator.serviceWorker.ready).active?.scriptURL,
    );
    expect(script).toMatch(/\/sw\.js$/);
    const response = await page.request.get('/sw.js');
    expect(response.headers()['cache-control']).toBe('no-cache');
    expect(response.headers()['content-type']).toContain('javascript');
  });

  await test.step('nada impide instalarla', async () => {
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    // Playwright abre cada prueba en un perfil de incógnito: ese es el único motivo que se admite.
    expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
    testInfo.annotations.push({
      type: 'instalable',
      description: JSON.stringify(installabilityErrors),
    });
  });

  await test.step('la barra del sistema toma el color del tema', async () => {
    const color = () =>
      page.locator('meta[name="theme-color"]').getAttribute('content') as Promise<string>;
    const first = await color();
    await page.getByRole('button', { name: /^Cambiar tema/ }).click();
    await expect.poll(color).not.toBe(first);
    expect([first, await color()].sort()).toEqual(['#0e1318', '#f5efe3']);
  });
  expect(errors).toEqual([]);
});

test('sin conexión, una página que lo dice; con conexión, la app de siempre', async ({
  page,
  context,
}, testInfo) => {
  await devLogin(page, 'Ana');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto('/settings');
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await test.step('la API nunca la contesta el service worker', async () => {
    const session = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/session'));
    await page.reload();
    expect((await session).fromServiceWorker()).toBe(false);
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
  });

  await context.setOffline(true);
  await page.goto('/glossary').catch(() => undefined);
  await expect(page.getByRole('heading', { name: 'Sin conexión' })).toBeVisible();
  await expectFitsScreen(page, 'sin conexión');
  await page.screenshot({ path: testInfo.outputPath('sin-conexion.png') });

  await context.setOffline(false);
  await page.getByRole('link', { name: 'Volver a intentar' }).click();
  await expect(page.getByRole('heading', { name: /Glosario/ })).toBeVisible();
});

test('Ajustes: activar los avisos aquí, probarlos y recibirlos', async ({
  page,
  context,
}, testInfo) => {
  const errors = watchErrors(page);
  const device = fakeDevice();
  await fakeSubscription(context, device);
  // Una cuenta por proyecto, con los tres avisos encendidos aunque el servidor venga de otra vuelta.
  await devLogin(page, `Celu ${testInfo.project.name}`);
  const reset = await page.request.patch('/api/v1/push/notices', {
    headers: { origin: testInfo.project.use.baseURL ?? '' },
    data: { narration: true, play: true, illustration: true },
  });
  expect(reset.status()).toBe(200);
  await page.goto('/settings');
  const section = settingsSection(page);
  const notices = section.getByTestId('phone-notices');

  await test.step('apagados al principio; el permiso se pide al tocar', async () => {
    await expect(notices).toHaveAttribute('data-state', 'off');
    await expect(section).toContainText('Instalar la app');
    await expectFitsScreen(page, 'Ajustes, avisos apagados');
    await section.screenshot({ path: testInfo.outputPath('ajustes-apagados.png') });
    await section.getByRole('button', { name: 'Activar avisos aquí' }).click();
    await expect(notices).toHaveAttribute('data-state', 'on');
    await expect(notices).toContainText('Este dispositivo recibe avisos.');
  });

  await test.step('la prueba sale cifrada hacia el servicio de avisos', async () => {
    await section.getByRole('button', { name: 'Mandar un aviso de prueba' }).click();
    await expect(page.getByText('Aviso enviado: debería llegar en unos segundos.')).toBeVisible();
    await expect.poll(async () => (await received(page, device)).length).toBe(1);
    const [test] = await received(page, device);
    expect(test?.notice).toEqual({
      title: 'Game Master Emulator',
      body: 'Así llegarán los avisos a este dispositivo.',
      tag: 'test',
      url: '/settings',
      lang: 'es',
    });
    expect(test?.headers['authorization']).toMatch(/^vapid t=.+, k=.+$/);
    expect(test?.headers['content-encoding']).toBe('aes128gcm');
  });

  await test.step('y el service worker de verdad lo muestra', async () => {
    const [sent] = await received(page, device);
    const cdp = await context.newCDPSession(page);
    const registrationId = await workerRegistration(cdp);
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin: new URL(page.url()).origin,
      registrationId,
      data: JSON.stringify(sent?.notice),
    });
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.ready;
          return (await registration.getNotifications()).map((n) => [n.title, n.body, n.tag]);
        }),
      )
      .toEqual([['Game Master Emulator', 'Así llegarán los avisos a este dispositivo.', 'test']]);
  });

  await test.step('los interruptores se guardan en la cuenta', async () => {
    const play = section.getByRole('checkbox', { name: 'Alguien jugó en la web' });
    await expect(play).toBeChecked();
    await play.uncheck();
    await expect(play).not.toBeChecked();
    await page.reload();
    await expect(settingsSection(page).getByTestId('phone-notices')).toHaveAttribute(
      'data-state',
      'on',
    );
    await expect(
      settingsSection(page).getByRole('checkbox', { name: 'Alguien jugó en la web' }),
    ).not.toBeChecked();
    await expectFitsScreen(page, 'Ajustes, avisos activos');
    await settingsSection(page).screenshot({ path: testInfo.outputPath('ajustes-activos.png') });
    await page
      .getByRole('button', { name: /^Cambiar tema/ })
      .first()
      .click();
    await settingsSection(page).screenshot({ path: testInfo.outputPath('ajustes-otro-tema.png') });
  });

  await test.step('al quitarlos de este dispositivo, se apagan', async () => {
    await settingsSection(page).getByRole('button', { name: 'Quitar de este dispositivo' }).click();
    await expect(settingsSection(page).getByTestId('phone-notices')).toHaveAttribute(
      'data-state',
      'off',
    );
  });
  expect(errors).toEqual([]);
});

test('en el celular instalado, la muesca y la barra de abajo no tapan nada', async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'movil', 'Solo en el celular');
  await devLogin(page, 'Ana');
  const { adventureId } = await campaignWithTable(page, testInfo, 'Zonas seguras');
  const cdp = await context.newCDPSession(page);
  // Un iPhone con muesca, a pantalla completa.
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  });

  const padding = (selector: string, side: 'top' | 'bottom') =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (node, s) => parseFloat(getComputedStyle(node).getPropertyValue(`padding-${s}`)),
        side,
      );

  await page.goto(`/adventures/${adventureId}`);
  await dismissPlayGuide(page);
  await expect(page.locator('#question')).toBeVisible();
  expect(await padding('.gme-safe-top', 'top')).toBe(47);
  expect(await padding('#question', 'bottom')).toBe(34);
  // Lo último de la barra de preguntas queda por encima de la barra del sistema.
  const viewport = page.viewportSize()?.height ?? 0;
  const last = await page.locator('#question').evaluate((node) => {
    const items = node.querySelectorAll('button, input, textarea');
    return Math.max(...[...items].map((i) => i.getBoundingClientRect().bottom));
  });
  expect(last).toBeLessThanOrEqual(viewport - 34);
  await page.screenshot({ path: testInfo.outputPath('mesa-zonas-seguras.png') });

  await page.goto('/settings');
  expect(await padding('header', 'top')).toBe(47);
  await page.screenshot({ path: testInfo.outputPath('ajustes-zonas-seguras.png') });
});

test('si la sesión caduca, el login devuelve a la Mesa', async ({ page, context }, testInfo) => {
  await devLogin(page, 'Ana');
  const { adventureId } = await campaignWithTable(page, testInfo, 'Volver');
  await page.goto(`/adventures/${adventureId}`);
  await dismissPlayGuide(page);

  await test.step('con la app abierta: la primera respuesta 401 lleva al login', async () => {
    // La sesión caduca justo al jugar. Si se borraran las cookies antes, cualquier petición de
    // fondo podría llevar al login antes del clic, y la prueba dependería de la suerte.
    await page.route('**/api/v1/adventures/*/scenes/first', async (route) => {
      await context.clearCookies();
      await route.fulfill({ status: 401 });
    });
    await page.getByRole('radio', { name: /^Sorpréndeme/ }).check();
    await page.getByRole('button', { name: 'Empezar la escena 1' }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fadventures%2F/);
    await page.unrouteAll();
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Ana');
    await page.getByRole('button', { name: 'Entrar en modo desarrollo' }).click();
    await expect(page).toHaveURL(new RegExp(`/adventures/${adventureId}$`));
  });

  await test.step('con la app cerrada: el aviso abre la Mesa y el login vuelve a ella', async () => {
    await context.clearCookies();
    await page.goto(`/adventures/${adventureId}`);
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByRole('textbox', { name: 'Nombre' }).fill('Ana');
    await page.getByRole('button', { name: 'Entrar en modo desarrollo' }).click();
    await expect(page).toHaveURL(new RegExp(`/adventures/${adventureId}$`));
  });
});

test('en la Mesa compartida, el celular invita una vez a los avisos', async ({
  page,
  context,
  playwright,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'movil', 'Solo en pantallas táctiles');
  await fakePermission(context);
  const baseURL = testInfo.project.use.baseURL ?? '';
  await devLogin(page, 'Ana');
  const { adventureId, campaign } = await campaignWithTable(page, testInfo, 'Invitación');
  const invite = await page.request.post(`/api/v1/campaigns/${campaign.id}/invites`, {
    headers: { origin: baseURL },
  });
  const { token } = (await invite.json()) as { token: string };
  const beto = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { origin: baseURL },
  });
  await beto.post('/api/v1/auth/dev-login', { data: { name: 'Beto' } });
  expect((await beto.post('/api/v1/invites/accept', { data: { token } })).status()).toBe(200);
  await beto.dispose();

  await page.goto(`/adventures/${adventureId}`);
  await dismissPlayGuide(page);
  const banner = page.getByTestId('phone-invite');
  await expect(banner).toBeVisible();
  await expectFitsScreen(page, 'Mesa con la invitación');
  await page.screenshot({ path: testInfo.outputPath('mesa-invitacion.png') });
  await banner.getByRole('link', { name: 'Ver cómo' }).click();
  await expect(page).toHaveURL(/\/settings#celular$/);
  await expect(settingsSection(page)).toBeInViewport();

  await page.goBack();
  await page
    .getByTestId('phone-invite')
    .getByRole('button', { name: 'No volver a mostrar' })
    .click();
  await expect(page.getByTestId('phone-invite')).toBeHidden();
  await page.reload();
  await expect(page.locator('#question')).toBeVisible();
  await expect(page.getByTestId('phone-invite')).toBeHidden();
});
