"""Lectura (solo lectura) del historial de corridas del ETL (`etl_runs`) y de los totales cargados.

El esquema de `etl_runs` crece con el ETL (`origen` y `finalizado_en` las agrega
`pipeline.asegurar_esquema`). Si la migración todavía no corrió, estas funciones siguen andando:
las columnas que faltan se leen como NULL.
"""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.orm import Session

ESTADO_EN_CURSO = "en_curso"
ESTADO_INTERRUMPIDA = "interrumpida"

_COLUMNAS_OPCIONALES = {"origen": "text", "finalizado_en": "timestamptz"}


def _select_corridas(session: Session) -> str:
    existentes = {
        r[0]
        for r in session.execute(
            text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_schema = current_schema() AND table_name = 'etl_runs'"
            )
        )
    }
    extras = [
        c if c in existentes else f"NULL::{tipo} AS {c}" for c, tipo in _COLUMNAS_OPCIONALES.items()
    ]
    return "SELECT id, fecha_datos, recurso_url, filas_precios, estado, detalle, creado_en, " + ", ".join(extras)


def leer_corridas(session: Session, limite: int = 10, solo_ok: bool = False) -> list[dict[str, Any]]:
    """Corridas más recientes primero (filas crudas, con datetimes con zona)."""
    donde = "WHERE estado = 'ok' " if solo_ok else ""
    filas = session.execute(
        text(f"{_select_corridas(session)} FROM etl_runs {donde}ORDER BY id DESC LIMIT :n"), {"n": limite}
    )
    return [dict(f._mapping) for f in filas]


def hay_lock_del_etl(session: Session) -> bool:
    """¿Hay algún advisory lock tomado en esta base? Es como el ETL se protege de corridas dobles.

    No hace falta conocer la clave del lock: la API no toma advisory locks propios, así que uno
    tomado es una corrida del ETL en marcha (CLI, otra instancia de la API...).
    """
    return bool(
        session.execute(
            text(
                "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted "
                "AND database = (SELECT oid FROM pg_database WHERE datname = current_database()))"
            )
        ).scalar()
    )


def totales(session: Session, fecha_datos: date | None) -> dict[str, Any]:
    sucursales = session.execute(text("SELECT count(*) FROM sucursales")).scalar() or 0
    productos = session.execute(text("SELECT count(*) FROM productos")).scalar() or 0
    precios = 0
    if fecha_datos is not None:  # los precios de la fecha vigente (con la política «pisar» es todo)
        precios = session.execute(text("SELECT count(*) FROM precios WHERE fecha = :f"), {"f": fecha_datos}).scalar() or 0
    return {
        "sucursales": int(sucursales),
        "productos": int(productos),
        "precios": int(precios),
        "fecha_datos": fecha_datos.isoformat() if fecha_datos else None,
    }


def iso(valor: datetime | None, zona: ZoneInfo) -> str | None:
    """datetime -> ISO 8601 en la zona local, siempre con offset (`2026-10-15T19:20:01-03:00`)."""
    if valor is None:
        return None
    if valor.tzinfo is None:
        valor = valor.replace(tzinfo=timezone.utc)
    return valor.astimezone(zona).replace(microsecond=0).isoformat()


def formatear(fila: dict[str, Any], zona: ZoneInfo, estado: str | None = None) -> dict[str, Any]:
    """Una corrida con la forma de `GET /admin/estado`."""
    creado, fin = fila.get("creado_en"), fila.get("finalizado_en")
    duracion = None
    if creado is not None and fin is not None:
        duracion = max(0, int((fin - creado).total_seconds()))
    return {
        "id": fila["id"],
        "fecha_datos": fila["fecha_datos"].isoformat() if fila.get("fecha_datos") else None,
        "estado": estado or fila["estado"],
        # Las corridas anteriores a la columna `origen` salieron del CLI: son manuales.
        "origen": fila.get("origen") or "manual",
        "filas_precios": fila.get("filas_precios"),
        "detalle": fila.get("detalle"),
        "creado_en": iso(creado, zona),
        "finalizado_en": iso(fin, zona),
        "duracion_s": duracion,
    }
