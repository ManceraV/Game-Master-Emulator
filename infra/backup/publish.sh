#!/usr/bin/env bash
# Guarda la copia como «release» del repositorio privado y retira las que sobran (D28, docs/11).
# Corre en GitHub Actions: usa gh con GH_TOKEN y GH_REPO.
set -euo pipefail
BACKUP_HOME=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=lib.sh
source "$BACKUP_HOME/lib.sh"

file=${1:-}
[[ -f "$file" ]] || fail 'Uso: publish.sh <copia.dump>'
[[ "$(gh api "repos/$GH_REPO" --jq .private)" == true ]] ||
  fail "$GH_REPO es público. Las copias llevan los datos sin cifrar: solo se guardan en uno privado."

name=$(basename "$file" .dump)
gh release create "$name" "$file" --title "$name" --notes 'Copia comprobada: se restauró y todas las tablas coinciden.'

# Las viejas, solo cuando la nueva ya está guardada.
gh release list --limit 200 --json tagName --jq '.[].tagName' | node "$BACKUP_HOME/retention.mjs" |
  while read -r old; do
    gh release delete "$old" --cleanup-tag --yes
    echo "Retirada: $old"
  done

# Neon gratis deja salir 5 GB al mes: avisa antes de que las copias se los coman.
bytes=$(wc -c <"$file")
if ((bytes * 31 > 3500000000)); then
  echo '::warning::Las copias diarias ya gastan buena parte de los 5 GB al mes de Neon. Pásalas a semanales o borra ilustraciones.'
fi
