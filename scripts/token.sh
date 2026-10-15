#!/usr/bin/env bash
# Imprime un token aleatorio (48 hex = 192 bits) para ADMIN_TOKEN. No escribe nada en disco.
set -euo pipefail

if command -v openssl >/dev/null 2>&1; then
  openssl rand -hex 24
elif command -v python3 >/dev/null 2>&1; then
  python3 -c "import secrets; print(secrets.token_hex(24))"
else
  echo "Error: hace falta openssl o python3 para generar el token." >&2
  exit 1
fi
