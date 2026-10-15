"""Sección /admin: autenticación, estado, disparo de la actualización y /health.ultima_actualizacion.

Todo con un ejecutor falso (sin red ni ETL real). Los tests que leen la base usan `sepa_test`.
"""

from __future__ import annotations

import dataclasses
from datetime import date, datetime, timedelta, timezone

import pytest
import sqlalchemy as sa
from fakes import FakeEjecutor, en_curso

from app.actualizacion import Actualizador
from app.config import get_settings
from app.main import app
from app.programacion import ConfigProgramacion, Programador
from app.routers.admin import settings_dep

TOKEN = "s3creto-de-prueba"
H = {"Authorization": f"Bearer {TOKEN}"}


@pytest.fixture
def con_token():
    """Define ADMIN_TOKEN para el test (la config real se lee una sola vez por proceso)."""
    base = get_settings()
    app.dependency_overrides[settings_dep] = lambda: dataclasses.replace(base, admin_token=TOKEN)
    yield TOKEN
    app.dependency_overrides.pop(settings_dep, None)


@pytest.fixture
def fake():
    """Un ejecutor falso nuevo con su Actualizador, instalado en la app para este test."""
    ejecutor = FakeEjecutor()
    anterior = app.state.actualizador, app.state.programador
    app.state.actualizador = Actualizador(ejecutor, espera_arranque_s=0.5)
    app.state.programador = None
    yield ejecutor
    ejecutor.liberar.set()
    app.state.actualizador, app.state.programador = anterior


@pytest.fixture
def sin_db_client():
    """Cliente sin lifespan ni base: alcanza para probar la autenticación (se corta antes de leer)."""
    from fastapi.testclient import TestClient

    return TestClient(app)


# --- Autenticación (no necesita base) -----------------------------------------------------------
RUTAS = [("GET", "/admin/estado"), ("POST", "/admin/actualizar")]


@pytest.mark.parametrize("metodo,ruta", RUTAS)
def test_sin_admin_token_configurado_todo_admin_da_503(sin_db_client, metodo, ruta):
    r = sin_db_client.request(metodo, ruta, headers=H)
    assert r.status_code == 503
    assert r.json() == {"detail": "Administración deshabilitada: falta ADMIN_TOKEN en la configuración."}


@pytest.mark.parametrize("metodo,ruta", RUTAS)
@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Bearer otro"}, {"Authorization": TOKEN}, {"Authorization": "Basic " + TOKEN}, {"Authorization": "Bearer "}],
)
def test_token_ausente_o_invalido_da_401(sin_db_client, con_token, metodo, ruta, headers):
    r = sin_db_client.request(metodo, ruta, headers=headers)
    assert r.status_code == 401
    assert r.json() == {"detail": "Token de administración inválido."}
    assert TOKEN not in r.text


def test_el_token_no_se_loguea_ni_se_devuelve(sin_db_client, con_token, caplog):
    sin_db_client.get("/admin/estado", headers={"Authorization": "Bearer intento-fallido-xyz"})
    assert "intento-fallido-xyz" not in caplog.text and TOKEN not in caplog.text


def test_esquema_bearer_sin_distinguir_mayusculas(sin_db_client, con_token, fake):
    # con el token bueno pasa la autenticación y llega a la lógica (acá: 409 por doble disparo simulado)
    fake.bloquear = True
    app.state.actualizador._corriendo = True
    r = sin_db_client.post("/admin/actualizar", headers={"Authorization": f"bearer {TOKEN}"})
    assert r.status_code == 409


