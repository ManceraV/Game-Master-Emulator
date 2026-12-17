#!/usr/bin/env bash
# Copia de seguridad comprobada (D28, docs/11).
#
#   DATABASE_URL=… bash infra/backup/backup.sh <carpeta>
#
# Vuelca la base, restaura el volcado en un Postgres temporal y compara cada tabla con la original.
# Solo si todo coincide deja <carpeta>/copia-AAAA-MM-DD-HHMM.dump y escribe su ruta en la salida.
# Necesita Postgres (cliente y servidor) de la misma versión que la base.
set -euo pipefail
BACKUP_HOME=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
source "$BACKUP_HOME/lib.sh"

out=${1:-}
[[ -n "$out" ]] || fail 'Uso: backup.sh <carpeta>'
[[ -n "${DATABASE_URL:-}" ]] || fail 'Falta DATABASE_URL.'
# pg_dump necesita una sola sesión de principio a fin.
[[ "$DATABASE_URL" != *-pooler.* ]] ||
  fail 'DATABASE_URL es la conexión «pooled» de Neon. Copia la directa, sin «-pooler» en el nombre.'

work=$(mktemp -d)
cluster="$work/pg"
cleanup() {
  [[ ! -f "$cluster/postmaster.pid" ]] ||
    pg pg_ctl --pgdata="$cluster" --mode=immediate stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

echo 'Comprobando la base…' >&2
[[ "$(query "$DATABASE_URL" -c "select to_regclass('public.oracle_events') is not null")" == t ]] ||
  fail 'En DATABASE_URL no está la base del Game Master Emulator.'
server=$(query "$DATABASE_URL" -c "select current_setting('server_version_num')::int / 10000")
client=$(pg pg_dump --version | grep -oE '[0-9]+' | head -1)
[[ "$server" == "$client" ]] ||
  fail "La base es Postgres $server y las herramientas, Postgres $client. Tienen que coincidir."

echo 'Copiando…' >&2
# El volcado y la huella salen de la misma foto: si alguien juega mientras tanto, no se nota.
export DATABASE_URL GME_DUMP="$work/copia.dump" GME_DUMP_SH="$BACKUP_HOME/dump.sh"
{
  echo "set timezone = 'UTC';"
  echo 'begin isolation level repeatable read read only;'
  echo 'select pg_export_snapshot() as snapshot \gset'
  echo '\setenv GME_SNAPSHOT :snapshot'
  echo '\! bash "$GME_DUMP_SH" >&2'
  cat "$BACKUP_HOME/fingerprint.sql"
  echo '\gexec'
  echo 'commit;'
} >"$work/copia.sql"
query "$DATABASE_URL" --file="$work/copia.sql" >"$work/original.txt"
[[ -f "$GME_DUMP.ok" ]] || fail 'pg_dump falló.'

echo 'Restaurando la copia en una base temporal…' >&2
pg initdb --pgdata="$cluster" --username=postgres --auth=trust --encoding=UTF8 --locale=C --no-sync \
  >/dev/null
port=$((49152 + RANDOM % 16000))
pg pg_ctl --pgdata="$cluster" --log="$work/pg.log" --wait \
  --options="-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c fsync=off" \
  start >/dev/null || fail "No arrancó el Postgres temporal: $(tail -3 "$work/pg.log")"
temporary="postgresql://postgres@127.0.0.1:$port/postgres"
restore "$GME_DUMP" "$temporary"
fingerprint "$temporary" >"$work/restaurada.txt"

if ! diff "$work/original.txt" "$work/restaurada.txt" >"$work/diferencias.txt"; then
  cut -d'|' -f1,2 "$work/diferencias.txt" >&2
  fail 'La copia restaurada no es igual que la base. No se guarda.'
fi

name="copia-$(date -u +%Y-%m-%d-%H%M).dump"
mkdir -p "$out"
mv "$GME_DUMP" "$out/$name"
{
  echo 'Copia comprobada: al restaurarla, todas las tablas coinciden. Filas por tabla:'
  awk -F'|' '$2 > 0 { printf "  %-32s %s\n", $1, $2 }' "$work/original.txt"
  echo "Tamaño: $(du -h "$out/$name" | cut -f1)"
} >&2
echo "$out/$name"
