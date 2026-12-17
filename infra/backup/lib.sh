# Lo común a las copias de seguridad (D28, docs/11). Se carga con `source`; no hace nada por sí solo.
# shellcheck shell=bash

fail() {
  echo "ERROR: $*" >&2
  # En GitHub Actions, también como anotación de la ejecución.
  [[ -z "${GITHUB_ACTIONS:-}" ]] || echo "::error::$*"
  exit 1
}

# PG_BIN: carpeta de pg_dump, psql, initdb… Vacía, los del PATH.
pg() {
  local tool=$1
  shift
  "${PG_BIN:+$PG_BIN/}$tool" "$@"
}

# Consulta sin adornos, sin leer el psqlrc de nadie.
query() {
  local url=$1
  shift
  pg psql --no-psqlrc --quiet --tuples-only --no-align --set=ON_ERROR_STOP=1 --dbname="$url" "$@"
}

# La huella de cada tabla (fingerprint.sql), una por línea: tabla|filas|huella.
# La zona horaria cambia cómo se escribe una fecha, y con ella la huella.
fingerprint() {
  {
    echo "set timezone = 'UTC';"
    cat "$BACKUP_HOME/fingerprint.sql"
    echo '\gexec'
  } | query "$1"
}

# Restaura en una base vacía, todo o nada.
restore() {
  pg pg_restore --exit-on-error --single-transaction --no-owner --no-privileges \
    --dbname="$2" "$1"
}
