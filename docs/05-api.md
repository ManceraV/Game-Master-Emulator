# 5. API REST

La referencia completa sale de los esquemas Zod de `packages/contracts` y la sirve la propia API en `GET /api/v1/openapi.json`. Este documento cubre lo que el esquema no explica: las convenciones, los errores, la idempotencia, el inicio de sesión y el formato del registro.

## 5.1 Convenciones

- Todas las rutas cuelgan de `/api/v1`. La lista de endpoints vive en `endpoints` (`packages/contracts/src/api.ts`). La web la usa para construir las URLs, y un test comprueba que no hay dos rutas iguales.
- Los cuerpos son JSON y como mucho ocupan 256 KiB. Los textos libres rechazan el carácter nulo (`\u0000`).
- **Autenticación:** cookie de sesión (`__Host-gme_session` con HTTPS, `gme_session` en desarrollo con HTTP). Solo `health` y `authConfig` son públicos.
- **CSRF:** toda petición que no sea `GET`, `HEAD` u `OPTIONS` tiene que llevar `Origin` igual a `PUBLIC_URL`; si no, responde 403. Los navegadores lo envían solos.
- **Lo ajeno no existe:** pedir una campaña, aventura, evento o entrada de diario de la que no eres miembro devuelve 404, nunca 403, para no revelar qué ids existen. Lo cubre `apps/api/test/authz.test.ts`, que llama a cada endpoint como intruso. Un miembro sin el papel necesario (p. ej. un jugador que intenta borrar la campaña) recibe 403 (§5.7).
- **Límites de frecuencia:** 600 peticiones por minuto en general y 30 por minuto en el inicio y la vuelta de OAuth.
- **Versión:** `health` dice el commit desplegado (`commit`, de `RENDER_GIT_COMMIT`) y la compilación de la web que sirve (`build`, del `build.json` que deja `vite build`). Ajustes → Versión compara esa compilación con la de la pantalla abierta y, si no coinciden, ofrece recargar.
- **Jugadas:** los endpoints marcados con `play: true` (preguntas, eventos, escenas, listas, PNJ, dados, retcon…) responden `{ events, state }`. `events` son los eventos nuevos del registro y `state` es el estado completo de la aventura después de la jugada, así la web no necesita otra petición.

## 5.2 Errores

Todo error tiene la misma forma:

```json
{ "error": { "code": "RULE_VIOLATION", "message": "…", "details": { } } }
```

| HTTP | `code` | Cuándo |
|------|--------|--------|
| 400 | `BAD_REQUEST` | El cuerpo, los parámetros o la `Idempotency-Key` no pasan la validación |
| 401 | `UNAUTHENTICATED` | Falta la sesión, o ha caducado o se ha revocado |
| 403 | `FORBIDDEN` | `Origin` no permitido en una mutación, o eres miembro pero tu papel no lo permite (§5.7) |
| 404 | `NOT_FOUND` | No existe, no eres miembro, o el enlace de invitación no existe, caducó, se anuló o se agotó |
| 409 | `CONFLICT` | La jugada no encaja en la fase actual (p. ej. cerrar una escena que no está abierta), retcon repetido o petición idempotente en curso |
| 413 | `PAYLOAD_TOO_LARGE` | Cuerpo de más de 256 KiB |
| 422 | `RULE_VIOLATION` | La regla de Mythic no lo permite (p. ej. elegir el foco del evento fuera de su ventana) |
| 422 | `INVALID_ROLL` | Los dados físicos que mandaste no cuadran con lo que la jugada necesita |
| 422 | `BAD_REQUEST` | La `Idempotency-Key` ya se usó con otro cuerpo |
| 429 | `RATE_LIMITED` | Se superó el límite de frecuencia |
| 500 | `INTERNAL` | Fallo del servidor. El mensaje es genérico y el detalle queda en el log |

## 5.3 Idempotencia

