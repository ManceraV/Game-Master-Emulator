#!/usr/bin/env bash
# La llama backup.sh desde psql, con la foto de la base ya tomada (GME_SNAPSHOT). Suelta no sirve.
set -euo pipefail
BACKUP_HOME=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
source "$BACKUP_HOME/lib.sh"

# Sin los datos que caducan solos: audio de 7 días, reintentos, sesiones y tokens de Claude. Así la
# copia pesa menos y, si alguien la abriera, no encontraría nada con lo que entrar.
# --extension=plpgsql: Neon añade extensiones propias que otro Postgres no tiene.
pg pg_dump --dbname="$DATABASE_URL" --snapshot="$GME_SNAPSHOT" \
  --format=custom --no-owner --no-privileges --extension=plpgsql \
  --exclude-table-data=public.idempotency_keys \
  --exclude-table-data=public.mcp_auth_codes \
  --exclude-table-data=public.mcp_tokens \
  --exclude-table-data=public.narration_audio \
  --exclude-table-data=public.push_subscriptions \
  --exclude-table-data=public.sessions \
  --file="$GME_DUMP"
touch "$GME_DUMP.ok"
