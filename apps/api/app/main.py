"""PreciosYa API: comparador de precios de supermercados con datos abiertos SEPA."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from . import consultas
from .config import get_settings
from .db import get_engine, get_session
from .routers import listas, precios, productos
from .schemas import HealthOut

DESCRIPCION = """
Comparador de precios de supermercados de Salta con los datos abiertos SEPA (Precios Claros).

Fuente: Precios Claros – Base SEPA, Secretaría de Comercio (datos.produccion.gob.ar), CC BY 4.0.

Todos los endpoints trabajan sobre la última fecha cargada, salvo que se pase `?fecha=YYYY-MM-DD`.
"""


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    if get_engine.cache_info().currsize:  # no crear un engine solo para cerrarlo
        get_engine().dispose()


app = FastAPI(title="PreciosYa API", version="0.1.0", description=DESCRIPCION, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(get_settings().cors_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(productos.router)
app.include_router(precios.router)
app.include_router(listas.router)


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
            },
        )
    return {"status": "ok", "ultima_fecha": ultima, "provincia": provincia}
