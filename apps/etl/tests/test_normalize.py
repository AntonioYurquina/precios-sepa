from decimal import Decimal

import pytest

from sepa_etl.load import bonito, canonizar_localidad, normalizar_url
from sepa_etl.normalize import (
    FiltroProvincia,
    ean_valido,
    limpiar_ean,
    norm_header,
    parse_coord,
    parse_precio,
)


@pytest.mark.parametrize(
    "ean, esperado",
    [
        ("7790742000002", True),   # EAN-13 válido
        ("7790742000003", False),  # dígito verificador incorrecto
        ("7790742000", False),     # largo inválido
        ("12345670", True),        # EAN-8 válido
        ("0000002674408", False),  # dígito verificador incorrecto, con ceros a la izquierda
        ("ABC1234567890", False),
        ("", False),
    ],
)
def test_ean_valido(ean, esperado):
    assert ean_valido(ean) is esperado


def test_limpiar_ean():
    assert limpiar_ean(" 7790742000002.0 ") == "7790742000002"
    assert limpiar_ean("'0000123'") == "0000123"
    assert limpiar_ean(None) == ""


@pytest.mark.parametrize(
    "valor, esperado",
    [
        ("1190.5", Decimal("1190.50")),
        ("1.250,00", Decimal("1250.00")),
        ("1,250.00", Decimal("1250.00")),
        ("$ 990,9", Decimal("990.90")),
        ("0", None),
        ("-5", None),
        ("abc", None),
        ("", None),
        (None, None),
        ("99999999999", None),  # no entra en NUMERIC(12,2)
        ("9999999999.999", None),  # el redondeo lo llevaría a 10^10 y desbordaría
        ("0.004", None),  # redondea a 0,00
        ("0.10", None),  # valor centinela de la fuente (platos preparados de Changomás)
        ("9.90", Decimal("9.90")),
        ("1", Decimal("1.00")),
    ],
)
def test_parse_precio(valor, esperado):
    assert parse_precio(valor) == esperado


def test_parse_coord():
    assert parse_coord("-24,79", 90) == -24.79
    assert parse_coord("-124", 90) is None
    assert parse_coord("0", 90) is None
    assert parse_coord("x", 90) is None


def test_norm_header():
    assert norm_header("﻿\"Productos_Descripción \"") == "productos_descripcion"
    assert norm_header("Sucursales Código-Postal") == "sucursales_codigo_postal"


class TestFiltroProvincia:
    def test_acepta_nombre_codigo_y_variantes(self):
        f = FiltroProvincia(["salta"])
        for valor in ("Salta", "SALTA", " salta ", "AR-A", "ar-a", "AR A"):
            assert f.coincide(valor), valor
        for valor in ("Córdoba", "AR-X", "Buenos Aires", "", None, "Salta Capital"):
            assert not f.coincide(valor), valor

    def test_nombre_canonico_y_tildes(self):
        f = FiltroProvincia(["Tucumán"])
        assert f.codigo_de("TUCUMAN") == "AR-T"
        assert f.nombre_canonico("ar-t") == "Tucumán"

    def test_varias_provincias_y_codigos(self):
        f = FiltroProvincia(["AR-A", "jujuy"])
        assert f.coincide("Salta") and f.coincide("Jujuy") and not f.coincide("Chaco")

    def test_provincia_desconocida(self):
        with pytest.raises(ValueError):
            FiltroProvincia(["Narnia"])


def test_bonito():
    assert bonito("SAN RAMON DE LA NUEVA ORAN") == "San Ramon de la Nueva Oran"
    assert bonito("Av. Belgrano") == "Av. Belgrano"  # ya viene bien: no se toca
    assert bonito("") == ""


def test_normalizar_url():
    assert normalizar_url("www.Carrefour.com.ar") == "https://www.carrefour.com.ar"
    assert normalizar_url("http://www.Veadigital.com.ar/") == "http://www.veadigital.com.ar"
    assert normalizar_url("  ") is None


@pytest.mark.parametrize(
    "entrada, esperado",
    [
        ("Ciudad de Salta", "Salta"),
        ("Barrio Castaï¿½ares", "Salta"),
        ("Barrio Castañares", "Salta"),
        ("Oran", "Orán"),
        ("San Ramon de la Nueva Oran", "Orán"),
        ("Tartagal", "Tartagal"),
        ("Salta", "Salta"),
    ],
)
def test_canonizar_localidad(entrada, esperado):
    assert canonizar_localidad(entrada) == esperado
