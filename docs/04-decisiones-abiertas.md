# 4. Registro de decisiones

Decisiones D1–D9 tomadas el 2026-12-13; D10 y D11, el 2026-12-14 durante la fase 1; D12–D14 y D16, ese mismo día; D15, D17 y D18, el 2026-12-15; D19–D27, el 2026-12-16; D28–D35, el 2026-12-17; D37, el 2026-12-18. Si alguna cambia, se edita aquí con fecha y motivo.

| ID | Decisión | Resolución | Estado |
|----|----------|------------|--------|
| D1 | Distribución y contenido de Mythic | Uso personal, con permiso de la autora para usar el contenido del libro | Aceptada |
| D2 | IA integrada en la web | Sin IA en la web en v1; MCP primero. Desde el 2026-12-18, Claude dirige también desde la web con la clave del servidor, no la de cada usuario ([D37](#d37)) | Aceptada; revisada en D37 |
| D3 | Juego en grupo en tiempo real | Modelo de datos preparado en v1; mesa compartida (D14) y tiempo real (D23) hechos | Aceptada |
| D4 | Cifrado de extremo a extremo de notas | No. TLS 1.3, cifrado en reposo y registro firmado | Aceptada |
| D5 | Stack y estilo de API | TypeScript de punta a punta; REST + OpenAPI | Aceptada |
| D6 | Hosting | Docker (Compose: Caddy + api + Postgres) | Aceptada |
| D7 | Idiomas | Español e inglés únicamente | Aceptada |
| D8 | Inicio de sesión | Solo Google y Discord | Aceptada |
| D9 | Clientes MCP objetivo | Claude | Aceptada |
| D10 | Biblioteca de autenticación | `arctic` para el login y sesiones propias; servidor OAuth propio para MCP en la fase 2 | Implementada, pendiente de revisión (2026-12-14) |
| D11 | Base de datos en desarrollo y tests | PGlite (Postgres en WASM) sin Docker; Postgres 17 en producción y, en CI, también para los tests | Implementada (2026-12-14); tests contra Postgres 17 en CI desde el 2026-12-18; pendiente de revisión |
| D14 | Mesa compartida entre cuentas | Enlace de invitación; dueño y jugadores; la Mesa se refrescaba cada 2,5 s hasta el tiempo real (D23) | Implementada, pendiente de revisión (2026-12-14) |
| D15 | Voz del GM | `gm_narrate` publica la narración en la Mesa; cada pantalla la lee con la voz del navegador o con audio de ElevenLabs (`eleven_v4_turbo`) generado en el servidor, con tope mensual de créditos | Implementada, pendiente de revisión (2026-12-15) |
| D16 | Gráficos 3D | Three.js (React Three Fiber + cannon-es) cargado aparte; dados, ambiente, combate y mapa; el servidor decide, la animación solo muestra | Dados (2026-12-14), ambiente de mesa, combate y mapa de viaje (2026-12-15) implementados, pendientes de revisión |
| D17 | Subir de nivel en The One Ring | Hitos de Strider con sugerencias en las tarjetas; panel «Fase de Comunidad» con descanso, Sombra, mejoras y todas las empresas | Implementada, pendiente de revisión (2026-12-15) |
| D18 | Integración de Claude con The One Ring y Mythic | Cuatro bloques de tools MCP: ciclo de la partida, consejos, locura y Sendero de la Sombra, misiones de Mecenas; extra: Foco de Comunidad y papeles de viaje | Bloques 1-4 desplegados; el extra, pendiente de revisión (2026-12-15) |
| D19 | Mythic avanzado | Marcadores de progreso, escenas programadas y Puntos de Peligro con sesiones, en la Mesa y por MCP; los Puntos críticos se generan solos, los contadores se ajustan al cerrar escena y las sesiones son botones | Desplegada; pendiente de revisión (2026-12-16) |
| D20 | Aventuras preparadas de Mythic | Se activa por aventura, en el asistente, en «Nueva aventura» o en la Mesa; Disminuidor a la vista con calculadora y lista de Rasgos | Implementada, pendiente de revisión (2026-12-16) |
| D21 | The One Ring: viaje y combate a fondo | Viaje a caballo, Zonas Peligrosas y sucesos que cambian los días; adversarios propios, nombres, «Odio», armas a dos manos e iconos en orden | Implementada, pendiente de revisión (2026-12-16) |
| D22 | Listas múltiples de Mythic | Hasta 8 listas por tipo, con una en uso; se cambia al empezar la escena | Implementada, pendiente de revisión (2026-12-16) |
| D23 | Tiempo real | Un canal SSE por campaña que solo avisa de que algo cambió; el sondeo queda de respaldo | Implementada, pendiente de revisión (2026-12-16) |
| D24 | Corregir al GM y volver atrás | Notas de corrección que Claude atiende, y vuelta a un punto anterior con puntos de retorno guardados; nada se borra y se puede deshacer | Implementada, pendiente de revisión (2026-12-16) |
| D25 | Efectos especiales | Un efecto breve sobre la Mesa para cada resultado, la runa, el Ojo y las palabras de inspiración; en 2D, decorativo y apagable | Implementada, pendiente de revisión (2026-12-16) |
| D26 | Ilustrar momentos clave | La mesa o Claude describen un momento y un servicio de imágenes lo pinta; nueve servicios, claves en el servidor y tope mensual; se guarda en el diario y en el álbum | Implementada, sin probar con claves reales; pendiente de revisión (2026-12-16) |
| D27 | Varias voces | El narrador cuenta y cada personaje habla con un tipo de voz; lo reparte Claude o la app, y la mesa lo cambia; cada tipo admite una voz de ElevenLabs | Implementada, sin probar con ElevenLabs; pendiente de revisión (2026-12-16) |
| D28 | Copias de seguridad | Copia diaria en un repositorio privado de GitHub; cada una se restaura y se compara antes de guardarla | En marcha desde el 2026-12-17 |
| D29 | Retratos e imágenes propias | Un retrato por personaje, pintado o subido, que va como referencia en las ilustraciones donde sale; también se pueden subir imágenes al diario | Implementada, sin probar con claves reales; pendiente de revisión (2026-12-17) |
| D30 | Completar The One Ring | Virtudes que cambian la partida, descansos, daño fuera de combate, marcha forzada, adversarios guardados, el riesgo a los dados y las Zonas Peligrosas pintadas en el mapa | Implementada, pendiente de revisión (2026-12-17) |
| D31 | Sonido | Los dados y los efectos suenan; el navegador los sintetiza, sin archivos, con su propio interruptor | Implementada, medida pero sin escuchar; pendiente de revisión (2026-12-17) |
| D32 | Higgsfield | Dos caminos: su API, con saldo propio, como un servicio más; y su conector de Claude, que gasta los créditos del plan y trae la imagen por un enlace | Implementada, sin probar con una cuenta real; pendiente de revisión (2026-12-17) |
| D33 | Crónica ilustrada | La aventura como libro: un capítulo por escena con lo jugado, las ilustraciones y los momentos clave al margen; la mesa o Claude lo pulen; se lee en la app y se imprime o guarda en PDF desde el navegador | Implementada, pendiente de revisión (2026-12-17) |
| D34 | La app en el celular | Instalable, con pantalla completa y una página sin conexión; avisos de narración, jugadas en la web e ilustraciones, con un interruptor por persona y nunca a quien tiene la campaña a la vista | Implementada, sin probar en un celular real; pendiente de revisión (2026-12-17) |
| D35 | Aventuras pre-hechas | Biblioteca por cuenta con un formato propio; se juegan con Claude o sin él, la mesa descubre la escena paso a paso y lo del GM solo se ve tras pedirlo; los combates del libro se ajustan a mesas pequeñas. Ningún libro entra en git | Implementada, pendiente de revisión (2026-12-17) |
| D37 | GM en la web | Claude dirige desde un chat de la Mesa, por la API de Anthropic con la clave del servidor y un tope de gasto al mes; usa las mismas tools que el conector y, mientras está encendido, el conector solo mira | Implementada, sin probar con la API real; pendiente de revisión (2026-12-18) |

---

<a id="d1"></a>
## D1. Distribución y contenido de Mythic

**Resolución:** el proyecto es de **uso personal**. El usuario cuenta con permiso de la autora para usar el contenido del libro con ese fin.

**Consecuencias:**
- Las Meaning Tables y demás contenido del libro se cargan como un **pack privado** (`mythic-2e`). Se genera desde el PDF del usuario con un script del repo y se guarda en `content-private/`, carpeta excluida de git.
- El repositorio contiene código y tablas originales, pero no texto ni tablas del libro. Así el repo se puede compartir o hacer público en el futuro sin cambiar nada.
- El motor sigue sin incluir contenido (doc 2, §2.5): recibe las tablas como datos.
- Si algún día el uso deja de ser personal (otros usuarios, publicación), conviene tener el permiso por escrito y revisar el nombre del producto, porque "Mythic" es una marca.

<a id="d2"></a>
## D2. IA integrada en la web

**Resolución:** en v1 la web es oráculo, mesa y diario; las IAs entran por MCP. En una fase posterior, un narrador opcional ("Ver ideas") con la API key del propio usuario, cifrada en reposo (§1.8.6).

**Revisión (2026-12-18):** la IA entra en la web como GM completo, no como narrador opcional, y con una sola clave del servidor (`ANTHROPIC_API_KEY`) y un tope de gasto al mes, no con la de cada usuario. Así no hay claves de usuarios que guardar. Ver [D37](#d37). "Ver ideas" sigue sin hacerse.

<a id="d3"></a>
## D3. Juego en grupo en tiempo real

**Resolución:** `campaign_members` con roles existe desde v1. El feed en tiempo real (SSE), la presencia y los permisos finos llegan en la fase 3.

**Actualización (2026-12-14):** la mesa compartida entre cuentas se adelantó sin tiempo real; ver [D14](#d14).

**Actualización (2026-12-16):** el tiempo real ya está, por SSE; ver [D23](#d23). La presencia (quién está mirando) y los permisos finos siguen sin hacerse: de momento no hacen falta.

<a id="d4"></a>
## D4. Cifrado de extremo a extremo de notas y diario

**Resolución:** no se hace. La protección frente a MITM y manipulación la dan TLS 1.3 (§1.8.1), el cifrado en reposo (§1.8.6) y el registro de tiradas encadenado y firmado (§1.8.2).

<a id="d5"></a>
## D5. Stack y estilo de API

**Resolución:** TypeScript de punta a punta: React + Vite, Fastify, PostgreSQL y Drizzle. La API es REST + OpenAPI generado desde los esquemas Zod de `packages/contracts`.

**Versiones fijadas en la fase 0:**
- **Node 26 LTS.** El toolchain actual (Vitest 5, ESLint 10) ya no soporta Node 20.
- **TypeScript 6.0.** TypeScript 7 (el compilador nativo) ya salió, pero `typescript-eslint` todavía exige `<6.1`. Se migrará cuando lo soporte.

<a id="d6"></a>
## D6. Hosting

**Resolución:** Docker. `infra/docker-compose.yml` con Caddy (TLS automático), `api` (que sirve la SPA) y PostgreSQL, en un VPS propio. Las claves (firma Ed25519, clave maestra de cifrado) se inyectan como Docker secrets. Los backups son `pg_dump` a almacenamiento externo (hechos en [D28](#d28), sin cifrar).

<a id="d7"></a>
## D7. Idiomas

**Resolución:** español e inglés, sin más idiomas previstos. Los términos se traducen según el glosario (doc 3, §3.8), con el término original en inglés como tooltip.

<a id="d8"></a>
## D8. Inicio de sesión

**Resolución:** solo **Google** y **Discord** (OAuth/OIDC). No hay contraseñas ni passkeys propias.

**Consecuencias:**
- No se almacenan credenciales. La 2FA y la recuperación de cuenta las gestionan Google y Discord.
- Una cuenta puede vincular ambos proveedores. Se exige email verificado por el proveedor para vincular por email.
- Para MCP, el servidor sigue siendo **servidor de autorización OAuth propio** frente a Claude: Claude pide autorización a nuestra API, el usuario inicia sesión con Google o Discord, da su consentimiento y nuestra API emite el token. Los tokens de Google y Discord nunca llegan a Claude.

<a id="d9"></a>
## D9. Clientes MCP objetivo

**Resolución:** Claude (claude.ai, Claude Desktop y Claude Code). La fase 2 se valida con esos tres clientes. El puente stdio solo se construye si alguno lo necesita.

<a id="d10"></a>
## D10. Biblioteca de autenticación

**Contexto:** la arquitectura proponía Better Auth, a validar en un spike, con `arctic` como alternativa.

**Resolución:** `arctic` 3 para Google y Discord, más sesiones propias en Postgres.
- Google usa OIDC con PKCE, `state` y `nonce`. El `id_token` se valida con `jose` contra el JWKS de Google (firma, `iss`, `aud`, `nonce`), y el email solo se acepta si Google lo marca como verificado.
- Discord usa OAuth 2.0 con PKCE y `state`; el perfil sale de `/api/v10/users/@me`.
- La sesión es un token opaco aleatorio de 256 bits en una cookie `__Host-`, `Secure`, `HttpOnly` y `SameSite=Lax`. En la base de datos solo se guarda su SHA-256.

**Por qué:** con dos proveedores, el código propio cabe en unas 300 líneas que se pueden leer enteras. Better Auth trae su esquema y sus rutas, y habría que adaptar a ellos la vinculación de cuentas, la regla de responder 404 a lo ajeno y los logs sin PII.

**Consecuencias:**
- En la fase 2 hay que escribir el servidor de autorización OAuth 2.1 para MCP: metadatos (RFC 8414 y 9728), PKCE, tokens de audiencia restringida (RFC 8707) y refresh rotativo. Es más código propio que revisar.
- Las tablas `users`, `accounts` y `sessions` son nuestras, y los tokens OAuth de la fase 2 se apoyarán en ellas.

<a id="d11"></a>
## D11. Base de datos en desarrollo y tests

**Resolución:** `DATABASE_URL` elige el driver.
- `postgres://…` usa postgres.js contra PostgreSQL 17. Es la opción de producción y de Docker.
- `pglite:<carpeta>` usa PGlite (Postgres compilado a WASM) dentro del proceso, con los datos en esa carpeta. Es el valor por defecto en desarrollo (`.data/dev-db`).
- `pglite:memory` crea una base en memoria. La usan los tests de integración y los e2e.

**Tests (2026-12-18):** `TEST_DATABASE_URL` elige la base de los tests de `packages/db` y de la API (`openTestDatabase`, en `@gme/db/testing`):
- Sin ella, PGlite en memoria, como hasta ahora.
- `postgres://…`, un servidor y un usuario que pueda crear bases: cada app de prueba crea su propia base, usa postgres.js y la borra al cerrar. Así corre el job `postgres` de CI, con Postgres 17 (§1.11). En local vale el de `infra/docker-compose.dev.yml`: `TEST_DATABASE_URL=postgres://gme:gme@127.0.0.1:5432/gme pnpm test`.
- `pglite-socket`: PGlite detrás de un servidor TCP en 127.0.0.1 (`@electric-sql/pglite-socket`), también con postgres.js. Sirve para probar el driver de producción en una máquina sin Postgres, pero con una sola conexión. pglite-socket reparte las conexiones sobre la única sesión de PGlite, y postgres.js manda cada consulta en dos tandas: Parse y, tras la respuesta, Bind. Lo que se cuele en medio borra la sentencia a medias, aunque sea el saludo de la conexión aparte con la que postgres.js lee los tipos enum. Por eso en este modo el pool tiene una conexión que lee los tipos al conectar, y la base llega ya migrada. No prueba la concurrencia.

Los dos drivers ejecutan las mismas migraciones de drizzle-kit, trigger de solo inserción incluido.

**Por qué:** la máquina de desarrollo no tiene Docker, y así los tests de la API corren en segundos sin servicios externos.

**Consecuencias:**
- PGlite atiende una sola conexión. Basta para desarrollo y tests, pero no prueba la concurrencia: el `FOR UPDATE` sobre la aventura y el `pg_advisory_lock` de las migraciones solo se ejercitan con Postgres real. Desde el 2026-12-18 lo hace el job `postgres` de CI, con dos pruebas que con PGlite no tienen con quién competir: ocho jugadas a la vez sobre una aventura, y dos arranques que migran la misma base a la vez y sueltan el bloqueo.
- PGlite también atiende las consultas de una en una, y eso esconde carreras entre una petición y lo que sigue en segundo plano. Con pglite-socket salió una en la prueba de los retratos: el pintor falso acababa antes de que la petición releyera el retrato. La prueba ahora espera a que se lea.
- PGlite 0.6 es Postgres 19 y producción es Postgres 17: una consulta que use algo de 18 o 19 pasa con PGlite y falla en producción. El job `postgres` lo detecta.

## D12. Despliegue gratuito

**Contexto:** hace falta una URL pública, sin coste, para jugar desde cualquier ordenador sin compilar el proyecto, con CI/CD y un servicio que tenga MCP.

**Resolución:** Render (plan gratuito, imagen de `infra/Dockerfile`, `render.yaml`) + Neon (Postgres gratuito). Render despliega cada push a `main` cuando CI pasa. La clave de firma se deriva de `ORACLE_SIGNING_SEED`, un secreto que genera Render, y la URL pública sale de `RENDER_EXTERNAL_URL`.

**Por qué:** Render tiene MCP oficial y despliega Docker gratis desde GitHub. Su Postgres gratuito caduca a los 30 días; el de Neon no.

**Consecuencias:** el servicio gratuito se duerme tras unos 15 minutos sin tráfico (primera visita lenta). El MCP de Render no crea servicios gratuitos, así que el alta se hace con el Blueprint. Caddy y `docker-compose.yml` quedan para un servidor propio.

**Estado:** implementada, pendiente de revisión (2026-12-14).

## D13. Entrar con código de acceso

**Contexto:** para la demo hace falta entrar sin configurar OAuth en cada máquina (D8 solo contemplaba Google y Discord).

**Resolución:** `ACCESS_CODE` (≥ 12 caracteres) habilita «Entrar con código»: código compartido + nombre. El nombre normalizado identifica la cuenta (proveedor `accessCode`). Comparación en tiempo constante y 10 intentos por minuto e IP.

**Consecuencias:** quien tenga el código puede entrar en cualquier cuenta de código escribiendo su nombre: sirve para un grupo de confianza, no para usuarios desconocidos. Las cuentas de Google y Discord no se ven afectadas. Para cerrar el acceso, cambia o borra `ACCESS_CODE`.

**Estado:** implementada, pendiente de revisión (2026-12-14).

<a id="d14"></a>
## D14. Mesa compartida entre cuentas

**Contexto:** dos personas quieren jugar la misma campaña, cada una en su ordenador y con su cuenta (Google o código de acceso), y ver lo que pregunta la otra y lo que responde el oráculo. Hasta ahora cada cuenta solo veía sus campañas.

**Resolución:**
- **Invitación por enlace.** Quien creó la campaña (el dueño) genera un enlace `/join/<token>`. El token son 32 bytes aleatorios (base64url) y solo se guarda su SHA-256 en `campaign_invites`. El enlace vale **7 días** y admite **hasta 8 uniones** (reutilizable, para invitar a un grupo con un solo enlace), y el dueño puede anularlo antes. Como mucho hay 10 enlaces activos por campaña.
- **Unirse.** Quien abre el enlace inicia sesión si hace falta (el login vuelve al enlace con `?next=`), ve «X te invita a «Campaña»» y entra como `player`. Volver a abrir el enlace siendo ya miembro no gasta una unión. Previsualizar y aceptar van por `POST` con el token en el cuerpo y con límite propio (20 y 10 por minuto e IP).
- **Papeles.** `owner`: todo. `player`: juega igual que el dueño (preguntas, escenas, listas, dados, retcon, personajes, hilos, renombrar o cerrar la aventura, diario), pero no borra ni archiva la campaña, no cambia sus ajustes y no gestiona miembros ni enlaces. En el diario, cada cual edita sus notas; el dueño, todas. `viewer` existe en el modelo pero aún no se asigna desde la web.
- **The One Ring.** La Compañía es de toda la mesa: `owner` y `player` crean héroes, editan o retiran cualquiera, llevan los marcadores de la Compañía y tiran por cualquier héroe; `viewer` solo mira.
- **Salir y expulsar.** El dueño quita a un miembro; un miembro puede abandonar la campaña. El dueño no puede irse: si ya no la quiere, la borra.
- **Autoría.** Eventos y notas llevan el nombre visible de quien jugó (`actorName`, `authorName`). En la Mesa se ve «Ana preguntó» o «Claude (vía Ana)» solo si la campaña tiene más de un miembro.
- **Sincronización.** Sin websockets: con más de un miembro, la Mesa refresca aventura, feed, diario y listas cada 2,5 s (4 s en solitario) y solo con la pestaña visible. Los miembros se revisan cada 15 s. *Desde el 2026-12-16 esto es solo el respaldo del canal en vivo ([D23](#d23)).*

**Consecuencias de seguridad:**
- Quien no es miembro recibe 404 en todo lo que cuelga de la campaña, como antes (`authz.test.ts`). Un miembro sin el papel necesario recibe 403 con un mensaje claro.
- Quien tenga el enlace mientras esté vivo puede unirse. Por eso el enlace se muestra una sola vez, caduca, tiene tope de usos y se puede anular; compártelo solo por un canal privado. El token no aparece en los registros de acceso de la API (`/join/***`) ni en URLs de la API.
- La conexión MCP de cada miembro pasa por los mismos casos de uso, así que Claude hereda el papel de la persona que lo conectó (`list_campaigns` incluye las campañas compartidas con `role` y `sharedBy`). Al quitar a alguien, también su Claude pierde el acceso.
- El nombre del autor no entra en el cuerpo firmado del registro: el hash y la firma no cambian y un registro exportado sigue verificando. El registro conserva las jugadas de quien se fue.
- Si el dueño borra su cuenta, se borran sus campañas, también para los demás miembros.

**Estado:** implementada, pendiente de revisión (2026-12-14).

<a id="d15"></a>
## D15. Voz del GM

**Contexto:** se juega con Claude como GM desde claude.ai, a veces con la Mesa abierta en dos PCs de la misma habitación. Se quiere oír la narración con voz de narrador dramático en español de México. D2 deja la IA fuera de la web en v1. La evaluación de opciones está en [08 · Voz del GM](08-voz-del-gm.md).

**Resolución** (respuestas del usuario, 2026-12-15):
1. **`gm_narrate`.** Claude publica cada narración que debe oírse con esta tool MCP. Queda como evento firmado del registro (`narration`) y la Mesa la muestra como una tarjeta con «▶ Escuchar» y «■ Detener». Solo se lee lo que Claude narra: las tiradas y el historial no se leen.
2. **Misma habitación.** Cada pantalla tiene su interruptor «Narrar en esta pantalla», apagado por defecto, para que hable una sola PC. La Mesa no tiene micrófono: para hablarle al GM se usa el modo de voz de Claude o el dictado del sistema (Win+H).
3. **Dos motores.** El audio del servidor, si está configurado y hay créditos; si no, o si falla, la voz del navegador (Web Speech API), que prefiere es-MX y en Edge usa las voces naturales en línea.
4. **ElevenLabs con `eleven_v4_turbo`**, una sola voz para el narrador y los PNJ (desde [D27](#d27), varias). El usuario elige la voz oyendo gratis las muestras de la Voice Library y la pone en `ELEVENLABS_VOICE_ID`.
5. **Presupuesto: plan Creator (22 USD/mes).** `TTS_MONTHLY_CREDITS` (121 000 por defecto) es el tope de créditos al mes. Al llegar, la Mesa vuelve a la voz del navegador hasta el mes siguiente.
6. **Marcado neutro.** Claude escribe marcas en español (`[pausa]`, `[pausa larga]`, `[susurro]`, `[tenso]`…). Cada motor las traduce: la voz del navegador, a pausas, velocidad y volumen; ElevenLabs, a sus etiquetas en inglés. La tarjeta las quita.
7. ElevenLabs Agents queda aparcado.

**Por qué:** la voz del navegador cuesta 0 y funciona en cualquier PC sin claves. ElevenLabs es la única opción revisada con voces de acento mexicano y control de dramatización; `eleven_v4_turbo` admite las etiquetas y cuesta la mitad que `eleven_v4`. La tarjeta en el registro reutiliza el sondeo de la Mesa y deja la narración en el historial.

**Relación con D2:** la voz no genera contenido: lee lo que Claude escribió por MCP. El motor del servidor llama a un tercero con la clave del operador; con uso personal, el operador es el usuario. Si la app llega a tener más usuarios, esa clave pasa a ser BYOK cifrada en reposo, como prevé D2.

**Consecuencias:**
- La clave (`ELEVENLABS_API_KEY`) vive solo en el entorno del servidor. El navegador nunca habla con ElevenLabs: pide el audio a nuestro origen, así que la CSP no cambia.
- El audio se genera una sola vez por narración, en cuanto Claude la publica, y se guarda 7 días en Postgres (`narration_audio`). El contador del mes vive en `voice_usage`. Si falla la generación, se devuelven los créditos.
- Los navegadores exigen un gesto del usuario antes de hablar: si la Mesa recibe una narración antes de que alguien haya tocado la página, aparece un aviso con «Escuchar».
- El texto de la narración sale hacia ElevenLabs, o hacia Microsoft o Google con las voces en línea del navegador. Se recomienda Edge.
- Detalle: [doc 8 §0](08-voz-del-gm.md#0-lo-implementado) y [doc 6](06-mcp.md#62-tools).

**Estado:** implementada, pendiente de revisión (2026-12-15).

<a id="d16"></a>
## D16. Gráficos 3D

**Contexto:** para jugar con más inmersión, sobre todo quien no conoce el juego, se quiere 3D en la web sin perder lo que ya funciona. Hasta ahora la web es rápida, con CSP estricta, y explica cada resolución.

**Resolución** (respuestas del usuario, 2026-12-14):
- **Piezas, en este orden:** dados 3D, ambiente de mesa, combate en 3D y mapa de viaje.
- **Estilo:** artesanal realista: madera, fieltro, luz de vela y dados de resina o hueso.
- **Mesa compartida:** todos ven rodar los dados de todos.
- **Activación:** automática (WebGL 2 y sin «menos movimiento»), con interruptor en Ajustes.
- **Técnica:** Three.js con React Three Fiber y cannon-es para la física, en un paquete que se descarga aparte. No se descarga nada de fuera (texturas pintadas en `canvas`) ni se cambia la CSP.
- **Ambiente de mesa** (respuestas del usuario, 2026-12-14):
  - Escena: vela y niebla sobre una mesa de madera; la luz toma el tono del género de la campaña.
  - En The One Ring lo oscurece la Conciencia del Ojo (hacia el umbral de Caza); en Mythic, el Caos.
  - Reacciona a los sucesos con pulsos breves (ráfaga, brasa, brillo).
  - Interruptor propio, «Ambiente 3D», encendido también en el móvil.
- **Combate en 3D** (respuestas del usuario, 2026-12-15):
  - Figuras: miniaturas talladas en madera, una silueta por familia de adversario.
  - Tablero: franjas frente al enemigo, en el orden del escenario 2D, con cada héroe y sus enemigos trabados juntos.
  - Animación: gestos cortos (embestida, golpe o esquive, flecha, salto) y luego el paso a la disposición nueva.
  - Vista 2D: el 3D la sustituye, con etiquetas de nombre y Aguante; el 2D queda para lectores de pantalla.
  - Sigue al interruptor de los dados, que pasa a llamarse «Dados y combate 3D».
- **Mapa de viaje** (respuestas del usuario, 2026-12-15):
  - Dónde: la herramienta «Evento de viaje» pasa a ser el panel lateral «Viaje», como el de combate: arriba el mapa; debajo la ruta, la marcha y los sucesos.
  - Estilo: maqueta tallada de madera pintada, con montañas, arbolitos, ríos de resina azul y caminos marcados. La Compañía es una miniatura en su peana.
  - Avance: por Tiradas de Marcha. Se eligen origen y destino, la app cuenta los hexágonos por los caminos y cada Marcha hace avanzar a la Compañía; cada suceso se marca donde ocurrió. Toca motor, API y MCP.
  - Alcance: Eriador, de las Montañas Azules a las Nubladas. Los lugares lejanos son flechas en el borde.
  - El interruptor pasa a llamarse «Dados, combate y viajes en 3D».

**Consecuencias:**
- La animación nunca decide nada. Los dados se simulan antes de pintarlos y se orientan con una simetría del poliedro para caer en la cara del registro firmado; e2e lo comprueba en el navegador.
- La tarjeta de una tirada que rueda se tapa hasta que paran los dados (suspense); el anuncio para lectores de pantalla no espera.
- El paquete `three` pesa unos 270 KB comprimidos y solo se descarga al abrir la Mesa con los efectos activos.
- Los e2e corren con «menos movimiento» salvo `dados-3d.spec.ts`, `ambiente-3d.spec.ts`, `combate-3d.spec.ts`, el bloque «con dados 3D» de `combate-tor.spec.ts` y el bloque «con los efectos 3D» de `viaje-3d.spec.ts`.
- El ambiente se pinta siempre detrás del texto, así que pasa por una gama de dos colores que protege el contraste (4,5:1 para el texto normal); un test lo comprueba con los colores de `styles.css`. En Automático no se enciende sin tarjeta gráfica.
- El tablero de combate espera a que paren los dados de cada jugada antes de mover las miniaturas: no adelanta si el golpe entra.
- El mapa tampoco adelanta cuánto avanza la Compañía: espera a los dados de la Marcha.
- El mapa de Eriador es de diseño propio (coordenadas, caminos y relieve), no el del libro (D1).
- Detalle y pendientes: [doc 9](09-graficos-3d.md).

**Estado:** dados (2026-12-14), ambiente de mesa, combate y mapa de viaje en 3D (2026-12-15) implementados, pendientes de revisión.

<a id="d17"></a>
## D17. Subir de nivel en The One Ring

**Contexto:** hasta ahora los héroes de The One Ring no mejoraban: no había hitos de experiencia ni Fase de Comunidad, y los puntos de Habilidad y de Aventura no se podían gastar.

**Resolución** (respuestas del usuario, 2026-12-15):
- **Experiencia:** los 10 hitos de Strider Mode.
  - La app sugiere el hito en la tarjeta del feed cuando toca: fin de un viaje, Encuentro Notable, fin de un combate, Revelación o visita a un Mecenas. La mesa lo confirma con un toque.
  - Si no, se elige de una lista.
  - Un hito por escena: si la escena ya tuvo uno, se avisa pero no se impide.
- **Fase de Comunidad:** un panel lateral, como el de «Viaje», con estos pasos:
  - empezar una Fase normal o de Yule, con el descanso aplicado;
  - recuperación espiritual de 0 a 3;
  - gastar los puntos con los límites del libro;
  - empresas;
  - «Volver a la aventura».
- **Recompensas y Virtudes:** se eligen de la lista del libro. Los efectos con número se aplican a la hoja, las tiradas y el combate; los demás se muestran como texto.
- **Empresas:** todas, también «Criar un heredero» (con la creación del heredero) y «Contar una historia».

**Consecuencias:**
- Lo ganado después de crear al héroe va en `sheet.advancement`, aparte de la construcción. La hoja se calcula con las dos cosas, así que una ficha vieja sin `advancement` sigue valiendo.
- Cada paso es una jugada `systemRoll` firmada, con su tarjeta y su explicación: no hay dados, salvo la Tabla del Saber de «Reunir rumores».
- «Reunir rumores» tira la Tabla del Saber: en el libro el rumor lo da el Maestro del Saber, y Strider Mode no dice nada.
- El heredero reemplaza al padre (borra su fila) para no superar el máximo de héroes.
- Detalle: [doc 7 §10](07-the-one-ring.md#10-experiencia-y-fase-de-comunidad).

**Estado:** implementada, pendiente de revisión (2026-12-15).

<a id="d18"></a>
## D18. Integración de Claude con The One Ring y Mythic

**Contexto:** por MCP, Claude ya tiraba, preguntaba al destino y llevaba combates, viajes y la Fase de Comunidad, pero había huecos: no podía crear una campaña, abrir la aventura siguiente, corregir un error ni llevar un consejo. Tampoco había reglas para la locura ni para las misiones de los Mecenas.

**Resolución** (respuestas del usuario, 2026-12-15): cuatro bloques, en este orden.

1. **Ciclo de la partida.** Claude puede llevar la partida entera sin pasar por la web:
   - `create_campaign`, con la primera aventura;
   - `start_adventure` y `update_adventure`;
   - `read_events` para leer el registro hacia atrás;
   - `retcon`: en The One Ring, solo la Tabla de Respuestas y la del Saber;
   - PJ y notas: altas, cambios y bajas;
   - `mythic_edit_list_entry`, `mythic_npc_statistic` y `mythic_set_chaos`;
   - `tor_retire_hero`.

   En The One Ring los personajes son los héroes de la Compañía: las tools de PJ genéricos responden 409.
2. **Consejos.**
   - Un panel lateral «Consejo», como los de Combate y Viaje, con la Resistencia, la actitud, la Presentación, las tiradas de Interacción con su contador y el final. Cada tirada deja su tarjeta.
   - **Resistencia y actitud:** las elige la mesa. Si duda, aplica la regla de Strider: dos opciones, una probable, y decide la Tabla de Respuestas.
   - **Final:** si se acaba el tiempo con algún éxito, elige la mesa entre fracaso y éxito con pesar, y la app tira la Tabla del Saber para inspirar el precio. El desastre (ningún éxito, o una mala Presentación) es automático.
3. **Locura y Sendero de la Sombra.**
   - **Ataque de locura:** la Mesa y la hoja avisan de quien está al borde. La mesa, o Claude, lo narra y lo confirma con un botón. La app quita la Sombra, añade el Defecto que toca y deja una tarjeta con ideas según el Sendero y el origen de la última Sombra.
   - **Defectos:** si el héroe tiene alguno, la tirada ofrece «Le afecta un Defecto», que la hace Desfavorecida. Claude lo hace con `flaw` en `tor_roll`.
   - **Caer ante la Sombra:** al empezar la Fase de Comunidad, y cuando un héroe con los cuatro Defectos llega al límite, la app avisa y ofrece retirarlo o crear a su heredero. Nunca borra nada sola.
   - Se añadió **endurecer la voluntad** (libro básico, p. 137), la otra forma de quitarse la Sombra: toda la Sombra por una cicatriz.
4. **Misiones de Mecenas.**
   - **Panel «Misión»** en la Mesa, con la tabla del Mecenas de la Compañía o para elegir uno. La tarjeta de «Visitar a un Mecenas» también lo abre.
   - **Elegir:** las tres formas de Strider: elegir una, tirar un dado de Éxito o aceptar la siguiente que aún no cumplieron. La app recuerda las cumplidas.
   - **Misión activa:** la Compañía guarda una misión en curso con sus notas. Se ve en un aviso de la Mesa y en el resumen de Claude. «Cumplida» queda apuntada y su tarjeta sugiere el hito; también se puede abandonar.
   - Los textos de las 36 misiones son de redacción propia (D1).

5. **Extra: Foco de Comunidad y papeles de viaje.**
   - **Foco desde 2 héroes:** en pareja y en Compañía. Se elige en la hoja; el apoyo en una tirada da 1 dado, o 2 si quien tira es el Foco de quien apoya.
   - **Sombra por el Foco, automática:** la app la aplica sola cuando el Foco queda Herido en combate o sufre un ataque de locura. Para otro daño serio hay un botón en el panel «Sombra» (`tor_focus_harm` para Claude).
   - **Papeles al preparar el viaje:** con 3-4 héroes, el panel «Viaje» los pide, propone un reparto según la mejor habilidad de cada uno y recuerda el anterior. El Guía tira la Marcha y un dado de Éxito elige el papel al que le toca cada suceso.
   - **Sucesos en grupo con la tabla básica:** en solitario, la tabla de Strider; en pareja y en Compañía, la del libro básico, con un botón que aplica la Fatiga a todos.

La voz del GM se decidió aparte ([D15](#d15)). «Crear campaña desde Claude» quedó dentro del bloque 1.

**Consecuencias:**
- Cada tool usa los mismos casos de uso que REST: misma autorización, mismo registro firmado.
- Retcon en The One Ring: las tiradas de los héroes, el combate y el Ojo cambian la Compañía, así que no se cancelan; para deshacerlas se vuelve atrás ([D24](#d24)).
- El consejo en curso vive en `system_state.council`. Sus tiradas son tiradas de habilidad normales (`torRoll` con `council: true`): siguen contando para el Ojo y la Fortuna.
- La misión de Mecenas en curso vive en `system_state.quest`, y las cumplidas en `system_state.questsDone`. Pedir y terminar una misión son eventos del registro.
- Los papeles de viaje viven en `system_state.journeyRoles`; el Foco de cada héroe, en su `state.fellowshipFocus`. La Sombra por el Foco es un evento del registro (`focusShadow`).
- Detalle: [doc 6](06-mcp.md#62-tools), [doc 7 §11](07-the-one-ring.md#11-consejos), [doc 7 §12](07-the-one-ring.md#12-sombra-locura-y-sendero-de-la-sombra), [doc 7 §13](07-the-one-ring.md#13-misiones-de-mecenas) y [doc 7 §14](07-the-one-ring.md#14-foco-de-comunidad-y-papeles-de-viaje).

**Estado:** bloques 1 a 4 implementados y desplegados; el Foco de Comunidad y los papeles de viaje, implementados y pendientes de revisión (2026-12-15).

<a id="d19"></a>
## D19. Mythic avanzado

**Contexto:** el motor ya tenía las reglas del capítulo *Variations* (doc 2 §2.9–2.11), pero ni la Mesa ni Claude podían usarlas: no había forma de llevar un hilo hasta su desenlace, de programar un «si pasa X, ocurre Y» ni de gastar un Punto de Peligro.

**Resolución** (respuestas del usuario, 2026-12-16):

1. **Alcance:** las tres reglas en un bloque, con un commit por regla y un solo despliegue.
2. **Puntos críticos y Conclusión, automáticos.** Si una fase del marcador termina sin Punto crítico, la app genera al momento un Evento Aleatorio con foco Contexto actual. Si la fase terminó al cerrar la escena, el evento llega al empezar la siguiente. La Conclusión funciona igual, y la escena en la que llega no se prueba contra el Caos.
3. **Contadores en el cierre de escena.** El cierre muestra cada escena programada con contador, con −1/+1. Claude los ajusta con `keyedCounters` en `mythic_end_scene`. Los contadores y las tiradas se comprueban al cerrar, con dados del servidor. Lo disparado ocurre al empezar la escena siguiente, sea del tipo que sea.
4. **Sesiones con botones.** «Empezar sesión» y «Terminar sesión» en la Mesa (y en la paleta de comandos), y `mythic_session` para Claude. Al empezar, los Puntos de Peligro se reponen si el ajuste lo pide.

**Consecuencias:**
- Todo vive en `adventures.advanced` (jsonb): `tracks`, `keyedScenes`, `peril` y `session`. No hay tablas nuevas. Cada cambio es un evento firmado del registro: `trackUpdate`, `trackProgress`, `discoveryCheck`, `keyedUpdate`, `keyedTrigger`, `perilSpent` y `playSession` (migraciones 0006–0008).
- Al abrir la aventura siguiente:
  - los marcadores activos pasan si su hilo sigue en la lista (solo con arrastre);
  - las escenas programadas no pasan, porque son reglas de cada aventura (p. 149);
  - los Puntos de Peligro y la sesión pasan siempre, con o sin arrastre, porque son de quien juega y no de la historia.
- Un hilo con marcador abierto está protegido: no se tacha de la lista hasta su Conclusión (o hasta quitar el marcador).
- Tools nuevas: `mythic_track`, `mythic_track_progress`, `mythic_discovery_check`, `mythic_keyed_scene`, `mythic_spend_peril_point` y `mythic_session`. `mythic_end_scene` añade `trackProgress` y `keyedCounters`.
- Detalle: [doc 2 §2.9–2.11](02-motor-de-reglas.md#29-thread-progress-track-p-132140), [doc 5 §5.8](05-api.md#58-reglas-avanzadas-de-mythic) y [doc 6](06-mcp.md#62-tools).

**Estado:** desplegada; pendiente de revisión (2026-12-16).

> D20–D23 se hicieron seguidas, con el orden elegido por el usuario el 2026-12-16. En los detalles que no estaban decididos se tomó la opción más fiel al libro; van marcados con **(a revisar)**.

<a id="d20"></a>
## D20. Aventuras preparadas de Mythic

**Contexto:** el libro explica cómo jugar sin GM una aventura publicada (p. 156–165). El motor ya tenía la prueba de escena y la tabla de foco propias, pero la web no dejaba activarlas bien.

**Resolución:**
- **El ajuste es de cada aventura**, no de la campaña: la campaña solo da el valor por defecto. Se activa al crear la campaña, en «Nueva aventura» o desde la Mesa. **(a revisar)**
- **El Disminuidor no entra en ninguna tirada.** El libro lo da como guía para reducir los retos, así que la Mesa lo muestra con una calculadora y quien juega decide cuándo usarlo.
- **Los Rasgos de la aventura** son una tercera lista. Se siembran al crear la aventura y se amplían en el cierre de escena. Solo pasan a otra aventura que también sea preparada. **(a revisar)**
- **La primera escena** parte de la idea del libro.
- Claude la activa con `create_campaign`, `start_adventure` o `update_adventure`, y la guía del MCP le explica cómo jugarla.

**Estado:** implementada, pendiente de revisión (2026-12-16). Detalle: [doc 2 §2.12](02-motor-de-reglas.md#212-aventuras-preparadas-p-156165).

<a id="d21"></a>
## D21. The One Ring: viaje y combate a fondo

**Contexto:** el viaje y el combate funcionaban, pero faltaban reglas que cambian decisiones en la mesa.

**Resolución, viaje:**
- **La tirada que pide un suceso** (`tor_roll` con `resolveEvent`) ya trae la habilidad, el héroe y los dados del terreno. Los días del Contratiempo y del Atajo cambian solos; la Fatiga, la Sombra, las heridas y la Esperanza se anuncian y las anota la mesa.
- **A caballo**, los días se parten a la mitad sobre el total de la etapa, terreno difícil incluido, y se redondean hacia arriba. **(a revisar)**
- **Zonas Peligrosas.** La Compañía se detiene al entrar y no sale hasta vivir tantos sucesos como el Peligro de la zona. Dentro no se monta y cada hexágono cuesta 2 días, salvo por camino. Si la etapa termina ahí, manda la llegada. **(a revisar)**

**Resolución, combate:**
- **Adversarios propios.** Al empezar un combate se copian los números de uno del libro y se cambian. Desde [D30](#d30) se pueden guardar para otro combate.
- **Nombre y pueblo odiado** también para los del libro.
- **Armas versátiles:** a dos manos si no se lleva escudo, y se puede cambiar.
- **Iconos de éxito:** en qué se gastan (hasta 3) se elige antes de tirar, para que la tirada salga resuelta de una vez. **(a revisar)**

**Sin cambios en la base de datos:** todo son eventos `systemRoll` y estado de la Compañía en `campaigns.system_state`.

**Estado:** implementada, pendiente de revisión (2026-12-16). Detalle: [doc 7](07-the-one-ring.md#5-decisiones-de-reglas) y [doc 9 §6](09-graficos-3d.md#6-mapa-de-viaje-en-3d). Lo que falta está en la sección «Pendiente» de cada uno.

<a id="d22"></a>
## D22. Listas múltiples de Mythic

**Contexto:** cuando la historia se complica, el libro propone llevar varias listas (p. 169): la gente de la ciudad y la de la mazmorra, o un juego por PJ.

**Resolución:**
- **Cada tipo tiene una lista principal** que se puede renombrar y no se puede quitar, y hasta 7 más. Los nombres no se repiten dentro de un tipo.
- **Una en uso por tipo.** De ella salen los eventos y las tiradas, y es la que edita el cierre de escena. Se cambia en la columna de listas o al empezar la escena (`useLists`, antes de la prueba). En la web, las listas de hilos y de personajes con el mismo nombre cambian juntas. **(a revisar)**
- **Mover conserva el peso** (hasta 3 entradas en el destino) y tacha el origen; **copiar entra con una entrada**. Si el destino está lleno, se limpia antes.
- **Quitar un elemento** lo tacha solo en la lista en uso; si está en varias, la web pregunta y `everywhere` lo tacha en todas.
- Un hilo con marcador abierto no puede quedarse sin lista: no se quita la única que lo tiene.
- Con arrastre, pasan todas las listas, limpias, y sigue en uso la misma.

**Consecuencias:** evento firmado `listSet` (migración 0009), `lists.label` e `is_default` en uso, endpoint `updateListSet` y tool `mythic_lists`. Quien no crea listas no ve nada nuevo, salvo la opción en el menú.

**Estado:** implementada, pendiente de revisión (2026-12-16). Detalle: [doc 2 §2.6](02-motor-de-reglas.md#26-listas-hilos-personajes-features-p-4446-6062-111113-166169) y [doc 5 §5.8](05-api.md#58-reglas-avanzadas-de-mythic).

<a id="d23"></a>
## D23. Tiempo real

**Contexto:** la Mesa preguntaba al servidor cada 2,5 s (compartida) o cada 4 s (en solitario, por si jugaba Claude). Era lento para la voz del GM, gastaba peticiones y no servía con la pestaña en segundo plano, que es lo normal mientras se habla con Claude en otra.

**Resolución:**
- **Un canal SSE por campaña** (`GET /api/v1/campaigns/:campaignId/live`). Las escrituras siguen por REST y por MCP, así que no hacía falta un WebSocket.
- **El canal no lleva datos.** Solo dice «algo cambió» y qué pestaña lo hizo. La web vuelve a pedir por REST lo que tiene en pantalla, con la autorización de siempre: no hay una segunda vía por la que se pueda escapar algo de la partida.
- **Avisa cualquier escritura**, también las futuras: `campaignFor` anota la campaña cuando autoriza un cambio y el borde (REST o MCP) avisa al terminar bien. Una jugada rechazada no avisa.
- **Cada pestaña se identifica** (`X-Live-Client`) para no refrescarse por lo que hizo ella.
- **El sondeo queda de respaldo.** Con el canal conectado, cada 60 s; sin él, como antes. La web no da el canal por bueno hasta recibir el saludo del servidor (`ready`), por si un proxy retuviera el flujo.
- También se ponen al día solas las páginas de la campaña, del diario, de la Compañía y de cada héroe.

**Límites:**
- Los suscriptores viven en la memoria del proceso, así que vale para **una sola instancia**, que es lo que hay ([D12](#d12-despliegue-gratuito)). Con más de una haría falta un canal común, como `LISTEN/NOTIFY` de Postgres.
- Cada canal dura como mucho 15 minutos: el navegador se reconecta solo y se vuelven a comprobar la sesión y la pertenencia. Hay un tope de 12 canales por persona.
- Con `pnpm dev` (HTTP/1.1) el navegador admite 6 conexiones por sitio: con más de 5 pestañas de la app abiertas, las demás esperan. En producción, con HTTP/2, no pasa.

**De paso:** si un refresco en segundo plano falla por un corte o un despliegue, la página ya no se cambia por una pantalla de error. Perder el acceso, sí.

**Estado:** implementada, pendiente de revisión (2026-12-16).

<a id="d24"></a>
## D24. Corregir al GM y volver atrás

**Contexto:** Claude se equivoca: cambia un nombre, hace actuar al personaje por su cuenta o entiende mal una regla y la historia sigue desde ahí. El retcon solo anula jugadas sueltas sin efectos, así que no servía para deshacer una escena cerrada, una herida o un tramo de viaje.

**Resolución:** dos formas de corregir, en la web («↶ Corregir», en el menú de cada tarjeta y en la paleta) y por MCP.

1. **Decírselo al GM.** Una nota, suelta o sobre una tarjeta, que no cambia nada de la partida. Queda pendiente en la Mesa y en el estado que lee Claude, que la atiende en su siguiente jugada. Si Claude vuelve a narrar esa parte (`gm_narrate` con `replaces`), la narración vieja se anula y la nota se da por resuelta sola. También se puede cerrar con «Ya está».
2. **Volver atrás**, a justo antes de una tarjeta, de la última jugada o al principio de la escena. Antes de hacerlo dice cuántas jugadas se deshacen y cómo queda la partida.

**Cómo funciona:**
- Cada jugada que cambia el estado guarda antes un **punto de retorno**: escenas, listas, Caos, marcadores, escenas programadas, Puntos de Peligro y, en The One Ring, la Compañía entera con sus héroes, el viaje, el consejo y el combate.
- **El registro firmado no se toca.** Volver atrás añade un evento `backtrack`, y lo deshecho queda marcado y plegado en la Mesa.
- **Se puede deshacer:** volver a antes del propio evento `backtrack` recupera lo que había.
- Una jugada se deshace entera, aunque haya dejado varias tarjetas.
- Si se vuelve atrás desde la web en una partida que lleva Claude, queda un aviso pendiente para que no siga contando lo que ya no pasó.
- Claude pide permiso: la guía le indica que enseñe primero la vista previa y espere el visto bueno de la mesa.

**Qué no vuelve atrás (a revisar):**
- Las notas del diario. Los resúmenes automáticos de las escenas deshechas sí se quitan.
- La sesión de juego y las correcciones pendientes: son de la mesa, no de la historia.
- Los hilos y personajes creados en lo deshecho siguen en la campaña, pero sin estar en ninguna lista.

**Límites:**
- Se guardan los últimos **150** puntos de retorno por aventura. Más atrás, o en lo jugado antes de esta versión, responde 409.
- En The One Ring, los cambios hechos a mano en la hoja de un héroe después de ese punto también se deshacen.
- Si la Compañía ya empezó otra aventura, no se puede volver atrás en la anterior: cambiaría a sus héroes.
- En una aventura terminada hay que reabrirla antes.

**Estado:** implementada, pendiente de revisión (2026-12-16).

<a id="d25"></a>

## D25. Efectos especiales

**Contexto:** los dados ya ruedan en 3D, pero el resultado y las palabras de inspiración eran solo texto. Se pidió que evoquen lo que salió: un éxito, un fracaso, la runa de Gandalf, el Ojo de Sauron o lo que sugieren las palabras.

**Resolución:** una capa breve sobre la Mesa, pintada en un `canvas` 2D. Qué se ve y cómo funciona: [09 §7](09-graficos-3d.md#7-efectos-especiales).

- **2D y no 3D.** Son partículas y luz: no necesitan Three.js, se ven también donde no hay WebGL y cuestan poco.
- **Las palabras se entienden por sus raíces**, con un diccionario propio de 22 temas. No se pregunta a ninguna IA: es inmediato, gratis y siempre igual.
- **Diseño propio.** El Ojo y la runa son los mismos glifos de los dados (D16); no se copia arte de ninguna película ni del libro.

**A revisar:**
- Todo resultado tiene efecto, también un Sí o un No normales, que son discretos. Si cansan, se pueden dejar solo los excepcionales.
- En un ataque enemigo, los colores se ven desde los héroes.
- El sonido llegó después: [D31](#d31).

**Estado:** implementada, pendiente de revisión (2026-12-16).

<a id="d26"></a>

## D26. Ilustrar momentos clave

**Contexto:** se pidió conectar la app con ElevenLabs, ChatGPT, Gemini y los demás servicios populares de imágenes, para ilustrar momentos icónicos desde la Mesa o por decisión de Claude, y guardar las imágenes en el diario.

**Resolución:** un encargo común y un adaptador por servicio. Cómo funciona, cómo se configura y cuánto cuesta: [doc 10](10-ilustraciones.md).

- **Ocho servicios:** OpenAI, Gemini, ElevenLabs, FLUX, Grok, Ideogram, fal.ai y Replicate. Midjourney no tiene API pública y Stability AI ya no documenta la de imágenes.
- **Las claves van en el servidor**, como la de la voz ([D15](#d15)), con un tope mensual propio. Así Claude también puede ilustrar sin que nadie le dé una clave.
- **En segundo plano.** Pintar tarda de segundos a un par de minutos; nadie espera con la pantalla parada.
- **Fuera del registro firmado.** Una imagen no es una tirada: se puede borrar y no se deshace al volver atrás.
- **Las imágenes viven en Postgres**, como el audio de la voz. Es un servicio menos que configurar; si crecen mucho, se pueden mover a un almacén de objetos.

**A revisar:**
- El tope por defecto son 60 imágenes al mes entre todas las partidas (unos 2 USD).
- El estilo por defecto de The One Ring es acuarela; el de cada género está en `STYLE_BY_GENRE`.
- A Claude se le pide como mucho una imagen por escena, y solo si el momento lo merece.
- Subir imágenes propias y que los personajes se parezcan de una a otra llegó con [D29](#d29).

**Estado:** implementada, pendiente de revisión (2026-12-16). Falta probarla con una clave real.

<a id="d27"></a>

## D27. Varias voces

**Contexto:** con [D15](#d15), una sola voz lee la narración y también lo que dicen los personajes. Se pidió poder añadir más voces (una grave masculina, una femenina, una aguda…) y que Claude o el sistema decidan cuál usa cada personaje.

**Resolución:** cada personaje tiene un *tipo* de voz, y cada tipo, una voz de ElevenLabs o del navegador. Cómo funciona y cómo se configura: [doc 8 §0.6](08-voz-del-gm.md#06-varias-voces).

- **Siete tipos y el narrador:** masculina, masculina grave, anciano, femenina, anciana, aguda y criatura. Claude elige un tipo, no un id: así no necesita saber qué voces hay, y el reparto vale también para el navegador.
- **Quién habla va en el texto**, con `[voz: Nombre]` y `[narrador]`. Una misma narración puede tener diálogo y relato sin partirse en varias tarjetas.
- **El reparto es de la campaña**, para que un personaje suene igual en la siguiente aventura.
- **Manda la mesa.** Claude propone y la app rellena lo que falte; lo que cambien los jugadores ya no lo toca Claude.
- **Los ids van en Render o en la campaña.** No son secretos. Solo los cambia quien creó la campaña, porque gastan sus créditos.
- **Si las voces fallan, no se queda muda:** lee todo el narrador y el panel dice por qué.

**A revisar:**
- La app no adivina el tipo por el nombre propio: «Berit» puede salir con voz masculina si ni Claude ni sus notas dicen otra cosa.
- Los personajes jugadores también tienen voz si Claude les pone una frase, aunque la guía le recuerda que lo que hacen lo deciden los jugadores.
- Cambiar el reparto no vuelve a generar el audio que ya existe.
- El reparto admite 100 personajes por campaña; al llenarse, sale el más antiguo.

**Estado:** implementada, pendiente de revisión (2026-12-16). Falta probarla con ElevenLabs: no se ha gastado ningún crédito, y su documentación no aclara si `eleven_v4_turbo` admite diálogos.

<a id="d28"></a>

## D28. Copias de seguridad

**Contexto:** los documentos prometían copias diarias cifradas, pero no existían. El plan gratuito de Neon solo permite volver atrás 6 horas. Además, Render gratuito se duerme, así que la app no puede copiarse a sí misma a una hora fija.

**Resolución** (respuesta del usuario, 2026-12-17): GitHub Actions en un **repositorio privado** aparte. Cómo funciona, cómo se pone en marcha y cómo se restaura: [doc 11](11-copias-de-seguridad.md).

- **Cada copia se prueba.** Se restaura y se comparan todas las filas con una foto del mismo instante. Una copia que no se ha restaurado nunca no es una copia.
- **Sin cifrado propio** (decisión del usuario). No hay una frase que perder. A cambio, quien tenga acceso al repositorio privado puede leer los correos y el diario; el flujo se niega a guardar en uno público.
- **En otro repositorio,** porque este es público: cualquiera podría descargar las copias, y GitHub para las tareas programadas de los repositorios públicos tras 60 días sin actividad.
- **Sin sesiones ni permisos de Claude.** Restaurar obliga a entrar otra vez; a cambio, una copia robada no abre ninguna cuenta.
- **7 diarias, 4 semanales y 6 mensuales,** contando solo los periodos con copia: si se paran, no se borra ninguna por vieja.

**Estado:** en marcha. El usuario puso el secreto y la primera copia salió bien (2026-12-17).

<a id="d29"></a>

## D29. Retratos e imágenes propias

**Contexto:** con [D26](#d26), cada ilustración empezaba de cero: el mismo personaje salía distinto en cada una, y no se podían usar imágenes propias.

**Resolución** (respuestas del usuario, 2026-12-17): cada personaje puede tener un retrato, y ese retrato acompaña al encargo de las ilustraciones en las que sale. Cómo funciona: [doc 10 §2](10-ilustraciones.md#2-retratos).

- **Héroes y personajes.** Los jugadores y los de la lista de Personajes; no los hilos ni los lugares.
- **Automático, se puede quitar.** Los personajes nombrados se marcan solos y se ven antes de pintar.
- **Claude también por su cuenta.** Puede encargar el retrato de un personaje importante sin preguntar. Cuenta para el tope mensual, y la guía le pide uno por escena como mucho.
- **Pintado o subido.** Las imágenes se reducen en el navegador: suben más rápido, ocupan menos y pierden los datos de la cámara.
- **Uno por personaje.** Repintarlo sustituye al anterior; no se guarda un historial.
- **El nombre se busca en el texto, sin IA.** Vale el nombre completo o su primera palabra distintiva: «Osric» marca a «Osric el Gris». Un apodo no se reconoce; se marca a mano.

**A revisar:**
- Como mucho cuatro retratos por ilustración (`ILLUSTRATION_PORTRAITS_MAX`). Es un límite prudente, sin probar con los servicios.
- Cualquiera que juegue puede cambiar el retrato de otro personaje. Es una mesa de confianza, como con las listas.
- Al añadir a alguien a la lista de Personajes no se le propone un retrato: hay que tocar el círculo.

**Estado:** implementada, pendiente de revisión (2026-12-17). Falta probarla con una clave real: solo así se verá cuánto se parecen los personajes.

<a id="d30"></a>

## D30. Completar The One Ring

**Contexto:** quedaban reglas que la mesa tenía que recordar y apuntar a mano: casi todas las Virtudes culturales, los descansos, el daño que no viene de un combate y la marcha forzada. Los adversarios inventados se perdían al acabar el combate.

**Resolución** (bloque elegido por el usuario, 2026-12-17):

- **Virtudes.** Las que siempre valen se aplican solas; las que se gastan se eligen al tirar, una por tirada; cuatro permiten una tarea de combate además de atacar. Lista completa: [doc 7 §15](07-the-one-ring.md#15-virtudes-en-juego).
- **Descansos y daño fuera de combate.** Dos botones nuevos en la Mesa y dos tools, `tor_rest` y `tor_harm`. La app apunta el resultado en la hoja: [doc 7 §16](07-the-one-ring.md#16-descansos-y-daño-fuera-de-combate).
- **Marcha forzada.** Se elige al preparar el viaje, en lugar de ir a pie o a caballo.
- **Adversarios guardados.** Quedan en la Compañía y salen al empezar otro combate.
- **Riesgo.** Si la mesa duda, lo deciden los dados con la Tabla de Respuestas.
- **Prueba de Sombra** en el formulario de tiradas: antes solo la podía hacer Claude.
- **Zonas Peligrosas** pintadas en la maqueta del viaje.

**A revisar** (el libro no lo aclara o la app lo simplifica):

- Gente pequeña cuenta a todos los adversarios como más grandes que un hobbit.
- La marcha forzada no se combina con los caballos.
- Hechizos rotos marca cada habilidad la primera vez que se usa, no al ganar la Virtud.
- Alto destino, tras una Herida mortal, deja 10 días de convalecencia. Si ya estaba Herido, deja los que le quedaban.
- Del Cram solo cuenta el del héroe con más SABIDURÍA, y no ayuda a los Heridos.
- El lenguaje de las aves no sirve en un combate en sitio estrecho.
- En el daño y en la gravedad de una Herida, el «mejor» dado es el que menos duele, o sea, el más bajo.
- La Fatiga del viaje y la de la marcha forzada se aplican con un botón, no solas.
- El público Amistoso de Amigo de los Enanos se elige en cada tirada, porque la app no sabe quiénes escuchan.

**Sin cambios en la base de datos:** todo son eventos `systemRoll` y estado guardado en JSON.

**Estado:** implementada, pendiente de revisión (2026-12-17).

<a id="d31"></a>

## D31. Sonido

**Contexto:** los dados ruedan y los resultados se ven, pero la Mesa era muda salvo por la voz del GM.

**Resolución** (bloque elegido por el usuario, 2026-12-17): los dados y los efectos especiales suenan. Qué suena y cómo funciona: [09 §8](09-graficos-3d.md#8-sonido).

- **Sintetizado, sin archivos.** No hay nada que descargar ni licencias que cuidar, y cada golpe sale distinto. A cambio, no suena tan real como una grabación.
- **Su propio interruptor**, aparte del de los efectos: hay quien quiere ver sin oír y quien quiere oír sin ver.
- **El panel «Voz del GM» pasa a llamarse «Voz y sonido»**, para bajar los sonidos sin salir de la partida.

**A revisar:**
- Nadie los ha escuchado todavía: se han medido (volumen, duración y espectro), pero si gustan o no solo se sabe oyéndolos.
- Vienen encendidos, al 60 %.
- «Menos movimiento» no los apaga.
- Si varias pantallas están en la misma habitación, suenan todas. Conviene apagarlos en las demás.

**Estado:** implementada, pendiente de revisión (2026-12-17).

<a id="d32"></a>

## D32. Higgsfield

**Contexto:** el usuario ya paga un plan de Higgsfield y pidió usarlo para las ilustraciones. Higgsfield vende dos cosas separadas: el plan de higgsfield.ai, con créditos, y una API con saldo en dólares. El plan no incluye la API, pero sí su conector para Claude.

**Resolución** (petición del usuario, 2026-12-17): los dos caminos. Cómo se configuran: [doc 10 §3](10-ilustraciones.md#3-configurar-un-servicio-en-render).

- **La API, como noveno servicio.** Pinta desde la web y desde Claude, con retratos. Se paga aparte del plan.
- **El conector, desde Claude.** Claude pinta en Higgsfield con los créditos del plan y pasa el enlace a `gm_illustrate` o `gm_portrait` en `imageUrl`. La app copia la imagen y no cobra ni cuenta nada.
- **`imageUrl` no es solo para Higgsfield.** Sirve con cualquier conector que dé un enlace directo.
- **La app no entra en la cuenta de Higgsfield.** Conectarla a su MCP desde el servidor habría permitido gastar el plan también desde la web, pero obliga a guardar un permiso de esa cuenta. Se descartó por ahora.
- **El enlace no es de fiar.** Lo escribe Claude y lo baja el servidor, así que solo se admite `https` hacia internet, con plazo y tope de 6 MB.

**A revisar:**
- Claude pregunta una vez a la mesa con qué prefiere pintar, si el chat tiene otro conector de imágenes.
- Las imágenes que llegan por enlace no tienen tope mensual: el gasto es del plan de cada quien.
- El modelo por defecto de la API es `marketing-studio/image/flare`, porque admite retratos. Higgsfield no publica cuánto cuesta en calidad media.

**Estado:** implementada, pendiente de revisión (2026-12-17). Falta probarla con una cuenta real: la API, con una clave; el conector, para ver si da un enlace directo.

<a id="d33"></a>

## D33. Crónica ilustrada

**Contexto:** al terminar una aventura, lo jugado queda repartido entre la Mesa, el diario y el álbum. No había forma de leerlo de corrido ni de guardarlo.

**Resolución** (respuestas del usuario, 2026-12-17): un libro por aventura. Cómo es y cómo se usa: [doc 14](14-cronica.md).

- **Lo jugado, y Claude puede pulirlo.** El libro se arma solo con las narraciones, las notas, el resumen de cada escena y las ilustraciones. Un capítulo se puede reescribir como novela, a mano o con Claude (`read_chronicle`, `gm_write_chapter`), sin perder lo jugado; la mesa elige qué versión se lee.
- **Solo los momentos clave.** Las tiradas no se cuentan todas: van al margen, en letra pequeña, las excepcionales, la runa, el Ojo, el enemigo que cae y los golpes de mala suerte. Una casilla las quita.
- **La mesa, más PDF.** Lo leen los miembros en la app. Para tenerlo fuera, se imprime o se guarda en PDF con el diálogo del navegador; no hay enlace público.
- **Se arma al pedirlo.** Solo los capítulos pulidos se guardan (tabla `chronicle_chapters`); lo demás sale del registro, del diario y de las ilustraciones, así que no se desfasa. Pulir no es una jugada y no pasa por el registro firmado.
- **Lo escrito a mano manda.** Claude no reemplaza un capítulo escrito por una persona si la mesa no se lo pide, y un capítulo pulido avisa si después cambió lo que cuenta.
- **El PDF lo hace el navegador**, no el servidor: sale con buena tipografía y no hay que guardar archivos.

**A revisar:**
- Claude ofrece pulir el libro una vez, al terminar la aventura, y pregunta la voz (quién narra, tiempo verbal, extensión) antes del primer capítulo.
- La portada usa la primera ilustración apaisada, aunque luego vuelva a salir en su capítulo.
- En el móvil los momentos clave van entre párrafos: no hay margen.
- Solo se ha probado la impresión en Edge y Chrome.

**Estado:** implementada, pendiente de revisión (2026-12-17).

<a id="d34"></a>

## D34. La app en el celular

**Contexto:** se juega sobre todo desde el celular, y con Claude de GM la partida avanza mientras la app está cerrada. Hacía falta abrirla como una app y enterarse de lo que pasa sin tenerla delante.

**Resolución** (petición del usuario, 2026-12-17): la app se instala y manda avisos. El usuario eligió los tres avisos: «El GM narró», «Alguien jugó en la web» e «Ilustración lista». Cómo funciona y cómo se prueba: [doc 12](12-app-en-el-celular.md).

- **Instalable** con manifest, iconos del hexágono y pantalla completa, respetando la muesca y la barra de abajo.
- **Service worker sin caché:** solo una página si no hay conexión y los avisos. Así nunca sirve una versión vieja tras un despliegue.
- **Web Push hecho con `node:crypto`**, con una sola variable, `VAPID_PRIVATE_KEY`, que Render genera. Sin ella, la función se apaga y Ajustes lo explica.
- **Nunca a quien tiene la campaña a la vista**, y «a la vista» de verdad: la página dice si se ve, porque el canal en vivo sigue abierto con la pestaña detrás.
- **Un aviso por aventura** que reemplaza al anterior, y las jugadas seguidas de una persona se juntan 15 segundos: en un combate son decenas.
- **Solo Google, Mozilla, Apple y Microsoft:** la dirección la manda el navegador, así que el servidor no escribe a ninguna otra.
- **Un dispositivo por sesión:** cerrar la sesión borra sus avisos. Con la sesión caducada siguen llegando 30 días, porque al tocarlos se vuelve a entrar.
- **Sin atajos en el manifest:** llevan a sitios que ya están a un toque y solo pueden estar en un idioma.

**A revisar:**
- Nadie lo ha probado en un iPhone ni en un Android de verdad: los pasos están en el [doc 12 §3](12-app-en-el-celular.md#3-probarla-en-un-celular-de-verdad).
- Los 15 segundos para juntar jugadas y los 2 minutos entre sonidos.
- Una pantalla a la vista cuenta aunque no haya nadie delante.
- La invitación de la Mesa sale solo en pantallas táctiles, con Claude jugando o la mesa compartida.

**Estado:** implementada, sin probar en un celular real; pendiente de revisión (2026-12-17).

<a id="d35"></a>

## D35. Aventuras pre-hechas

**Contexto:** el usuario tiene aventuras publicadas, empezando por la caja de inicio de The One Ring, y quiere jugarlas en la app sin programar cada una. Hay un límite que manda sobre el diseño: el repositorio es público y producción se construye desde él, y los libros son contenido comprado, de uso personal. Ni su texto, ni un resumen que lo sustituya, ni sus mapas pueden entrar en git, en las pruebas ni en los documentos.

**Resolución** (peticiones del usuario, 2026-12-17). Cómo funciona y cómo convertir otra: [doc 13](13-aventuras-pre-hechas.md).

- **Un formato propio y una herramienta.** El formato `gme-adventure` (versión 1) separa lo que se lee en voz alta, lo que se descubre con cada tirada o acción y lo que solo sabe el GM. Sirve para The One Ring y para otros sistemas. `tools/pack-adventure.ts` revisa y empaqueta la carpeta. El repositorio trae una aventura de ejemplo inventada. La conversión de cada libro vive en `content-private/`.
- **Biblioteca por cuenta.** Subir, reemplazar en su sitio (las partidas siguen donde iban) y borrar (las partidas se quedan con lo descubierto). No se comparte: la mesa ve lo que va descubriendo.
- **Empezar desde la biblioteca**, en una campaña nueva o en una que ya existe, con los héroes del libro, los propios o una mezcla. Se encienden las reglas de aventura preparada ([D20](#d20)) y las listas empiezan con lo del libro.
- **Con Claude y sin Claude.** Sin Claude, la Mesa muestra la escena en curso, pide una cosa cada vez y abre lo que se descubre cuando la mesa marca cómo le fue. Con Claude, seis tools leen el plan y una escena cada vez, y las `tor_*` de siempre usan los combates, viajes y consejos del libro por su clave. Los dos comparten la posición y lo descubierto.
- **Lo del GM, nunca por defecto.** El navegador recibe el título, la sinopsis, la escena en curso y lo descubierto. Las notas del GM se piden aparte, tras un toque explícito, y solo las ve quien subió la aventura; lo mismo con Claude. Las pruebas lo comprueban endpoint por endpoint.
- **Mesas pequeñas.** Con menos héroes de los que pide el libro, los combates traen menos enemigos y los jefes se quedan debilitados. La historia no cambia. Se ve en la Mesa y se puede quitar antes o durante el combate.
- **Lo descubierto es una copia** en su propia tabla: va al feed y al diario, no se deshace al volver atrás y se queda aunque se borre la aventura.

**A revisar:**
- El reparto de enemigos en mesas pequeñas es una regla propia, no del libro: [doc 13 §5](13-aventuras-pre-hechas.md#5-mesas-pequeñas).
- La web solo deja ir a las salidas a la vista y a las escenas ya visitadas; Claude puede ir a cualquiera.
- Al fallar una pista se puede volver a intentar. Lo que se consiguió no se olvida.
- El formato no expresa todo: la actitud de un consejo según quién hable, la Sombra por Fechorías o un camino que depende de un resultado concreto de los dados. Esas reglas van en las notas del GM.
- Topes: 12 MB por archivo, 2 MB por imagen, 60 imágenes y 20 aventuras por cuenta, pensando en los 512 MB de memoria de producción.

**Base de datos:** dos tablas nuevas (`adventure_books`, `adventure_book_images`), una para lo descubierto (`adventure_reveals`) y la columna `adventures.book_id`. La posición en el libro va en `adventures.advanced`, así que vuelve con los puntos de retorno ([D24](#d24)).

**Estado:** implementada, pendiente de revisión (2026-12-17). Probada con la aventura inventada (API, MCP, web y e2e en ordenador y móvil) y, fuera del repositorio, con la conversión real de la caja de inicio, por MCP de principio a fin.

<a id="d37"></a>

## D37. GM en la web

**Contexto:** para jugar con Claude de GM había que abrir claude.ai con el conector ([doc 6](06-mcp.md)) y llevar la partida desde ese chat. El usuario quería que la app lo hiciera sola. [D2](#d2) había dejado para más adelante un narrador con la clave de cada usuario.

**Resolución** (respuestas del usuario, 2026-12-18: «Claude por API», «GM completo»). Cómo funciona, cómo se activa y cuánto cuesta: [doc 16](16-gm-en-la-web.md).

- **Por la API de Anthropic, con la clave del servidor.** Una variable, `ANTHROPIC_API_KEY`, y un tope de gasto al mes, `GM_MONTHLY_LIMIT_USD` (15 USD si no se pone), como la voz y las ilustraciones. Sin la clave, no aparece nada.
- **GM completo, con las tools del conector.** El servidor arma el mismo servidor MCP y le habla en memoria: no hay una segunda copia de las tools, y las nuevas llegan solas. Solo faltan las de buscar o crear campañas y empezar aventuras, porque cada sesión está atada a su aventura.
- **Un bucle propio sobre la API de Messages**, no Managed Agents: las tools tienen que correr dentro del servidor, junto a la base de datos. Claude Opus 5.5 con pensamiento adaptativo y esfuerzo medio, streaming, respaldo ante negativas (`fallbacks: "default"`), compactación a partir de 100 000 tokens y caché de una hora.
- **Un chat en la Mesa que ve toda la mesa.** Quien juega escribe; quien mira, lee. El chat dice qué está haciendo Claude y, si algo falla, por qué. La narración va al registro como siempre.
- **El dueño lo enciende por campaña**, en la página de la campaña, donde también se ve lo gastado este mes.
- **Un GM a la vez.** Mientras esté encendido, Claude por el conector solo puede leer esa campaña. Es la regla más simple de explicar, y la tarjeta de la campaña la cuenta.
- **En el registro firmado sale como Claude por MCP** (`mcpClient`), a nombre del dueño y con la sesión `gm-web:<aventura>`. Un tipo de actor nuevo habría tocado el enum de la base de datos y una docena de sitios para mostrar lo mismo.
- **Turnos en segundo plano, uno por aventura.** Lo que llega mientras piensa va en el turno siguiente; tras un reinicio, el turno queda interrumpido y se puede reintentar.

**A revisar:**
- Nadie lo ha probado con la API real: el coste del [doc 16 §2](16-gm-en-la-web.md#cuánto-cuesta) es un cálculo.
- El esfuerzo medio, los 16 000 tokens por respuesta, las 30 tools por turno y la compactación a los 100 000 tokens.
- Cada llamada reenvía la conversación entera, también lo que la compactación ya resumió. Funciona, pero la petición crece.
- El tope se mira antes de cada llamada, así que se puede pasar por una. El gasto es una estimación con los precios de lista.
- El idioma de Claude es el del dueño de la campaña, aunque cada jugador tenga el suyo.
- El chat va en orden de llegada, como un grupo de mensajes; lo que Claude narra está en el registro.

**Base de datos:** cuatro tablas nuevas (`gm_web_campaigns`, `gm_web_messages`, `gm_web_turns`, `gm_web_usage`), sin cambios en las que había.

**Estado:** implementada, sin probar con la API real; pendiente de revisión (2026-12-18). Probada con un Claude de mentira: API, web y e2e en ordenador y móvil.
