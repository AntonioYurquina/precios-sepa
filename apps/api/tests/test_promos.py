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
    r = elegir("100", "80", "20% con cualquier medio de pago. Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026")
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


# --- Condición de cantidad ("Llevando 2 unidades", 3X2, 2DO AL 50%) -----------------------------
from app.promos import cantidad_minima, hoy as hoy_en_zona, promo_absurda  # noqa: E402


@pytest.mark.parametrize(
    "leyenda,minimo",
    [
        ("Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026 - Stock: Hasta agotar stock.", 2),
        ("llevando 3", 3),
        ("Llevando 2", 2),
        ("Lleve 3 y pague 2", 3),
        ("33% de descuento. 3X2 BOMBON OREO MILK - Vigencia: Desde el 15/10/2026 hasta el 14/11/2026", 3),
        ("50% de descuento. 2X1 ALFJ MANI FULBIT", 2),
        ("25% de descuento. 2DO AL 50% ADES CEPI - Vigencia: Desde el 14/10/2026 hasta el 19/10/2026", 2),
        ("35% de descuento. 2DO AL 70% 9 DE ORO", 2),
        ("2da unidad al 50%", 2),
        ("Segunda unidad 70%", 2),
        ("A partir de 6 unidades", 6),
        ("Llevando 1800 unidades - Vigencia: Desde el 01/10/2026 Hasta el 21/10/2026", 1800),
    ],
)
def test_cantidad_minima(leyenda, minimo):
    assert cantidad_minima(leyenda) == minimo


@pytest.mark.parametrize(
    "leyenda",
    [
        None,
        "",
        "25% de descuento con cualquier medio de pago - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026",
        "25% de descuento. Precio Promocional Exclusivo DIA en Sucursales Indicadas Hasta Agotar Stock o Finalice Vigencia.",
        "40% de descuento. 40% ELVIVE - Vigencia: Desde el 14/10/2026 hasta el 19/10/2026",
        "Pack 2 unidades",                    # no se adivina: no dice «llevando»
        "25% PAPEL HIGIENICO 4X80M",          # medidas del producto, no «lleve 4 pague 80»
        "6x30m",
        "Desde el 07/10/2026",                # «desde» + fecha no es una cantidad
        "Precio exclusivo. Hasta 20/10/2026",
    ],
)
def test_sin_condicion_de_cantidad(leyenda):
    assert cantidad_minima(leyenda) is None


def test_promo_absurda_mas_de_99_unidades():
    assert promo_absurda("Llevando 1800 unidades") is True
    assert promo_absurda("Llevando 99 unidades") is False
    assert promo_absurda("Llevando 2 unidades") is False


LLEVANDO2 = "Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026"


def test_promo_por_cantidad_no_aplica_con_menos_unidades_que_el_minimo():
    r = elegir("12900", "6450", LLEVANDO2, cantidad=D(1))
    assert (r.precio, r.es_promo, r.promo_desc, r.promo_hasta) == (D("12900"), False, None, None)
    assert elegir("12900", "6450", LLEVANDO2, cantidad=D("1.5")).es_promo is False


def test_promo_por_cantidad_aplica_con_el_minimo_o_mas():
    r = elegir("12900", "6450", LLEVANDO2, cantidad=D(2))
    assert (r.precio, r.es_promo, r.promo_desc, r.promo_hasta) == (D("6450"), True, LLEVANDO2, date(2026, 10, 18))
    assert elegir("12900", "6450", LLEVANDO2, cantidad=D(4)).precio == D("6450")  # múltiplo: todas con promo


