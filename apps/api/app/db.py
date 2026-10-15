"""Engine y sesiones de SQLAlchemy (lazy: importar la app no abre ninguna conexión)."""

from __future__ import annotations

from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from .config import get_settings


@lru_cache
def get_engine() -> Engine:
    return create_engine(
        get_settings().database_url,
        pool_pre_ping=True,
        connect_args={
            "connect_timeout": 5,
            # La API es solo de lectura: que Postgres lo garantice, y que una query
            # descontrolada no cuelgue el servidor.
            "options": "-c default_transaction_read_only=on -c statement_timeout=30000",
        },
    )


@lru_cache
def _sessionmaker() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def get_session() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesión por request (se cierra, y hace rollback, al final)."""
    with _sessionmaker()() as session:
        yield session
