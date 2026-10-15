"""Dobles del ETL para probar la actualización sin red ni ETL real."""

from __future__ import annotations

import threading
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from app.actualizacion import ActualizacionEnCursoError


@dataclass
class FakeRecurso:
    fecha: str  # 'YYYY-MM-DD', como el `Recurso.fecha` del ETL


@dataclass
class FakeResultado:
    estado: str = "ok"
    filas_nuevas: int = 100
    filas_actualizadas: int = 0
    run_id: int = 1


@dataclass
class FakeProgreso:
    fase: str
    porcentaje: int | None
    mensaje: str


@dataclass
class FakeEjecutor:
    """Ejecutor falso: registra las llamadas y se puede programar para fallar o quedarse esperando."""

    recurso_fecha: str = "2026-10-15"
    cargada: date | None = None
    # Programación de fallas
    falla_consulta: BaseException | None = None
    falla_actualizar: BaseException | None = None
    resultado: FakeResultado = field(default_factory=FakeResultado)
    emitir_progreso: bool = True
    # Para simular una corrida larga: `actualizar` se queda esperando `liberar`.
    bloquear: bool = False
    liberar: threading.Event = field(default_factory=threading.Event)
    # Registros
    consultas: int = 0
    actualizaciones: list[str] = field(default_factory=list)
    esquemas: list[Any] = field(default_factory=list)
    arranco: threading.Event = field(default_factory=threading.Event)

    def consultar_ultimo_recurso(self) -> FakeRecurso:
        self.consultas += 1
        if self.falla_consulta is not None:
            raise self.falla_consulta
        return FakeRecurso(self.recurso_fecha)

    def ultima_fecha_cargada(self) -> date | None:
        return self.cargada

    def actualizar(self, progreso, origen: str):
        self.actualizaciones.append(origen)
        if self.falla_actualizar is not None:
            raise self.falla_actualizar
        if progreso is not None and self.emitir_progreso:
            progreso(FakeProgreso("cargando", 63, "Cadena 10 de 16"))
        self.arranco.set()
        if self.bloquear:
            self.liberar.wait(10)
        if self.resultado.estado == "ok":
            self.cargada = date.fromisoformat(self.recurso_fecha)
        return self.resultado

    def asegurar_esquema(self, conn) -> None:
        self.esquemas.append(conn)


def en_curso() -> ActualizacionEnCursoError:
    return ActualizacionEnCursoError("Ya hay una actualización en curso.")
