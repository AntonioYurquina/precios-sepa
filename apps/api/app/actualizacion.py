"""Actualización de precios disparada desde la API (botón de /admin y programación diaria).

El trabajo pesado lo hace el ETL (`sepa_etl.pipeline`); acá solo se lo orquesta:

* `Ejecutor`: la interfaz mínima contra el ETL. En producción es `ejecutor_real()` (importa
  `sepa_etl.pipeline` recién cuando hace falta); en los tests se inyecta uno falso, así se prueba
  todo sin red ni ETL.
* `Actualizador`: garantiza UNA sola corrida a la vez en este proceso, la ejecuta en un thread
  daemon y guarda el progreso en memoria para `GET /admin/estado`.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from typing import Any, Protocol

log = logging.getLogger(__name__)

# El ETL pide una cuota de espera corta para saber si la corrida arrancó o si otro proceso tenía el lock.
ESPERA_ARRANQUE_S = 2.0


class ActualizacionEnCursoError(Exception):
    """Otra corrida (de este proceso, del CLI o de otra instancia) ya tiene el lock."""


class EtlNoDisponibleError(Exception):
    """El paquete `sepa-etl` no está instalado en este entorno."""


class RecursoCkan(Protocol):
    """Lo que usamos del `Recurso` del ETL."""

    fecha: str  # 'YYYY-MM-DD'


class Ejecutor(Protocol):
    """Interfaz contra el ETL (`sepa_etl.pipeline`). Todas son síncronas y bloqueantes."""

    def consultar_ultimo_recurso(self) -> RecursoCkan: ...

    def ultima_fecha_cargada(self) -> date | None: ...

    def actualizar(self, progreso: Callable[[Any], None] | None, origen: str) -> Any: ...

    def asegurar_esquema(self, conn: Any) -> None: ...


class EjecutorReal:
    """Adaptador sobre `sepa_etl.pipeline` (se importa de forma perezosa)."""

    def __init__(self, database_url: str) -> None:
        self.database_url = database_url
        try:
            from sepa_etl import pipeline  # noqa: PLC0415
        except ImportError as exc:  # sin el ETL instalado la API sigue andando, sin actualizar
            raise EtlNoDisponibleError(f"No se pudo importar sepa_etl.pipeline: {exc}") from exc
        self._pipeline = pipeline

    def consultar_ultimo_recurso(self) -> RecursoCkan:
        return self._pipeline.consultar_ultimo_recurso()

    def ultima_fecha_cargada(self) -> date | None:
        return self._pipeline.ultima_fecha_cargada(self.database_url)

    def actualizar(self, progreso: Callable[[Any], None] | None, origen: str) -> Any:
        try:
            return self._pipeline.actualizar(progreso=progreso, origen=origen, database_url=self.database_url)
        except self._pipeline.ActualizacionEnCurso as exc:
            raise ActualizacionEnCursoError(str(exc) or "Ya hay una actualización en curso.") from exc

    def asegurar_esquema(self, conn: Any) -> None:
        self._pipeline.asegurar_esquema(conn)


def ejecutor_real(database_url: str) -> Ejecutor | None:
    """El ejecutor real, o `None` si el ETL no está instalado (se loguea una sola vez)."""
    try:
        return EjecutorReal(database_url)
    except EtlNoDisponibleError as exc:
        log.warning("%s. La actualización desde la API queda deshabilitada.", exc)
        return None


# --------------------------------------------------------------------------------------------
# Progreso de la corrida de ESTE proceso
# --------------------------------------------------------------------------------------------
@dataclass(frozen=True)
class ProgresoActual:
    fase: str  # consultando | descargando | cargando | limpiando | listo
    porcentaje: int | None
    mensaje: str
    iniciada_en: datetime
    origen: str


class YaEnCursoError(Exception):
    """Ya hay una corrida de este proceso en marcha."""


@dataclass
class _Arranque:
    """Cuenta si la corrida arrancó (primer progreso) o falló enseguida (p. ej. lock tomado)."""

    evento: threading.Event = field(default_factory=threading.Event)
    error: BaseException | None = None


class Actualizador:
    def __init__(
        self,
        ejecutor: Ejecutor | None,
        reloj: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
        espera_arranque_s: float = ESPERA_ARRANQUE_S,
    ) -> None:
        self.ejecutor = ejecutor
        self._reloj = reloj
        self.espera_arranque_s = espera_arranque_s
        self._lock = threading.Lock()
        self._corriendo = False
        self._progreso: ProgresoActual | None = None
        self.error_reciente: dict[str, str] | None = None

    # -- estado --------------------------------------------------------------------------
    @property
    def disponible(self) -> bool:
        return self.ejecutor is not None

    @property
    def en_curso(self) -> bool:
        return self._corriendo

    @property
    def progreso(self) -> ProgresoActual | None:
        return self._progreso

    # -- ejecución -----------------------------------------------------------------------
    def _reservar(self, origen: str) -> None:
        with self._lock:
            if self._corriendo:
                raise YaEnCursoError
            self._corriendo = True
            self.error_reciente = None
            self._progreso = ProgresoActual("consultando", None, "Iniciando actualización…", self._reloj(), origen)

    def _al_progresar(self, origen: str, arranque: _Arranque) -> Callable[[Any], None]:
        def callback(p: Any) -> None:
            anterior = self._progreso
            pct = getattr(p, "porcentaje", None)
            self._progreso = ProgresoActual(
                fase=str(getattr(p, "fase", "cargando")),
                porcentaje=int(pct) if pct is not None else None,
                mensaje=str(getattr(p, "mensaje", "") or ""),
                iniciada_en=anterior.iniciada_en if anterior else self._reloj(),
                origen=origen,
            )
            arranque.evento.set()

        return callback

    def _ejecutar(self, origen: str, arranque: _Arranque) -> Any:
        """Corre `actualizar()` (reservado de antemano); libera la reserva al terminar."""
        assert self.ejecutor is not None
        try:
            return self.ejecutor.actualizar(self._al_progresar(origen, arranque), origen)
        except BaseException as exc:
            arranque.error = exc
            if isinstance(exc, ActualizacionEnCursoError):
                log.info("Actualización (%s) no arrancó: ya hay otra en curso.", origen)
            else:
                log.exception("Falló la actualización (%s)", origen)
                self.error_reciente = {"mensaje": f"{type(exc).__name__}: {exc}", "en": self._reloj().isoformat()}
            raise
        finally:
            with self._lock:
                self._corriendo = False
                self._progreso = None
            arranque.evento.set()

    def iniciar_en_hilo(self, origen: str = "manual") -> None:
        """Arranca la corrida en un thread daemon sin esperar a que termine.

        Espera como mucho `espera_arranque_s` a ver si arrancó; así un lock tomado por otro proceso
        se informa en el momento (`ActualizacionEnCursoError`) y no recién en el log.
        """
        if self.ejecutor is None:
            raise EtlNoDisponibleError("El ETL no está instalado en este entorno.")
        self._reservar(origen)
        arranque = _Arranque()

        def correr() -> None:
            try:
                self._ejecutar(origen, arranque)
            except BaseException:  # ya registrado en _ejecutar; un thread no debe morir con traceback duplicado
                pass

        hilo = threading.Thread(target=correr, name=f"actualizacion-{origen}", daemon=True)
        hilo.start()
        arranque.evento.wait(self.espera_arranque_s)
        if arranque.error is not None:
            raise arranque.error

    def ejecutar_bloqueante(self, origen: str) -> Any:
        """Corre la actualización en el thread que llama (lo usa el scheduler vía `to_thread`)."""
        if self.ejecutor is None:
            raise EtlNoDisponibleError("El ETL no está instalado en este entorno.")
        self._reservar(origen)
        return self._ejecutar(origen, _Arranque())
