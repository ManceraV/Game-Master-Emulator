# 12 · La app en el celular

La app se puede instalar en el celular, con su icono y a pantalla completa, y avisa cuando pasa algo en una partida aunque esté cerrada. Decisión: [D34](04-decisiones-abiertas.md#d34).

## 1. Qué hace

**Instalarla.** En Android, Chrome, Edge y Samsung Internet ofrecen su propio botón. La app lo guarda y lo muestra en _Ajustes → En el celular_. En iPhone y iPad no hay botón: Ajustes enseña los pasos para «Agregar a inicio» en Safari. Instalada, se abre sin la barra del navegador. La muesca, las esquinas redondeadas y la barra de abajo no tapan nada, y la barra del sistema toma el color del tema.

**Tres avisos**, y cada persona apaga los que no quiera en Ajustes. Lo que apaga vale para todos sus dispositivos.

| Aviso | Cuándo | A quién |
|---|---|---|
| **El GM narró** | Claude narra con `gm_narrate`, o alguien narra desde la web | A todos los miembros, también a quien presta su cuenta a Claude. Si narró una persona en la web, a ella no |
| **Alguien jugó en la web** | Una persona pregunta, tira o cambia algo en la Mesa | A los demás, no a quien jugó. Las jugadas de Claude no avisan: ya las contará al narrar |
| **Ilustración lista** | Termina de pintarse una ilustración, o Claude trae una de otro conector | A todos. Las que sube una persona y los retratos no avisan |

- **Nunca a quien tiene la campaña a la vista**, en cualquier pantalla. Con la pestaña detrás, el celular bloqueado o la app cerrada, sí llega.
- **El texto:** el título es el de la campaña. La narración trae su principio, sin las marcas de voz (unos 160 caracteres). La jugada dice quién jugó y, si preguntó al oráculo, la pregunta. En el idioma de cada persona.
- **Uno por aventura.** Cada aviso reemplaza al anterior de la misma aventura y solo vuelve a sonar si el anterior es de hace más de 2 minutos. Las jugadas seguidas de una persona se juntan durante 15 segundos y sale un aviso con la última. Si mientras tanto llega una narración o una ilustración, la jugada pendiente ya no se manda, salvo a quien apagó ese otro aviso.
- **Sin repetirse.** Se avisa después de guardar la jugada. Un reintento con la misma `Idempotency-Key` no avisa otra vez, y una jugada rechazada tampoco.
- **Sin estorbar.** El aviso sale en segundo plano. Si el servicio de avisos falla o tarda, la jugada no lo nota.
- **Al tocarlo** se abre la Mesa de esa aventura, o pasa al frente si ya estaba abierta. Si la sesión caducó, el login devuelve allí.

**Sin conexión**, al abrir una página sale una que lo dice, con un botón para volver a intentar. Lo jugado está en el servidor; sin conexión no se puede jugar.

**En la Mesa**, en una pantalla táctil y si juega Claude o la mesa es compartida, una línea discreta propone los avisos y lleva a Ajustes. «No volver a mostrar» la quita para siempre en ese dispositivo.

## 2. Ponerla en marcha

Los avisos necesitan una clave del servidor, `VAPID_PRIVATE_KEY`: 32 bytes aleatorios en base64. Sin ella, todo lo demás funciona, y Ajustes dice que los avisos no están activados en el servidor.

### En Render

`render.yaml` pide a Render que la genere (`generateValue: true`). Si el servicio se creó con el Blueprint y lo sincroniza, la crea en el siguiente despliegue.

1. Mira en _Environment_ que exista `VAPID_PRIVATE_KEY`.
2. Si no está (servicio creado a mano o sin sincronizar), genera una en tu equipo y pégala en _Environment_:

   ```sh
   pnpm --silent --filter @gme/api push:key
   ```

   Escribe una línea `VAPID_PRIVATE_KEY=…`. Es un secreto: no la guardes en el repositorio ni la compartas.

3. Al arrancar, el registro del servidor dice `push: true`. Si la clave no vale, avisa y los avisos quedan apagados.

**No la cambies.** Cada navegador se suscribe con la clave pública que sale de ella. Si cambia, los avisos dejan de llegar hasta que cada persona vuelva a abrir la app, que se suscribe sola con la nueva.

Como remitente, el servidor da su dirección pública (`PUBLIC_URL`). Apple la exige.

### En desarrollo

Añade la línea de `push:key` a tu `.env`. En `http://localhost` el navegador permite el service worker y los avisos. Desde otro dispositivo de la red, no: hace falta HTTPS, y el servidor de desarrollo no debe abrirse a la red.

## 3. Probarla en un celular de verdad

Las pruebas automáticas usan el Edge de la computadora con un servicio de avisos de mentira (§5). **Nadie lo ha probado todavía en un iPhone ni en un Android de verdad.** Estos son los pasos, con la app ya publicada en Render y la clave puesta.

### Android (Chrome)

1. Abre la app en Chrome y entra con tu cuenta.
2. _Ajustes → En el celular → Instalar la app_. Si no sale el botón, menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».
3. Abre la app desde el icono. En _Ajustes → En el celular_, toca «Activar avisos aquí» y acepta el permiso.
4. Toca «Mandar un aviso de prueba». Tiene que llegar en unos segundos.
5. Cierra la app (deslízala fuera de las recientes) y bloquea el celular.
6. Desde Claude, en una campaña en la que estés, pide que narre algo. Tiene que llegar «El GM: …» con el título de la campaña.
7. Toca el aviso: se abre la Mesa de esa aventura.

### iPhone o iPad (iOS 16.4 o posterior)

1. Abre la app en **Safari**.
2. Toca Compartir (el cuadrado con la flecha; en iOS 26 está en el menú «···») → «Agregar a inicio».
3. Abre la app desde el icono nuevo y **vuelve a entrar**: la app instalada no comparte la sesión con Safari.
4. _Ajustes → En el celular → Activar avisos aquí_, y acepta.
5. Sigue desde el paso 4 de Android.

### Qué mirar

- [ ] La prueba llega con el icono del hexágono.
- [ ] Con la app cerrada llegan los tres avisos: una narración de Claude, una jugada de otra persona en la web y una ilustración.
- [ ] Con la Mesa de esa campaña abierta y a la vista no llega nada; con el celular bloqueado, sí.
- [ ] Varias narraciones seguidas dejan un solo aviso, el último, y solo suena el primero.
- [ ] Al tocar el aviso se abre la Mesa, también si la app ya estaba abierta en otra pantalla.
- [ ] Si cierras la sesión del celular desde otro dispositivo (_Ajustes → Sesiones activas_), al volver a usar la app pide entrar y devuelve a la misma página. Cerrar una sesión borra sus avisos; al entrar otra vez, vuelven solos.
- [ ] En modo avión, la app enseña la página «Sin conexión».
- [ ] La barra de arriba toma el color del tema, y nada queda bajo la muesca o la barra de abajo, también en horizontal.
- [ ] Al salir con «Salir», ese celular deja de recibir avisos.

## 4. Cómo funciona por dentro

### Web Push

Cada navegador tiene un servicio de avisos (Google para Chrome y casi todo Android, Apple para Safari, Mozilla para Firefox, Microsoft para Edge en Windows). Al activarlos, el navegador da una dirección en ese servicio y dos claves; el servidor las guarda y escribe ahí cada aviso.

- **Cifrado** (RFC 8291): solo el navegador suscrito puede leer el aviso. El servicio de avisos ve el tamaño y la hora, no el texto. Se comprueba con el ejemplo del propio RFC.
- **Identidad del servidor** (VAPID, RFC 8292): una firma ES256 con la clave privada. Dura 12 horas y se reutiliza 6, porque Apple pide no renovarla más de una vez por hora.
- **Hecho con `node:crypto`**, sin la librería `web-push`: son unas 200 líneas y evitan una dependencia más en la parte que maneja claves.
- **Cabeceras:** `TTL` de 24 horas (si el celular está apagado más tiempo, el aviso ya no interesa); `Topic`, el mismo para toda la aventura, para que el servicio reemplace el que aún no entregó; y `Urgency: high` en las narraciones y la prueba.
- **Respuestas:** con 404 o 410, la suscripción ya no existe y se borra. Cualquier otro fallo se anota en el registro, solo con el nombre del servicio, y se sigue.

Código: `apps/api/src/modules/push/`.

### Seguridad

La dirección la manda el navegador: cualquiera con sesión podría poner otra. Por eso el servidor solo escribe a `https://fcm.googleapis.com` y a los subdominios de `push.services.mozilla.com`, `push.apple.com` y `notify.windows.com`. No admite otro puerto, ni usuario en la dirección, ni sigue redirecciones, y espera 10 segundos como mucho. La lista se vuelve a comprobar al mandar. Las claves del navegador se validan al guardarlas: una que no es un punto de la curva se rechaza.

Cada persona tiene 10 dispositivos como mucho; al activar el undécimo sale el que lleva más tiempo sin abrir la app.

### Dónde se guarda

- `push_subscriptions`: un dispositivo por sesión (`session_id`, dirección, claves). Se borra al cerrar esa sesión (aquí o desde otro dispositivo), al borrar la cuenta y cuando el servicio contesta 404 o 410.
- `users.muted_notices`: los avisos que la persona apagó. Los que no están, y los que se añadan en el futuro, están activos.
- **Sesión caducada:** el dispositivo sigue recibiendo avisos 30 días más, porque al tocarlos se entra otra vez. Después, deja de recibirlos.
- **No van en la copia diaria** ([doc 11](11-copias-de-seguridad.md)), igual que las sesiones de las que cuelgan.
- **En el navegador**, `localStorage` recuerda qué persona los activó. Si entra otra en ese navegador, se cancela la suscripción. Al salir con «Salir» también.

Cada vez que se abre la app con sesión, el navegador vuelve a mandar su suscripción. Así se recupera si la sesión caducó, si el navegador la renovó sin decirlo o si cambió la clave del servidor.

### ¿Quién tiene la campaña a la vista?

El canal en vivo ([D23](04-decisiones-abiertas.md#d23)) sigue abierto con la pestaña detrás, así que estar conectado no basta. El saludo del canal trae un nombre (`id:`) y la página avisa con `POST /campaigns/:id/live/view` cuando deja de verse y cuando vuelve (`visibilitychange`, con `keepalive` para que salga aunque el celular se esté bloqueando). Un canal nuevo cuenta como visto.

### El service worker

`apps/web/public/sw.js`, sin compilar y con los tipos comprobados (`tsconfig.sw.json`). Hace tres cosas:

1. **Sin conexión:** atiende solo las páginas de la app (no `/api/`, `/mcp` ni las de OAuth). Si `fetch` falla, devuelve una página propia, sin scripts y con su propia CSP.
2. **Avisos:** muestra cada uno; si llega algo raro, uno genérico, porque Chrome y Safari quitan el permiso a quien recibe avisos sin mostrarlos.
3. **Al tocar un aviso:** pasa al frente la ventana que ya tiene esa Mesa o abre una nueva. Solo abre páginas de la app.

**No guarda nada en caché.** Así nunca sirve una versión vieja tras un despliegue ni respuestas de la API. Se instala y toma el control sin esperar. Tampoco usa la precarga de navegación: repetiría peticiones que solo valen una vez, como la vuelta del login con Google o Discord.

Con la app instalada no hay botón de recargar. Si tras un despliegue falta un trozo de la versión anterior (los dados 3D, por ejemplo), la app se recarga una vez sola.

### Iconos

Los PNG de `apps/web/public/icons/` los dibuja `e2e/icons.ts` con el navegador de las pruebas: el hexágono del logo, el mismo de `favicon.svg`. Para cambiarlos: `pnpm --filter @gme/e2e icons`.

- `icon-192` e `icon-512`, con las esquinas redondeadas.
- `maskable-512`: Android lo recorta con la forma que quiera; el dibujo cabe en el círculo central.
- `apple-touch-icon` (180): iOS redondea él mismo.
- `badge-96`: la silueta blanca que Android pone en la barra de estado.

El manifest no tiene atajos («Mis campañas», «Ajustes»): llevan a sitios que ya están a un toque y solo pueden estar en un idioma.

## 5. Cómo se prueba

- **API** (`apps/api/test/push.test.ts`, `push-send.test.ts`): navegadores de mentira con claves de verdad que descifran lo que reciben. Cubre quién recibe qué, los tres avisos apagados uno a uno, juntar y reemplazar, 404 y 410, URL rechazadas, salir o ser expulsado de la campaña, cerrar sesión, borrar la cuenta, sesiones caducadas, el tope, el idioma y el servidor sin clave.
- **Web** (`apps/web/test/phone.test.tsx`, `service-worker.test.ts`): cada estado de Ajustes, la suscripción, la invitación, la visibilidad, la sesión caducada y el service worker tal cual se sirve.
- **E2E** (`e2e/tests/celular.spec.ts`), en ordenador y celular con Edge: el manifest y el service worker de verdad, la página sin conexión, activar los avisos y probarlos, las zonas seguras y la vuelta del login. El navegador no se suscribe de verdad (eso hablaría con Microsoft). La API manda los avisos a `e2e/fake-push.ts` a través de `e2e/push-relay.ts`, la prueba los descifra y los entrega al service worker real.

## 6. Límites conocidos

- **iPhone:** los avisos solo llegan a la app agregada a inicio, que empieza sin sesión. Si la persona quita el icono, se pierde la suscripción. Puede que iOS no reemplace un aviso por el siguiente y los apile.
- **Una pantalla a la vista cuenta aunque no haya nadie delante:** con la Mesa abierta en el ordenador y la persona en otra habitación, al celular no le llega nada.
- **Si el servidor se reinicia** durante los 15 segundos en que se juntan las jugadas, ese aviso se pierde.
- **Render gratis se duerme**, pero no hace falta que esté despierto para avisar: las jugadas lo despiertan.
- **Firefox** recibe avisos, pero no da a la app su botón de instalar: en Android se instala desde su menú.
