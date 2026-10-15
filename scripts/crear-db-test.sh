#!/usr/bin/env bash
# Crea la base `sepa_test` (la que usan los tests de la API) dentro del contenedor `db`, si no existe.
# Es idempotente y NUNCA toca la base real. Si el contenedor no está corriendo, avisa y sigue:
# los tests con base se saltean solos cuando no hay servidor (o usan TEST_DATABASE_URL si la definiste).
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$raiz"

# (Se captura primero la salida: con `| grep -q` y pipefail, un SIGPIPE daría un falso "no está corriendo".)
corriendo="$(docker compose ps --status running --services 2>/dev/null || true)"
if ! grep -qx db <<<"$corriendo"; then
  echo "Aviso: el servicio 'db' no está corriendo (make up); los tests con base se van a saltear." >&2
  exit 0
fi

# psql corre dentro del contenedor, con las credenciales del propio contenedor.
psql_db() {
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 "$@"' sh "$@"
}

existe="$(psql_db -tAc "SELECT 1 FROM pg_database WHERE datname = 'sepa_test'")"
if [[ "$existe" != "1" ]]; then
  echo ">> Creando la base sepa_test"
  psql_db -c "CREATE DATABASE sepa_test"
fi
