import os

import pytest

from app.config import alias_provincia, cargar_dotenv, url_sqlalchemy
from app.tiendas import normalizar_bandera, resolver_tienda, tienda_online_url


@pytest.mark.parametrize(
    "bandera,esperada",
    [
        ("Carrefour", "https://www.carrefour.com.ar"),
        ("CARREFOUR MARKET", "https://www.carrefour.com.ar"),
        ("Hipermercado Carrefour", "https://www.carrefour.com.ar"),
        ("La Anónima", "https://www.laanonimaonline.com"),
        ("LA ANONIMA", "https://www.laanonimaonline.com"),
        ("Chango Más", "https://www.masonline.com.ar"),
        ("Changomas", "https://www.masonline.com.ar"),
        ("Supermercados DIA", "https://diaonline.supermercadosdia.com.ar"),
        ("  Vea  ", "https://www.vea.com.ar"),
        ("Más Online", "https://www.masonline.com.ar"),
    ],
)
def test_tienda_online_url_normaliza(bandera, esperada):
    assert tienda_online_url(bandera) == esperada


def test_tienda_online_url_sin_match():
    assert tienda_online_url("Almacén Don Pepe") is None
    assert tienda_online_url("") is None
    assert tienda_online_url(None) is None
    assert normalizar_bandera("  La   Anónima! ") == "la anonima"


def test_resolver_tienda_cae_al_sitio_oficial():
    assert resolver_tienda("Topsy", "http://www.laanonima.com.ar") == "http://www.laanonima.com.ar"
    assert resolver_tienda("Vea", "http://www.veadigital.com.ar") == "https://www.vea.com.ar"  # gana el mapeo
    assert resolver_tienda("Topsy", "  ") is None
    assert resolver_tienda("Topsy", None) is None


def test_url_sqlalchemy():
    assert url_sqlalchemy("postgresql://u:p@db:5432/sepa") == "postgresql+psycopg://u:p@db:5432/sepa"
    assert url_sqlalchemy("postgres://u@h/x") == "postgresql+psycopg://u@h/x"
    assert url_sqlalchemy("postgresql+psycopg://u@h/x") == "postgresql+psycopg://u@h/x"


def test_alias_provincia():
    assert alias_provincia("salta") == ["ar-a", "salta"]
    assert alias_provincia(" SALTA ") == ["ar-a", "salta"]
    assert alias_provincia("AR-A") == ["ar-a", "salta"]
    assert alias_provincia("Córdoba") == ["ar-x", "cordoba"]
    assert alias_provincia("Narnia") == ["narnia"]


def test_dotenv_no_pisa_variables_existentes(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text(
        "# comentario\n"
        "PRUEBA_A=uno\n"
        "PRUEBA_B = \"dos con espacios\"\n"
        "export PRUEBA_C='tres'\n"
        "PRUEBA_D=cuatro # comentario al final\n"
        "PRUEBA_YA=desde_env\n"
        "linea sin igual\n"
        "\n",
        encoding="utf-8",
    )
    for k in ("PRUEBA_A", "PRUEBA_B", "PRUEBA_C", "PRUEBA_D"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("PRUEBA_YA", "del_entorno")
    cargar_dotenv(env)
    try:
        assert os.environ["PRUEBA_A"] == "uno"
        assert os.environ["PRUEBA_B"] == "dos con espacios"
        assert os.environ["PRUEBA_C"] == "tres"
        assert os.environ["PRUEBA_D"] == "cuatro"
        assert os.environ["PRUEBA_YA"] == "del_entorno"
    finally:
        for k in ("PRUEBA_A", "PRUEBA_B", "PRUEBA_C", "PRUEBA_D"):
            os.environ.pop(k, None)


def test_dotenv_inexistente_no_falla(tmp_path):
    cargar_dotenv(tmp_path / "no-existe.env")
