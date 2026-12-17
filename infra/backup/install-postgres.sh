#!/usr/bin/env bash
# Instala en la máquina de GitHub Actions el Postgres de la versión de una base (D28, docs/11) y deja
# su carpeta en PG_BIN para los pasos siguientes. Sin base, la versión va como argumento.
set -euo pipefail

major=${1:-$(psql --no-psqlrc -Atd "${DATABASE_URL:?}" -c "select current_setting('server_version_num')::int / 10000")}
[[ "$major" =~ ^[0-9]{2}$ ]] || { echo "Versión rara: $major" >&2; exit 1; }
if [[ ! -x "/usr/lib/postgresql/$major/bin/initdb" ]]; then
  sudo apt-get install -y -qq postgresql-common >/dev/null
  sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y >/dev/null
  sudo apt-get install -y -qq "postgresql-$major" >/dev/null
fi
echo "PG_BIN=/usr/lib/postgresql/$major/bin" >>"${GITHUB_ENV:?}"
echo "Postgres $major listo."
