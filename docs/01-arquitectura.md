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
| Base de datos | PostgreSQL 17+ con Drizzle ORM y drizzle-kit | SQL explícito, buen tipado, migraciones versionadas. Alternativa: Prisma. |
| Auth | Better Auth (biblioteca, autoalojada) | Login social con Google y Discord, y plugins de proveedor OAuth/OIDC que sirven para MCP. **Validar en un spike.** Alternativa: `arctic` para el login social más un servidor OAuth propio para MCP. |
| MCP | `@modelcontextprotocol/sdk` (TS), transporte Streamable HTTP | Montado en la misma API, así comparte casos de uso, auth y base de datos. |
| Tiempo real | SSE para el feed de la mesa | Solo si hay juego en grupo ([D3](04-decisiones-abiertas.md#d3)); las escrituras siguen yendo por REST. |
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

Esto garantiza la paridad. Por ejemplo, `askFateQuestion`:

1. Autoriza (el usuario o token puede jugar en esta aventura).
2. Carga el estado de la aventura con su `version`.
3. Llama al motor con un RNG CSPRNG.
4. En **una sola transacción**: inserta el `oracle_event` (con hash encadenado, §1.8.2), aplica efectos de estado y sube `version`.
5. Devuelve `{ value, rolls, trace, eventId, hash }`.

**Concurrencia:** bloqueo optimista con `version` en la aventura (dos pestañas, o la IA y el humano a la vez). **Reintentos:** cabecera `Idempotency-Key` en toda mutación, para que un reintento de red no repita una tirada.

## 1.7 Modelo de datos

Jerarquía: **Usuario → Campaña → Aventura → Escena → Evento del oráculo**. Un *one-shot* es una campaña de tipo `one_shot` con una sola aventura. En Mythic, el Factor de Caos y las listas pertenecen a la aventura y se pueden arrastrar a la siguiente; los hilos y personajes son entidades de campaña.

| Tabla | Campos clave |
|-------|--------------|
| `users`, `accounts`, `sessions` | Gestionadas por la librería de auth. `accounts` vincula Google y/o Discord a un usuario. |
| `rpg_systems` | `id, name, genre_tags[], is_custom, owner_id?, profile_id?` |
| `campaigns` | `id, owner_id, title, kind (one_shot/adventure/campaign), rpg_system_id, rule_settings jsonb, locale, archived_at` |
| `campaign_members` | `campaign_id, user_id, role (owner/player/viewer)`: preparado para juego en grupo |
| `player_characters` | `id, campaign_id, name, concept, notes, controlled_by` |
| `adventures` | `id, campaign_id, number, title, status, chaos_factor, rule_overrides jsonb, peril_points_left, focus_choice_window, version` |
| `elements` | `id, campaign_id, kind (thread/character/feature), name, notes, status` |
| `lists` / `list_slots` | `lists(id, adventure_id, kind, label, is_default)` · `list_slots(list_id, slot 1..25, element_id?, crossed_out)` |
| `scenes` | `id, adventure_id, number, expected_text, test_roll, type (first/expected/altered/interrupt), alteration jsonb, summary, pc_in_control, chaos_before, chaos_after, started_at, ended_at` |
| `oracle_events` | `id, adventure_id, scene_id?, seq, kind, actor_type (user/mcp_client), actor_id, input jsonb, output jsonb, trace jsonb, rolls jsonb, roll_source (server/manual), engine_version, content_versions jsonb, prev_hash, hash, signature, created_at`. **Solo inserción.** |
| `journal_entries` | `id, adventure_id, scene_id?, author_id, body_md, linked_event_ids[]` |
| `progress_tracks` | `id, adventure_id, focus_element_id, length, points, flashpoint_by_phase bool[], status` |
| `keyed_scenes` | `id, adventure_id, event_text, trigger jsonb, status, repeatable` |
| `content_packs` / `meaning_tables` | `content_packs(id, owner_id?, name, version, locale, source, visibility)` · `meaning_tables(id, pack_id, family, columns jsonb)` |
| `play_sessions` | `id, adventure_id, started_at, ended_at` (reposición de Peril Points) |
| `api_tokens`, `oauth_clients`, `oauth_grants` | Tokens con hash, scopes y restricción opcional a una campaña |
| `audit_log` | Eventos de seguridad: login, emisión y revocación de tokens, cambios de permisos |

El estado (CF, listas, escena actual) vive en tablas normales para leerlo rápido; `oracle_events` es el historial auditable. No es *event sourcing* completo, porque no hace falta reconstruir el estado desde los eventos. Corregir algo (deshacer una tirada) **no borra**: inserta un evento `RETCON` que referencia al anterior.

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
- La base de datos refuerza el "solo inserción": un rol sin `UPDATE`/`DELETE` sobre la tabla y un trigger que los rechaza.
- **Exportación verificable:** el usuario descarga el log de la aventura con la clave pública y lo verifica sin conexión (con un script incluido o en la propia UI).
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

- Volumen de base de datos y backups cifrados.
- Cifrado a nivel de columna (AES-256-GCM con *envelope encryption*; clave maestra en KMS o secreto del entorno) para secretos: tokens de terceros y, si se adopta, API keys de LLM del usuario ([D2](04-decisiones-abiertas.md#d2)).
- El cifrado de extremo a extremo de notas y diario se trata en [D4](04-decisiones-abiertas.md#d4).

### 1.8.7 Higiene de la aplicación

- Validación con Zod en cada borde (HTTP, MCP, importación de packs) y límites de tamaño.
- Consultas parametrizadas (Drizzle). Markdown sanitizado (`rehype-sanitize`).
- CSRF: `SameSite` más token en mutaciones con cookie.
- Secretos fuera del repo. Renovate o Dependabot, `pnpm audit`, CodeQL o Semgrep en CI. Logs sin PII.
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
| `discovery_check` / `track_progress` | escritura | §2.9 |
| `spend_peril_point` | escritura | §2.11 |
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

- **Desarrollo:** `docker compose up postgres` + `pnpm dev` (Turborepo arranca `web` y `api`).
- **CI (GitHub Actions):** lint, typecheck, tests (motor con 100 % de ramas), build, Playwright, CodeQL, `pnpm audit`, migraciones contra un Postgres efímero.
- **Producción:** imagen única de `api` (que sirve la SPA compilada) detrás de Caddy; migraciones en el arranque con bloqueo; backups diarios cifrados con prueba de restauración mensual.

## 1.12 Roadmap

| Fase | Contenido | Cuándo está terminada |
|------|-----------|-----------------------|
| 0. Fundaciones | Monorepo, CI, `engine` con todas las reglas del doc 2 y sus tests, `contracts` | El motor pasa todas las pruebas, incluidas las estadísticas |
| 1. MVP solo | Auth, campañas, onboarding, mesa, diario, explicaciones, tablas originales, registro con hash | Se juega una aventura completa en solitario desde el móvil y el ordenador |
| 2. MCP | OAuth, tools, resources, prompts, distintivo de verificado, puente stdio | Una IA dirige una partida de principio a fin usando solo el servidor |
| 3. Avanzado | UI de Progress Track, Keyed Scenes, Peril Points, aventuras preparadas, listas múltiples; juego en grupo si se decide | — |
| 4. Sistemas | Perfiles por RPG, hojas de personaje | — |