Las jugadas tiran dados. Si se cae la red y la web reintenta, no debe salir otra tirada. Por eso aceptan la cabecera `Idempotency-Key` (de 8 a 200 caracteres; por ejemplo, un UUID nuevo por jugada):

1. La primera petición con esa clave reserva la fila `(usuario, clave)`, ejecuta la jugada y guarda el código y el cuerpo de la respuesta.
2. Un reintento con la misma clave y el mismo cuerpo recibe la respuesta guardada, con la cabecera `idempotent-replayed: true`, sin volver a tirar.
3. Con la misma clave y otro cuerpo responde 422. Si la primera petición todavía no ha terminado, 409.
4. Las claves caducan a las 24 h. Un barrido periódico las borra.

## 5.4 Dados físicos

Quien prefiera tirar sus propios dados puede mandar las tiradas en el cuerpo de la jugada, en el campo `manualRolls`: de 1 a 12 enteros entre 1 y 100. El motor las consume en orden. Si faltan, el servidor tira el resto; si sobran, responde 422 `INVALID_ROLL`. El evento guarda `rollSource: "manual"`, y en la web aparece así.

Un Evento Aleatorio que se dispare por una pregunta de destino siempre lo tira el servidor, aunque la pregunta llevara dados físicos.

## 5.5 Inicio de sesión

