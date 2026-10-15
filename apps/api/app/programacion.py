"""Programación diaria de la actualización de precios (tarea asyncio dentro de la API).

La lógica de decisión es PURA (reloj y estado se pasan como argumentos) para poder probarla sin
esperar horas: `toca_consultar`, `resolver_consulta`, `proxima_ejecucion`. `Programador` es la
cáscara asyncio que las usa con el ejecutor del ETL.

Regla (en cada tick): si está activa, no hay una corrida en curso y la hora local ya pasó la hora
programada, y no se consultó CKAN hace menos de `reintento_min` ni se agotaron los 4 intentos del
día → se consulta CKAN. Si el recurso es más nuevo que lo cargado → se actualiza. Como la condición
es «ya pasó la hora», si el servidor estaba apagado a las 13:30 actualiza apenas arranca.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from .actualizacion import Actualizador, ActualizacionEnCursoError, YaEnCursoError

log = logging.getLogger(__name__)

MAX_INTENTOS_DIA = 4


@dataclass(frozen=True)
class ConfigProgramacion:
    activa: bool
    hora: time
    zona: ZoneInfo
    reintento_min: int
    tick_s: int


@dataclass
class EstadoDia:
    """Qué pasó hoy (hora local) con la actualización automática."""

    dia: date | None = None
    intentos: int = 0  # consultas/corridas que no dejaron los datos al día
    ultima_consulta: datetime | None = None
    resuelto: bool = False  # ya está al día: no hay nada más que hacer hoy


def normalizar_dia(estado: EstadoDia, hoy: date) -> EstadoDia:
    """Si cambió el día, arranca de cero (sin mutar el original)."""
    return estado if estado.dia == hoy else EstadoDia(dia=hoy)


def toca_consultar(ahora: datetime, cfg: ConfigProgramacion, estado: EstadoDia, en_curso: bool) -> bool:
    """¿Hay que consultar CKAN en este tick? `ahora` es la hora local (con zona)."""
    if not cfg.activa or en_curso:
        return False
    estado = normalizar_dia(estado, ahora.date())
    if ahora.time() < cfg.hora:
        return False
    if estado.resuelto or estado.intentos >= MAX_INTENTOS_DIA:
        return False
    if estado.ultima_consulta is not None and ahora - estado.ultima_consulta < timedelta(minutes=cfg.reintento_min):
        return False
    return True


Decision = Literal["actualizar", "al_dia", "esperar"]


def resolver_consulta(fecha_recurso: date, cargada: date | None, hoy: date) -> Decision:
    """Qué hacer con lo que informó CKAN.

    * `actualizar`: el recurso es más nuevo que lo cargado (o no hay nada cargado).
    * `al_dia`: no hay nada más nuevo y el recurso ya es de hoy: se terminó por hoy.
    * `esperar`: no hay nada más nuevo pero el recurso es de un día anterior, o sea que SEPA todavía
      no publicó el de hoy: se vuelve a consultar más tarde (hasta agotar los intentos del día).
    """
    if cargada is None or fecha_recurso > cargada:
        return "actualizar"
    return "al_dia" if fecha_recurso >= hoy else "esperar"


def _a_las(dia: date, cfg: ConfigProgramacion) -> datetime:
    return datetime.combine(dia, cfg.hora, tzinfo=cfg.zona)


def proxima_ejecucion(ahora: datetime, cfg: ConfigProgramacion, estado: EstadoDia) -> datetime | None:
    """Cuándo es la próxima consulta automática (`None` si la programación está apagada)."""
    if not cfg.activa:
        return None
    hoy = ahora.date()
    estado = normalizar_dia(estado, hoy)
    manana = _a_las(hoy + timedelta(days=1), cfg)
    if estado.resuelto or estado.intentos >= MAX_INTENTOS_DIA:
        return manana
    hoy_a_la_hora = _a_las(hoy, cfg)
    if ahora < hoy_a_la_hora:
        return hoy_a_la_hora
    if estado.ultima_consulta is None:
        return ahora  # ya pasó la hora y todavía no se consultó: toca en el próximo tick
    siguiente = max(ahora, estado.ultima_consulta + timedelta(minutes=cfg.reintento_min))
    return siguiente if siguiente.date() == hoy else manana


class Programador:
    """Tarea de fondo: cada `tick_s` evalúa si toca actualizar. Nunca deja que un error la mate."""

    def __init__(
        self,
        cfg: ConfigProgramacion,
        actualizador: Actualizador,
        reloj: Callable[[], datetime] | None = None,
    ) -> None:
        self.cfg = cfg
        self.actualizador = actualizador
        self._reloj = reloj or (lambda: datetime.now(cfg.zona))
        self.estado = EstadoDia()
        self._tarea: asyncio.Task[None] | None = None

    # -- para /admin/estado -----------------------------------------------------------------
    def proxima(self, ahora: datetime | None = None) -> datetime | None:
        return proxima_ejecucion((ahora or self._reloj()).astimezone(self.cfg.zona), self.cfg, self.estado)

    # -- ciclo ------------------------------------------------------------------------------
    async def tick(self, ahora: datetime | None = None) -> None:
        try:
            await self._tick(ahora)
        except Exception:
            log.exception("Error en el scheduler de actualización (se sigue en el próximo tick)")

    async def _tick(self, ahora: datetime | None) -> None:
        ahora = (ahora or self._reloj()).astimezone(self.cfg.zona)
        self.estado = normalizar_dia(self.estado, ahora.date())
        ejecutor = self.actualizador.ejecutor
        if ejecutor is None or not toca_consultar(ahora, self.cfg, self.estado, self.actualizador.en_curso):
            return

        self.estado.ultima_consulta = ahora
        try:
            recurso = await asyncio.to_thread(ejecutor.consultar_ultimo_recurso)
            cargada = await asyncio.to_thread(ejecutor.ultima_fecha_cargada)
            fecha_recurso = recurso.fecha if isinstance(recurso.fecha, date) else date.fromisoformat(recurso.fecha)
        except Exception as exc:
            self.estado.intentos += 1
            log.warning(
                "Consulta a CKAN fallida (%s); intento %d de %d del día", exc, self.estado.intentos, MAX_INTENTOS_DIA
            )
            return

        decision = resolver_consulta(fecha_recurso, cargada, ahora.date())
        if decision == "al_dia":
            log.info("Datos al día (cargada=%s, recurso=%s): nada para actualizar hoy.", cargada, fecha_recurso)
            self.estado.resuelto = True
            return
        if decision == "esperar":
            self.estado.intentos += 1
            log.info(
                "SEPA todavía no publicó los datos de hoy (recurso=%s); reintento en %d min (intento %d de %d).",
                fecha_recurso, self.cfg.reintento_min, self.estado.intentos, MAX_INTENTOS_DIA,
            )
            return

        log.info("Hay datos más nuevos (recurso=%s, cargada=%s): actualizando.", fecha_recurso, cargada)
        try:
            resultado = await asyncio.to_thread(self.actualizador.ejecutar_bloqueante, "automatica")
        except (YaEnCursoError, ActualizacionEnCursoError):
            log.info("Otra actualización está en curso; la automática espera al próximo tick.")
            self.estado.ultima_consulta = None  # no cuenta como intento
            return
        except Exception:
            self.estado.intentos += 1
            return  # ya logueado por el Actualizador
        if getattr(resultado, "estado", "ok") == "ok":
            self.estado.resuelto = True
        else:
            self.estado.intentos += 1
            log.warning("La actualización automática terminó con estado %s.", getattr(resultado, "estado", "?"))

    async def _bucle(self) -> None:
        while True:
            await self.tick()
            await asyncio.sleep(self.cfg.tick_s)

    def iniciar(self) -> None:
        if self._tarea is None and self.cfg.activa and self.actualizador.ejecutor is not None:
            self._tarea = asyncio.create_task(self._bucle(), name="programador-actualizacion")

    async def detener(self) -> None:
        if self._tarea is not None:
            self._tarea.cancel()
            try:
                await self._tarea
            except asyncio.CancelledError:
                pass
            self._tarea = None
