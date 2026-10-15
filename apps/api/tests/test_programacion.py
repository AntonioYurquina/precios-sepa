"""Lógica de la programación diaria: funciones puras + `Programador.tick` con un ejecutor falso."""

from __future__ import annotations

import asyncio
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from fakes import FakeEjecutor, FakeResultado, en_curso

from app.actualizacion import Actualizador
from app.programacion import (
    MAX_INTENTOS_DIA,
    ConfigProgramacion,
    EstadoDia,
    Programador,
    proxima_ejecucion,
    resolver_consulta,
    toca_consultar,
)

ZONA = ZoneInfo("America/Argentina/Salta")  # UTC-3 todo el año
CFG = ConfigProgramacion(activa=True, hora=time(13, 30), zona=ZONA, reintento_min=30, tick_s=300)
HOY = date(2026, 10, 15)


def a(hora: str, dia: date = HOY) -> datetime:
    h, m = hora.split(":")
    return datetime(dia.year, dia.month, dia.day, int(h), int(m), tzinfo=ZONA)


# --- toca_consultar -------------------------------------------------------------------------
def test_antes_de_la_hora_no_toca():
    assert toca_consultar(a("13:29"), CFG, EstadoDia(), en_curso=False) is False
    assert toca_consultar(a("00:00"), CFG, EstadoDia(), en_curso=False) is False


def test_a_la_hora_y_despues_toca():
    assert toca_consultar(a("13:30"), CFG, EstadoDia(), en_curso=False) is True
    assert toca_consultar(a("23:59"), CFG, EstadoDia(), en_curso=False) is True  # servidor que arrancó tarde


def test_no_toca_si_esta_apagada_o_hay_una_corrida_en_curso():
    assert toca_consultar(a("14:00"), ConfigProgramacion(False, CFG.hora, ZONA, 30, 300), EstadoDia(), False) is False
    assert toca_consultar(a("14:00"), CFG, EstadoDia(), en_curso=True) is False


def test_no_toca_si_ya_esta_resuelto_hoy():
    assert toca_consultar(a("14:00"), CFG, EstadoDia(dia=HOY, resuelto=True), False) is False


def test_respeta_el_intervalo_de_reintento():
    est = EstadoDia(dia=HOY, intentos=1, ultima_consulta=a("13:30"))
    assert toca_consultar(a("13:59"), CFG, est, False) is False
    assert toca_consultar(a("14:00"), CFG, est, False) is True


def test_tope_de_intentos_por_dia():
    est = EstadoDia(dia=HOY, intentos=MAX_INTENTOS_DIA, ultima_consulta=a("13:30"))
    assert toca_consultar(a("18:00"), CFG, est, False) is False
    assert toca_consultar(a("18:00"), CFG, EstadoDia(dia=HOY, intentos=MAX_INTENTOS_DIA - 1), False) is True


def test_un_nuevo_dia_reinicia_el_estado():
    ayer = EstadoDia(dia=HOY - timedelta(days=1), intentos=4, resuelto=True, ultima_consulta=a("13:30", HOY - timedelta(days=1)))
    assert toca_consultar(a("13:30"), CFG, ayer, False) is True


# --- resolver_consulta ----------------------------------------------------------------------
def test_resolver_consulta():
    assert resolver_consulta(date(2026, 10, 15), None, HOY) == "actualizar"                    # nada cargado
    assert resolver_consulta(date(2026, 10, 15), date(2026, 10, 14), HOY) == "actualizar"      # recurso más nuevo
    assert resolver_consulta(date(2026, 10, 15), date(2026, 10, 15), HOY) == "al_dia"          # ya cargado y es de hoy
    assert resolver_consulta(date(2026, 10, 14), date(2026, 10, 14), HOY) == "esperar"         # SEPA aún no publicó hoy


# --- proxima_ejecucion ----------------------------------------------------------------------
def test_proxima_antes_de_la_hora_es_hoy_a_la_hora():
    assert proxima_ejecucion(a("09:00"), CFG, EstadoDia()) == a("13:30")


def test_proxima_si_ya_se_resolvio_es_manana():
    assert proxima_ejecucion(a("14:00"), CFG, EstadoDia(dia=HOY, resuelto=True)) == a("13:30", HOY + timedelta(days=1))
    assert proxima_ejecucion(a("14:00"), CFG, EstadoDia(dia=HOY, intentos=4)) == a("13:30", HOY + timedelta(days=1))


