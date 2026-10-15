"""Configuración de pytest.

Los tests de DB corren contra `sepa_test` (var `TEST_DATABASE_URL`), NUNCA contra la base real:
antes de importar la app se pisa `DATABASE_URL` con la de test, y el sembrado se niega a correr
si el nombre de la base no termina en `_test`. Si no hay conexión, esos tests se saltean.
"""

from __future__ import annotations

import os

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://sepa:sepa@localhost:5432/sepa_test")
# Tiene que ir ANTES de importar `app` (la config se lee una sola vez).
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["SEPA_PROVINCIA"] = "salta"
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
# Nunca arrancar la programación diaria ni el ETL real durante los tests (bajaría cientos de MB).
os.environ["ACTUALIZACION_AUTOMATICA"] = "false"
os.environ["ADMIN_TOKEN"] = ""  # vacío = deshabilitado (y evita que lo cargue el .env real)

import pytest  # noqa: E402
import sqlalchemy as sa  # noqa: E402


@pytest.fixture(scope="session")
def engine_test():
    from app.config import url_sqlalchemy

    engine = sa.create_engine(url_sqlalchemy(TEST_DATABASE_URL), connect_args={"connect_timeout": 3})
    try:
        with engine.connect() as conn:
            conn.execute(sa.text("SELECT 1"))
    except sa.exc.OperationalError as exc:  # sin Postgres o sin la base sepa_test
        pytest.skip(f"No hay conexión a la base de test ({exc.orig}); salteo los tests de DB.")
    import seed

    seed.sembrar(engine)
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def client(engine_test):
    from fastapi.testclient import TestClient

    from app.main import app
    from fakes import FakeEjecutor

    app.state.ejecutor = FakeEjecutor()  # el lifespan usa este y no importa `sepa_etl`
    with TestClient(app) as c:
        yield c
    app.state.ejecutor = None
