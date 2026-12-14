# 4. Registro de decisiones

Decisiones tomadas el 2026-12-13. Si alguna cambia, se edita aquí con fecha y motivo.

| ID | Decisión | Resolución | Estado |
|----|----------|------------|--------|
| D1 | Distribución y contenido de Mythic | Uso personal, con permiso de la autora para usar el contenido del libro | Aceptada |
| D2 | IA integrada en la web | Sin IA en la web en v1; MCP primero; narrador opcional con clave del usuario (BYOK) más adelante | Aceptada |
| D3 | Juego en grupo en tiempo real | Modelo de datos preparado en v1; tiempo real en la fase 3 | Aceptada |
| D4 | Cifrado de extremo a extremo de notas | No. TLS 1.3, cifrado en reposo y registro firmado | Aceptada |
| D5 | Stack y estilo de API | TypeScript de punta a punta; REST + OpenAPI | Aceptada |
| D6 | Hosting | Docker (Compose: Caddy + api + Postgres) | Aceptada |
| D7 | Idiomas | Español e inglés únicamente | Aceptada |
| D8 | Inicio de sesión | Solo Google y Discord | Aceptada |
| D9 | Clientes MCP objetivo | Claude | Aceptada |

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

<a id="d3"></a>
## D3. Juego en grupo en tiempo real

**Resolución:** `campaign_members` con roles existe desde v1. El feed en tiempo real (SSE), la presencia y los permisos finos llegan en la fase 3.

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

**Resolución:** Docker. `infra/docker-compose.yml` con Caddy (TLS automático), `api` (que sirve la SPA) y PostgreSQL, en un VPS propio. Las claves (firma Ed25519, clave maestra de cifrado) se inyectan como Docker secrets. Los backups son `pg_dump` cifrado a almacenamiento externo.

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
