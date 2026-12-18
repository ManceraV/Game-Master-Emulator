# 1. Arquitectura

## 1.1 Alcance

**Qué es:** un Game Master emulado y agnóstico de sistema. El usuario juega su RPG (D&D, Cthulhu, Blades, uno propio…) con su propio reglamento, y la aplicación hace de GM siguiendo las mecánicas de Mythic: preguntas de sí/no con probabilidades, Factor de Caos, Eventos Aleatorios, Meaning Tables, escenas, listas de hilos y personajes, y diario de aventura.

**v1 incluye:** cuentas de usuario; campañas por sistema de rol; onboarding guiado; la mesa de juego; diario; explicación de cada resolución; un servidor MCP para IAs; todas las reglas centrales del libro y las variantes del capítulo *Variations* que son mecánicas (sabores de caos, Thread Progress Track, Keyed Scenes, Peril Points, aventuras preparadas, listas múltiples).

**Fuera de v1:** hojas de personaje específicas de cada sistema (se prepara el punto de extensión, §1.10), integración con *The Adventure Crafter*, apps móviles nativas, voz.

## 1.2 Principios

1. **El motor es puro.** Las reglas viven en un paquete sin IO, con el RNG inyectado: se puede probar, reproducir y explicar.
2. **Las tiradas solo ocurren en el servidor** y quedan en un registro de solo escritura. Ni la UI ni una IA pueden inventarse un resultado; las tiradas manuales con dados físicos se marcan como tales.
3. **Cada resultado trae su porqué**: una traza estructurada que la web y el MCP presentan.
4. **Monolito modular.** Un solo backend desplegable, con fronteras de módulo dentro del código y no por red.
5. **Paridad web/MCP.** Las rutas HTTP y las tools MCP llaman a los mismos casos de uso; no hay lógica de juego duplicada.

## 1.3 Vista general

```mermaid
flowchart LR
  subgraph Clientes
    W[Navegador · SPA React]
    AI[Cliente IA · Claude, etc.]
  end
  subgraph Servidor["Servidor (un despliegue)"]
    P[Caddy · TLS 1.3, HSTS, HTTP/3]
    subgraph API["apps/api · Fastify"]
      R[REST /api/v1]
      M[MCP /mcp · Streamable HTTP]
      A[Auth + OAuth 2.1]
      UC[Casos de uso por módulo]
    end
    E[(packages/engine · puro)]
    DB[(PostgreSQL)]
  end
  W -- HTTPS --> P
  AI -- HTTPS + Bearer --> P
  P --> R & M & A
  R --> UC
  M --> UC
  UC --> E
  UC --> DB
```

## 1.4 Stack propuesto

