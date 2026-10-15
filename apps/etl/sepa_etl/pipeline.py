"""Corrida completa del ETL (consultar CKAN → descargar → cargar → limpiar), pensada para llamarla desde la API
(botón de admin y programación automática) o desde la CLI.

Los precios se «pisan»: cada corrida reemplaza los vigentes (ver `load.py` y `SEPA_CONSERVAR_DIAS`).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date
from typing import Callable

import psycopg

from . import config, download, load
from .download import Recurso
from .load import asegurar_esquema  # se expone acá: es parte de la interfaz de este módulo

__all__ = [
    "ActualizacionEnCurso",
    "Progreso",
    "ResultadoActualizacion",
    "actualizar",
    "asegurar_esquema",
    "consultar_ultimo_recurso",
    "ultima_fecha_cargada",
]

log = logging.getLogger("sepa_etl")

# Clave del advisory lock de Postgres que deja pasar una sola corrida a la vez (entre procesos y contenedores).
# Es el entero de los bytes ASCII «SEPA» seguidos de 0001; los locks son por base, así que no choca con otras.
CLAVE_LOCK = 0x5345504100000001

_DETALLE_INTERRUMPIDA = "El proceso se cortó antes de terminar la corrida"


@dataclass
class Progreso:
    fase: str  # 'consultando' | 'descargando' | 'cargando' | 'limpiando' | 'listo'
    porcentaje: int | None  # 0-100 de toda la corrida; None si no se sabe
    mensaje: str


class ActualizacionEnCurso(Exception):
    """Ya hay otra actualización corriendo (en este u otro proceso)."""


@dataclass
class ResultadoActualizacion:
    run_id: int
    fecha: date  # fecha de los datos; si la corrida falló antes de saberla, hoy
    estado: str  # 'ok' | 'error'
    filas_nuevas: int
    filas_actualizadas: int
    cadenas: int  # sub-ZIPs procesados (la mayoría no tiene sucursales en la provincia)
    cadenas_con_error: int
    detalle: str


class _Emisor:
    """Entrega el progreso al callback sin que pueda romper la corrida; el porcentaje nunca retrocede."""

    def __init__(self, callback: Callable[[Progreso], None] | None):
        self._callback = callback
        self._ultimo = 0
        self.fase = "consultando"

    def __call__(self, fase: str, porcentaje: int | None, mensaje: str) -> None:
        self.fase = fase
        if porcentaje is not None:
            porcentaje = self._ultimo = max(self._ultimo, min(100, porcentaje))
        if self._callback is None:
            return
        try:
            self._callback(Progreso(fase, porcentaje, mensaje))
        except Exception:
            log.debug("El callback de progreso falló (se ignora)", exc_info=True)


# ---------------------------------------------------------------- consultas sueltas

def consultar_ultimo_recurso() -> Recurso:
    """El ZIP más reciente publicado en CKAN. Lanza `requests.RequestException` si no se puede consultar
    (y `RuntimeError` si CKAN responde `success=false` o sin ningún ZIP)."""
    return download.elegir_ultimo(download.listar_recursos())


def ultima_fecha_cargada(database_url: str | None = None) -> date | None:
    """La fecha más nueva con precios cargados, o None si la base está vacía."""
    with psycopg.connect(database_url or config.database_url()) as conn:
        return conn.execute("SELECT max(fecha) FROM precios").fetchone()[0]


# ---------------------------------------------------------------- corrida

def actualizar(
    progreso: Callable[[Progreso], None] | None = None,
    origen: str = "manual",
    database_url: str | None = None,
) -> ResultadoActualizacion:
    """Descarga el último ZIP de SEPA (si hace falta), lo carga y limpia. Síncrona: tarda ~1 minuto.

    Una sola corrida a la vez: toma un advisory lock de Postgres en una conexión propia (que mantiene hasta el
    final) y, si no lo consigue, lanza `ActualizacionEnCurso`. Cualquier otro problema durante la corrida queda
    registrado en `etl_runs` y se devuelve con `estado='error'` en vez de relanzarse; solo se propagan los errores
    de base anteriores a abrir la corrida (no hay dónde registrarlos).

    `progreso` es opcional y, si falla, se ignora.
    """
    url = database_url or config.database_url()
    emitir = _Emisor(progreso)
    with psycopg.connect(url, autocommit=True) as lock:
        if not lock.execute("SELECT pg_try_advisory_lock(%s)", (CLAVE_LOCK,)).fetchone()[0]:
            raise ActualizacionEnCurso("Ya hay una actualización en curso")
        try:
            return _correr(lock, url, origen, emitir)
        finally:
            try:
                lock.execute("SELECT pg_advisory_unlock(%s)", (CLAVE_LOCK,))
            except psycopg.Error:
                pass  # si la conexión se cortó, Postgres suelta el lock igual


def _correr(lock: psycopg.Connection, url: str, origen: str, emitir: _Emisor) -> ResultadoActualizacion:
    asegurar_esquema(lock)
    # Con el lock tomado no puede haber otra corrida viva: lo que siga «en_curso» quedó colgado de un corte.
    lock.execute(
        "UPDATE etl_runs SET estado = 'interrumpida', finalizado_en = now(), detalle = %s WHERE estado = 'en_curso'",
        (_DETALLE_INTERRUMPIDA,),
    )
    run_id = lock.execute(
        "INSERT INTO etl_runs (estado, origen, creado_en) VALUES ('en_curso', %s, now()) RETURNING id", (origen,)
    ).fetchone()[0]
    log.info("Actualización #%d (origen: %s)", run_id, origen)

    fecha: date | None = None
    recurso_url: str | None = None
    resumen: load.Resumen | None = None
    try:
        emitir("consultando", 0, "Consultando el último archivo publicado")
        recurso = consultar_ultimo_recurso()
        fecha, recurso_url = date.fromisoformat(recurso.fecha), recurso.url
        emitir("consultando", 2, f"Último archivo: {recurso.nombre or recurso.url} ({fecha})")

        emitir("descargando", 2, "Descargando el archivo")
        zip_path = download.descargar(recurso, config.data_dir(), progreso=_progreso_descarga(emitir))
        emitir("descargando", 40, "Archivo listo")

        resumen = load.Resumen(fecha=fecha)
        with psycopg.connect(url, autocommit=True) as conn:
            load.cargar_cadenas(
                conn, zip_path, resumen,
                progreso=lambda i, n: emitir("cargando", 40 + 55 * (i - 1) // n, f"Cadena {i} de {n}"),
            )
            emitir("limpiando", 95, "Limpiando datos sin precios")
            if not resumen.cadenas_con_error:
                resumen.huerfanos = load.limpiar_huerfanos(conn)
        emitir("limpiando", 98, "Borrando archivos viejos")
        download.podar_zips(config.data_dir(), config.conservar_zips(), proteger=zip_path)

        estado = "error" if resumen.cadenas_con_error else "ok"
        detalle = load.detalle_corrida(resumen)
    except Exception as exc:
        log.exception("La actualización falló")
        estado = "error"
        detalle = f"Falló en la fase «{emitir.fase}»: {type(exc).__name__}: {exc}"
        if resumen and resumen.cadenas:
            detalle += f" (avance: {load.detalle_corrida(resumen)})"
    except BaseException:  # Ctrl-C u otra interrupción: no dejar la fila «en_curso»
        _cerrar(lock, run_id, "interrumpida", _DETALLE_INTERRUMPIDA, fecha, recurso_url, resumen)
        raise

    _cerrar(lock, run_id, estado, detalle, fecha, recurso_url, resumen)
    emitir("listo", 100, "Actualización terminada" if estado == "ok" else "Actualización terminada con errores")
    log.info("Actualización #%d: %s. %s", run_id, estado, detalle)
    return ResultadoActualizacion(
        run_id=run_id,
        fecha=fecha or date.today(),
        estado=estado,
        filas_nuevas=resumen.filas_nuevas if resumen else 0,
        filas_actualizadas=resumen.filas_actualizadas if resumen else 0,
        cadenas=len(resumen.cadenas) if resumen else 0,
        cadenas_con_error=len(resumen.cadenas_con_error) if resumen else 0,
        detalle=detalle,
    )


def _progreso_descarga(emitir: _Emisor) -> Callable[[int, int | None], None]:
    """Mapea los bytes descargados al tramo 2-40 % de la corrida (solo avisa cuando cambia el porcentaje)."""
    ultimo = -1

    def alimentar(descargado: int, total: int | None) -> None:
        nonlocal ultimo
        if not total:
            return
        pct = 2 + int(38 * min(descargado, total) / total)
        if pct != ultimo:
            ultimo = pct
            emitir("descargando", pct, f"Descargando: {descargado / 1_048_576:.0f} de {total / 1_048_576:.0f} MB")

    return alimentar


def _cerrar(
    lock: psycopg.Connection,
    run_id: int,
    estado: str,
    detalle: str,
    fecha: date | None,
    recurso_url: str | None,
    resumen: load.Resumen | None,
) -> None:
    lock.execute(
        "UPDATE etl_runs SET estado = %s, fecha_datos = %s, recurso_url = %s, filas_precios = %s, detalle = %s, "
        "finalizado_en = now() WHERE id = %s",
        (estado, fecha, recurso_url, resumen.filas_escritas if resumen else 0, detalle, run_id),
    )
