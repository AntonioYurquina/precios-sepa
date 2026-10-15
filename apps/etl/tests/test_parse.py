import io
import zipfile
from pathlib import Path

import pytest

from sepa_etl.parse import (
    LectorCsv,
    contar_cadenas,
    detectar_delimitador,
    detectar_encoding,
    iter_cadenas,
)
from sepa_etl.schema import Mapa

FIXTURES = Path(__file__).parent / "fixtures"


def abrir(carpeta: str, archivo: str) -> LectorCsv:
    return LectorCsv(open(FIXTURES / carpeta / archivo, "rb"))


# ---------------------------------------------------------------- sniffing

@pytest.mark.parametrize("delim", ["|", ";", ",", "\t"])
def test_detecta_delimitador(delim):
    lineas = [delim.join(["id", "nombre", "precio"]) + "\n"] + [delim.join(["1", f"prod {i}", "9.5"]) + "\n" for i in range(5)]
    assert detectar_delimitador(lineas) == delim


def test_detecta_delimitador_con_fila_basura_final():
    # comercio.csv real: un encabezado, una fila y una línea de «Última actualización»
    lineas = ["id|bandera|url\n", "12|COTO|http://x\n", "Ultima actualizacion: 2026-10-15T01:10:35-03:00\n"]
    assert detectar_delimitador(lineas) == "|"


def test_detecta_encoding():
    assert detectar_encoding(["Córdoba\n".encode("utf-8")]) == "utf-8"
    assert detectar_encoding(["Córdoba\n".encode("latin-1")]) == "latin-1"


def test_latin1_y_pipe():
    lector = abrir("cadena_pipe_latin1", "sucursales.csv")
    assert lector.info.delimitador == "|"
    assert lector.info.encoding == "latin-1"
    assert not lector.info.comillas
    filas = list(lector.filas())
    assert [f["sucursales_localidad"] for f in filas][:2] == ["SALTA", "CÓRDOBA"]  # tildes bien decodificadas
    assert lector.stats.descartadas == 0


def test_bom_comas_y_comillas():
    lector = abrir("cadena_coma_bom", "productos.csv")
    assert lector.info.delimitador == ","
    assert lector.info.comillas
    assert lector.info.encabezados[0] == "id_comercio"  # sin BOM
    fila = next(lector.filas())
    assert fila["productos_descripcion"] == "Mermelada de durazno, 454 g"  # coma dentro de comillas
    assert fila["productos_leyenda_promo1"] == "2x1 con tarjeta, solo hoy"


def test_filas_basura_se_descartan_y_se_cuentan():
    lector = abrir("cadena_pipe_latin1", "productos.csv")
    filas = list(lector.filas())
    assert len(filas) == 9  # 9 filas de datos
    assert lector.stats.descartadas == 1  # «TOTAL: 9 registros»
    assert lector.stats.vacias == 1  # línea vacía final
    assert all(len(f) == len(lector.info.encabezados) for f in filas)


def test_comercio_con_linea_de_ultima_actualizacion():
    lector = abrir("cadena_pipe_latin1", "comercio.csv")
    filas = list(lector.filas())
    assert len(filas) == 1 and lector.stats.descartadas == 1
    assert filas[0]["comercio_razon_social"] == "Supermercado Ñandú S.A."


def test_linea_con_encoding_distinto_cae_a_latin1():
    # Muestra en utf-8 limpio, pero más adelante aparece un byte latin-1 suelto.
    cuerpo = "a|b\n" + "x|y\n" * 100 + "Ñ|Z\n".encode("latin-1").decode("latin-1") + ""
    datos = ("a|b\n" + "x|y\n" * 100).encode("utf-8") + "Ñ|Z\n".encode("latin-1")
    lector = LectorCsv(io.BytesIO(datos))
    filas = list(lector.filas())
    assert lector.info.encoding == "utf-8"
    assert filas[-1] == {"a": "Ñ", "b": "Z"}
    assert cuerpo  # (silencia linters)


def test_archivo_vacio():
    lector = LectorCsv(io.BytesIO(b""))
    assert list(lector.filas()) == []


# ---------------------------------------------------------------- mapeo de columnas

def test_mapa_productos_real_y_flag_ean():
    lector = abrir("cadena_pipe_latin1", "productos.csv")
    mapa = Mapa("productos", lector.info.encabezados)
    assert mapa.obligatorios_faltantes == []
    assert mapa.columnas["id_producto"] == "id_producto"
    assert mapa.columnas["precio_promo1"] == "productos_precio_unitario_promo1"


def test_mapa_detecta_obligatorios_faltantes():
    mapa = Mapa("productos", ["id_comercio", "productos_descripcion"])
    assert "ean" in mapa.obligatorios_faltantes and "precio_lista" in mapa.obligatorios_faltantes


# ---------------------------------------------------------------- ZIPs

def test_iter_cadenas_zip_anidado_con_subzip_roto(zip_diario, tmp_path):
    # Cada cadena solo es válida mientras el consumidor la tiene en mano (el sub-ZIP vive en un temporal).
    rotas, buenas = [], {}
    for cadena in iter_cadenas(zip_diario(con_roto=True), tmp_path):
        nombre = cadena.nombre.rsplit("/", 1)[-1]
        if cadena.error:
            rotas.append(nombre)
            continue
        assert set(cadena.miembros) == {"comercio", "sucursales", "productos"}
        with cadena.abrir("sucursales") as fp:
            buenas[nombre] = len(list(LectorCsv(fp).filas()))
    assert rotas == ["sepa_2_comercio-sepa-36.zip"]
    assert buenas == {"sepa_1_comercio-sepa-77.zip": 2, "sepa_1_comercio-sepa-99.zip": 5}


def test_iter_cadenas_zip_plano_agrupa_por_carpeta(tmp_path):
    destino = tmp_path / "plano.zip"
    with zipfile.ZipFile(destino, "w") as z:
        for carpeta in ("cadena_pipe_latin1", "cadena_coma_bom"):
            for archivo in (FIXTURES / carpeta).glob("*.csv"):
                z.write(archivo, f"{carpeta}/{archivo.name}")
    cadenas = list(iter_cadenas(destino, tmp_path))
    assert sorted(c.nombre for c in cadenas) == ["cadena_coma_bom", "cadena_pipe_latin1"]
    assert all(len(c.miembros) == 3 for c in cadenas)


def test_contar_cadenas_coincide_con_lo_que_entrega_iter_cadenas(zip_diario, tmp_path):
    anidado = zip_diario(con_roto=True)
    assert contar_cadenas(anidado) == len(list(iter_cadenas(anidado, tmp_path))) == 3

    plano = tmp_path / "plano.zip"
    with zipfile.ZipFile(plano, "w") as z:
        for carpeta in ("cadena_pipe_latin1", "cadena_coma_bom"):
            for archivo in (FIXTURES / carpeta).glob("*.csv"):
                z.write(archivo, f"{carpeta}/{archivo.name}")
        z.writestr("suelto/readme.txt", "sin datos")  # carpeta sin CSV de SEPA: no es una cadena
    assert contar_cadenas(plano) == len(list(iter_cadenas(plano, tmp_path))) == 2
