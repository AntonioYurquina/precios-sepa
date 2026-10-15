#!/usr/bin/env bash
# Corre pytest dentro de un directorio y FALLA si algún test se saltea.
# En CI, un skip significa que los tests con base no corrieron (Postgres inaccesible o mal configurado),
# y eso no puede pasar en verde sin que nadie se entere.
#   scripts/ci-pytest.sh apps/etl [args extra de pytest]
set -euo pipefail

dir="${1:?uso: scripts/ci-pytest.sh <directorio> [args de pytest]}"
shift

log="$(mktemp)"
trap 'rm -f "$log"' EXIT

cd "$dir"
python -m pytest -rs "$@" 2>&1 | tee "$log"

if grep -q '^SKIPPED' "$log"; then
  echo "::error::Se saltearon tests (¿Postgres inaccesible?). En CI no se permite." >&2
  exit 1
fi
