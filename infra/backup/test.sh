#!/usr/bin/env bash
# Prueba de punta a punta de las copias con un Postgres de verdad (la corre CI): crea una base con una
# partida, la copia, la restaura en otra y comprueba que es la misma, y que los fallos se ven.
#   PG_BIN=/usr/lib/postgresql/17/bin bash infra/backup/test.sh
set -euo pipefail
BACKUP_HOME=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
source "$BACKUP_HOME/lib.sh"
ROOT=$(cd "$BACKUP_HOME/../.." && pwd)

tmp=$(mktemp -d)
cleanup() {
  pg pg_ctl --pgdata="$tmp/pg" --mode=immediate stop >/dev/null 2>&1 || true
  rm -rf "$tmp"
}
trap cleanup EXIT

pg initdb --pgdata="$tmp/pg" --username=postgres --auth=trust --encoding=UTF8 --no-sync >/dev/null
port=$((32768 + RANDOM % 16000))
pg pg_ctl --pgdata="$tmp/pg" --log="$tmp/pg.log" --wait \
  --options="-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c timezone=America/Mexico_City" \
  start >/dev/null
server="postgresql://postgres@127.0.0.1:$port"
for name in juego vuelta otra ajena; do query "$server/postgres" -c "create database $name"; done

node "$ROOT/packages/db/test/backup-fixture.ts" "$server/juego"
# Como en Neon: una extensión que no está en todas partes.
query "$server/juego" -c 'create extension pg_trgm'

ok() { echo "✓ $1"; }
rejects() {
  local what=$1 expected=$2
  shift 2
  if output=$("$@" 2>&1); then fail "Debía fallar: $what"; fi
  [[ "$output" == *"$expected"* ]] || fail "$what falló por otra cosa: $output"
  ok "$what"
}
run_backup() { DATABASE_URL=$1 bash "$BACKUP_HOME/backup.sh" "$tmp/copias"; }
run_restore() { RESTORE_DATABASE_URL=$1 bash "$BACKUP_HOME/restore.sh" "$file"; }

file=$(run_backup "$server/juego")
[[ -s "$file" ]] || fail 'No hay copia.'
ok 'copia hecha y comprobada'

run_restore "$server/vuelta"
diff <(fingerprint "$server/juego") <(fingerprint "$server/vuelta") || fail 'No es la misma partida.'
ok 'la base restaurada es igual'

[[ "$(query "$server/vuelta" -c 'select title from campaigns')" == \
  "$(query "$server/juego" -c 'select title from campaigns')" ]] || fail 'El título cambió.'
temporary='select (select count(*) from sessions) + (select count(*) from push_subscriptions)
  + (select count(*) from narration_audio)'
[[ "$(query "$server/vuelta" -c "$temporary")" == 0 ]] ||
  fail 'La copia lleva sesiones, avisos o audio.'
[[ "$(query "$server/juego" -c "$temporary")" == 3 ]] ||
  fail 'La base de ejemplo no tenía sesiones, avisos ni audio: esta prueba no probaba nada.'
ok 'sin sesiones, avisos ni audio'

if query "$server/vuelta" -c "update oracle_events set signature = 'y'" 2>/dev/null; then
  fail 'El registro restaurado se puede modificar.'
fi
ok 'el registro sigue siendo de solo inserción'

# La app arranca con ella: no quedan migraciones por aplicar ni fallan las que hay.
migrations='select count(*) from drizzle.__drizzle_migrations'
before=$(query "$server/vuelta" -c "$migrations")
node --input-type=module -e "
  const { openDatabase } = await import('file://$ROOT/packages/db/src/index.ts');
  const handle = await openDatabase(process.argv[1]);
  await handle.migrate();
  await handle.close();
" "$server/vuelta"
[[ "$(query "$server/vuelta" -c "$migrations")" == "$before" ]] || fail 'Se repitieron migraciones.'
ok 'la app la reconoce como suya'

rejects 'no restaura sobre una base con datos' 'ya tiene' run_restore "$server/juego"
rejects 'rechaza la conexión pooled' 'pooled' run_backup 'postgresql://x@ep-algo-pooler.neon.tech/db'
rejects 'rechaza una base que no es la del juego' 'no está la base' run_backup "$server/ajena"
head -c "$(($(wc -c <"$file") / 2))" "$file" >"$tmp/cortada.dump"
file="$tmp/cortada.dump"
rejects 'rechaza un archivo cortado' 'pg_restore' run_restore "$server/otra"
[[ "$(query "$server/otra" -c "select count(*) from pg_tables where schemaname = 'public'")" == 0 ]] ||
  fail 'Una restauración fallida dejó tablas.'
ok 'si falla, no deja nada a medias'
echo 'Las copias funcionan.'
