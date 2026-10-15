"""Configuración del ETL: variables de entorno, con `.env` de la raíz del repo como respaldo."""

from __future__ import annotations

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]


def _cargar_dotenv(ruta: Path) -> None:
    """Loader mínimo de .env: no pisa variables que ya estén definidas."""
    try:
        lineas = ruta.read_text(encoding="utf-8").splitlines()
    except OSError:
        return
    for linea in lineas:
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        clave, _, valor = linea.partition("=")
        valor = valor.strip().strip("'\"")
        os.environ.setdefault(clave.strip(), valor)


_cargar_dotenv(REPO_ROOT / ".env")


def database_url() -> str:
    return os.environ.get("DATABASE_URL", "postgresql://sepa:sepa@localhost:5432/sepa")


def provincias() -> list[str]:
    """Provincias a cargar (nombres o códigos ISO como AR-A), separadas por coma."""
    bruto = os.environ.get("SEPA_PROVINCIA", "salta")
    return [p.strip() for p in bruto.split(",") if p.strip()]


def data_dir() -> Path:
    destino = Path(os.environ.get("SEPA_DATA_DIR", REPO_ROOT / "data"))
    destino.mkdir(parents=True, exist_ok=True)
    return destino
