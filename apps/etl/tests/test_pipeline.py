"""Corrida completa (`pipeline.actualizar`) con CKAN y la descarga simulados, contra una base temporal."""

import os
import shutil
import time
from datetime import date, datetime, timezone
from pathlib import Path
from types import SimpleNamespace

import psycopg
import pytest
import requests

from sepa_etl import download, load, pipeline
from sepa_etl.download import Recurso
from sepa_etl.pipeline import CLAVE_LOCK, ActualizacionEnCurso, actualizar, asegurar_esquema
from tests.conftest import consultar

pytestmark = pytest.mark.db

RECURSO = Recurso(
    nombre="sepa_jueves",
    url="https://ejemplo.invalid/sepa_jueves.zip",
    last_modified=datetime(2026, 10, 15, 1, 10, tzinfo=timezone.utc),
    size=None,
)
FASES = ["consultando", "descargando", "cargando", "limpiando", "listo"]


@pytest.fixture
def ckan_falso(monkeypatch, zip_diario, base_test):
    """CKAN y la descarga simulados: `descargar` copia el ZIP de fixtures a data/ como si lo hubiera bajado."""
    falso = SimpleNamespace(
        zip_path=zip_diario(),
        recursos=[RECURSO],  # o una excepción para simular que CKAN no responde
        al_descargar=None,  # callable opcional que corre en medio de la descarga
        descargas=0,
    )

    def listar_recursos(sesion=None):
        if isinstance(falso.recursos, Exception):
            raise falso.recursos
        return falso.recursos

    def descargar(recurso, data_dir, sesion=None, progreso=None):
        falso.descargas += 1
        if falso.al_descargar:
            falso.al_descargar()
        for hecho in (250, 500, 750, 1000):
            if progreso:
                progreso(hecho, 1000)
        destino = download.ruta_destino(recurso, data_dir)
        shutil.copy(falso.zip_path, destino)
        return destino

    monkeypatch.setattr(download, "listar_recursos", listar_recursos)
    monkeypatch.setattr(download, "descargar", descargar)
    return falso


def runs(url):
    return consultar(
        url, "SELECT estado, origen, fecha_datos, recurso_url, filas_precios, finalizado_en FROM etl_runs ORDER BY id"
    )


# ---------------------------------------------------------------- ciclo de vida

def test_ciclo_de_vida_ok_con_progreso(base_test, ckan_falso):
    durante = []
    ckan_falso.al_descargar = lambda: durante.extend(consultar(base_test, "SELECT estado, origen, finalizado_en FROM etl_runs"))
    eventos = []

    res = actualizar(progreso=eventos.append, origen="programada", database_url=base_test)

    assert durante == [("en_curso", "programada", None)]  # la fila se abre antes de empezar a trabajar
    assert (res.estado, res.fecha) == ("ok", date(2026, 10, 15))
    assert (res.filas_nuevas, res.filas_actualizadas, res.cadenas, res.cadenas_con_error) == (6, 0, 2, 0)
    assert "6 precios nuevos" in res.detalle
    [(estado, origen, fecha, url, filas, finalizado)] = runs(base_test)
    assert (estado, origen, fecha, url, filas) == ("ok", "programada", date(2026, 10, 15), RECURSO.url, 6)
    assert finalizado is not None
    assert consultar(base_test, "SELECT id FROM etl_runs")[0][0] == res.run_id

    porcentajes = [e.porcentaje for e in eventos]
    assert porcentajes == sorted(porcentajes) and porcentajes[0] == 0 and porcentajes[-1] == 100
    fases = list(dict.fromkeys(e.fase for e in eventos))
    assert fases == FASES
    cargando = [e for e in eventos if e.fase == "cargando"]
    assert [e.mensaje for e in cargando] == ["Cadena 1 de 2", "Cadena 2 de 2"]
    assert all(40 <= e.porcentaje < 95 for e in cargando)
    assert all(2 <= e.porcentaje <= 40 for e in eventos if e.fase == "descargando")
    assert all(95 <= e.porcentaje < 100 for e in eventos if e.fase == "limpiando")


def test_origen_por_defecto_es_manual(base_test, ckan_falso):
    actualizar(database_url=base_test)
    assert runs(base_test)[0][1] == "manual"


def test_corridas_sucesivas_pisan_los_precios(base_test, ckan_falso, zip_diario):
    primera = actualizar(database_url=base_test)
    idem = actualizar(database_url=base_test)
    assert (primera.filas_nuevas, idem.filas_nuevas, idem.filas_actualizadas) == (6, 0, 0)

    ckan_falso.zip_path = zip_diario(reemplazos={"1190.50": "1300.00"})
    cambio = actualizar(database_url=base_test)
    assert (cambio.filas_nuevas, cambio.filas_actualizadas) == (0, 1)
    assert [r[0] for r in runs(base_test)] == ["ok", "ok", "ok"]
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 6


