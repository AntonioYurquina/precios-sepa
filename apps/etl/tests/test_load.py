"""Carga end-to-end contra una base Postgres temporal (se saltea si no hay servidor)."""

from decimal import Decimal

import psycopg
import pytest

from sepa_etl.load import cargar_zip
from tests.conftest import E_CAFE, E_CIRUELA, E_DURAZNO

pytestmark = pytest.mark.db

from datetime import date

FECHA = date(2026, 10, 15)


def consultar(url, sql, params=None):
    with psycopg.connect(url) as conn:
        return conn.execute(sql, params).fetchall()


def test_carga_filtra_provincia_y_es_idempotente(base_test, zip_diario):
    zip_path = zip_diario(con_roto=False)
    resumen = cargar_zip(zip_path, fecha=FECHA, database_url=base_test)

    # Solo sucursales de Salta: Córdoba/Rosario salen por provincia; Escobar y Jujuy, por inconsistentes.
    sucursales = consultar(base_test, "SELECT id, provincia, localidad, direccion FROM sucursales ORDER BY id")
    assert [s[0] for s in sucursales] == ["77-2-10", "99-1-1", "99-1-4"]
    assert {s[1] for s in sucursales} == {"Salta"}
    assert dict((s[0], s[2]) for s in sucursales)["99-1-4"] == "Orán"
    assert dict((s[0], s[3]) for s in sucursales)["99-1-1"] == "Av. Belgrano 1234"
    assert dict((s[0], s[3]) for s in sucursales)["99-1-4"] == "Pellegrini"  # número 0 se omite

    assert resumen.filas_insertadas == 6
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 6
    # Solo se insertan precios de sucursales que pasaron el filtro.
    assert consultar(base_test, "SELECT count(*) FROM precios WHERE sucursal_id NOT IN (SELECT id FROM sucursales)")[0][0] == 0
    assert consultar(base_test, "SELECT count(*) FROM precios WHERE sucursal_id IN ('99-1-2','99-1-3','99-1-5','77-2-11')")[0][0] == 0

    # Comercios con URL normalizada y sin los de otras provincias
    comercios = {c[0]: c[1:] for c in consultar(base_test, "SELECT id_comercio||'-'||id_bandera, bandera, url FROM comercios")}
    assert comercios == {"99-1": ("Ñandú Súper", "https://www.nandu.com.ar"), "77-2": ("Norte Express", "https://norte.example")}

    # Re-ejecutar el mismo día no duplica nada
    segunda = cargar_zip(zip_path, fecha=FECHA, database_url=base_test)
    assert segunda.filas_insertadas == 0
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 6
    assert consultar(base_test, "SELECT count(*) FROM productos")[0][0] == 4  # durazno, ciruela, café, interno


def test_productos_y_precios(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)

    productos = {p[0]: p[1:] for p in consultar(base_test, "SELECT ean, descripcion, marca, presentacion, ean_valido FROM productos")}
    # Gana la descripción más larga entre cadenas y sucursales
    assert productos[E_DURAZNO][0] == "MERMELADA DURAZNO ARCOR 454 G DE LA CASA"
    assert productos[E_DURAZNO][1].upper() == "ARCOR" and productos[E_DURAZNO][3] is True
    assert productos[E_CAFE][0] == "Café Señorita 250g"  # latin-1 bien decodificado
    assert productos[E_CIRUELA][2] == "454.0 GRM"
    # Código interno de balanza: prefijado por comercio y marcado inválido
    assert productos["INT-99-1234"] == ("BALANZA QUESO CREMOSO", "SIN MARCA", "1 KGM", False)
    # Filas sin precio válido (0 y «abc») no se cargan
    assert not any(e in productos for e in ("7790111111117", "7790222222221"))

    precios = {(p[0], p[1]): p[2:] for p in consultar(
        base_test, "SELECT ean, sucursal_id, precio_lista, precio_promo1, promo1_desc FROM precios")}
    assert precios[(E_DURAZNO, "99-1-1")] == (Decimal("1190.50"), Decimal("990.00"), "20% de descuento")
    assert precios[(E_CIRUELA, "99-1-1")][0] == Decimal("1250.00")  # «1.250,00»
    assert precios[(E_DURAZNO, "77-2-10")] == (Decimal("1099.90"), Decimal("899.90"), "2x1 con tarjeta, solo hoy")


def test_particion_mensual_y_registro_etl(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    assert consultar(base_test, "SELECT count(*) FROM pg_class WHERE relname = 'precios_2026_10'")[0][0] == 1
    run = consultar(base_test, "SELECT fecha_datos, filas_precios, estado FROM etl_runs")[0]
    assert run == (FECHA, 6, "ok")


def test_subzip_corrupto_no_aborta_la_corrida(base_test, zip_diario):
    resumen = cargar_zip(zip_diario(con_roto=True), fecha=FECHA, database_url=base_test)
    assert len(resumen.cadenas_con_error) == 1 and "sepa-36" in resumen.cadenas_con_error[0].nombre
    assert resumen.filas_insertadas == 6  # el resto se cargó igual
    run = consultar(base_test, "SELECT estado, detalle FROM etl_runs")[0]
    assert run[0] == "error" and "sepa-36" in run[1]


def test_otra_fecha_crea_su_particion_y_conserva_historico(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    cargar_zip(zip_diario(), fecha=date(2026, 11, 2), database_url=base_test)
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 12
    assert consultar(base_test, "SELECT count(DISTINCT fecha) FROM precios")[0][0] == 2
