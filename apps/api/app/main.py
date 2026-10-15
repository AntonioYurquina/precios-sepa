"""PreciosYa API: comparador de precios de supermercados con datos abiertos SEPA."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from . import consultas, corridas
from .actualizacion import Actualizador, Ejecutor, ejecutor_real
from .config import Settings, get_settings
from .db import get_engine, get_session
from .programacion import ConfigProgramacion, Programador
from .routers import admin, listas, precios, productos
from .schemas import HealthOut

log = logging.getLogger(__name__)

# uvicorn solo configura sus propios loggers: sin esto los INFO de la actualización/scheduler no se ven.
_log_app = logging.getLogger("app")
_log_app.setLevel(logging.INFO)
if not _log_app.handlers:
    _manejador = logging.StreamHandler()
    _manejador.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s %(name)s: %(message)s", "%H:%M:%S"))
    _log_app.addHandler(_manejador)

DESCRIPCION = """
Comparador de precios de supermercados de Salta con los datos abiertos SEPA (Precios Claros).

Fuente: Precios Claros – Base SEPA, Secretaría de Comercio (datos.produccion.gob.ar), CC BY 4.0.

Todos los endpoints trabajan sobre la última fecha cargada, salvo que se pase `?fecha=YYYY-MM-DD`.
"""


def _migrar_esquema(ejecutor: Ejecutor, settings: Settings) -> None:
    """`etl_runs` gana columnas con el ETL (origen, finalizado_en): migración idempotente al arrancar,
    con una conexión directa de escritura (la de la API es de solo lectura)."""
    import psycopg

    with psycopg.connect(settings.database_url_psycopg, connect_timeout=5) as conn:
        ejecutor.asegurar_esquema(conn)
        conn.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    # Los tests inyectan un ejecutor falso en `app.state.ejecutor`; si no, el ETL real (si está instalado).
    ejecutor = getattr(app.state, "ejecutor", None) or ejecutor_real(settings.database_url_psycopg)
    actualizador = Actualizador(ejecutor)
    app.state.actualizador = actualizador
    app.state.programador = None

    if ejecutor is not None:
        try:
            await asyncio.to_thread(_migrar_esquema, ejecutor, settings)
        except Exception as exc:  # sin base al arrancar, o sin permisos: se sigue (la API lee igual)
            log.warning("No se pudo asegurar el esquema de etl_runs: %s", exc)
        if settings.actualizacion_automatica:
            cfg = ConfigProgramacion(
                activa=True,
                hora=settings.hora_actualizacion,
                zona=settings.zona,
                reintento_min=settings.reintento_min,
                tick_s=settings.scheduler_tick_s,
            )
            app.state.programador = Programador(cfg, actualizador)
            app.state.programador.iniciar()
            log.info(
                "Actualización automática activa: todos los días %s (%s), reintento cada %d min.",
                settings.hora_actualizacion.strftime("%H:%M"), settings.zona_horaria, settings.reintento_min,
            )
    yield
    if app.state.programador is not None:
        await app.state.programador.detener()
    if get_engine.cache_info().currsize:  # no crear un engine solo para cerrarlo
        get_engine().dispose()


app = FastAPI(title="PreciosYa API", version="0.1.0", description=DESCRIPCION, lifespan=lifespan)
# Valores por defecto hasta que corra el lifespan (que los reemplaza con el ejecutor real o el de test).
app.state.actualizador = Actualizador(None)
app.state.programador = None

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(get_settings().cors_origins),
    allow_methods=["*"],
    # `Authorization` explícito: el comodín «*» de CORS no lo cubre (lo necesitan los /admin/*).
    allow_headers=["*", "Authorization"],
)

app.include_router(productos.router)
app.include_router(precios.router)
app.include_router(listas.router)
app.include_router(admin.router)


@app.exception_handler(SQLAlchemyError)
async def error_de_base(_: Request, exc: SQLAlchemyError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": "La base de datos no está disponible."})


@app.get("/health", response_model=HealthOut, tags=["salud"], summary="Estado de la API")
def health(session: Session = Depends(get_session)):
    """`503` con `{"status": "error", ...}` si la base no responde."""
    provincia = get_settings().provincia
    try:
        ultima = consultas.ultima_fecha(session)
    except SQLAlchemyError as exc:
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "detail": f"La base de datos no responde ({type(exc).__name__}).",
                "ultima_fecha": None,
                "provincia": provincia,
                "ultima_actualizacion": None,
            },
        )
    return {
        "status": "ok",
        "ultima_fecha": ultima,
        "provincia": provincia,
        "ultima_actualizacion": _ultima_actualizacion(session),
    }


def _ultima_actualizacion(session: Session) -> str | None:
    """`finalizado_en` de la última corrida ok del ETL (ISO con zona), o `None` si no hay ninguna."""
    try:
        filas = corridas.leer_corridas(session, 1, solo_ok=True)
    except SQLAlchemyError:  # p. ej. todavía no existe `etl_runs`: el health no tiene que caerse por eso
        session.rollback()
        return None
    if not filas:
        return None
    return corridas.iso(filas[0].get("finalizado_en") or filas[0].get("creado_en"), get_settings().zona)
