#!/usr/bin/env bash
# Verifica que exista lo necesario para un target del Makefile y, si falta, avisa cómo crearlo.
#   scripts/requiere.sh venv etl|api   -> apps/<x>/.venv con las dependencias instaladas
#   scripts/requiere.sh npm            -> node_modules de la raíz (workspaces)
#   scripts/requiere.sh docker         -> docker compose v2 disponible
set -euo pipefail

raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
uso="uso: scripts/requiere.sh {venv etl|venv api|npm|docker}"

falta() {
  echo "Error: $1" >&2
  echo "       $2" >&2
  exit 1
}

case "${1:-}" in
  venv)
    app="${2:?$uso}"
    [[ "$app" == "etl" || "$app" == "api" ]] || falta "app desconocida '$app'." "$uso"
    py="$raiz/apps/$app/.venv/bin/python"
    [[ -x "$py" ]] || falta "no existe el venv de apps/$app ($py)." \
      "Creálo con:  make setup   (o a mano: cd apps/$app && python3 -m venv .venv && .venv/bin/pip install -e \".[dev]\")"
    # Un venv a medio crear (sin el paquete instalado) da errores confusos: lo detectamos acá.
    modulo="sepa_etl"
    [[ "$app" == "api" ]] && modulo="app"
    "$py" -c "import $modulo" 2>/dev/null \
      || falta "el venv de apps/$app existe pero no tiene instalado el paquete '$modulo'." \
        "Reinstalá con:  make setup"
    ;;
  npm)
    [[ -d "$raiz/node_modules" ]] || falta "faltan las dependencias de Node (node_modules)." \
      "Instalalas con:  make setup   (o: npm ci)"
    ;;
  docker)
    docker compose version >/dev/null 2>&1 || falta "no encuentro 'docker compose' (Compose v2)." \
      "Instalá Docker con el plugin de Compose: https://docs.docker.com/compose/install/"
    ;;
  *)
    echo "$uso" >&2
    exit 2
    ;;
esac