Hay dos proveedores, Google y Discord ([D8](04-decisiones-abiertas.md#d8)), y la implementación es propia ([D10](04-decisiones-abiertas.md#d10)).

1. La web lleva al navegador a `GET /api/v1/auth/{google|discord}/start`. Si ya hay una sesión abierta, el flujo vincula el proveedor a esa cuenta en vez de iniciar sesión.
2. La API genera `state`, el verificador PKCE y un `nonce` (este solo lo usa Google). Los guarda en una cookie `HttpOnly` que dura 10 minutos y redirige al proveedor.
3. El proveedor vuelve a `GET /api/v1/auth/{proveedor}/callback`. La API comprueba `state`, canjea el código con PKCE y, con Google, valida el `id_token` (firma contra el JWKS, `iss`, `aud`, `nonce`).
4. Busca la cuenta vinculada o crea el usuario, abre una sesión nueva y redirige a `/`.

Si algo falla, redirige a `/login?error=…` con uno de estos valores: `unavailable` (proveedor desconocido o sin configurar), `invalid`, `denied`, `expired`, `state` o `provider`. Al vincular, el destino es `/settings?linked=…`, o `/settings?error=accountInUse` si esa cuenta del proveedor ya pertenece a otro usuario.

Las URIs de callback que hay que registrar en Google Cloud y en el portal de desarrolladores de Discord son `<PUBLIC_URL>/api/v1/auth/google/callback` y `<PUBLIC_URL>/api/v1/auth/discord/callback`.

**Desarrollo:** con `DEV_LOGIN=true` se habilita `POST /api/v1/auth/dev-login`, que abre sesión con un nombre sin pasar por ningún proveedor. La configuración se niega a arrancar en producción si está activo.

## 5.6 Registro del oráculo

Cada jugada añade uno o más eventos a la cadena de su aventura (§1.8.2):

```
hash      = SHA-256( prevHash ‖ "\n" ‖ canonicalJson(cuerpo) )   en hexadecimal
signature = Ed25519( "gme-oracle-event/v1:" ‖ hash )              en base64
```

- El primer evento usa 64 ceros como `prevHash`.
- El cuerpo es el evento sin `hash`, `signature`, `retconnedBy` ni `actorName` (el nombre visible es solo para mostrar). `ledgerBodyOf()` lo extrae.
- `canonicalJson` ordena las claves y no deja espacios.

**Exportar:** `GET /api/v1/adventures/:id/log` devuelve `{ format: "gme-oracle-log/v1", publicKey, events }`, y `GET /api/v1/oracle/public-key` devuelve solo la clave pública: `{ alg: "Ed25519", kid, spki }`, con `spki` en DER y base64, y `kid` como los 16 primeros caracteres hexadecimales de su SHA-256.

**Verificar sin conexión:**

```sh
pnpm verify-log registro.json
```

El script recalcula cada hash, comprueba el encadenamiento y las firmas, y sale con código 1 si encuentra algún problema: `seqGap` (falta un evento), `brokenLink` (el `prevHash` no apunta al anterior), `hashMismatch` (el evento se modificó) o `badSignature`. La misma función, `verifyChain`, funciona en el navegador con Web Crypto.

**Retcon:** corregir no borra. Un evento `retcon` apunta al evento que anula, y este aparece con `retconnedBy`. Solo se pueden anular jugadas sin efectos de estado: preguntas de destino, Eventos Aleatorios, tiradas de significado y 4W, ajustes de escena, tiradas en listas, PNJ y dados. En The One Ring, también la Tabla de Respuestas y la del Saber (`systemRoll` con `action` `telling` o `lore`). `isRetconnable()` (`packages/contracts`) lo decide para la API y la web. Para lo que cambió el estado, como cerrar una escena o mover el Caos, se vuelve atrás.

**Volver atrás** ([D24](04-decisiones-abiertas.md#d24)): un evento `backtrack` deshace todos los eventos vivos desde `value.fromSeq` hasta él. Esos eventos salen con `retconnedBy: { eventId, reason, backtrack: true }`. Como también puede deshacer a otro `backtrack`, para saber qué vale hay que leerlos en orden: cada uno cambia lo anterior a él.

## 5.7 Mesa compartida

Una campaña puede tener varios miembros, cada uno con su cuenta ([D14](04-decisiones-abiertas.md#d14)).

| Endpoint | Quién | Qué hace |
|----------|-------|----------|
| `GET /campaigns/:campaignId/members` | Miembros | `{ yourRole, members, invites }`. `invites` (enlaces vivos, sin token) solo le llega al dueño |
| `POST /campaigns/:campaignId/invites` | Dueño | Crea un enlace. Devuelve `token` en claro **una sola vez**, con `expiresAt` (7 días) y `maxUses` (8) |
| `DELETE /campaigns/:campaignId/invites/:inviteId` | Dueño | Anula el enlace |
| `DELETE /campaigns/:campaignId/members/:userId` | Dueño | Quita a un miembro (no a sí mismo: 400) |
| `POST /campaigns/:campaignId/leave` | Miembro que no es dueño | Abandona la campaña (el dueño recibe 409) |
| `POST /invites/preview` `{ token }` | Con sesión | Campaña, sistema, quién invita y si ya eres miembro. 20 por minuto |
| `POST /invites/accept` `{ token }` | Con sesión | Te une como `player` y devuelve `{ campaignId, role }`. Si ya eras miembro, no gasta una unión. 10 por minuto |

**Papeles:**

| | `owner` | `player` | `viewer` |
|---|:-:|:-:|:-:|
| Ver campaña, aventuras, registro y diario | ✓ | ✓ | ✓ |
| Jugadas, escenas, listas, dados, retcon | ✓ | ✓ | 403 |
| Personajes, hilos y elementos; crear, renombrar o cerrar aventuras | ✓ | ✓ | 403 |
| The One Ring: crear, editar o retirar cualquier héroe; marcadores de la Compañía; tiradas y oráculos `tor/*` | ✓ | ✓ | 403 |
| Escribir en el diario; editar o borrar sus notas | ✓ | ✓ | 403 |
| Editar o borrar notas de otros | ✓ | 403 | 403 |
| Cambiar título, reglas o archivar; borrar la campaña | ✓ | 403 | 403 |
| Invitar, anular enlaces, quitar miembros | ✓ | 403 | 403 |
| Abandonar la campaña | 409 | ✓ | ✓ |

**Autoría:** cada evento trae `actorName` y cada nota `authorName`, el nombre visible de la persona (`actorType: "mcpClient"` indica que jugó su Claude). `CampaignSummary` añade `role`, `memberCount` y `ownerName`. Por MCP, `list_campaigns` devuelve también las campañas compartidas, con `role`, `sharedBy` y `memberCount`.

## 5.8 Reglas avanzadas de Mythic

Jugadas (`play: true`) de las reglas del capítulo *Variations* ([D19](04-decisiones-abiertas.md#d19) y [D22](04-decisiones-abiertas.md#d22), doc 2 §2.6 y §2.9–2.11). Todas cuelgan de `/api/v1/adventures/:adventureId`:

| Endpoint | Ruta | Cuerpo |
|----------|------|--------|
| `updateTrack` | `POST /tracks` | `{op: "create", threadId, length}` o `{op: "remove", trackId}` |
| `addTrackProgress` | `POST /tracks/progress` | `{trackId, kind: "progress" \| "flashpoint", points}` |
| `discoveryCheck` | `POST /tracks/discovery` | `{trackId, odds, meaningTableId?}`; `odds` nunca por debajo de `fiftyFifty` |
| `updateKeyedScene` | `POST /keyed-scenes` | `{op: "create", event, trigger, threshold?, everyScene, diceCheck?, repeatable, randomEvent}` o `{op: "trigger" \| "done" \| "remove", keyedId}` |
| `spendPerilPoint` | `POST /peril` | `{note?}`. 422 si los Puntos de Peligro están apagados; 409 si no quedan |
| `playSession` | `POST /session` | `{op: "start" \| "end"}`. 409 si la sesión ya estaba en ese estado |
| `updateListSet` | `POST /list-sets` | `{op: "create", kinds, label}`, `{op: "use", listIds}`, `{op: "rename", listId, label}`, `{op: "remove", listId}` o `{op: "move" \| "copy", elementId, fromListId, toListId}`. La lista principal no se quita |

`endScene` acepta además `trackProgress` (avances de los marcadores) y `keyedCounters` (`{keyedId, delta}` de −5 a 5). El estado de la aventura trae `tracks`, `keyedScenes`, `perilPoints` (`null` si están apagados) y `session`.

Con varias listas por tipo, `startScene` acepta `useLists` (se aplica antes de la prueba) y quitar un elemento acepta `everywhere: true` para tacharlo en todas; sin él, solo en la lista en uso.

Para corregir la partida ([D24](04-decisiones-abiertas.md#d24)), también bajo `/api/v1/adventures/:adventureId`:

| Endpoint | Ruta | Cuerpo |
|----------|------|--------|
| `previewBacktrack` | `POST /backtrack/preview` | `{to: "event", eventId}`, `{to: "lastPlay"}` o `{to: "sceneStart"}`. No cambia nada: responde `{fromSeq, undone, scene, chaos, restores}` |
| `backtrack` (jugada) | `POST /backtrack` | Lo mismo y `reason?`. 409 si ese punto ya está deshecho, queda demasiado atrás o la Compañía de The One Ring ya empezó otra aventura |
| `correctGm` (jugada) | `POST /corrections` | `{op: "add", text, targetEventId?}` o `{op: "resolve", correctionId}` |

El estado de la aventura trae `corrections`, lo que el GM aún no ha atendido.

Ilustraciones ([D26](04-decisiones-abiertas.md#d26)), bajo `/api/v1`. No son jugadas: no devuelven eventos ni entran en el registro firmado.

| Endpoint | Ruta | Cuerpo |
|----------|------|--------|
| `getImages` | `GET /images` | Responde `{services: [{id, model, references}], used, limit, available}`; el primer servicio es el de por defecto, y `references` dice si acepta retratos |
| `listIllustrations` | `GET /adventures/:adventureId/illustrations` | |
| `listCampaignIllustrations` | `GET /campaigns/:campaignId/illustrations` | |
| `createIllustration` | `POST /adventures/:adventureId/illustrations` | `{description, caption?, style?, shape?, service?, portraits?, eventId?, sceneId?}`. `portraits` son los ids de hasta 4 retratos; sin él, los de los personajes que se nombren, y con `[]`, ninguno. Responde 201 con `status: "pending"` y se pinta después. 409 sin servicio, sin cuota o con tres en marcha |
| `uploadIllustration` | `POST /adventures/:adventureId/illustrations/upload` | `{image, caption, eventId?, sceneId?}`. `image` es un PNG, JPEG o WebP en base64, de 2 MB como mucho. No gasta cuota |
| `updateIllustration` | `PATCH /illustrations/:illustrationId` | `{caption}` |
| `retryIllustration` | `POST /illustrations/:illustrationId/retry` | Solo si falló |
| `deleteIllustration` | `DELETE /illustrations/:illustrationId` | |
| (imagen) | `GET /illustrations/:illustrationId/image` | Responde la imagen, no JSON; no aparece en el OpenAPI |

Retratos ([D29](04-decisiones-abiertas.md#d29)), bajo `/api/v1`. Uno por personaje: `characterId` es el id de un personaje jugador o el de un elemento de tipo `character`.

| Endpoint | Ruta | Cuerpo |
|----------|------|--------|
| `listPortraits` | `GET /campaigns/:campaignId/portraits` | |
| `paintPortrait` | `POST /campaigns/:campaignId/portraits` | `{characterId, description, style?, service?}`. Lo pinta o lo repinta, en segundo plano. 409 sin servicio, sin cuota o si ya se está pintando |
| `uploadPortrait` | `POST /campaigns/:campaignId/portraits/upload` | `{characterId, image, description?}` |
| `updatePortrait` | `PATCH /portraits/:portraitId` | `{description}` |
| `deletePortrait` | `DELETE /portraits/:portraitId` | |
| (imagen) | `GET /portraits/:portraitId/image` | Responde la imagen, no JSON; no aparece en el OpenAPI |

Voces ([D15](04-decisiones-abiertas.md#d15), [D27](04-decisiones-abiertas.md#d27)), bajo `/api/v1`:

| Endpoint | Ruta | Cuerpo |
|----------|------|--------|
| `narrate` (jugada) | `POST /adventures/:adventureId/narrate` | `{text, replaces?, cast?: [{name, voice}]}`. `cast` da tipo de voz a quien habla en el texto; no cambia lo que puso la mesa |
| `getVoice` | `GET /voice` | Responde proveedor, modelo, créditos del mes, si hay audio del servidor y `castProblem`: el código del fallo si la última narración a varias voces la tuvo que leer el narrador |
| `getCampaignVoices` | `GET /campaigns/:campaignId/voices` | Responde `{cast: [{name, voice, by}], ids, serverSlots}`. `by` es `table`, `gm` o `auto` |
| `updateCampaignVoices` | `PATCH /campaigns/:campaignId/voices` | `{cast?: [{name, voice}], ids?: {<hueco>: id}}`. `voice: null` quita a alguien del reparto; un id `null` vuelve a la voz del servidor. `ids`, solo quien creó la campaña |
| (audio) | `GET /adventures/:adventureId/narrations/:eventId/audio` | Responde el MP3, no JSON; no aparece en el OpenAPI |

## 5.9 Canal en vivo

`GET /api/v1/campaigns/:campaignId/live` abre un flujo `text/event-stream` ([D23](04-decisiones-abiertas.md#d23)). Pide sesión (401) y ser miembro (404). No aparece en el OpenAPI porque no responde JSON.

| Mensaje | Cuándo |
|---------|--------|
| `event: ready` | Al abrir. Hasta que llega, el cliente no debe fiarse de la conexión. Su `id:` es el nombre del canal, para decir si la pantalla se ve |
| `data: {"by": "<pestaña>" \| null}` | Algo de la campaña cambió. `by` es la cabecera `X-Live-Client` de quien lo hizo (8–64 letras, números, `-` o `_`); `null` si fue Claude por MCP o un cliente que no la manda |
| Comentario (`:`) | Cada 25 s, para que los proxies no corten |

El canal nunca trae datos de la partida: al recibir un aviso, se vuelve a pedir lo que haga falta. Se cierra a los 15 minutos y el navegador se reconecta solo. Como lo que cambió durante un corte no se repite, hay que ponerse al día en cada `ready`.

`POST /api/v1/campaigns/:campaignId/live/view` con `{ channel, visible }` dice si la pantalla de ese canal se ve ([D34](04-decisiones-abiertas.md#d34)). Un canal nuevo cuenta como visto; quien tiene la campaña a la vista en alguna pantalla no recibe avisos de ella. Solo cambia los canales de quien lo pide.

## 5.10 Avisos en el celular

Web Push ([D34](04-decisiones-abiertas.md#d34), [doc 12](12-app-en-el-celular.md)). Todo pide sesión y se refiere a la sesión actual: cada dispositivo es una sesión.

| Endpoint | Qué hace |
|----------|----------|
| `GET /push` | `{ publicKey, thisDevice, devices, notices }`. `publicKey` es `null` si el servidor no tiene `VAPID_PRIVATE_KEY` |
| `POST /push/device` | Guarda la suscripción de este navegador (`PushSubscription.toJSON()`). Solo admite los servicios de Google, Mozilla, Apple y Microsoft por HTTPS (400 si no); 409 sin clave en el servidor. 30 por minuto |
| `DELETE /push/device` | Este dispositivo deja de recibirlos |
| `PATCH /push/notices` | `{ narration?, play?, illustration? }`: qué avisos quiere la persona, en todos sus dispositivos |
| `POST /push/test` | Manda un aviso de prueba a este dispositivo: `{ result: "sent" \| "gone" \| "failed" }`. `gone`: hay que activarlos otra vez. 10 por minuto |

Lo que recibe el service worker, cifrado: `{ title, body, tag, url, lang }`. `tag` es `adventure:<id>`, y `url`, la Mesa de esa aventura.

## 5.11 Crónica

La aventura como libro ([D33](04-decisiones-abiertas.md#d33), [doc 14](14-cronica.md)). Leer pide ser miembro; cambiar un capítulo, poder jugar.

| Endpoint | Qué hace |
|----------|----------|
| `GET /adventures/:adventureId/chronicle?locale=es` | El libro: portada (`adventure`, `campaign`, `heroes`, fechas), `chapters` y `loose` (notas sin escena). `locale` es el idioma de los momentos clave |
| `PATCH /adventures/:adventureId/chronicle/:sceneId` | Con `body` (y `title`), escribe la versión pulida del capítulo y la deja como la que se lee. Con `version` (`played` o `polished`), elige cuál se lee |
| `DELETE /adventures/:adventureId/chronicle/:sceneId` | Borra la versión pulida; queda lo jugado |

Cada capítulo trae `sceneId` y `number` (`null` en el prólogo), `summary`, `blocks` en orden (`narration`, `note`, `illustration`, `moment`), `polished` (`title`, `body`, `source`, `authorName`, `writtenAt`, `stale`) y `version`. El prólogo no tiene escena, así que no se puede pulir. `body` admite hasta 20 000 caracteres y `title`, 120.

## 5.12 Biblioteca de aventuras

Aventuras pre-hechas ([D35](04-decisiones-abiertas.md#d35), [doc 13](13-aventuras-pre-hechas.md)). La biblioteca es de cada cuenta: lo de otra persona responde 404.

| Endpoint | Qué hace |
|----------|----------|
| `GET /library` | Las aventuras de la cuenta, sin su contenido |
| `POST /library` · `{file}` | Sube una. 400 con `details.problems` (ruta y mensaje) si algo no encaja; 409 con `details.bookId` si ya hay una con la misma clave |
| `POST /library/:bookId/file` · `{file}` | La reemplaza en su sitio |
| `DELETE /library/:bookId` | La borra; las partidas se quedan con lo descubierto |
| `GET /adventures/:id/book` | Lo que ve la mesa: la escena en curso, las visitadas y lo descubierto |
| `GET /adventures/:id/book/notes` | Lo que sabe el GM de la escena en curso. Solo quien subió la aventura (403 para el resto de la mesa) |
| `GET /adventures/:id/book/images/:key` | Un mapa del GM, como imagen y sin caché. Solo quien subió la aventura |
| `POST /adventures/:id/book/move` · `{to}` | Pasa a una salida a la vista o a una escena ya visitada |
| `POST /adventures/:id/book/clues/:key` · `{result}` | Abre una pista con `success`, `great` o `failure` |
| `POST /adventures/:id/book/tables/:key` | Tira en una tabla de la escena |
| `POST /adventures/:id/book/combats/:key` · `{adjust}` | Empieza un combate del libro (o suma refuerzos al que hay), ajustado a la mesa salvo `adjust: false` |
| `POST /adventures/:id/book/journeys/:key` | Empieza un viaje del libro; responde la Compañía |
| `POST /adventures/:id/book/councils/:key` | Empieza un consejo del libro |

Para empezar una aventura de la biblioteca, `POST /campaigns` lleva `firstAdventure.book: {bookId, pregens}` y `POST /campaigns/:id/adventures` lleva `book`. El estado de la aventura trae `book: true` cuando sale de la biblioteca. `POST /adventures/:id/tor/combat/unadjust` (jugada) quita el ajuste a mesa pequeña del combate en curso.

## 5.13 GM de la app

Claude como GM dentro de la app, por la API de Anthropic ([D37](04-decisiones-abiertas.md#d37), [doc 16](16-gm-en-la-web.md)). Sin `ANTHROPIC_API_KEY` en el servidor, `available` es `false` y encenderlo responde 409.

| Endpoint | Qué hace |
|----------|----------|
| `GET /campaigns/:campaignId/gm-web` | `{ available, enabled, canManage, spentUsd, limitUsd }`. Cualquier miembro. `spentUsd` es lo gastado este mes entre todas las campañas |
| `PATCH /campaigns/:campaignId/gm-web` · `{enabled}` | Lo enciende o lo apaga. Solo el dueño (403 para el resto). Responde el estado nuevo |
| `GET /adventures/:adventureId/gm-web` | El chat: `{ enabled, canWrite, messages, turn }`. Cualquier miembro. `messages` son los últimos 80 en orden (`kind`: `player` o `gm`; `state`: `pending`, `sent` o `refused`; `mine`). `turn` es el último turno: `status` (`running`, `done`, `failed`, `interrupted`), `activity` (la tool en curso) y `error` |
| `POST /adventures/:adventureId/gm-web/messages` · `{text}` | Le escribe al GM (1–2000 caracteres). Pide poder jugar. Responde **202** con el chat: el turno sigue en segundo plano. 409 si está apagado o se llegó al tope del mes. 30 por minuto |
| `POST /adventures/:adventureId/gm-web/retry` | Sigue tras un turno fallido o interrumpido. Pide poder jugar. 202. 10 por minuto |

Valores de `turn.error`: `budget`, `refusal`, `limit`, `length`, `busy`, `auth`, `disabled`, `interrupted` y `api` (qué significa cada uno: [doc 16 §3](16-gm-en-la-web.md#3-cuando-falla)).

Cada cambio avisa por el canal en vivo (§5.9) con `by: null`. Mientras la campaña lo tiene encendido, el conector MCP solo puede leerla: las tools que cambian algo responden con un error que lo explica.