def test_proxima_despues_de_la_hora_sin_consultar_es_ahora_y_con_reintento_pendiente_es_el_reintento():
    assert proxima_ejecucion(a("15:00"), CFG, EstadoDia()) == a("15:00")
    est = EstadoDia(dia=HOY, intentos=1, ultima_consulta=a("14:50"))
    assert proxima_ejecucion(a("15:00"), CFG, est) == a("15:20")
    # reintento que caería pasada la medianoche -> la ventana del día siguiente
    tarde = EstadoDia(dia=HOY, intentos=1, ultima_consulta=a("23:50"))
    assert proxima_ejecucion(a("23:55"), CFG, tarde) == a("13:30", HOY + timedelta(days=1))


def test_proxima_apagada_es_none():
    assert proxima_ejecucion(a("09:00"), ConfigProgramacion(False, CFG.hora, ZONA, 30, 300), EstadoDia()) is None


# --- Programador.tick (con ejecutor falso) -------------------------------------------------------
def armar(fake: FakeEjecutor, reloj=None) -> tuple[Programador, Actualizador]:
    act = Actualizador(fake, espera_arranque_s=0.05)
    return Programador(CFG, act, reloj=reloj), act


def tick(prog: Programador, ahora: datetime) -> None:
    asyncio.run(prog.tick(ahora))


def test_antes_de_la_hora_no_consulta_nada():
    fake = FakeEjecutor(cargada=date(2026, 10, 14))
    prog, _ = armar(fake)
    tick(prog, a("13:00"))
    assert fake.consultas == 0 and fake.actualizaciones == []


def test_a_la_hora_con_datos_mas_nuevos_actualiza_como_automatica():
    fake = FakeEjecutor(recurso_fecha="2026-10-15", cargada=date(2026, 10, 14))
    prog, _ = armar(fake)
    tick(prog, a("13:30"))
    assert fake.consultas == 1 and fake.actualizaciones == ["automatica"]
    assert prog.estado.resuelto is True
    tick(prog, a("14:00"))  # ya resuelto: no vuelve a consultar CKAN
    assert fake.consultas == 1


def test_servidor_apagado_a_la_hora_programada_actualiza_al_arrancar():
    fake = FakeEjecutor(recurso_fecha="2026-10-15", cargada=date(2026, 10, 14))
    prog, _ = armar(fake)
    tick(prog, a("20:45"))  # arrancó a la noche
    assert fake.actualizaciones == ["automatica"]


def test_sin_nada_cargado_actualiza():
    fake = FakeEjecutor(cargada=None)
    prog, _ = armar(fake)
    tick(prog, a("13:30"))
    assert fake.actualizaciones == ["automatica"]


def test_ya_cargado_y_de_hoy_no_actualiza_y_no_vuelve_a_consultar():
    fake = FakeEjecutor(recurso_fecha="2026-10-15", cargada=date(2026, 10, 15))
    prog, _ = armar(fake)
    tick(prog, a("13:30"))
    assert fake.consultas == 1 and fake.actualizaciones == [] and prog.estado.resuelto is True
    tick(prog, a("15:00"))
    assert fake.consultas == 1


def test_si_sepa_todavia_no_publico_hoy_reintenta_hasta_el_tope():
    fake = FakeEjecutor(recurso_fecha="2026-10-14", cargada=date(2026, 10, 14))
    prog, _ = armar(fake)
    tick(prog, a("13:30"))
    assert (fake.consultas, prog.estado.intentos) == (1, 1)
    tick(prog, a("13:45"))                   # antes del reintento (30 min)
    assert fake.consultas == 1
    tick(prog, a("14:00"))
    tick(prog, a("14:30"))
    tick(prog, a("15:00"))
    assert (fake.consultas, prog.estado.intentos) == (4, 4)
    tick(prog, a("16:00"))                   # tope diario: ya no consulta
    tick(prog, a("22:00"))
    assert fake.consultas == 4 and fake.actualizaciones == []
    # al día siguiente vuelve a intentar, ahora con el recurso publicado
    fake.recurso_fecha = "2026-10-16"
    tick(prog, a("13:30", HOY + timedelta(days=1)))
    assert fake.actualizaciones == ["automatica"]


