#!/usr/bin/env bash
# Restaura una copia en una base vacía (D28, docs/11).
#
#   RESTORE_DATABASE_URL=… bash infra/backup/restore.sh <copia.dump>
#
# Es todo o nada, y nunca escribe en una base que ya tenga tablas.
set -euo pipefail
BACKUP_HOME=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
source "$BACKUP_HOME/lib.sh"

file=${1:-}
[[ -f "$file" ]] || fail 'Uso: restore.sh <copia.dump>'
[[ -n "${RESTORE_DATABASE_URL:-}" ]] || fail 'Falta RESTORE_DATABASE_URL, la base vacía de destino.'
[[ "$RESTORE_DATABASE_URL" != *-pooler.* ]] ||
  fail 'RESTORE_DATABASE_URL es la conexión «pooled» de Neon. Copia la directa, sin «-pooler».'

tables=$(query "$RESTORE_DATABASE_URL" -c "select count(*) from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname in ('public', 'drizzle')")
[[ "$tables" == 0 ]] ||
  fail "La base de destino ya tiene $tables tablas. Crea una vacía: aquí no se sobrescribe nada."

restore "$file" "$RESTORE_DATABASE_URL"
echo 'Restaurada. Filas por tabla:'
fingerprint "$RESTORE_DATABASE_URL" | awk -F'|' '$2 > 0 { printf "  %-32s %s\n", $1, $2 }'
