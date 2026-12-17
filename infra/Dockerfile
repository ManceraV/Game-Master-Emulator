# syntax=docker/dockerfile:1.7
# Imagen única: la API sirve la SPA compilada (docs/01-arquitectura.md §1.4 y §1.11).
# Construir desde la raíz del repo:  docker compose -f infra/docker-compose.yml build
# Render la construye con render.yaml (dockerContext: raíz del repo).

ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-alpine AS base
RUN npm install -g pnpm@12.29.0
WORKDIR /app
# Solo los manifiestos: la capa de dependencias se cachea mientras no cambien.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/engine/package.json packages/engine/
COPY packages/contracts/package.json packages/contracts/
COPY packages/content/package.json packages/content/
COPY packages/db/package.json packages/db/
# El lockfile incluye el paquete de e2e: sin su manifiesto, --frozen-lockfile no coincide.
COPY e2e/package.json e2e/

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
# Render pasa el commit como argumento de construcción: Ajustes → Versión lo muestra.
ARG RENDER_GIT_COMMIT=""
RUN pnpm --filter @gme/web build && pnpm --filter @gme/api build

FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod --filter @gme/api...

FROM node:${NODE_VERSION}-alpine AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    TRUST_PROXY=true \
    WEB_DIST_DIR=/app/web \
    MIGRATIONS_DIR=/app/migrations
WORKDIR /app/apps/api
COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=prod-deps --chown=node:node /app/apps/api/node_modules /app/apps/api/node_modules
COPY --from=prod-deps --chown=node:node /app/packages /app/packages
COPY --from=build --chown=node:node /app/apps/api/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/apps/web/dist /app/web
COPY --from=build --chown=node:node /app/packages/db/migrations /app/migrations
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/v1/health || exit 1
CMD ["node", "--enable-source-maps", "dist/main.js"]
