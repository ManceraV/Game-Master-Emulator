# 6. MCP: Claude como Game Master

La app expone un servidor MCP remoto en `<PUBLIC_URL>/mcp`. Con él, Claude puede hacer de Game Master en tus aventuras: consulta el oráculo, abre y cierra escenas, lleva las listas y escribe en el diario. Cada jugada que hace pasa por el mismo motor que la web y queda firmada en el registro como `mcpClient`. La Mesa la muestra en directo, porque se refresca cada 4 segundos mientras la pestaña está visible.

## 6.1 Conectar Claude

Primero necesitas una cuenta en la app y al menos una campaña creada desde la web.

**claude.ai o Claude Desktop**
1. Abre *Settings → Connectors → Add custom connector*.
2. Pon como URL `https://<tu-app>/mcp`. En el despliegue de Render es `https://<servicio>.onrender.com/mcp`.
3. Pulsa *Connect*. Se abre la app: inicia sesión si hace falta y pulsa **Permitir** en la página de consentimiento.
4. En una conversación, activa el conector y pide, por ejemplo: «Haz de Game Master de mi aventura». El prompt `run_session` hace lo mismo con la guía completa.

**Claude Code**
```bash
claude mcp add --transport http gme https://<tu-app>/mcp
# en desarrollo, con `pnpm dev`:
claude mcp add --transport http gme http://localhost:5173/mcp
```
Al usarlo por primera vez (o desde `/mcp`), Claude Code abre el navegador para el consentimiento.

La URL tiene que ser exactamente `<PUBLIC_URL>/mcp`: el token se emite para ese recurso. En desarrollo es `http://localhost:5173/mcp`, que pasa por el proxy de Vite. Si usas `:3000` directamente, el token no sirve.

Para desconectar una app, ve a **Ajustes → Apps conectadas → Desconectar**. Eso revoca todos sus tokens al momento.