def test_promo_por_cantidad_cubre_solo_los_multiplos_y_el_resto_va_a_lista():
    # 3 unidades con «Llevando 2»: 2 a 6450 + 1 a 12900 = 25800 -> 8600 por unidad
    r = elegir("12900", "6450", LLEVANDO2, cantidad=D(3))
    assert r.es_promo is True and r.precio * 3 == D("25800")
    assert r.promo_desc.startswith(LLEVANDO2) and "la promo cubre 2 de las 3 unidades" in r.promo_desc
    assert r.promo_hasta == date(2026, 10, 18)
    # 2.5 unidades -> 2 con promo y 0.5 a lista
    r = elegir("12900", "6450", LLEVANDO2, cantidad=D("2.5"))
    assert r.precio * D("2.5") == D("6450") * 2 + D("12900") * D("0.5")
    assert "2 de las 2.5 unidades" in r.promo_desc


def test_promo_por_cantidad_3x2_y_2do_al_50():
    tres_por_dos = "33% de descuento. 3X2 BOMBON OREO MILK - Vigencia: Desde el 15/10/2026 hasta el 14/11/2026"
    assert elegir("300", "200", tres_por_dos, cantidad=D(2)).es_promo is False
    assert elegir("300", "200", tres_por_dos, cantidad=D(3)).precio == D("200")
    segunda = "25% de descuento. 2DO AL 50% ADES CEPI"
    assert elegir("200", "150", segunda, cantidad=D(1)).es_promo is False
    assert elegir("200", "150", segunda, cantidad=D(2)).precio == D("150")


def test_promo_por_cantidad_sin_lista_y_sin_cantidad_suficiente_no_hay_precio():
    assert elegir(None, "6450", LLEVANDO2, cantidad=D(1)) is None
    r = elegir(None, "6450", LLEVANDO2, cantidad=D(3))      # sin lista: no hay con qué completar, va todo a la promo
    assert r.precio == D("6450") and r.promo_desc == LLEVANDO2


def test_gana_la_otra_promo_si_la_mas_barata_no_alcanza_la_cantidad():
    r = elegir("100", "50", "Llevando 3 unidades", "80", "Promo sin condición", cantidad=D(2))
    assert (r.precio, r.promo_desc) == (D("80"), "Promo sin condición")


def test_promo_con_condicion_absurda_se_ignora_aunque_alcance_la_cantidad():
    r = elegir("950", "100", "Llevando 1800 unidades - Vigencia: Desde el 01/10/2026 Hasta el 21/10/2026", cantidad=D(2000))
    assert (r.precio, r.es_promo, r.promo_desc) == (D("950"), False, None)


def test_sin_incluir_promos_la_condicion_de_cantidad_no_importa():
    assert elegir("12900", "6450", LLEVANDO2, cantidad=D(2), incluir_promos=False).precio == D("12900")


# --- «Hoy» en la zona horaria de la tienda --------------------------------------------------------
def test_hoy_usa_la_zona_horaria_de_salta_y_no_utc():
    from datetime import datetime, timezone

    # 22:00 del 15/10 en Salta (UTC-3) es la 01:00 UTC del 16/10: «hoy» sigue siendo el 15.
    assert hoy_en_zona(datetime(2026, 10, 16, 1, 0, tzinfo=timezone.utc)) == date(2026, 10, 15)
    assert hoy_en_zona(datetime(2026, 10, 16, 3, 0, tzinfo=timezone.utc)) == date(2026, 10, 16)  # medianoche local
    # y una promo «hasta el 15/10» sigue vigente a las 22:00 locales (con «hoy» en UTC se perdía a las 21:00)
    hoy_local = hoy_en_zona(datetime(2026, 10, 16, 1, 0, tzinfo=timezone.utc))
    assert promo_vigente("Hasta el 15/10/2026", hoy_local) is True


def test_hoy_respeta_sepa_tz(monkeypatch):
    import dataclasses
    from datetime import datetime, timezone

    from app.config import get_settings

    en_utc = dataclasses.replace(get_settings(), zona_horaria="UTC")
    monkeypatch.setattr("app.promos.get_settings", lambda: en_utc)
    assert hoy_en_zona(datetime(2026, 10, 16, 1, 0, tzinfo=timezone.utc)) == date(2026, 10, 16)
    assert hoy_en_zona(datetime(2026, 10, 16, 1, 0)) == date(2026, 10, 16)  # sin zona se toma como UTC