def test_cors_preflight_permite_authorization(sin_db_client):
    r = sin_db_client.options(
        "/admin/estado",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert r.status_code == 200
    assert "authorization" in r.headers["access-control-allow-headers"].lower()
    assert "POST" in r.headers["access-control-allow-methods"]


# --- Tests con base ------------------------------------------------------------------------------
@pytest.fixture
def etl_runs(engine_test):
    """`etl_runs` vacía y con las columnas que agrega el ETL; devuelve un insertador."""
    with engine_test.begin() as c:
        c.execute(sa.text("ALTER TABLE etl_runs ADD COLUMN IF NOT EXISTS origen TEXT"))
        c.execute(sa.text("ALTER TABLE etl_runs ADD COLUMN IF NOT EXISTS finalizado_en TIMESTAMPTZ"))
        c.execute(sa.text("DELETE FROM etl_runs"))

    def insertar(estado="ok", fecha="2026-10-15", origen="manual", filas=1000, inicio=None, duracion_s=47, detalle="ok"):
        inicio = inicio or datetime(2026, 10, 15, 22, 20, 1, tzinfo=timezone.utc)  # 19:20:01 en Salta
        fin = inicio + timedelta(seconds=duracion_s) if duracion_s is not None else None
        with engine_test.begin() as c:
            return c.execute(
                sa.text(
                    "INSERT INTO etl_runs (fecha_datos, recurso_url, filas_precios, estado, detalle, creado_en, origen, finalizado_en) "
                    "VALUES (:f, 'http://x', :n, :e, :d, :c, :o, :fin) RETURNING id"
                ),
                dict(f=fecha, n=filas, e=estado, d=detalle, c=inicio, o=origen, fin=fin),
            ).scalar()

    yield insertar
    with engine_test.begin() as c:
        c.execute(sa.text("DELETE FROM etl_runs"))


def estado_json(client):
    r = client.get("/admin/estado", headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def test_estado_vacio(client, con_token, fake, etl_runs, engine_test):
    d = estado_json(client)
    assert d["en_curso"] is False and d["progreso"] is None
    assert d["ultima"] is None and d["ultima_exitosa"] is None and d["historial"] == []
    assert d["politica"] == {"conservar_dias": 1}
    assert d["programacion"]["hora"] == "13:30" and d["programacion"]["zona_horaria"] == "America/Argentina/Salta"
    assert d["programacion"]["reintento_min"] == 30
    assert d["programacion"]["automatica_activa"] is False and d["programacion"]["proxima"] is None  # sin scheduler en test
    with engine_test.connect() as c:
        suc = c.execute(sa.text("SELECT count(*) FROM sucursales")).scalar()
        prod = c.execute(sa.text("SELECT count(*) FROM productos")).scalar()
        pre = c.execute(sa.text("SELECT count(*) FROM precios")).scalar()
    assert d["totales"] == {"sucursales": suc, "productos": prod, "precios": pre, "fecha_datos": "2026-10-15"}
    assert set(d) == {"en_curso", "progreso", "ultima", "ultima_exitosa", "historial", "programacion", "politica", "totales"}


def test_estado_con_historial_ultima_y_ultima_exitosa(client, con_token, fake, etl_runs):
    for i in range(12):
        etl_runs(estado="ok", origen="automatica" if i % 2 else "manual", inicio=datetime(2026, 10, 1 + i, 16, 30, tzinfo=timezone.utc))
    etl_runs(estado="error", origen="manual", filas=0, duracion_s=3, detalle="CKAN no respondió",
             inicio=datetime(2026, 10, 15, 22, 20, 1, tzinfo=timezone.utc))
    d = estado_json(client)
    assert len(d["historial"]) == 10
    ids = [h["id"] for h in d["historial"]]
    assert ids == sorted(ids, reverse=True)  # más reciente primero
    ultima = d["ultima"]
    assert ultima == d["historial"][0]
    assert ultima["estado"] == "error" and ultima["detalle"] == "CKAN no respondió" and ultima["duracion_s"] == 3
    assert ultima["creado_en"] == "2026-10-15T19:20:01-03:00"          # hora local de Salta
    assert ultima["finalizado_en"] == "2026-10-15T19:20:04-03:00"
    assert set(ultima) == {"id", "fecha_datos", "estado", "origen", "filas_precios", "detalle", "creado_en", "finalizado_en", "duracion_s"}
    exitosa = d["ultima_exitosa"]
    assert exitosa["estado"] == "ok" and exitosa["id"] == ids[1] and exitosa["fecha_datos"] == "2026-10-15"
    assert exitosa["duracion_s"] == 47 and exitosa["origen"] in {"manual", "automatica"}


def test_corridas_viejas_sin_origen_ni_fin_se_muestran_como_manuales(client, con_token, fake, etl_runs):
    etl_runs(origen=None, duracion_s=None)
    ultima = estado_json(client)["ultima"]
    assert ultima["origen"] == "manual" and ultima["finalizado_en"] is None and ultima["duracion_s"] is None


def test_estado_sigue_andando_si_etl_runs_no_tiene_las_columnas_nuevas(client, con_token, fake, etl_runs, engine_test):
    etl_runs()
    try:
        with engine_test.begin() as c:
            c.execute(sa.text("ALTER TABLE etl_runs DROP COLUMN origen, DROP COLUMN finalizado_en"))
        d = estado_json(client)
        assert d["ultima"]["origen"] == "manual" and d["ultima"]["finalizado_en"] is None
        assert client.get("/health").json()["ultima_actualizacion"] is not None  # cae a creado_en
    finally:
        with engine_test.begin() as c:
            c.execute(sa.text("ALTER TABLE etl_runs ADD COLUMN IF NOT EXISTS origen TEXT"))
            c.execute(sa.text("ALTER TABLE etl_runs ADD COLUMN IF NOT EXISTS finalizado_en TIMESTAMPTZ"))


def test_estado_en_curso_de_este_proceso_trae_el_progreso_en_memoria(client, con_token, fake, etl_runs):
    fake.bloquear = True
    etl_runs(estado="en_curso", duracion_s=None)
    assert client.post("/admin/actualizar", headers=H).status_code == 202
    d = estado_json(client)
    assert d["en_curso"] is True
    assert d["progreso"]["fase"] == "cargando" and d["progreso"]["porcentaje"] == 63
    assert d["progreso"]["mensaje"] == "Cadena 10 de 16" and d["progreso"]["origen"] == "manual"
    assert d["progreso"]["iniciada_en"].endswith("-03:00")
    assert set(d["progreso"]) == {"fase", "porcentaje", "mensaje", "iniciada_en", "origen"}
    assert d["ultima"]["estado"] == "en_curso"
    fake.liberar.set()


def test_estado_en_curso_de_otro_proceso_se_detecta_por_el_lock_de_postgres(client, con_token, fake, etl_runs, engine_test):
    etl_runs(estado="en_curso", origen="manual", duracion_s=None)
    with engine_test.connect() as otro:  # simula el ETL del CLI: sesión con el advisory lock tomado
        otro.execute(sa.text("SELECT pg_advisory_lock(424242)"))
        try:
            d = estado_json(client)
            assert d["en_curso"] is True
            assert d["progreso"]["fase"] == "cargando" and d["progreso"]["porcentaje"] is None
            assert d["progreso"]["mensaje"] == "Actualización en curso (otro proceso)"
            assert d["progreso"]["origen"] == "manual"
            assert d["ultima"]["estado"] == "en_curso"
        finally:
            otro.execute(sa.text("SELECT pg_advisory_unlock(424242)"))
            otro.commit()


def test_fila_en_curso_sin_proceso_vivo_se_muestra_como_interrumpida(client, con_token, fake, etl_runs):
    etl_runs(estado="en_curso", duracion_s=None)
    d = estado_json(client)
    assert d["en_curso"] is False and d["progreso"] is None
    assert d["ultima"]["estado"] == "interrumpida" and d["historial"][0]["estado"] == "interrumpida"
    assert d["ultima_exitosa"] is None


def test_estado_con_programacion_activa(client, con_token, fake, etl_runs):
    import zoneinfo

    cfg = ConfigProgramacion(True, get_settings().hora_actualizacion, zoneinfo.ZoneInfo("America/Argentina/Salta"), 30, 300)
    app.state.programador = Programador(cfg, app.state.actualizador, reloj=lambda: datetime(2026, 10, 15, 9, 0, tzinfo=cfg.zona))
    from app.routers import admin as admin_mod

    with _sesion() as sesion:
        d = admin_mod.construir_estado(
            sesion, dataclasses.replace(get_settings(), actualizacion_automatica=True), app.state.actualizador,
            app.state.programador, ahora=datetime(2026, 10, 15, 12, 0, tzinfo=timezone.utc),  # 09:00 en Salta
        )
    assert d["programacion"] == {
        "automatica_activa": True, "hora": "13:30", "zona_horaria": "America/Argentina/Salta",
        "proxima": "2026-10-15T13:30:00-03:00", "reintento_min": 30,
    }


def _sesion():
    from sqlalchemy.orm import Session

    from app.db import get_engine

    return Session(get_engine())


# --- POST /admin/actualizar ------------------------------------------------------------------------
def test_actualizar_responde_202_y_corre_en_segundo_plano(client, con_token, fake):
    fake.bloquear = True
    r = client.post("/admin/actualizar", headers=H)
    assert r.status_code == 202
    assert r.json() == {"iniciada": True, "origen": "manual"}
    assert fake.arranco.wait(2) and fake.actualizaciones == ["manual"]  # la respuesta no esperó a que terminara
    assert app.state.actualizador.en_curso is True
    fake.liberar.set()


def test_doble_disparo_da_409(client, con_token, fake):
    fake.bloquear = True
    assert client.post("/admin/actualizar", headers=H).status_code == 202
    r = client.post("/admin/actualizar", headers=H)
    assert r.status_code == 409 and r.json() == {"detail": "Ya hay una actualización en curso."}
    assert fake.actualizaciones == ["manual"]  # no se lanzó una segunda
    fake.liberar.set()
    for _ in range(100):
        if not app.state.actualizador.en_curso:
            break
        fake.liberar.wait(0.02)
    assert client.post("/admin/actualizar", headers=H).status_code == 202  # terminada la anterior, se puede otra


def test_409_si_otro_proceso_tiene_el_lock_de_postgres(client, con_token, fake, engine_test):
    with engine_test.connect() as otro:
        otro.execute(sa.text("SELECT pg_advisory_lock(424243)"))
        try:
            r = client.post("/admin/actualizar", headers=H)
            assert r.status_code == 409 and r.json() == {"detail": "Ya hay una actualización en curso."}
            assert fake.actualizaciones == []
        finally:
            otro.execute(sa.text("SELECT pg_advisory_unlock(424243)"))
            otro.commit()


def test_409_si_el_etl_informa_que_el_lock_esta_tomado(client, con_token, fake):
    fake.falla_actualizar = en_curso()
    r = client.post("/admin/actualizar", headers=H)
    assert r.status_code == 409 and r.json() == {"detail": "Ya hay una actualización en curso."}
    assert app.state.actualizador.en_curso is False


def test_actualizar_sin_etl_instalado_da_503(client, con_token, fake):
    app.state.actualizador = Actualizador(None)
    r = client.post("/admin/actualizar", headers=H)
    assert r.status_code == 503


def test_error_inmediato_al_arrancar_da_500_y_queda_en_error_reciente(client, con_token, fake, etl_runs):
    fake.falla_actualizar = RuntimeError("DB caída")
    r = client.post("/admin/actualizar", headers=H)
    assert r.status_code == 500 and "DB caída" in r.json()["detail"]
    assert estado_json(client)["error_reciente"]["mensaje"].endswith("DB caída")


# --- /health.ultima_actualizacion ---------------------------------------------------------------------
def test_health_ultima_actualizacion_nula_sin_corridas(client, etl_runs):
    assert client.get("/health").json() == {
        "status": "ok", "ultima_fecha": "2026-10-15", "provincia": "salta", "ultima_actualizacion": None,
    }


def test_health_ultima_actualizacion_es_el_fin_de_la_ultima_corrida_ok(client, etl_runs):
    etl_runs(estado="ok", inicio=datetime(2026, 10, 14, 16, 30, tzinfo=timezone.utc), duracion_s=60)
    etl_runs(estado="ok", inicio=datetime(2026, 10, 15, 22, 20, 1, tzinfo=timezone.utc), duracion_s=47)
    etl_runs(estado="error", inicio=datetime(2026, 10, 15, 23, 0, tzinfo=timezone.utc), duracion_s=2)   # no cuenta
    etl_runs(estado="en_curso", inicio=datetime(2026, 10, 15, 23, 30, tzinfo=timezone.utc), duracion_s=None)
    assert client.get("/health").json()["ultima_actualizacion"] == "2026-10-15T19:20:48-03:00"


def test_health_si_la_corrida_ok_no_tiene_fin_cae_al_inicio(client, etl_runs):
    etl_runs(estado="ok", inicio=datetime(2026, 10, 15, 22, 20, 1, tzinfo=timezone.utc), duracion_s=None)
    assert client.get("/health").json()["ultima_actualizacion"] == "2026-10-15T19:20:01-03:00"


# --- Arranque (lifespan) --------------------------------------------------------------------------------
def test_al_arrancar_se_asegura_el_esquema_con_una_conexion_de_escritura(engine_test):
    from fastapi.testclient import TestClient

    ejecutor = FakeEjecutor()
    anterior = getattr(app.state, "ejecutor", None)
    app.state.ejecutor = ejecutor
    try:
        with TestClient(app):
            assert len(ejecutor.esquemas) == 1
            conn = ejecutor.esquemas[0]
            assert type(conn).__module__.startswith("psycopg")  # conexión directa de psycopg, no la de SQLAlchemy
    finally:
        app.state.ejecutor = anterior


def test_si_falla_la_migracion_al_arrancar_la_api_igual_levanta(engine_test, monkeypatch):
    from fastapi.testclient import TestClient

    class Roto(FakeEjecutor):
        def asegurar_esquema(self, conn):
            raise RuntimeError("sin permisos")

    anterior = getattr(app.state, "ejecutor", None)
    app.state.ejecutor = Roto()
    try:
        with TestClient(app) as c:
            assert c.get("/health").status_code == 200
    finally:
        app.state.ejecutor = anterior


def test_con_actualizacion_automatica_el_lifespan_crea_el_programador(engine_test, monkeypatch):
    from fastapi.testclient import TestClient

    monkeypatch.setenv("ACTUALIZACION_AUTOMATICA", "true")
    get_settings.cache_clear()
    ejecutor = FakeEjecutor(cargada=date(2026, 10, 15), recurso_fecha="2026-10-15")
    anterior = getattr(app.state, "ejecutor", None)
    app.state.ejecutor = ejecutor
    try:
        with TestClient(app):
            assert isinstance(app.state.programador, Programador)
            assert app.state.programador.cfg.activa is True
    finally:
        app.state.ejecutor = anterior
        monkeypatch.setenv("ACTUALIZACION_AUTOMATICA", "false")
        get_settings.cache_clear()
