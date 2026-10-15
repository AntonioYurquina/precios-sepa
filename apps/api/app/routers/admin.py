"""Sección administrativa: estado de la carga de precios y botón «Actualizar ahora».

Todo `/admin/*` exige `Authorization: Bearer <ADMIN_TOKEN>`. Sin `ADMIN_TOKEN` configurado la
sección está deshabilitada (503). El token nunca se loguea ni se devuelve.
"""

from __future__ import annotations

import hmac
import logging
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .. import consultas, corridas
from ..actualizacion import (
    Actualizador,
    ActualizacionEnCursoError,
    EtlNoDisponibleError,
    YaEnCursoError,
)
from ..config import Settings, get_settings
from ..db import get_session
from ..programacion import Programador

log = logging.getLogger(__name__)


# --------------------------------------------------------------------------------------------
# Dependencias
# --------------------------------------------------------------------------------------------
def settings_dep() -> Settings:
    return get_settings()


# `auto_error=False`: los errores los armamos nosotros (503 / 401 con el mensaje del contrato). Declararlo
# como esquema de seguridad hace que /docs muestre el botón «Authorize».
_bearer = HTTPBearer(auto_error=False, description="ADMIN_TOKEN de la configuración del servidor")


def exigir_admin(
    credenciales: HTTPAuthorizationCredentials | None = Depends(_bearer),
    settings: Settings = Depends(settings_dep),
) -> None:
    if not settings.admin_token:
        raise HTTPException(
            status_code=503, detail="Administración deshabilitada: falta ADMIN_TOKEN en la configuración."
        )
    token = (credenciales.credentials if credenciales else "").strip()
    # compare_digest en bytes: tiempo constante y sin romper con caracteres no ASCII.
    if not token or not hmac.compare_digest(token.encode("utf-8"), settings.admin_token.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Token de administración inválido.")


def actualizador_dep(request: Request) -> Actualizador:
    return request.app.state.actualizador


def programador_dep(request: Request) -> Programador | None:
    return getattr(request.app.state, "programador", None)


router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(exigir_admin)])


# --------------------------------------------------------------------------------------------
# GET /admin/estado
# --------------------------------------------------------------------------------------------
def construir_estado(
    session: Session,
    settings: Settings,
    actualizador: Actualizador,
    programador: Programador | None,
    ahora: datetime | None = None,
) -> dict[str, Any]:
    zona = settings.zona
    ahora = (ahora or datetime.now(timezone.utc)).astimezone(zona)

    filas = corridas.leer_corridas(session, 10)
    exitosa = corridas.leer_corridas(session, 1, solo_ok=True)

    # ¿Hay una corrida en marcha? De este proceso (memoria) o de otro (fila `en_curso` + lock de Postgres).
    fila_en_curso = next((f for f in filas if f["estado"] == corridas.ESTADO_EN_CURSO), None)
    lock_externo = bool(fila_en_curso) and not actualizador.en_curso and corridas.hay_lock_del_etl(session)

    progreso: dict[str, Any] | None = None
    if actualizador.en_curso and actualizador.progreso is not None:
        p = actualizador.progreso
        progreso = {
            "fase": p.fase,
            "porcentaje": p.porcentaje,
            "mensaje": p.mensaje,
            "iniciada_en": corridas.iso(p.iniciada_en, zona),
            "origen": p.origen,
        }
    elif lock_externo and fila_en_curso is not None:
        progreso = {
            "fase": "cargando",
            "porcentaje": None,
            "mensaje": "Actualización en curso (otro proceso)",
            "iniciada_en": corridas.iso(fila_en_curso["creado_en"], zona),
            "origen": fila_en_curso.get("origen") or "manual",
        }

    def formato(f: dict[str, Any]) -> dict[str, Any]:
        # `en_curso` sin proceso vivo: murió a mitad de camino (el ETL la marca `interrumpida` en la corrida siguiente).
        huerfana = f["estado"] == corridas.ESTADO_EN_CURSO and not actualizador.en_curso and not lock_externo
        return corridas.formatear(f, zona, corridas.ESTADO_INTERRUMPIDA if huerfana else None)

    historial = [formato(f) for f in filas]
    fecha_datos = consultas.ultima_fecha(session)

    estado: dict[str, Any] = {
        "en_curso": progreso is not None,
        "progreso": progreso,
        "ultima": historial[0] if historial else None,
        "ultima_exitosa": formato(exitosa[0]) if exitosa else None,
        "historial": historial,
        "programacion": {
            "automatica_activa": bool(settings.actualizacion_automatica and programador is not None),
            "hora": settings.hora_actualizacion.strftime("%H:%M"),
            "zona_horaria": settings.zona_horaria,
            "proxima": corridas.iso(programador.proxima(ahora), zona) if programador is not None else None,
            "reintento_min": settings.reintento_min,
        },
        "politica": {"conservar_dias": settings.conservar_dias},
        "totales": corridas.totales(session, fecha_datos),
    }
    if actualizador.error_reciente:  # extra al contrato: la corrida de este proceso murió sin dejar fila
        estado["error_reciente"] = actualizador.error_reciente
    return estado


@router.get("/estado", summary="Estado de la carga de precios, historial y programación")
def estado(
    session: Session = Depends(get_session),
    settings: Settings = Depends(settings_dep),
    actualizador: Actualizador = Depends(actualizador_dep),
    programador: Programador | None = Depends(programador_dep),
):
    return construir_estado(session, settings, actualizador, programador)


# --------------------------------------------------------------------------------------------
# POST /admin/actualizar
# --------------------------------------------------------------------------------------------
@router.post("/actualizar", status_code=202, summary="Actualizar los precios ahora (re-consulta SEPA)")
async def actualizar(
    session: Session = Depends(get_session),
    actualizador: Actualizador = Depends(actualizador_dep),
):
    """Arranca la actualización en segundo plano y responde enseguida (`202`). Seguí el avance con
    `GET /admin/estado`. `409` si ya hay una corrida (de este proceso o con el lock tomado)."""
    en_curso = JSONResponse(status_code=409, content={"detail": "Ya hay una actualización en curso."})
    if not actualizador.disponible:
        raise HTTPException(status_code=503, detail="El ETL no está instalado en este entorno.")
    if actualizador.en_curso or await run_in_threadpool(corridas.hay_lock_del_etl, session):
        return en_curso
    try:
        await run_in_threadpool(actualizador.iniciar_en_hilo, "manual")
    except (YaEnCursoError, ActualizacionEnCursoError):
        return en_curso
    except EtlNoDisponibleError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        log.warning("No se pudo iniciar la actualización: %s", exc)
        raise HTTPException(status_code=500, detail=f"No se pudo iniciar la actualización: {exc}") from exc
    return {"iniciada": True, "origen": "manual"}