def test_si_falla_ckan_reintenta_cada_reintento_min_hasta_4_veces_por_dia():
    fake = FakeEjecutor(cargada=date(2026, 10, 14), falla_consulta=ConnectionError("sin red"))
    prog, _ = armar(fake)
    for hora in ("13:30", "13:40", "14:00", "14:30", "15:00", "15:30", "20:00"):
        tick(prog, a(hora))
    assert fake.consultas == MAX_INTENTOS_DIA            # 13:30, 14:00, 14:30, 15:00
    assert fake.actualizaciones == []
    fake.falla_consulta = None                            # vuelve la red... pero al día siguiente
    tick(prog, a("13:30", HOY + timedelta(days=1)))
    assert fake.actualizaciones == ["automatica"]


def test_si_la_actualizacion_falla_cuenta_como_intento_y_se_reintenta():
    fake = FakeEjecutor(cargada=date(2026, 10, 14), falla_actualizar=RuntimeError("se cayó"))
    prog, act = armar(fake)
    tick(prog, a("13:30"))
    assert fake.actualizaciones == ["automatica"] and prog.estado.intentos == 1 and not prog.estado.resuelto
    assert act.en_curso is False and act.error_reciente is not None
    fake.falla_actualizar = None
    tick(prog, a("13:40"))                                # todavía no pasaron 30 min
    assert len(fake.actualizaciones) == 1
    tick(prog, a("14:00"))
    assert len(fake.actualizaciones) == 2 and prog.estado.resuelto is True


def test_resultado_con_estado_error_tambien_cuenta_como_intento():
    fake = FakeEjecutor(cargada=date(2026, 10, 14), resultado=FakeResultado(estado="error"))
    prog, _ = armar(fake)
    tick(prog, a("13:30"))
    assert prog.estado.intentos == 1 and prog.estado.resuelto is False


def test_si_hay_una_corrida_en_curso_no_consulta():
    fake = FakeEjecutor(cargada=date(2026, 10, 14))
    prog, act = armar(fake)
    act._corriendo = True  # una manual en marcha
    tick(prog, a("14:00"))
    assert fake.consultas == 0


def test_si_otro_proceso_tiene_el_lock_no_cuenta_como_intento():
    fake = FakeEjecutor(cargada=date(2026, 10, 14), falla_actualizar=en_curso())
    prog, _ = armar(fake)
    tick(prog, a("13:30"))
    assert prog.estado.intentos == 0 and prog.estado.ultima_consulta is None
    fake.falla_actualizar = None
    tick(prog, a("13:35"))                                # reintenta en el próximo tick, sin esperar 30 min
    assert len(fake.actualizaciones) == 2 and prog.estado.resuelto is True


def test_un_error_inesperado_no_tumba_el_tick():
    class Roto(FakeEjecutor):
        def ultima_fecha_cargada(self):
            raise RuntimeError("DB caída")

    prog, _ = armar(Roto())
    tick(prog, a("13:30"))  # no levanta
    assert prog.estado.intentos == 1


def test_la_hora_se_interpreta_en_la_zona_configurada():
    fake = FakeEjecutor(cargada=date(2026, 10, 14))
    prog, _ = armar(fake)
    tick(prog, datetime(2026, 10, 15, 16, 0, tzinfo=ZoneInfo("UTC")))   # 13:00 en Salta: todavía no
    assert fake.consultas == 0
    tick(prog, datetime(2026, 10, 15, 16, 30, tzinfo=ZoneInfo("UTC")))  # 13:30 en Salta
    assert fake.consultas == 1


def test_proxima_del_programador_usa_su_estado():
    fake = FakeEjecutor(cargada=date(2026, 10, 15), recurso_fecha="2026-10-15")
    prog, _ = armar(fake)
    assert prog.proxima(a("09:00")) == a("13:30")
    tick(prog, a("13:30"))
    assert prog.proxima(a("13:31")) == a("13:30", HOY + timedelta(days=1))


def test_iniciar_y_detener_la_tarea_de_fondo():
    async def main():
        fake = FakeEjecutor(cargada=date(2026, 10, 15), recurso_fecha="2026-10-15")
        act = Actualizador(fake)
        prog = Programador(CFG, act, reloj=lambda: a("13:31"))
        prog.iniciar()
        await asyncio.sleep(0.2)          # el primer tick corre apenas arranca
        await prog.detener()
        return fake.consultas

    assert asyncio.run(main()) == 1


@pytest.mark.parametrize("hora", ["13:30", "13:31"])
def test_sin_ejecutor_el_programador_no_hace_nada(hora):
    prog = Programador(CFG, Actualizador(None))
    tick(prog, a(hora))
    assert prog.estado.intentos == 0
