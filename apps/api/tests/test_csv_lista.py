from decimal import Decimal as D

import pytest

from app.csv_lista import CANTIDAD_MAX, MAX_ITEMS, CsvError, detectar_delimitador, limpiar_ean, parsear_cantidad, parsear_csv


def filas(contenido, **kw):
    if isinstance(contenido, str):
        contenido = contenido.encode("utf-8")
    return [(i.ean, i.q, i.cantidad) for i in parsear_csv(contenido, **kw)]


def test_csv_basico_con_coma():
    assert filas("ean,descripcion,cantidad\n7790742000002,Leche entera,2\n") == [("7790742000002", "Leche entera", D(2))]


def test_delimitador_punto_y_coma_y_bom():
    assert filas("﻿ean;descripcion;cantidad\n7790742000002;Leche;3\n") == [("7790742000002", "Leche", D(3))]


def test_tab_y_pipe():
    assert filas("ean\tdescripcion\tcantidad\n1\tLeche\t2\n") == [("1", "Leche", D(2))]
    assert filas("ean|descripcion|cantidad\n1|Leche|2\n") == [("1", "Leche", D(2))]


def test_encabezado_en_cualquier_mayuscula_orden_y_con_tildes():
    assert filas("CANTIDAD;Descripción;EAN\n4;Yerba taragui;7790000000001\n") == [
        ("7790000000001", "Yerba taragui", D(4))
    ]


def test_comillas_y_delimitador_dentro_de_una_celda():
    assert filas('ean,descripcion,cantidad\n,"Mermelada, arcor ciruela",1\n') == [(None, "Mermelada, arcor ciruela", D(1))]
    assert filas('ean;descripcion;cantidad\n;"Leche; entera";1\n') == [(None, "Leche; entera", D(1))]


def test_lineas_vacias_se_ignoran_y_falta_ean_usa_descripcion():
    r = filas("ean,descripcion,cantidad\n\n,Azucar,1\n  ,  ,  \n7790000000002,,5\n\n")
    assert r == [(None, "Azucar", D(1)), ("7790000000002", None, D(5))]


def test_cantidad_vacia_es_uno_y_acepta_coma_decimal():
    assert filas("ean,descripcion,cantidad\n1,A,\n2,B,\"1,5\"\n3,C\n") == [
        ("1", "A", D(1)), ("2", "B", D("1.5")), ("3", "C", D(1)),
    ]


def test_cantidad_invalida_da_error_con_numero_de_linea():
    with pytest.raises(CsvError, match=r"Línea 3.*cantidad inválida"):
        parsear_csv(b"ean,descripcion,cantidad\n1,A,1\n2,B,dos\n")
    for malo in ("0", "-1", "nan", "inf"):
        with pytest.raises(CsvError):
            parsear_csv(f"ean,descripcion,cantidad\n1,A,{malo}\n".encode())


def test_latin1_windows_1252():
    contenido = "ean;descripcion;cantidad\n;Azúcar ñandú;1\n".encode("cp1252")
    assert filas(contenido) == [(None, "Azúcar ñandú", D(1))]


def test_sep_de_excel_y_ean_exportado_como_decimal():
    r = filas("sep=;\nean;descripcion;cantidad\n7790742000002.0;Leche;1\n'7790742000003;Pan;1\n")
    assert [x[0] for x in r] == ["7790742000002", "7790742000003"]


def test_fin_de_linea_windows_y_mac():
    assert len(filas("ean,descripcion,cantidad\r\n1,A,1\r\n2,B,1\r\n")) == 2
    assert len(filas("ean,descripcion,cantidad\r1,A,1\r2,B,1\r")) == 2


def test_errores_de_formato():
    with pytest.raises(CsvError, match="vacío"):
        parsear_csv(b"")
    with pytest.raises(CsvError, match="vacío"):
        parsear_csv(b"\n\n  \n")
    with pytest.raises(CsvError, match="encabezado"):
        parsear_csv(b"foo,bar\n1,2\n")
    with pytest.raises(CsvError, match="no tiene ítems"):
        parsear_csv(b"ean,descripcion,cantidad\n\n")
    with pytest.raises(CsvError, match="falta el ean y la descripción"):
        parsear_csv(b"ean,descripcion,cantidad\n,,3\n")


def test_maximo_de_items():
    cuerpo = "ean,descripcion,cantidad\n" + "\n".join(f"{i},x,1" for i in range(MAX_ITEMS))
    assert len(parsear_csv(cuerpo.encode())) == MAX_ITEMS
    with pytest.raises(CsvError, match="máximo 500"):
        parsear_csv((cuerpo + "\n999999,x,1").encode())


def test_solo_columna_descripcion_alcanza():
    assert filas("descripcion\nLeche\nPan\n") == [(None, "Leche", D(1)), (None, "Pan", D(1))]


def test_helpers():
    assert detectar_delimitador('a;"b,c";d') == ";"
    assert detectar_delimitador("solo") == ","
    assert limpiar_ean(" '7790 7420-00002 ") == "77907420000" + "02"
    assert limpiar_ean("   ") is None
    assert parsear_cantidad("") is None and parsear_cantidad("2,5") == D("2.5")


@pytest.mark.parametrize("malo", ["1e1000000", "1E5", "1e-3", "10000", "9999,9999", "99999999999", "1,5,5", "0,0", "0.00001", "-1", "+2", "2 unidades", "0x10"])
def test_cantidad_fuera_de_rango_o_con_formato_raro_se_rechaza(malo):
    with pytest.raises(CsvError, match="cantidad inválida"):
        parsear_csv(f"ean,descripcion,cantidad\n1,A,\"{malo}\"\n".encode())


def test_cantidad_con_exponente_gigante_se_rechaza_sin_evaluarlo():
    import time

    t0 = time.perf_counter()
    for cantidad in ("1e1000000", "9e999999999", "1" + "0" * 400):
        with pytest.raises(CsvError):
            parsear_csv(f"ean,descripcion,cantidad\n1,A,{cantidad}\n".encode())
    assert time.perf_counter() - t0 < 0.5


def test_cantidad_en_el_limite():
    assert CANTIDAD_MAX == 9999
    assert filas(f"ean,descripcion,cantidad\n1,A,{CANTIDAD_MAX}\n2,B,\"0,5\"\n3,C,.25\n") == [
        ("1", "A", D(9999)), ("2", "B", D("0.5")), ("3", "C", D("0.25")),
    ]