| Capa | Elección | Por qué / alternativa |
|------|----------|-----------------------|
| Lenguaje | TypeScript estricto en todo el repo | Un lenguaje para web, API, motor y MCP; el SDK oficial de MCP más maduro es el de TS. |
| Monorepo | pnpm workspaces + Turborepo | Caché de builds y tareas por paquete. Alternativa: Nx (más potente, más pesado). |
| Runtime | Node 26 LTS | Node 20 llegó a fin de vida en abril de 2026 y el toolchain actual ya no lo soporta. Node 25+ ya no trae corepack: pnpm se instala con `npm i -g pnpm`. |
| Web | React + Vite, TanStack Router + Query, Tailwind CSS, Radix UI (vía shadcn/ui), i18next | Es una SPA detrás de login: el SSR de Next.js no aporta mucho y complica la CSP. |
| API | Fastify + Zod + OpenAPI generado desde los esquemas | Contrato explícito y versionable, útil para clientes futuros (móvil, bots de Discord). Alternativa: tRPC (menos código, pero acopla el cliente a TS). Ver [D5](04-decisiones-abiertas.md#d5). |
| Base de datos | PostgreSQL 17+ con Drizzle ORM y drizzle-kit | SQL explícito, buen tipado, migraciones versionadas. En desarrollo y tests, PGlite con las mismas migraciones; en CI, los tests también contra Postgres 17 ([D11](04-decisiones-abiertas.md#d11)). |
| Auth | `arctic` + `jose` + sesiones propias en Postgres | Login con Google y Discord con PKCE. El servidor OAuth para MCP será propio (fase 2). Se descartó Better Auth: ver [D10](04-decisiones-abiertas.md#d10). |
| MCP | `@modelcontextprotocol/sdk` (TS), transporte Streamable HTTP | Montado en la misma API, así comparte casos de uso, auth y base de datos. |
| Tiempo real | SSE: un canal por campaña que avisa de que algo cambió | Hecho ([D23](04-decisiones-abiertas.md#d23)). No lleva datos; las lecturas y las escrituras siguen yendo por REST. |
| Pruebas | Vitest, fast-check, Playwright | Unitarias, de propiedades y estadísticas en el motor; e2e en la web. |
| Observabilidad | pino (logs JSON sin PII) + OpenTelemetry | Trazas por petición, también en las llamadas MCP. |
| Infra | Docker Compose: `caddy` + `api` (sirve también la SPA) + `postgres` | Un VPS basta para empezar. Ver [D6](04-decisiones-abiertas.md#d6). |

## 1.5 Estructura del monorepo

```
GameMasterEmulator/
├─ apps/
│  ├─ web/                 # SPA: onboarding, mesa de juego, diario, ajustes
│  └─ api/                 # Fastify: REST, MCP, auth, sirve la SPA en producción
│     └─ src/modules/
│        ├─ identity/      # usuarios, sesiones, tokens, clientes OAuth
│        ├─ campaigns/     # campañas, aventuras, PJ, ajustes de reglas
│        ├─ play/          # oráculo: preguntas, eventos, escenas, listas, tracks
│        ├─ journal/       # diario y notas
│        ├─ content/       # packs de Meaning Tables, perfiles de sistema, glosario
│        ├─ mcp/           # adaptador MCP: tools, resources y prompts → casos de uso
│        └─ audit/         # registro de seguridad
├─ packages/
│  ├─ engine/              # motor de reglas puro (doc 2)
│  ├─ contracts/           # esquemas Zod compartidos: API, MCP, eventos
│  ├─ db/                  # esquema Drizzle, migraciones, seeds
│  ├─ content/             # glosario de reglas es/en, tablas originales, perfiles de sistema
│  └─ ui/                  # design system (tokens, componentes)
├─ tools/                  # scripts de desarrollo (p. ej. generar el pack privado mythic-2e)
├─ content-private/        # packs con contenido del libro; fuera de git (D1)
├─ infra/                  # docker-compose, Caddyfile, Dockerfiles
├─ docs/
└─ tsconfig.base.json, eslint.config.js, .prettierrc.json   # configuración compartida en la raíz
```

Regla de dependencias (la impone `eslint-plugin-boundaries` o `dependency-cruiser`):

- `engine` no depende de nada del repo.
- `contracts` depende de `zod` y de `engine`, solo para constantes y tipos, para no duplicar enumeraciones como las probabilidades.
- `apps/*` pueden depender de `packages/*`; nunca al revés.
- Dentro de `api`, un módulo solo usa otro a través de su interfaz pública (`modules/x/index.ts`).

## 1.6 Backend: monolito modular

Cada módulo tiene cuatro capas:

```
routes/       adaptador HTTP (validación Zod, auth, serialización)
application/  casos de uso: askFateQuestion, testExpectedScene, endScene…
domain/       llamadas al motor + invariantes del módulo
infra/        repositorios Drizzle
```

El adaptador MCP (`modules/mcp`) es un adaptador más, igual que `routes/`: traduce una tool a un caso de uso.

**Estado en la fase 1:** los módulos todavía son planos. `routes.ts` es el adaptador HTTP y `service.ts` reúne los casos de uso con sus consultas Drizzle; `play` añade `adventures.ts`, `ledger.ts` y `signer.ts`. Lo que comparten varios módulos (`campaigns/access.ts`, `identity/actor.ts`) se importa directamente. Las capas se separarán cuando un módulo crezca lo bastante, a más tardar al llegar el MCP.

Esto garantiza la paridad. Por ejemplo, `askFateQuestion`:

1. Autoriza (el usuario o token puede jugar en esta aventura).
2. Carga el estado de la aventura con su `version`.
3. Llama al motor con un RNG CSPRNG.
4. En **una sola transacción**: inserta el `oracle_event` (con hash encadenado, §1.8.2), aplica efectos de estado y sube `version`.
5. Devuelve `{ value, rolls, trace, eventId, hash }`.

**Concurrencia:** cada jugada bloquea la fila de la aventura con `SELECT … FOR UPDATE` durante su transacción, así dos pestañas, o la IA y el humano, se ponen en cola en vez de pisarse. `version` sube con cada jugada y viaja en el estado, para que el cliente sepa si lo que ve está desfasado. **Reintentos:** las jugadas aceptan la cabecera `Idempotency-Key`. Un reintento con la misma clave devuelve la respuesta guardada sin volver a tirar; con otro cuerpo da 422, y si la primera petición sigue en curso, 409.

## 1.7 Modelo de datos

Jerarquía: **Usuario → Campaña → Aventura → Escena → Evento del oráculo**. Un *one-shot* es una campaña de tipo `one_shot` con una sola aventura. En Mythic, el Factor de Caos y las listas pertenecen a la aventura y se pueden arrastrar a la siguiente; los hilos y personajes son entidades de campaña.

La columna **Fase** indica cuándo se crea cada tabla; las de la fase 1 ya existen en `packages/db/migrations`.

| Tabla | Campos clave | Fase |
|-------|--------------|------|
| `users`, `accounts`, `sessions` | Propias ([D10](04-decisiones-abiertas.md#d10)). `accounts(user_id, provider, provider_account_id)` vincula Google y/o Discord a un usuario. `sessions` guarda solo el SHA-256 del token, más `expires_at` y `revoked_at`. `users.muted_notices` son los avisos que la persona apagó ([D34](04-decisiones-abiertas.md#d34)). | 1 |
| `push_subscriptions` | Avisos en el celular ([D34](04-decisiones-abiertas.md#d34)): `session_id` (uno por sesión, se borra con ella), `endpoint` (único), `p256dh, auth`, `created_at`. No va en la copia diaria | 3 |
| `rpg_systems` | `id, name, genre_tags[], is_custom, owner_id?, profile_id?`. En la fase 1 los sistemas son contenido (`@gme/content`) y la campaña guarda su id como texto. | 4 |
| `campaigns` | `id, owner_id, title, kind (one_shot/adventure/campaign), rpg_system, genres[], rule_settings jsonb, suggested_meaning_tables[], locale, archived_at`, `voices jsonb` (reparto de voces, [D27](04-decisiones-abiertas.md#d27)) | 1 |
| `campaign_members` | `campaign_id, user_id, role (owner/player/viewer)`: preparado para juego en grupo | 1 |
| `player_characters` | `id, campaign_id, name, concept, notes, controlled_by` | 1 |
| `adventures` | `id, campaign_id, number, title, status, chaos_factor, rule_overrides jsonb, last_focus_choice_window, next_seq, head_hash, version`. `next_seq` y `head_hash` son la cabeza de la cadena del registro (§1.8.2). `advanced jsonb` guarda las reglas avanzadas: marcadores, escenas programadas, Puntos de Peligro y sesión ([D19](04-decisiones-abiertas.md#d19)). | 1 |
| `elements` | `id, campaign_id, kind (thread/character/feature), name, notes, status (active/closed)` | 1 |
| `lists` | `id, adventure_id, kind, label, is_default, slots jsonb`. Hasta 8 por tipo ([D22](04-decisiones-abiertas.md#d22)); la que está en uso, en `adventures.advanced`. Los 25 huecos (`element_id?`, `crossed_out`) van en un jsonb porque siempre se leen y escriben juntos. | 1 |
| `scenes` | `id, adventure_id, number, expected_text, test_roll, type (first/expected/altered/interrupt), alteration jsonb, summary, pc_in_control, chaos_before, chaos_after, started_at, ended_at, undone_at`. Las escenas deshechas se quedan con `undone_at`, para que sus eventos sigan apuntando a algo | 1 |
| `adventure_checkpoints` | `adventure_id, seq, end_seq, state jsonb, created_at`. Cómo estaba la partida antes de las jugadas `seq`…`end_seq`, para volver atrás ([D24](04-decisiones-abiertas.md#d24)). Se guardan los últimos 150 por aventura. | 3 |
| `oracle_events` | `id, adventure_id, scene_id?, seq, kind, actor_type (user/mcp_client), actor_id, input jsonb, value jsonb, trace jsonb, rolls jsonb, roll_source (server/manual), engine_version, content_versions jsonb, prev_hash, hash, signature, retcon_of?, created_at`. **Solo inserción.** | 1 |
| `journal_entries` | `id, adventure_id, scene_id?, author_id, body, linked_event_ids[]` | 1 |
| `illustrations` · `illustration_images` | Ilustraciones ([D26](04-decisiones-abiertas.md#d26)): `id, adventure_id, scene_id?, event_id?, author_id, source, caption, description, style?, shape, status (pending/ready/failed), error?, service?, model?, width?, height?, portrait_ids[], portraits_sent, started_at`. Sin `service`, la subió la mesa. Los bytes van aparte (`illustration_id, mime, image`) para no cargarlos al listar. `image_usage` cuenta las del mes | 3 |
| `portraits` · `portrait_images` | Retratos ([D29](04-decisiones-abiertas.md#d29)), uno por personaje: `id, campaign_id, player_character_id? o element_id?, author_id?, source, description, style?, status, error?, service?, model?, width?, height?, started_at, image_at?`. Los bytes van aparte, como en las ilustraciones | 3 |
| `content_packs` / `meaning_tables` | `content_packs(id, owner_id?, name, version, locale, source, visibility)` · `meaning_tables(id, pack_id, family, columns jsonb)`. En la fase 1 los packs son archivos: los originales vienen en `@gme/content` y el privado se lee de `content-private/` al arrancar. | 4 |
| `api_tokens`, `oauth_clients`, `oauth_grants` | Tokens con hash, scopes y restricción opcional a una campaña | 2 |
| `audit_log` | Eventos de seguridad: login, emisión y revocación de tokens, cambios de permisos | 1 |
| `idempotency_keys` | `user_id, key, request_hash, status_code, response jsonb, created_at`. Guarda la respuesta de cada jugada con `Idempotency-Key` durante 24 h, para que un reintento no tire los dados dos veces. | 1 |

El estado (CF, listas, escena actual) vive en tablas normales para leerlo rápido; `oracle_events` es el historial auditable. No es *event sourcing* completo, porque no hace falta reconstruir el estado desde los eventos. Corregir algo (deshacer una tirada) **no borra**: inserta un evento `retcon` que referencia al anterior, o un `backtrack` que deshace todo desde un punto y restaura el estado que se guardó entonces ([D24](04-decisiones-abiertas.md#d24)).

## 1.8 Seguridad

### 1.8.1 Transporte: protección contra MITM y modificación de paquetes

Lo que pides (confidencialidad e integridad de lo que viaja entre cliente y servidor) lo da **TLS 1.3** bien configurado:

- TLS 1.3 cifra con AEAD (AES-GCM / ChaCha20-Poly1305): un paquete modificado en tránsito no pasa la verificación y se descarta. El certificado autentica al servidor, y eso es lo que impide el MITM.
- Configuración: Caddy con certificados automáticos (ACME), **solo TLS 1.3** (o 1.2+ si hace falta compatibilidad), redirección HTTP→HTTPS, **HSTS** `max-age=63072000; includeSubDomains; preload` e inscripción en la lista de preload.
- Cookies de sesión `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax`.
- Cabeceras: CSP estricta con nonces (sin `unsafe-inline`), `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictiva, COOP/CORP. SRI en los assets.

**Por qué no propongo una capa de cifrado propia encima de TLS en el navegador:** el JavaScript que haría ese cifrado lo entrega el mismo servidor por el mismo canal. Un atacante capaz de romper TLS podría sustituir ese JS, así que la capa extra no sube la barrera y añade un protocolo criptográfico propio que mantener. Las protecciones que sí aportan algo más allá de TLS son las de §1.8.2 y §1.8.6.

### 1.8.2 Integridad de las tiradas (registro verificable)

Esto es lo que aporta valor además de TLS, sobre todo con IAs:

- Cada `oracle_event` guarda `hash = SHA-256(prev_hash ‖ JSON canónico del evento)` y una **firma Ed25519** del servidor. Cualquier alteración posterior, inserción o borrado rompe la cadena.
- La base de datos refuerza el "solo inserción" con un trigger que rechaza `UPDATE`, `DELETE` y `TRUNCATE`. La única excepción es el borrado de una campaña o de la cuenta, que activa `gme.allow_purge` solo dentro de su transacción. Más adelante se puede sumar un rol de base de datos sin esos permisos.
- La cabeza de la cadena (`next_seq`, `head_hash`) vive en la fila de la aventura y se bloquea con `FOR UPDATE`, así dos jugadas simultáneas no pueden encadenarse sobre el mismo hash.
- Formato: `hash = SHA-256(prev_hash ‖ "\n" ‖ JSON canónico del evento)`, con 64 ceros como `prev_hash` del primer evento, y `firma = Ed25519("gme-oracle-event/v1:" ‖ hash)`. La implementación de referencia y el verificador están en `packages/contracts/src/ledger.ts`.
- **Exportación verificable:** el usuario descarga el log de la aventura (`GET /api/v1/adventures/:id/log`, formato `gme-oracle-log/v1`) con la clave pública y lo verifica sin conexión con `pnpm verify-log <archivo>`, o en la propia UI.
- Con IAs: cuando una IA narra "saqué un 87 en la Fate Chart", la web muestra ese resultado con un distintivo de **verificado** si existe en el registro. Una IA no puede fabricar una tirada que pase por verificada.
- Opcional para juego en grupo: tiradas *commit-reveal* (el servidor publica el hash de su semilla antes de tirar y la revela después), para que ningún jugador sospeche del servidor.

### 1.8.3 Autenticación

- **Solo Google y Discord** ([D8](04-decisiones-abiertas.md#d8)) mediante OAuth 2.0 / OIDC con PKCE y `state`. Con Google se valida el `id_token` (firma, `aud`, `iss`, `nonce`). No se guardan contraseñas: la 2FA y la recuperación de cuenta quedan en manos del proveedor.
- Los tokens de acceso de los proveedores no se guardan salvo que haga falta. Si se guardan, van cifrados por columna (§1.8.6).
- Limitación de intentos en los endpoints de auth. Rotación del ID de sesión al iniciar sesión. Lista de sesiones activas con revocación.

### 1.8.4 Autorización

- Roles por campaña (`owner`, `player`, `viewer`). La comprobación se hace en la capa de **casos de uso**, no solo en las rutas, así cubre también el MCP.
- Todo acceso a datos filtra por pertenencia. Como defensa adicional opcional: Row-Level Security en Postgres con `app.user_id` por transacción.
- Suite de tests de autorización: cada caso de uso se prueba con un usuario ajeno y debe fallar.

### 1.8.5 MCP

- Nuestra API actúa como **servidor de autorización** propio. Claude pide autorización, el usuario inicia sesión con Google o Discord, da su consentimiento y la API emite su propio token. Los tokens de los proveedores nunca llegan a Claude.
- **OAuth 2.1 con PKCE** según la especificación de autorización de MCP: metadatos de recurso protegido, tokens de audiencia restringida (RFC 8707), de vida corta y con refresh rotativo.
- **Scopes:** `campaigns:read`, `play:write`, `journal:write`. El usuario puede limitar un cliente a una sola campaña.
- Pantalla de consentimiento que muestra qué cliente pide qué. Panel "Aplicaciones conectadas" para revocar.
- Cada evento registra qué cliente lo generó (`actor_type = mcp_client`).
- No se exponen operaciones destructivas por MCP (borrar campaña o cuenta).
- **Inyección de prompts:** el texto del usuario que vuelve a la IA (notas, diario) va en campos de datos marcados y nunca en las instrucciones del prompt del servidor.
- Límites de frecuencia por token.

### 1.8.6 Datos en reposo

- Volumen de base de datos cifrado por el proveedor (Neon) y copias de seguridad en un repositorio privado, sin cifrado propio ([doc 11](11-copias-de-seguridad.md)).
- Cifrado a nivel de columna (AES-256-GCM con *envelope encryption*; clave maestra en KMS o secreto del entorno) para secretos: tokens de terceros y, si se adopta, API keys de LLM del usuario ([D2](04-decisiones-abiertas.md#d2)).
- El cifrado de extremo a extremo de notas y diario se trata en [D4](04-decisiones-abiertas.md#d4).

### 1.8.7 Higiene de la aplicación

- Validación con Zod en cada borde (HTTP, MCP, importación de packs) y límites de tamaño.
- Consultas parametrizadas (Drizzle). Markdown sanitizado (`rehype-sanitize`).
- Direcciones que manda el navegador para los avisos ([D34](04-decisiones-abiertas.md#d34)): solo HTTPS hacia los servicios de Google, Mozilla, Apple y Microsoft, sin seguir redirecciones y con plazo. Los avisos van cifrados para el navegador (RFC 8291).
- CSRF: cookie `SameSite=Lax` y, en toda mutación bajo `/api/`, la cabecera `Origin` tiene que coincidir con `PUBLIC_URL`. Los cuerpos son JSON, así que una petición de otro sitio necesitaría un preflight CORS que no se autoriza. No hace falta token CSRF.
- Secretos fuera del repo. `pnpm audit` y CodeQL en CI (§1.11); las dependencias se actualizan a mano, sin Dependabot. Logs sin PII.
- Objetivo: **OWASP ASVS nivel 2**. Exportación y borrado de cuenta.

## 1.9 MCP: el GM para IAs

**Para qué:** cuando a una IA se le pide hacer de DM, usa este servidor como oráculo. Así las resoluciones siguen Mythic, quedan en la campaña del usuario y son auditables. La IA narra; el motor decide.

**Transporte:** Streamable HTTP en `https://<host>/mcp`, con OAuth (§1.8.5). Para clientes que solo hablan stdio se publica un puente opcional (`packages/mcp-bridge`) que reenvía al servidor remoto con un token personal.

### Tools

| Tool | Tipo | Hace |
|------|------|------|
| `list_campaigns` | lectura | Campañas y aventuras del usuario |
| `get_adventure_state` | lectura | CF, escena actual, listas, tracks, keyed scenes y últimos eventos |
| `ask_fate_question` | escritura | `{question, odds, method?, asRpgRule?}` → respuesta, tirada, evento aleatorio y traza |
| `generate_random_event` | escritura | `{context, focus?}` (focus solo si la política lo permite) |
| `roll_meaning` | escritura | `{table}` → par de palabras |
| `list_meaning_tables` | lectura | Tablas disponibles con su descripción |
| `start_first_scene` | escritura | `{strategy: idea / randomEvent / meaning / 4w, idea?}` |
| `test_expected_scene` | escritura | `{expectedScene}` → esperada / alterada / interrumpida, con su generación |
| `roll_scene_adjustment` | escritura | Tabla de ajuste de escena |
| `end_scene` | escritura | `{summary, pcInControl, listUpdates[], counterUpdates[]}` → nuevo CF y disparos |
| `update_list` | escritura | Añadir, reforzar o quitar hilos y personajes |
| `roll_on_list` | escritura | `{list}` |
| `npc_behavior` / `npc_statistic` | escritura | §2.8 |
| `mythic_track` / `mythic_track_progress` / `mythic_discovery_check` | escritura | §2.9 |
| `mythic_keyed_scene` | escritura | §2.10 |
| `mythic_spend_peril_point` / `mythic_session` | escritura | §2.11 |
| `append_journal` | escritura | Añade narración al diario |
| `explain_rule` | lectura | `{ruleId}` → explicación del catálogo §2.13 |

Cada tool declara `inputSchema` y `outputSchema` (desde `packages/contracts`) y sus *annotations* (`readOnlyHint`, `idempotentHint`). La respuesta lleva `structuredContent` con `{value, rolls, trace, eventId, hash}` y un texto corto con la explicación, para que la IA la muestre al jugador.

### Resources

- `gme://adventures/{id}/state`
- `gme://adventures/{id}/journal`
- `gme://rules/{ruleId}`

### Prompts

- **`game_master`**: instrucciones para llevar el bucle de Mythic. Seguir las expectativas cuando no hay duda importante; preguntar al oráculo cuando la hay, eligiendo y justificando la probabilidad; **no inventar tiradas jamás**; ofrecer al jugador cambiar la probabilidad; mostrar la explicación; cerrar cada escena con su contabilidad.
- **`start_adventure`** y **`end_scene_bookkeeping`**: guiones para esos momentos.

Ejemplo de turno:

> **Jugador:** "Fuerzo la puerta de la cripta. ¿Hay alguien dentro?"
> **IA** → `ask_fate_question({question:"¿Hay alguien dentro de la cripta?", odds:"Likely"})`
> **Servidor** → `Sí · d100=23 ≤ 65 (Likely, CF 5) · sin evento · evt_…`
> **IA:** "Sí (Likely con Caos 5 da 65 %; salió 23). Entre las sombras, una figura encapuchada se gira hacia ti…"

## 1.10 Extensibilidad: perfiles por sistema

Para las variantes futuras por RPG, cada sistema puede tener un **perfil** en `packages/content/systems/<id>`:

```ts
interface SystemProfile {
  id: string; name: string; genres: string[];
  suggestedMeaningTables: string[];      // p. ej. dungeon-traps para fantasía
  vocabulary?: Record<string, string>;   // "PNJ" → "NPC", "Investigador"…
  quickQuestions?: QuestionTemplate[];   // "¿Es hostil la criatura?" con probabilidad sugerida
  diceNotation?: string[];               // tiradas propias del sistema (d20, 3d6, pools)
  characterSheetSchema?: JSONSchema;     // fase 4
}
```

v1 incluye un tirador de dados genérico (`2d6+1`, `4d6kh3`, pools) porque cualquier jugador necesita tirar los dados de su propio sistema además del oráculo.

## 1.11 Entornos, CI y despliegue

- **Desarrollo:** `pnpm dev` (Turborepo arranca `web` en el puerto 5173 y `api` en el 3000; Vite reenvía `/api` a la API). Por defecto la base de datos es PGlite en `apps/api/.data/` ([D11](04-decisiones-abiertas.md#d11)); con Docker se puede usar Postgres con `infra/docker-compose.dev.yml`.
- **CI (GitHub Actions):** en cada push a `main` y en cada PR, `ci.yml` corre estos jobs:
  - `check`: lint, formato, tipos, tests (con PGlite) y cobertura del motor.
  - `postgres`: los tests de `packages/db` y de la API contra un Postgres 17 de verdad, con el driver de producción. Cada app de prueba crea su base y la borra ([D11](04-decisiones-abiertas.md#d11)).
  - `copias`: la prueba de las copias de seguridad, también con Postgres 17 ([doc 11](11-copias-de-seguridad.md)).
  - `audit`: `pnpm audit` con el lockfile. Rompe solo con una vulnerabilidad alta o crítica en dependencias de producción, lo que va en la imagen. Las de desarrollo dejan un aviso en la ejecución, y si el registro de npm no responde también avisa sin romper.
  - `e2e`, después de `check`: las pruebas de punta a punta con Playwright (`e2e/`: la web compilada servida por la API, en ordenador y en móvil).

  Aparte, `codeql.yml` analiza el código con CodeQL (consultas `security-extended`) en cada push a `main`, en cada PR y cada lunes. Sus alertas van a la pestaña Security; el job solo falla si no puede analizar o subir el resultado. Render despliega cuando pasan todas las comprobaciones, así que un job inestable para los despliegues: cada uno tiene que ser estable antes que exhaustivo.
- **Dependencias:** se actualizan a mano. El 2026-12-18, `pnpm audit` no encuentra nada en producción y una vulnerabilidad moderada en desarrollo: esbuild ≤ 0.24.2 dentro de `drizzle-kit` (vía `@esbuild-kit`, [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99)). Afecta al servidor de desarrollo de esbuild, que aquí no se usa. Se queda hasta que drizzle-kit la quite: forzar esbuild 0.25 dentro de `@esbuild-kit` podría romper `pnpm db:generate`.
- **Producción:** imagen única de `api` (que sirve la SPA compilada) detrás de Caddy; migraciones en el arranque con bloqueo; copia diaria con prueba de restauración en cada una ([doc 11](11-copias-de-seguridad.md)).

## 1.12 Roadmap

| Fase | Contenido | Cuándo está terminada |
|------|-----------|-----------------------|
| 0. Fundaciones | Monorepo, CI, `engine` con todas las reglas del doc 2 y sus tests, `contracts` | El motor pasa todas las pruebas, incluidas las estadísticas |
| 1. MVP solo | Auth, campañas, onboarding, mesa, diario, explicaciones, tablas originales, registro con hash | Se juega una aventura completa en solitario desde el móvil y el ordenador |
| 2. MCP | OAuth, tools, resources, prompts, distintivo de verificado, puente stdio | Una IA dirige una partida de principio a fin usando solo el servidor |
| 3. Avanzado | UI de Progress Track, Keyed Scenes y Peril Points con sesiones (hecho, [D19](04-decisiones-abiertas.md#d19)); aventuras preparadas (hecho, [D20](04-decisiones-abiertas.md#d20)); listas múltiples (hecho, [D22](04-decisiones-abiertas.md#d22)); mesa compartida y tiempo real (hecho, [D14](04-decisiones-abiertas.md#d14) y [D23](04-decisiones-abiertas.md#d23)); corregir y volver atrás (hecho, [D24](04-decisiones-abiertas.md#d24)) | Todas las variantes del libro se juegan desde la web y por MCP |
| 4. Sistemas | Perfiles por RPG, hojas de personaje | — |