def test_cadena_con_error_deja_la_corrida_en_error(base_test, ckan_falso, zip_diario):
    ckan_falso.zip_path = zip_diario()
    actualizar(database_url=base_test)
    # La cadena 77 ya tenía precios y ahora llega vacía: sus datos quedarían viejos.
    ckan_falso.zip_path = zip_diario(rotas=("77",))
    res = actualizar(database_url=base_test)
    assert (res.estado, res.cadenas, res.cadenas_con_error) == ("error", 2, 1)
    assert "sepa-77" in res.detalle and "Sin limpieza de huérfanos" in res.detalle
    assert [r[0] for r in runs(base_test)] == ["ok", "error"]


def test_subzip_vacio_de_cadena_sin_datos_deja_la_corrida_en_ok(base_test, ckan_falso, zip_diario):
    ckan_falso.zip_path = zip_diario(con_roto=True)  # como el comercio 36 del archivo oficial
    res = actualizar(database_url=base_test)
    assert (res.estado, res.cadenas, res.cadenas_con_error, res.filas_nuevas) == ("ok", 3, 0, 6)
    assert "Advertencias de la fuente" in res.detalle and "sepa-36" in res.detalle
    assert runs(base_test)[0][0] == "ok"


def test_si_ckan_no_responde_registra_el_error_y_no_relanza(base_test, ckan_falso):
    ckan_falso.recursos = requests.ConnectionError("sin red")
    eventos = []
    res = actualizar(progreso=eventos.append, database_url=base_test)

    assert res.estado == "error" and res.fecha == date.today()
    assert (res.filas_nuevas, res.filas_actualizadas, res.cadenas) == (0, 0, 0)
    assert "consultando" in res.detalle and "sin red" in res.detalle
    [(estado, _, fecha, url, filas, finalizado)] = runs(base_test)
    assert (estado, fecha, url, filas) == ("error", None, None, 0) and finalizado is not None
    assert ckan_falso.descargas == 0 and eventos[-1].fase == "listo"


