from __future__ import annotations

import os
import uuid
import zipfile
from pathlib import Path

import psycopg
import pytest
from psycopg import conninfo

FIXTURES = Path(__file__).parent / "fixtures"
SCHEMA_SQL = Path(__file__).resolve().parents[3] / "db" / "init" / "01_schema.sql"

# EANs de los fixtures (con dígito verificador válido)
E_DURAZNO = "7790742000002"
E_CIRUELA = "7790742000019"
E_CAFE = "7790999999999"


def _zip_de_carpeta(carpeta: Path) -> bytes:
    import io

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for archivo in sorted(carpeta.glob("*.csv")):
            z.write(archivo, archivo.name)
    return buf.getvalue()


@pytest.fixture
def zip_diario(tmp_path: Path):
    """Construye un ZIP diario como el real: sub-ZIPs por cadena (opcionalmente uno corrupto)."""

    def construir(con_roto: bool = False) -> Path:
        destino = tmp_path / "sepa_test.zip"
        with zipfile.ZipFile(destino, "w", zipfile.ZIP_STORED) as z:
            z.writestr("2026-10-15/sepa_1_comercio-sepa-77.zip", _zip_de_carpeta(FIXTURES / "cadena_coma_bom"))
            z.writestr("2026-10-15/sepa_1_comercio-sepa-99.zip", _zip_de_carpeta(FIXTURES / "cadena_pipe_latin1"))
            if con_roto:
                z.writestr("2026-10-15/sepa_2_comercio-sepa-36.zip", b"")  # como en el ZIP oficial: 0 bytes
        return destino

    return construir


@pytest.fixture
def base_test(monkeypatch, tmp_path):
    """Base Postgres temporal con el esquema real. Se saltea si no hay servidor accesible."""
    from sepa_etl import config

    url_admin = config.database_url()
    try:
        admin = psycopg.connect(url_admin, autocommit=True, connect_timeout=3)
    except psycopg.OperationalError as exc:
        pytest.skip(f"sin Postgres accesible: {exc}")
    nombre = f"sepa_etl_test_{uuid.uuid4().hex[:8]}"
    admin.execute(f'CREATE DATABASE "{nombre}"')
    params = conninfo.conninfo_to_dict(url_admin)
    params["dbname"] = nombre
    url_test = conninfo.make_conninfo(**params)
    with psycopg.connect(url_test, autocommit=True) as conn:
        conn.execute(SCHEMA_SQL.read_text(encoding="utf-8"))
    monkeypatch.setenv("SEPA_PROVINCIA", "salta")
    monkeypatch.setenv("SEPA_DATA_DIR", str(tmp_path / "data"))
    try:
        yield url_test
    finally:
        admin.execute(f'DROP DATABASE IF EXISTS "{nombre}" WITH (FORCE)')
        admin.close()