Si la campaña tiene encendido el **GM de la app** ([D37](04-decisiones-abiertas.md#d37), [doc 16](16-gm-en-la-web.md)), por aquí Claude solo puede leerla: las tools que cambian algo responden con un error que le pide al dueño apagarlo. Así nunca hay dos GM a la vez.

## 6.2 Tools

| Tool | Qué hace |
|------|----------|
| `how_to_gm` | Explica el método para dirigir con el emulador. También está como recurso `gme://guide` y como prompt `run_session` |
| `list_campaigns` | Lista campañas y aventuras con su id, estado, Caos y número de escenas |
| `get_adventure_state` | Devuelve la fase, el Caos, la escena abierta, los resúmenes de escenas anteriores, los hilos y personajes (con línea, id y notas), los PJ, los marcadores, las escenas programadas, los Puntos de Peligro, la sesión, la voz de cada personaje (`voiceCast`), los últimos eventos explicados y el siguiente paso sugerido |
| `read_journal` | Lee el diario de la aventura, con el id de cada nota |
| `create_campaign` | Crea una campaña con su primera aventura: genérica (sistema, géneros y PJ) o de The One Ring (`ruleset: "tor-strider"`) |
| `start_adventure` | Empieza la siguiente aventura. Por defecto cierra la activa y arrastra listas y Caos |
| `update_adventure` | Renombra, cierra (`completed`) o reabre (`active`) una aventura |
| `read_events` | Lee el registro hacia atrás (`before`, `limit`), con el id de cada evento: para resumir la sesión anterior o encontrar qué corregir |
| `retcon` | Anula una jugada equivocada sin borrarla (ver doc 5, «Retcon») |
| `gm_backtrack` | Vuelve a un punto anterior y deja la partida como estaba ([D24](04-decisiones-abiertas.md#d24)). Con `preview: true` solo dice qué se desharía |
| `gm_correction` | Anota una corrección de la mesa o la da por resuelta. Las pendientes salen en el estado y en cada resultado hasta que se atienden |
| `add_player_character` / `update_player_character` / `remove_player_character` | PJ de las campañas genéricas. En The One Ring responden 409: los héroes van con `tor_*` |
| `edit_journal_note` / `delete_journal_note` | Cambia o borra una nota del diario (las propias; quien creó la campaña, todas) |
| `mythic_list_meaning_tables` | Lista las tablas de significado y las que se usan por defecto en el idioma del usuario |
| `mythic_ask_fate_question` | Hace una pregunta de sí o no con una probabilidad. Si salta un evento aleatorio, lo incluye |
| `mythic_random_event` | Genera un evento aleatorio: foco, elemento de lista y dos palabras |
| `mythic_meaning` | Da dos palabras de inspiración (`actions`, `descriptions` o el id de una tabla) |
| `mythic_start_first_scene` | Abre la primera escena con una de cuatro estrategias: `idea`, `randomEvent`, `meaning` o `fourW` |
| `mythic_test_scene` | Abre la siguiente escena: comprueba si sale como se esperaba, alterada o interrumpida. Con `useLists` cambia antes las listas en uso |
| `mythic_scene_adjustment` | Da cambios concretos para una escena alterada |
| `mythic_end_scene` | Cierra la escena con un resumen, indica si los PJ tuvieron el control (Caos ±1) y aplica cambios en las listas. Con `trackProgress` anota avances de los marcadores, y con `keyedCounters` sube o baja los contadores de las escenas programadas |
| `mythic_update_list` | Crea, refuerza o quita un hilo o un personaje. Con `everywhere`, lo quita de todas las listas y no solo de la que está en uso |
| `mythic_lists` | Lleva varias listas por tipo: crear, usar, renombrar o quitar una lista, y mover o copiar elementos entre ellas |
| `mythic_edit_list_entry` | Renombra un hilo o un personaje, o guarda notas sobre él |
| `mythic_roll_on_list` | Elige al azar una entrada de una lista |
| `mythic_npc_behavior` | Comprueba si un PNJ hace lo que se espera |
| `mythic_npc_statistic` | Sugiere el valor de una estadística de un PNJ a partir del esperado y una probabilidad |
| `mythic_set_chaos` | Cambia el Caos a mano, con un motivo que queda en el registro |
| `mythic_track` | Abre un marcador de progreso sobre un hilo (10, 15 o 20 puntos) o lo quita |
| `mythic_track_progress` | Anota un avance (+2) o un Punto crítico en un marcador durante la escena |
| `mythic_discovery_check` | Prueba de descubrimiento de un marcador: «¿Se descubre algo?», nunca por debajo de 50/50 |
| `mythic_keyed_scene` | Crea, dispara a mano, da por ocurrida o quita una escena programada |
| `mythic_spend_peril_point` | Gasta un Punto de Peligro para salvar al PJ, con una nota de lo que cambia |
| `mythic_session` | Empieza o termina una sesión de juego; al empezar, repone los Puntos de Peligro si el ajuste lo pide |
| `roll_dice` | Tira los dados del RPG con notación estándar (`1d20+5`, `4d6kh3`…) |
| `add_journal_note` | Escribe una nota en el diario. Se asocia a la escena abierta |
| `gm_narrate` | Publica una narración en la Mesa para leerla en voz alta, con marcas de pausa y estilo (`[pausa]`, `[susurro]`…) y de quién habla (`[voz: Nombre]`, `[narrador]`). No tira dados ni cambia la partida. Con `cast`, elige el tipo de voz de los personajes que hablan por primera vez. Con `replaces`, sustituye a una narración anterior que la mesa corrigió. Ver [doc 8](08-voz-del-gm.md) |
| `gm_illustrate` | Encarga a un servicio de imágenes que pinte un momento clave. Responde al instante; la imagen aparece sola en la Mesa y en el diario, y `read_journal` dice cómo fue. Los personajes con retrato que se nombran van con él; `portraits` los elige a mano. Con `imageUrl`, en vez de encargarla guarda la que Claude hizo con otro conector, como [Higgsfield](10-ilustraciones.md#usar-tu-plan-de-higgsfield-desde-claude). Ver [doc 10](10-ilustraciones.md) |
| `read_chronicle` | La aventura como libro ([doc 14](14-cronica.md)): sin `scene`, la lista de capítulos y cuáles tienen versión escrita; con `scene`, todo lo jugado en ella, en orden, y su versión escrita si la hay |
| `gm_write_chapter` | Reescribe una escena como capítulo de novela, solo si la mesa lo pide. Se ve al momento en la crónica; lo jugado se conserva y la mesa elige qué versión se lee. Con `overwrite`, reemplaza un capítulo escrito a mano |
| `library_list` | La biblioteca de aventuras de la cuenta ([doc 13](13-aventuras-pre-hechas.md)). `create_campaign` y `start_adventure` empiezan una con `book: {bookId, pregens}` |
| `book_outline` / `book_scene` / `book_lookup` | El plan de la aventura del libro, una escena entera con lo del GM o una ficha por clave. Solo con la cuenta que subió la aventura |
| `book_move` / `book_reveal` | Apunta en qué escena están; enseña a la mesa una pista (con lo que salió), una carta, una tabla o un combate |
| `gm_portrait` | Encarga el retrato de un personaje de la mesa, para que se parezca de una ilustración a otra. Con `replace`, lo repinta. También admite `imageUrl`. `get_adventure_state` → `portraits` dice quién tiene. Ver [doc 10 §2](10-ilustraciones.md#2-retratos) |

Cada resultado empieza con una frase legible: la explicación de cada evento en el idioma del usuario. Le sigue un JSON con los eventos (`id` para un retcon, `explanation` para el usuario, `interpretation` con pistas en inglés para el modelo, `value`) y un estado resumido con `nextStep`. El estado solo trae lo que pudo cambiar: los medidores de los héroes, el viaje o el combate en curso y, si la jugada las toca, las listas. Las hojas completas y lo ya sabido se piden con `tor_get_company` y `get_adventure_state`; repetirlos en cada tirada llenaba la conversación de Claude. Los errores de reglas, como cerrar una escena que no está abierta, llegan como resultado con `isError` y no como fallo del protocolo, para que el modelo pueda corregirse.

**Cómo añadir tools de otro sistema** (por ejemplo, The One Ring): crea `apps/api/src/modules/mcp/tools/<sistema>.ts` exportando un `McpToolModule` y añádelo a `TOOL_MODULES` en `tools/index.ts`. Las reglas están en la cabecera de ese archivo: prefijo del sistema en los nombres, entradas Zod y llamadas a los casos de uso; nunca se escribe en la base de datos por otro camino.

## 6.3 Flujo OAuth

La app es su propio servidor de autorización OAuth 2.1 ([D10](04-decisiones-abiertas.md)):

| Ruta | Para qué |
|------|----------|
| `GET /.well-known/oauth-protected-resource/mcp` (y sin `/mcp`) | Metadatos del recurso (RFC 9728): `resource = <PUBLIC_URL>/mcp` y el servidor de autorización |
| `GET /.well-known/oauth-authorization-server` | Metadatos del servidor (RFC 8414) |
| `POST /oauth/register` | Registro dinámico de clientes (RFC 7591). Todos son públicos (`token_endpoint_auth_method: none`) |
| `GET /oauth/authorize` | Valida la petición y redirige a la página `/oauth/consent` de la SPA. Si no hay sesión, la SPA manda antes al login con `next` |
| `GET` y `POST /api/v1/oauth/consent` | Información del cliente y decisión del usuario (sesión + control de `Origin`) |
| `POST /oauth/token` | `authorization_code` con PKCE y `refresh_token` con rotación |
| `POST /mcp` | Streamable HTTP sin estado. Exige `Authorization: Bearer`; sin token responde 401 con `WWW-Authenticate: Bearer resource_metadata="…"`. `GET` y `DELETE` responden 405 |
| `GET` y `DELETE /api/v1/me/connected-apps[/:grantId]` | «Apps conectadas» en Ajustes |

## 6.4 Seguridad

- **PKCE S256 obligatorio.** Sin él, la autorización vuelve al cliente con `invalid_request`.
- **Redirect URIs:** se comparan de forma exacta con las registradas y solo se aceptan `https://` o `http://` de loopback (`localhost`, `127.0.0.1`, `[::1]`). Si el cliente o la redirect URI no son válidos, se responde 400 y no se redirige a ningún sitio.
- **Códigos:** valen para un solo uso, durante 60 segundos, y se borran al canjearlos aunque el canje falle. También se comprueba que la redirect URI y el cliente coincidan.
- **Tokens:** son opacos y en la base de datos solo se guarda su SHA-256. El de acceso dura 1 hora y el de refresco 30 días. Cada refresco rota el token; si reaparece uno ya usado, se revoca la autorización entera y todos sus tokens.
- **Audiencia:** el parámetro `resource`, si llega, tiene que ser `<PUBLIC_URL>/mcp` (si no, `invalid_target`). El token queda ligado a ese recurso.
- **Alcance:** un único scope, `gme:play`. Un token solo llega a las campañas de su usuario, con las mismas comprobaciones que REST: lo ajeno responde `NOT_FOUND`. Las tools no borran campañas ni tocan la cuenta.
- **Límites:** 30 peticiones por minuto en `/oauth/register`, `/oauth/authorize` y `/oauth/token`.
- **Auditoría:** se registran `mcpAuthorized` y `mcpRevoked`. Los códigos y tokens caducados se limpian cada hora.
- **Constantes:** las duraciones están en código (`apps/api/src/modules/mcp/oauth.ts`), no en la configuración.

Queda pendiente: no hay CORS en `/.well-known` ni en `/oauth/token`, así que los clientes que corren en el navegador, como MCP Inspector en modo web, no funcionan; claude.ai y Claude Code no lo necesitan. Tampoco hay endpoint de revocación (RFC 7009): se revoca desde Ajustes.