def test_error_inesperado_en_la_carga_se_informa_con_la_fase(base_test, ckan_falso, monkeypatch):
    def explota(*args, **kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr(load, "cargar_cadenas", explota)
    res = actualizar(database_url=base_test)
    assert res.estado == "error" and "cargando" in res.detalle and "RuntimeError: boom" in res.detalle
    assert runs(base_test)[0][0] == "error"
    assert fue_liberado(base_test)


def test_interrupcion_deja_la_fila_interrumpida_y_suelta_el_lock(base_test, ckan_falso, monkeypatch):
    def ctrl_c(*args, **kwargs):
        raise KeyboardInterrupt

    monkeypatch.setattr(load, "cargar_cadenas", ctrl_c)
    with pytest.raises(KeyboardInterrupt):
        actualizar(database_url=base_test)
    assert runs(base_test)[0][0] == "interrumpida" and runs(base_test)[0][5] is not None
    assert fue_liberado(base_test)


def test_un_callback_de_progreso_roto_no_rompe_la_corrida(base_test, ckan_falso):
    def roto(_progreso):
        raise ValueError("el callback falló")

    res = actualizar(progreso=roto, database_url=base_test)
    assert res.estado == "ok" and res.filas_nuevas == 6


# ---------------------------------------------------------------- una sola corrida a la vez

def fue_liberado(url) -> bool:
    """¿Puede otra conexión tomar el lock? (si sí, lo suelta enseguida)"""
    with psycopg.connect(url, autocommit=True) as otra:
        libre = otra.execute("SELECT pg_try_advisory_lock(%s)", (CLAVE_LOCK,)).fetchone()[0]
        if libre:
            otra.execute("SELECT pg_advisory_unlock(%s)", (CLAVE_LOCK,))
        return libre


def test_segunda_ejecucion_concurrente_lanza_actualizacion_en_curso(base_test, ckan_falso):
    segunda = []

    def intentar_otra():
        with pytest.raises(ActualizacionEnCurso):
            actualizar(database_url=base_test)
        segunda.append(True)

    ckan_falso.al_descargar = intentar_otra  # la primera está descargando cuando entra la segunda
    res = actualizar(database_url=base_test)
    assert segunda == [True] and res.estado == "ok"
    assert ckan_falso.descargas == 1  # la segunda no llegó a bajar nada
    assert len(runs(base_test)) == 1  # ni a registrar una corrida
    assert fue_liberado(base_test)


def test_lock_tomado_por_otra_conexion(base_test, ckan_falso):
    with psycopg.connect(base_test, autocommit=True) as otra:
        otra.execute("SELECT pg_advisory_lock(%s)", (CLAVE_LOCK,))
        with pytest.raises(ActualizacionEnCurso):
            actualizar(database_url=base_test)
        assert ckan_falso.descargas == 0 and runs(base_test) == []
    assert actualizar(database_url=base_test).estado == "ok"  # al cerrar esa conexión se libera


def test_fila_en_curso_huerfana_pasa_a_interrumpida(base_test, ckan_falso):
    with psycopg.connect(base_test, autocommit=True) as conn:
        asegurar_esquema(conn)
        conn.execute("INSERT INTO etl_runs (estado, origen) VALUES ('en_curso', 'manual')")
    res = actualizar(database_url=base_test)
    estados = consultar(base_test, "SELECT id, estado, finalizado_en IS NOT NULL FROM etl_runs ORDER BY id")
    assert estados == [(1, "interrumpida", True), (res.run_id, "ok", True)]


# ---------------------------------------------------------------- esquema

def test_asegurar_esquema_es_idempotente_sobre_el_esquema_viejo(base_test):
    columnas = "SELECT column_name FROM information_schema.columns WHERE table_name = 'etl_runs'"
    with psycopg.connect(base_test, autocommit=True) as conn:
        conn.execute("INSERT INTO etl_runs (estado, detalle) VALUES ('ok', 'de antes')")
        conn.execute("ALTER TABLE etl_runs DROP COLUMN origen, DROP COLUMN finalizado_en")
        assert not {"origen", "finalizado_en"} & {c[0] for c in conn.execute(columnas)}

        asegurar_esquema(conn)
        asegurar_esquema(conn)

        assert {"origen", "finalizado_en"} <= {c[0] for c in conn.execute(columnas)}
        assert conn.execute("SELECT estado, detalle, origen, finalizado_en FROM etl_runs").fetchall() == [
            ("ok", "de antes", None, None)
        ]
    with psycopg.connect(base_test) as sin_autocommit:  # también con una conexión transaccional
        asegurar_esquema(sin_autocommit)


def test_actualizar_migra_una_base_con_el_esquema_viejo(base_test, ckan_falso):
    with psycopg.connect(base_test, autocommit=True) as conn:
        conn.execute("ALTER TABLE etl_runs DROP COLUMN origen, DROP COLUMN finalizado_en")
    assert actualizar(origen="cli", database_url=base_test).estado == "ok"
    assert runs(base_test)[0][1] == "cli"


# ---------------------------------------------------------------- consultas sueltas y disco

def test_ultima_fecha_cargada(base_test, ckan_falso):
    assert pipeline.ultima_fecha_cargada(base_test) is None
    actualizar(database_url=base_test)
    assert pipeline.ultima_fecha_cargada(base_test) == date(2026, 10, 15)


def test_consultar_ultimo_recurso_elige_el_mas_reciente(ckan_falso):
    nuevo = Recurso("sepa_viernes", "https://ejemplo.invalid/sepa_viernes.zip", datetime(2026, 10, 16, tzinfo=timezone.utc), None)
    ckan_falso.recursos = [RECURSO, nuevo]
    assert pipeline.consultar_ultimo_recurso() == nuevo
    ckan_falso.recursos = requests.Timeout("lento")
    with pytest.raises(requests.RequestException):
        pipeline.consultar_ultimo_recurso()


def test_la_corrida_deja_solo_los_zips_mas_nuevos(base_test, ckan_falso, monkeypatch):
    monkeypatch.setenv("SEPA_CONSERVAR_ZIPS", "2")
    data = Path(os.environ["SEPA_DATA_DIR"])
    data.mkdir(parents=True, exist_ok=True)
    ahora = time.time()
    for dias, nombre in ((3, "viejo3"), (2, "viejo2"), (1, "viejo1")):
        zip_viejo = data / f"{nombre}.zip"
        zip_viejo.write_bytes(b"x")
        download.ruta_meta(zip_viejo).write_text("{}")
        os.utime(zip_viejo, (ahora - dias * 86400, ahora - dias * 86400))

    actualizar(database_url=base_test)

    # Quedan el recién bajado y el más nuevo de los viejos (con su meta); los otros dos se fueron.
    nuevo = download.ruta_destino(RECURSO, data).name
    assert sorted(p.name for p in data.iterdir()) == sorted([nuevo, "viejo1.zip", "viejo1.zip.meta.json"])
