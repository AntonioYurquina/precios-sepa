from datetime import date
from decimal import Decimal as D

import pytest

from app.promos import elegir_precio, parsear_vigencia, promo_vigente, referencia

HOY = date(2026, 10, 15)


# --- parsear_vigencia ------------------------------------------------------------------
@pytest.mark.parametrize(
    "leyenda,esperada",
    [
        ("Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026", date(2026, 10, 18)),
        ("40% de descuento. 40% ELVIVE - Vigencia: Desde el 14/10/2026 hasta el 19/10/2026", date(2026, 10, 19)),
        ("20% con cualquier medio de pago. Hasta 18/10/2026", date(2026, 10, 18)),   # sin «el»
        ("HASTA EL 18/10/2026", date(2026, 10, 18)),
        ("hasta   el   1/2/2027", date(2027, 2, 1)),                                   # sin ceros, espacios de más
        ("Válido hasta el 18-10-26", date(2026, 10, 18)),                                # guiones y año de 2 dígitos
        ("vence el 18.10.2026", date(2026, 10, 18)),
        ("Llevando 2 unidades. Hasta el 18 / 10 / 2026.", date(2026, 10, 18)),
    ],
)
def test_parsear_vigencia(leyenda, esperada):
    assert parsear_vigencia(leyenda) == esperada


@pytest.mark.parametrize(
    "leyenda",
    [
        None,
        "",
        "Llevando 2 unidades",
        "Desde el 07/10/2026",                                    # solo «desde»
        "25% de descuento. Precio Promocional Exclusivo DIA en Sucursales Indicadas Hasta Agotar Stock o Finalice Vigencia.",
        "hasta el 31/02/2026",                                    # fecha imposible
        "hasta el 18/10",                                         # sin año
        "hasta el 13/13/2026",
    ],
)
def test_parsear_vigencia_sin_fecha_legible(leyenda):
    assert parsear_vigencia(leyenda) is None


def test_promo_vigente_incluye_el_dia_del_vencimiento():
    assert promo_vigente("hasta el 15/10/2026", HOY) is True
    assert promo_vigente("hasta el 14/10/2026", HOY) is False
    assert promo_vigente("sin fecha", HOY) is True
    assert promo_vigente(None, HOY) is True


def test_referencia_es_hoy_salvo_fecha_explicita(monkeypatch):
    monkeypatch.setattr("app.promos.hoy", lambda: date(2027, 1, 1))
    assert referencia(None) == date(2027, 1, 1)
    assert referencia(date(2026, 10, 15)) == date(2026, 10, 15)


# --- elegir_precio ---------------------------------------------------------------------
def elegir(lista=None, p1=None, d1=None, p2=None, d2=None, **kw):
    kw.setdefault("hoy", HOY)
    return elegir_precio(lista and D(lista), p1 and D(p1), d1, p2 and D(p2), d2, **kw)


def test_minimo_entre_lista_y_promos_ignorando_nulos():
    r = elegir("100")
    assert (r.precio, r.es_promo, r.promo_desc, r.promo_hasta) == (D("100"), False, None, None)
    r = elegir("100", "80", "a", "90", "b")
    assert (r.precio, r.es_promo, r.promo_desc) == (D("80"), True, "a")
    r = elegir(None, None, None, "70", "solo promo2")
    assert (r.precio, r.es_promo, r.promo_desc) == (D("70"), True, "solo promo2")
    assert elegir() is None


def test_gana_promo2_si_es_menor_y_empate_entre_promos_va_a_la_primera():
    assert elegir("100", "80", "a", "60", "b").promo_desc == "b"
    assert elegir("100", "80", "a", "80", "b").promo_desc == "a"


def test_promo_que_iguala_la_lista_no_es_promo():
    r = elegir("100", "100", "x")
    assert (r.precio, r.es_promo, r.promo_desc, r.promo_hasta) == (D("100"), False, None, None)


def test_precios_en_cero_o_negativos_no_existen():
    r = elegir("0", "50", "p")
    assert (r.precio, r.es_promo) == (D("50"), True)
    r = elegir("120", "0", "p", "-1", "q")
    assert (r.precio, r.es_promo) == (D("120"), False)
    assert elegir("0") is None


def test_la_promo_trae_su_vencimiento():
    r = elegir("100", "80", "Llevando 2. Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026")
    assert r.es_promo and r.promo_hasta == date(2026, 10, 18)
    r = elegir("100", "80", "Hasta Agotar Stock")
    assert r.es_promo and r.promo_hasta is None


def test_promos_vencidas_se_ignoran_como_si_no_existieran():
    vencida = "20% con cualquier medio de pago. Hasta el 14/10/2026"
    r = elegir("100", "80", vencida)
    assert (r.precio, r.es_promo, r.promo_desc) == (D("100"), False, None)
    # si la otra promo está vigente, gana esa aunque sea más cara que la vencida
    r = elegir("100", "50", vencida, "90", "Hasta el 15/10/2026")
    assert (r.precio, r.promo_desc) == (D("90"), "Hasta el 15/10/2026")
    # sin lista y con la única promo vencida: no hay precio
    assert elegir(None, "50", vencida) is None


def test_sin_incluir_promos_se_usa_la_lista():
    r = elegir("100", "80", "p", incluir_promos=False)
    assert (r.precio, r.es_promo, r.promo_desc, r.promo_hasta) == (D("100"), False, None, None)


def test_sin_incluir_promos_y_sin_lista_se_usa_la_promo():
    r = elegir(None, "80", "Hasta el 20/10/2026", "70", "otra", incluir_promos=False)
    assert (r.precio, r.es_promo, r.promo_desc) == (D("70"), True, "otra")
    assert r.promo_hasta is None
    # pero una promo vencida tampoco sirve de salvavidas
    assert elegir(None, "80", "Hasta el 01/10/2026", incluir_promos=False) is None
    assert elegir("0", "80", "Hasta el 20/10/2026", incluir_promos=False).precio == D("80")
