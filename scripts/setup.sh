#!/usr/bin/env bash
# Prepara el entorno de desarrollo: venvs de apps/etl y apps/api + dependencias de Node.
# Es idempotente: si el venv ya existe lo reutiliza y solo reinstala (pip es rápido si no cambió nada).
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON="${PYTHON:-python3}"

if ! "$PYTHON" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then
  echo "Error: hace falta Python >= 3.12 ('$PYTHON' no sirve). Podés indicar otro con: PYTHON=python3.12 make setup" >&2
  exit 1
fi

crear_venv() {
  local app="$1"
  shift
  local dir="$raiz/apps/$app"
  if [[ ! -x "$dir/.venv/bin/python" ]]; then
    echo ">> Creando venv de apps/$app"
    "$PYTHON" -m venv "$dir/.venv" || {
      rm -rf "$dir/.venv" # sin ensurepip queda un venv a medias que engaña a los chequeos
      echo "Error: no pude crear el venv. En Debian/Ubuntu: sudo apt install python3-venv (y Python >= 3.12)." >&2
      exit 1
    }
  fi
  echo ">> Instalando dependencias de apps/$app"
  "$dir/.venv/bin/pip" install --quiet --disable-pip-version-check "$@"
}

# El ETL va primero: la API lo usa (programación diaria) y lo instalamos también en su venv.
(cd "$raiz/apps/etl" && crear_venv etl -e ".[dev]")
(cd "$raiz/apps/api" && crear_venv api -e "../etl" -e ".[dev]")

if command -v npm >/dev/null 2>&1; then
  echo ">> Instalando dependencias de Node (workspaces)"
  (cd "$raiz" && npm ci --no-audit --no-fund)
else
  echo "Aviso: no encontré npm; me salteo la parte web (necesitás Node >= 20.19)." >&2
fi

echo "Listo. Probá con:  make test"
