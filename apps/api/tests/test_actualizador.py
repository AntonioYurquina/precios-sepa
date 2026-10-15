"""`Actualizador` (una corrida a la vez, progreso en memoria) y el adaptador `EjecutorReal`."""

from __future__ import annotations

import sys
import threading
import types
from datetime import datetime, timezone

import pytest
from fakes import FakeEjecutor, FakeProgreso, FakeResultado, en_curso

from app.actualizacion import (
    Actualizador,
    ActualizacionEnCursoError,
    EjecutorReal,
    EtlNoDisponibleError,
    YaEnCursoError,
)

AHORA = datetime(2026, 10, 15, 22, 20, 1, tzinfo=timezone.utc)


def nuevo(fake: FakeEjecutor | None, espera=0.5) -> Actualizador:
    return Actualizador(fake, reloj=lambda: AHORA, espera_arranque_s=espera)


def test_en_hilo_expone_el_progreso_y_libera_al_terminar():
    fake = FakeEjecutor(bloquear=True)
    act = nuevo(fake)
    act.iniciar_en_hilo("manual")
    assert act.en_curso is True
    p = act.progreso
    assert (p.fase, p.porcentaje, p.mensaje, p.origen, p.iniciada_en) == ("cargando", 63, "Cadena 10 de 16", "manual", AHORA)
    fake.liberar.set()
    for _ in range(100):
        if not act.en_curso:
            break
        threading.Event().wait(0.02)
    assert act.en_curso is False and act.progreso is None
    assert fake.actualizaciones == ["manual"]


def test_no_arranca_dos_a_la_vez():
    fake = FakeEjecutor(bloquear=True)
    act = nuevo(fake)
    act.iniciar_en_hilo("manual")
    with pytest.raises(YaEnCursoError):
        act.iniciar_en_hilo("manual")
    with pytest.raises(YaEnCursoError):
        act.ejecutar_bloqueante("automatica")
    assert fake.actualizaciones == ["manual"]
    fake.liberar.set()


def test_lock_tomado_por_otro_proceso_se_informa_al_instante_y_no_deja_el_estado_colgado():
    act = nuevo(FakeEjecutor(falla_actualizar=en_curso()))
    with pytest.raises(ActualizacionEnCursoError):
        act.iniciar_en_hilo("manual")
    assert act.en_curso is False and act.progreso is None
    assert act.error_reciente is None  # no es un error: simplemente había otra corrida


def test_un_fallo_inesperado_queda_registrado_y_libera():
    act = nuevo(FakeEjecutor(falla_actualizar=RuntimeError("se cayó la DB")))
    with pytest.raises(RuntimeError):
        act.iniciar_en_hilo("manual")
    assert act.en_curso is False
    assert "se cayó la DB" in act.error_reciente["mensaje"]
    # y se puede volver a intentar (y el error viejo se limpia)
    act.ejecutor.falla_actualizar = None
    act.iniciar_en_hilo("manual")
    assert act.error_reciente is None


def test_bloqueante_devuelve_el_resultado():
    act = nuevo(FakeEjecutor(resultado=FakeResultado(estado="ok", filas_nuevas=7)))
    r = act.ejecutar_bloqueante("automatica")
    assert (r.estado, r.filas_nuevas) == ("ok", 7)
    assert act.en_curso is False


def test_sin_ejecutor():
    act = nuevo(None)
    assert act.disponible is False
    with pytest.raises(EtlNoDisponibleError):
        act.iniciar_en_hilo("manual")
    with pytest.raises(EtlNoDisponibleError):
        act.ejecutar_bloqueante("automatica")


def test_el_progreso_tolera_porcentaje_nulo():
    fake = FakeEjecutor(bloquear=True)
    fake.actualizar_orig = fake.actualizar

    def con_progreso(progreso, origen):
        progreso(FakeProgreso("descargando", None, "Bajando el ZIP"))
        return fake.actualizar_orig(progreso, origen)

    fake.actualizar = con_progreso
    act = nuevo(fake)
    act.iniciar_en_hilo("automatica")
    assert (act.progreso.fase, act.progreso.porcentaje, act.progreso.origen) == ("cargando", 63, "automatica")
    fake.liberar.set()


# --- EjecutorReal: traduce `ActualizacionEnCurso` del ETL a la excepción de la API --------------------
def test_ejecutor_real_traduce_la_excepcion_de_lock(monkeypatch):
    import sepa_etl

    class ActualizacionEnCurso(Exception):
        pass

    pipeline = types.ModuleType("sepa_etl.pipeline")
    pipeline.ActualizacionEnCurso = ActualizacionEnCurso
    llamadas = {}

    def actualizar(progreso=None, origen="manual", database_url=None):
        llamadas.update(origen=origen, database_url=database_url)
        raise ActualizacionEnCurso("ya hay otra")

    pipeline.actualizar = actualizar
    pipeline.ultima_fecha_cargada = lambda database_url=None: llamadas.setdefault("fecha_url", database_url)
    monkeypatch.setitem(sys.modules, "sepa_etl.pipeline", pipeline)
    monkeypatch.setattr(sepa_etl, "pipeline", pipeline, raising=False)

    ej = EjecutorReal("postgresql://u:p@h/db_test")
    with pytest.raises(ActualizacionEnCursoError):
        ej.actualizar(None, "automatica")
    assert llamadas == {"origen": "automatica", "database_url": "postgresql://u:p@h/db_test"}
    ej.ultima_fecha_cargada()
    assert llamadas["fecha_url"] == "postgresql://u:p@h/db_test"


def test_ejecutor_real_sin_etl_instalado(monkeypatch):
    monkeypatch.setitem(sys.modules, "sepa_etl.pipeline", None)  # fuerza ImportError
    monkeypatch.delattr("sepa_etl.pipeline", raising=False)
    with pytest.raises(EtlNoDisponibleError):
        EjecutorReal("postgresql://x")
