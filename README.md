# Game Master Emulator

Un Game Master emulado para cualquier juego de rol, basado en las mecánicas de _Mythic Game Master Emulator 2e_. Uso personal. El diseño completo está en [docs/](docs/README.md).

## Estado

**Fases 1 a 3 hechas, en producción** ([roadmap](docs/01-arquitectura.md#112-roadmap)). Se juega una aventura entera en el ordenador y en el móvil: onboarding, la Mesa con sus explicaciones, cierre de escena, campañas de varias aventuras, diario y registro firmado y verificable. Lo comprueban las pruebas de punta a punta (`e2e/`). Claude puede dirigir la partida por MCP ([doc 6](docs/06-mcp.md)), y hay un modo propio para The One Ring ([doc 7](docs/07-the-one-ring.md)). Falta probar el despliegue en un servidor propio con Docker Compose.

| Paquete                                    | Qué es                                                                                                                                                                                        |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/engine`](packages/engine)       | Motor de reglas puro: Fate Chart/Check, Eventos Aleatorios, listas, escenas, PNJ, Progress Track, Keyed Scenes, Peril Points y dados genéricos. Cada operación devuelve su traza explicativa. |
| [`packages/contracts`](packages/contracts) | Esquemas Zod de la API (peticiones, respuestas, eventos), el mapa de endpoints y el verificador del registro.                                                                                 |
| [`packages/content`](packages/content)     | Textos de las reglas en español e inglés, explicaciones de cada evento, glosario, tablas originales, géneros y sistemas.                                                                      |
| [`packages/db`](packages/db)               | Esquema Drizzle, migraciones y cliente para Postgres o PGlite.                                                                                                                                |
| [`apps/api`](apps/api)                     | Fastify: auth con Google y Discord, campañas, jugadas, diario y registro del oráculo. En producción también sirve la web.                                                                     |
| [`apps/web`](apps/web)                     | SPA en React: onboarding, la Mesa, diario y ajustes.                                                                                                                                          |
| [`e2e`](e2e)                               | Pruebas de punta a punta con Playwright: la web compilada, servida por la API, en un navegador de ordenador y en uno de móvil.                                                                |

## Requisitos

- Node 26 (ver `.node-version`). Node 20 ya no sirve: Vitest 5 y ESLint 10 piden Node 22 o superior.
- pnpm 12: `npm i -g pnpm@12`. Node 25+ ya no incluye corepack.
- Docker solo para desplegar. En desarrollo la base de datos es PGlite y no hace falta nada más ([D11](docs/04-decisiones-abiertas.md#d11)).

## Desarrollo

```sh
pnpm install
cp .env.example .env    # DEV_LOGIN=true permite entrar sin OAuth
pnpm dev                # web en http://localhost:5173, API en el puerto 3000
```

Abre http://localhost:5173 y entra con «modo desarrollo». Los datos quedan en `apps/api/.data/`, junto con una clave de firma de desarrollo que se genera sola; borra esa carpeta para empezar de cero.

Otros comandos:

```sh
pnpm check         # lint + formato + tipos + tests de todo el repo
pnpm test          # solo tests
TEST_DATABASE_URL=postgres://… pnpm test   # tests de la base y la API contra un Postgres (D11)
pnpm e2e           # punta a punta en ordenador y móvil (en Windows usa el Edge instalado)
pnpm db:generate   # nueva migración tras cambiar packages/db/src/schema.ts
pnpm content:mythic   # genera content-private/ desde tu PDF (necesita pdftotext)
```

### Probar el login con Google o Discord

Crea una aplicación OAuth en [Google Cloud](https://console.cloud.google.com/apis/credentials) y/o en el [portal de desarrolladores de Discord](https://discord.com/developers/applications) y registra estas URIs de redirección:

```
http://localhost:5173/api/v1/auth/google/callback
http://localhost:5173/api/v1/auth/discord/callback
```

Escribe el id y el secreto en tu `.env` local. No los pegues en ningún chat ni los subas al repo.

## Claude como GM (MCP)

La app expone un servidor MCP en `<PUBLIC_URL>/mcp` con OAuth: Claude pide permiso y tú lo apruebas con tu cuenta. Detalle de herramientas y seguridad en [docs/06-mcp.md](docs/06-mcp.md).

- **claude.ai o Claude Desktop:** _Settings → Connectors → Add custom connector_ con `https://<servicio>.onrender.com/mcp`.
- **Claude Code:** `claude mcp add --transport http gme https://<servicio>.onrender.com/mcp`. En desarrollo, `http://localhost:5173/mcp`.

La URL tiene que ser exactamente `<PUBLIC_URL>/mcp`. Las conexiones se revocan en _Ajustes → Apps conectadas_. Con la Mesa abierta, las jugadas de Claude aparecen solas (al momento, por el canal en vivo). En Render gratis, despierta el servicio abriendo la web antes de conectar a Claude.

## Despliegue gratuito: Render + Neon

Es el despliegue en uso (decisión D12). Cada push a `main` pasa por CI (GitHub Actions) y, si sale en verde, Render construye `infra/Dockerfile` y lo publica (`render.yaml`, `autoDeployTrigger: checksPass`).

1. **Neon** (neon.tech): crea un proyecto con Postgres 17 y copia la cadena de conexión **directa** (sin _connection pooling_). Termina en `?sslmode=require`.
2. **Render** (render.com) → _New_ → _Blueprint_ → elige este repositorio. Render lee `render.yaml` y pide:
   - `DATABASE_URL`: la cadena de Neon.
   - `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`: opcionales. Déjalos vacíos para entrar solo con código.

   `ORACLE_SIGNING_SEED` (de ella se deriva la clave que firma el registro), `ACCESS_CODE` y `VAPID_PRIVATE_KEY` (la de los avisos en el celular, [doc 12](docs/12-app-en-el-celular.md)) los genera Render. No cambies la semilla: los registros ya exportados dejarían de verificar con la clave nueva.

3. Con el servicio creado, Render da la URL (`https://<nombre>.onrender.com`); la API la lee de `RENDER_EXTERNAL_URL`.
   - **Código de acceso:** en el panel del servicio, _Environment_ → `ACCESS_CODE`. Compártelo en persona, nunca por un canal público. Quien lo tenga entra escribiendo un nombre; el mismo nombre vuelve a la misma cuenta.
   - **Google:** en Google Cloud añade la URI de redirección `https://<nombre>.onrender.com/api/v1/auth/google/callback` y, mientras la app esté en modo _Testing_, a cada persona como _test user_.
4. El plan gratuito de Render se duerme tras unos 15 minutos sin tráfico: la primera visita tarda alrededor de un minuto. Abre la web un poco antes de jugar.

5. **Copias de seguridad:** Neon gratis no las programa. Ponlas en marcha con el [doc 11](docs/11-copias-de-seguridad.md).

6. **En el celular:** la app se instala desde _Ajustes → En el celular_ y avisa con la app cerrada. Cómo probarlo en un iPhone o un Android: [doc 12](docs/12-app-en-el-celular.md).

Para gestionar el servicio desde Claude Code: `claude mcp add --transport http render https://mcp.render.com/mcp` (autoriza en el navegador). El MCP de Render consulta logs, despliegues y variables, pero no crea servicios gratuitos: eso se hace con el Blueprint.

## Despliegue con Docker en un servidor propio

En un VPS con Docker y un dominio que apunte a él:

1. Configura Google y Discord como arriba, con las URIs `https://<tu-dominio>/api/v1/auth/{google,discord}/callback`.
2. Crea los secretos en `secrets/` (está en `.gitignore`):

   ```sh
   mkdir -p secrets
   pnpm --filter @gme/api keys:generate          # crea secrets/oracle_signing_key.pem
   openssl rand -base64 32 | tr -d '\n' > secrets/postgres_password
   printf 'postgres://gme:%s@postgres:5432/gme' "$(cat secrets/postgres_password)" > secrets/database_url
   printf '%s' 'SECRETO_DE_GOOGLE'  > secrets/google_client_secret
   printf '%s' 'SECRETO_DE_DISCORD' > secrets/discord_client_secret
   ```

   Si solo usas un proveedor, deja vacío el archivo del otro: con el secreto vacío, ese proveedor queda desactivado.

3. Copia `infra/.env.example` a `infra/.env` y rellena `DOMAIN` y los client ids.
4. Copia `content-private/` al servidor si quieres las tablas del libro. Sin ella, la app usa las tablas originales.
5. Arranca:

   ```sh
   docker compose -f infra/docker-compose.yml up -d --build
   ```

Caddy obtiene el certificado, sirve solo TLS 1.3 con HSTS y reenvía a la API. La API migra la base de datos al arrancar. Postgres no publica ningún puerto.

**Guarda una copia de `secrets/oracle_signing_key.pem`.** Si se pierde, los registros ya exportados se siguen verificando con su clave pública, pero el servidor tendrá que firmar con una clave nueva.

## Verificar un registro del oráculo

Cada tirada queda en una cadena de hashes firmada con Ed25519. Desde la web, o con `GET /api/v1/adventures/:id/log`, se descarga el registro de una aventura, que se puede verificar sin conexión:

```sh
pnpm verify-log ruta/al/registro.json
```

El formato está en [docs/05-api.md](docs/05-api.md#56-registro-del-oráculo).

## Contenido del libro

El contenido de Mythic (Meaning Tables, etc.) se usa con permiso de la autora para uso personal. Vive en `content-private/`, que está fuera de git. Ver [D1](docs/04-decisiones-abiertas.md#d1).
