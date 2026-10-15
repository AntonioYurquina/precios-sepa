"""Carga end-to-end contra una base Postgres temporal (se saltea si no hay servidor)."""

from decimal import Decimal

import psycopg
import pytest

from sepa_etl.load import cargar_zip
from tests.conftest import E_CAFE, E_CIRUELA, E_DURAZNO, consultar

pytestmark = pytest.mark.db

from datetime import date

FECHA = date(2026, 10, 15)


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

    assert resumen.filas_nuevas == 6 and resumen.filas_actualizadas == 0 and resumen.filas_escritas == 6
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 6
    # Solo se insertan precios de sucursales que pasaron el filtro.
    assert consultar(base_test, "SELECT count(*) FROM precios WHERE sucursal_id NOT IN (SELECT id FROM sucursales)")[0][0] == 0
    assert consultar(base_test, "SELECT count(*) FROM precios WHERE sucursal_id IN ('99-1-2','99-1-3','99-1-5','77-2-11')")[0][0] == 0

    # Comercios con URL normalizada y sin los de otras provincias
    comercios = {c[0]: c[1:] for c in consultar(base_test, "SELECT id_comercio||'-'||id_bandera, bandera, url FROM comercios")}
    assert comercios == {"99-1": ("Ñandú Súper", "https://www.nandu.com.ar"), "77-2": ("Norte Express", "https://norte.example")}

    # Re-ejecutar el mismo día no duplica nada ni reescribe filas idénticas
    segunda = cargar_zip(zip_path, fecha=FECHA, database_url=base_test)
    assert segunda.filas_escritas == 0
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


def test_subzip_vacio_de_cadena_sin_datos_es_advertencia_y_no_error(base_test, zip_diario):
    # Como el comercio 36 del archivo oficial: 0 bytes y nunca cargamos nada de esa cadena.
    resumen = cargar_zip(zip_diario(con_roto=True), fecha=FECHA, database_url=base_test)
    assert not resumen.cadenas_con_error
    assert len(resumen.cadenas_con_advertencia) == 1 and "sepa-36" in resumen.cadenas_con_advertencia[0].nombre
    assert resumen.filas_escritas == 6  # el resto se cargó igual
    assert resumen.huerfanos is not None  # la limpieza sí corre: no hay precios viejos en riesgo
    run = consultar(base_test, "SELECT estado, detalle FROM etl_runs")[0]
    assert run[0] == "ok" and "Advertencias de la fuente" in run[1] and "sepa-36" in run[1]


def test_subzip_roto_de_cadena_con_datos_si_es_error(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    # Ahora la cadena 77, que ya tiene precios cargados, llega vacía: sus precios quedarían desactualizados.
    resumen = cargar_zip(zip_diario(rotas=("77",)), fecha=FECHA, database_url=base_test)
    assert len(resumen.cadenas_con_error) == 1 and "sepa-77" in resumen.cadenas_con_error[0].nombre
    assert not resumen.cadenas_con_advertencia
    run = consultar(base_test, "SELECT estado, detalle FROM etl_runs ORDER BY id DESC LIMIT 1")[0]
    assert run[0] == "error" and "sepa-77" in run[1]


def test_otra_fecha_crea_su_particion_y_purga_la_anterior(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    segunda = cargar_zip(zip_diario(), fecha=date(2026, 11, 2), database_url=base_test)
    # Con el default (SEPA_CONSERVAR_DIAS=1) queda solo la fecha más nueva, en su propia partición mensual.
    assert consultar(base_test, "SELECT count(*) FROM pg_class WHERE relname = 'precios_2026_11'")[0][0] == 1
    assert consultar(base_test, "SELECT fecha, count(*) FROM precios GROUP BY fecha") == [(date(2026, 11, 2), 6)]
    assert segunda.filas_nuevas == 6 and segunda.precios_purgados == 6


def test_conservar_dias_cero_no_purga(base_test, zip_diario, monkeypatch):
    monkeypatch.setenv("SEPA_CONSERVAR_DIAS", "0")
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    resumen = cargar_zip(zip_diario(), fecha=date(2026, 11, 2), database_url=base_test)
    assert resumen.precios_purgados == 0
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 12
    assert consultar(base_test, "SELECT count(DISTINCT fecha) FROM precios")[0][0] == 2


def test_conservar_dias_dos_mantiene_una_ventana(base_test, zip_diario, monkeypatch):
    monkeypatch.setenv("SEPA_CONSERVAR_DIAS", "2")
    for dia in (1, 2, 3):
        cargar_zip(zip_diario(), fecha=date(2026, 11, dia), database_url=base_test)
    # Ventana de 2 días: al cargar el 3 se va el 1 (fecha < 3 − 1 día) y quedan el 2 y el 3.
    fechas = consultar(base_test, "SELECT DISTINCT fecha FROM precios ORDER BY fecha")
    assert fechas == [(date(2026, 11, 2),), (date(2026, 11, 3),)]


def test_precio_que_cambia_se_actualiza_y_se_cuenta(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    cambio = {"1190.50|2622.2|1|KGM|990.00|20% de descuento": "1300.00|2622.2|1|KGM||"}  # sube y pierde la promo
    resumen = cargar_zip(zip_diario(reemplazos=cambio), fecha=FECHA, database_url=base_test)
    assert (resumen.filas_nuevas, resumen.filas_actualizadas) == (0, 1)
    fila = consultar(
        base_test,
        "SELECT precio_lista, precio_promo1, promo1_desc FROM precios WHERE ean = %s AND sucursal_id = '99-1-1'",
        (E_DURAZNO,),
    )
    assert fila == [(Decimal("1300.00"), None, None)]
    assert consultar(base_test, "SELECT count(*) FROM precios")[0][0] == 6
    # Y volver a correr lo mismo no escribe nada.
    assert cargar_zip(zip_diario(reemplazos=cambio), fecha=FECHA, database_url=base_test).filas_escritas == 0


def test_filas_repetidas_en_el_archivo_no_rompen_ni_se_reescriben(base_test, zip_diario):
    # La fila de Córdoba pasa a ser un segundo registro del durazno en la sucursal 99-1-1 (gana la primera).
    repetida = {
        "99|1|2|7790742000002|1|MERMELADA DURAZNO ARCOR|454.0|GRM|ARCOR|1100.00":
            "99|1|1|7790742000002|1|MERMELADA DURAZNO ARCOR|454.0|GRM|ARCOR|1100.00",
    }
    resumen = cargar_zip(zip_diario(reemplazos=repetida), fecha=FECHA, batch_size=1, database_url=base_test)
    assert resumen.cadenas_con_error == []
    assert resumen.filas_nuevas == 6 and sum(c.duplicadas for c in resumen.cadenas) == 1
    precio = consultar(base_test, "SELECT precio_lista FROM precios WHERE ean = %s AND sucursal_id = '99-1-1'", (E_DURAZNO,))
    assert precio == [(Decimal("1190.50"),)]
    assert cargar_zip(zip_diario(reemplazos=repetida), fecha=FECHA, batch_size=1, database_url=base_test).filas_escritas == 0


def test_cadena_rota_no_purga_sus_precios_viejos_pero_las_otras_si(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    resumen = cargar_zip(zip_diario(rotas=("77",)), fecha=date(2026, 10, 16), database_url=base_test)
    assert [c.nombre for c in resumen.cadenas_con_error] == ["sepa_1_comercio-sepa-77.zip"]
    por_cadena = consultar(
        base_test,
        "SELECT split_part(sucursal_id, '-', 1) AS comercio, fecha, count(*) FROM precios GROUP BY 1, 2 ORDER BY 1, 2",
    )
    # La 77 conserva el precio del 15; la 99 ya solo tiene los del 16.
    assert por_cadena == [("77", FECHA, 1), ("99", date(2026, 10, 16), 5)]


def test_limpia_huerfanos_cuando_todas_las_cadenas_cargan_bien(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    cambios = {
        "7790742000019": "7790742000026",  # la ciruela se reemplaza por otro EAN
        "99|1|4|": "99|1|7|",  # la sucursal 4 de la 99 ahora es la 7
        '"SALTA"': '"Santa Fe"',  # la 77 deja de tener sucursales en Salta
    }
    resumen = cargar_zip(zip_diario(reemplazos=cambios), fecha=date(2026, 10, 16), database_url=base_test)

    assert resumen.huerfanos == {"productos": 1, "sucursales": 2, "comercios": 1}
    assert [r[0] for r in consultar(base_test, "SELECT id FROM sucursales ORDER BY id")] == ["99-1-1", "99-1-7"]
    assert [r[0] for r in consultar(base_test, "SELECT id_comercio FROM comercios")] == ["99"]
    eans = {r[0] for r in consultar(base_test, "SELECT ean FROM productos")}
    assert "7790742000019" not in eans and "7790742000026" in eans
    assert consultar(base_test, "SELECT count(*) FROM precios WHERE fecha < '2026-10-16'")[0][0] == 0


def test_no_limpia_huerfanos_si_hubo_cadenas_con_error(base_test, zip_diario):
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    cambios = {"7790742000019": "7790742000026", "99|1|4|": "99|1|7|"}
    # La cadena 77 ya tenía datos y llega vacía: es un error real (no una advertencia).
    resumen = cargar_zip(zip_diario(rotas=("77",), reemplazos=cambios), fecha=date(2026, 10, 16), database_url=base_test)

    assert resumen.cadenas_con_error and resumen.huerfanos is None
    # Siguen la ciruela vieja y la sucursal 4, aunque ya no tengan precios.
    assert E_CIRUELA in {r[0] for r in consultar(base_test, "SELECT ean FROM productos")}
    assert "99-1-4" in {r[0] for r in consultar(base_test, "SELECT id FROM sucursales")}
    detalle = consultar(base_test, "SELECT detalle FROM etl_runs ORDER BY id DESC LIMIT 1")[0][0]
    assert "Sin limpieza de huérfanos" in detalle


def test_cargar_zip_migra_etl_runs_de_una_base_vieja(base_test, zip_diario):
    with psycopg.connect(base_test, autocommit=True) as conn:
        conn.execute("ALTER TABLE etl_runs DROP COLUMN origen, DROP COLUMN finalizado_en")
    cargar_zip(zip_diario(), fecha=FECHA, database_url=base_test)
    run = consultar(base_test, "SELECT estado, origen, finalizado_en IS NOT NULL FROM etl_runs")
    assert run == [("ok", "cli", True)]
