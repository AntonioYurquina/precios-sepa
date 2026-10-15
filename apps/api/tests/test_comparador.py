from datetime import date
from decimal import Decimal as D

import pytest

from app.comparador import (
    ItemResuelto,
    Oferta,
    cantidad_json,
    clave_tienda,
    comparar,
    dinero,
    fusionar_items,
)


def suc(id_, bandera, url="auto"):
    if url == "auto":
        url = f"https://www.{bandera.lower().replace(' ', '')}.com.ar"
    return {"id": id_, "bandera": bandera, "nombre": id_, "direccion": "x", "localidad": "Salta", "tienda_online_url": url}


def of(ean, sid, precio, promo=False, desc=None, hasta=None):
    return Oferta(ean, sid, D(str(precio)), promo, desc, hasta)


def item(ean, cant=1, desc=None):
    return ItemResuelto(ean, desc or f"prod {ean}", D(str(cant)))


def test_dinero_redondea_half_up_y_cantidad_json():
    assert dinero(D("1.005")) == 1.01
    assert dinero(D("0.1") * 3) == 0.3
    assert cantidad_json(D("2")) == 2 and isinstance(cantidad_json(D("2")), int)
    assert cantidad_json(D("1.5")) == 1.5


def test_fusionar_items_suma_cantidades_y_mantiene_orden():
    r = fusionar_items([item("a", 1), item("b", 2), item("a", 3)])
    assert [(i.ean, i.cantidad) for i in r] == [("a", D("4")), ("b", D("2"))]


# --- comparar --------------------------------------------------------------------------
def test_sin_ofertas_o_sin_items_devuelve_vacio():
    r = comparar([item("a")], [], {})
    assert r == {"por_sucursal": [], "recomendacion": None, "mejor_combinacion": None}
    assert comparar([], [of("a", "s1", 10)], {"s1": suc("s1", "A")})["por_sucursal"] == []


def test_orden_por_cobertura_y_luego_total():
    sucs = {"s1": suc("s1", "A"), "s2": suc("s2", "B"), "s3": suc("s3", "C")}
    ofertas = [
        of("a", "s1", 10), of("b", "s1", 10),            # cobertura 2, total 20
        of("a", "s2", 5), of("b", "s2", 12),             # cobertura 2, total 17
        of("a", "s3", 1),                                # cobertura 1, total 1 (el más barato pero incompleto)
    ]
    r = comparar([item("a"), item("b")], ofertas, sucs)
    assert [s["sucursal"]["id"] for s in r["por_sucursal"]] == ["s2", "s1", "s3"]
    assert r["por_sucursal"][2]["items_faltantes"] == ["b"]
    assert r["por_sucursal"][0]["items_faltantes"] == []


def test_recomendacion_ahorros():
    sucs = {"s1": suc("s1", "A"), "s2": suc("s2", "B"), "s3": suc("s3", "C"), "s4": suc("s4", "D")}
    ofertas = [
        of("a", "s1", 10), of("b", "s1", 10),   # 20
        of("a", "s2", 15), of("b", "s2", 10),   # 25
        of("a", "s3", 20), of("b", "s3", 20),   # 40
        of("a", "s4", 1),                       # otra cobertura: no cuenta para los ahorros
    ]
    r = comparar([item("a"), item("b")], ofertas, sucs)["recomendacion"]
    assert r == {"sucursal_id": "s1", "ahorro_vs_segunda": 5.0, "ahorro_vs_mas_cara": 20.0}


def test_ahorro_vs_segunda_null_si_distinta_cobertura_y_mas_cara_null_si_esta_sola():
    sucs = {"s1": suc("s1", "A"), "s2": suc("s2", "B")}
    ofertas = [of("a", "s1", 10), of("b", "s1", 10), of("a", "s2", 1)]
    r = comparar([item("a"), item("b")], ofertas, sucs)["recomendacion"]
    assert r == {"sucursal_id": "s1", "ahorro_vs_segunda": None, "ahorro_vs_mas_cara": None}


def test_subtotal_usa_cantidad_y_decimales_exactos():
    sucs = {"s1": suc("s1", "A")}
    r = comparar([item("a", "1.5"), item("b", 3)], [of("a", "s1", "10.10"), of("b", "s1", "0.10", True)], sucs)
    det = {d["ean"]: d for d in r["por_sucursal"][0]["detalle"]}
    assert det["a"]["subtotal"] == 15.15 and det["a"]["cantidad"] == 1.5
    assert det["b"]["subtotal"] == 0.3 and det["b"]["es_promo"] is True  # 3 * 0.10, sin 0.30000000000000004
    assert r["por_sucursal"][0]["total"] == 15.45


def test_ofertas_de_eans_o_sucursales_ajenos_se_ignoran():
    r = comparar([item("a")], [of("zzz", "s1", 1), of("a", "fantasma", 1), of("a", "s1", 7)], {"s1": suc("s1", "A")})
    assert r["por_sucursal"][0]["total"] == 7.0


def test_mejor_combinacion_agrupa_por_tienda_y_calcula_ahorro():
    sucs = {
        "s1": suc("s1", "Hipermercado Carrefour", "https://www.carrefour.com.ar"),
        "s2": suc("s2", "Carrefour Market", "https://www.carrefour.com.ar"),
        "s3": suc("s3", "Vea", "https://www.vea.com.ar"),
    }
    ofertas = [
        of("a", "s1", 10), of("b", "s1", 30),
        of("a", "s3", 12), of("b", "s3", 20, True),
        of("b", "s2", 25),
        of("a", "s2", 9),
    ]
    r = comparar([item("a", 2), item("b")], ofertas, sucs)
    # Recomendada: s1 (cob 2) total 50; s2 (cob 2) 43; s3 (cob 2) 44 -> la primera es s2 (43)
    assert r["recomendacion"]["sucursal_id"] == "s2"
    mc = r["mejor_combinacion"]
    # a: mínimo 9 (s2, Carrefour); b: mínimo 20 (s3, Vea)
    assert mc["total"] == 9 * 2 + 20
    # ordenado por subtotal descendente: Vea (20) y después Carrefour (18)
    assert [b["bandera"] for b in mc["por_bandera"]] == ["Vea", "Carrefour Market"]
    carrefour = next(b for b in mc["por_bandera"] if "carrefour" in b["tienda_online_url"])
    assert carrefour["items"][0]["sucursal_id"] == "s2"
    assert carrefour["subtotal"] == 18.0
    assert mc["ahorro_vs_recomendada"] == 5.0  # 43 - 38
    assert mc["items_faltantes"] == []


def test_agrupa_sucursales_de_la_misma_tienda_en_un_solo_grupo_con_la_bandera_mas_frecuente():
    url = "https://www.carrefour.com.ar"
    sucs = {
        "h1": suc("h1", "Hipermercado Carrefour", url),
        "m1": suc("m1", "Carrefour Market", url),
        "m2": suc("m2", "Carrefour Market", url),
    }
    ofertas = [of("a", "h1", 5), of("b", "m1", 5), of("c", "m2", 5)]
    mc = comparar([item("a"), item("b"), item("c")], ofertas, sucs)["mejor_combinacion"]
    assert len(mc["por_bandera"]) == 1
    g = mc["por_bandera"][0]
    assert g["bandera"] == "Carrefour Market"  # 2 de 3
    assert g["tienda_online_url"] == url
    assert {i["sucursal_id"] for i in g["items"]} == {"h1", "m1", "m2"}


def test_sin_url_se_agrupa_por_nombre_de_bandera():
    sucs = {"x": suc("x", "Almacen", None), "y": suc("y", "Almacen", None), "z": suc("z", "Otro", None)}
    ofertas = [of("a", "x", 1), of("b", "y", 1), of("c", "z", 1)]
    mc = comparar([item("a"), item("b"), item("c")], ofertas, sucs)["mejor_combinacion"]
    assert sorted(b["bandera"] for b in mc["por_bandera"]) == ["Almacen", "Otro"]
    assert all(b["tienda_online_url"] is None for b in mc["por_bandera"])
    assert clave_tienda(suc("x", "Almacen", None)) != clave_tienda(suc("z", "Otro", None))


def test_empate_de_precio_prefiere_la_tienda_de_la_recomendada():
    sucs = {"s1": suc("s1", "A"), "s2": suc("s2", "B")}
    # s1 recomendada (más barata en total); el ítem "b" cuesta lo mismo en ambas -> va a A.
    ofertas = [of("a", "s1", 1), of("b", "s1", 10), of("a", "s2", 5), of("b", "s2", 10)]
    mc = comparar([item("a"), item("b")], ofertas, sucs)["mejor_combinacion"]
    assert [b["bandera"] for b in mc["por_bandera"]] == ["A"]


def test_items_sin_ninguna_oferta_van_a_items_faltantes_de_la_combinacion():
    sucs = {"s1": suc("s1", "A")}
    r = comparar([item("a"), item("b")], [of("a", "s1", 10)], sucs)
    assert r["mejor_combinacion"]["items_faltantes"] == ["b"]
    assert r["por_sucursal"][0]["items_faltantes"] == ["b"]


def test_ahorro_vs_recomendada_nunca_negativo_y_cero_si_ya_es_lo_mejor():
    sucs = {"s1": suc("s1", "A")}
    mc = comparar([item("a")], [of("a", "s1", 10)], sucs)["mejor_combinacion"]
    assert mc["ahorro_vs_recomendada"] == 0.0
    assert mc["total"] == 10.0


@pytest.mark.parametrize("cantidad", ["0.5", "2", "10"])
def test_total_escala_con_la_cantidad(cantidad):
    r = comparar([item("a", cantidad)], [of("a", "s1", 100)], {"s1": suc("s1", "A")})
    assert r["por_sucursal"][0]["total"] == float(D("100") * D(cantidad))


def test_promo_desc_y_hasta_viajan_al_detalle_y_a_la_combinacion_solo_si_es_promo():
    sucs = {"s1": suc("s1", "A"), "s2": suc("s2", "B")}
    ofertas = [
        of("a", "s1", 8, True, "Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026", date(2026, 10, 18)),
        of("b", "s1", 10, True, "Hasta Agotar Stock", None),               # promo sin fecha legible
        of("c", "s1", 5, False, "leyenda que no corresponde", date(2026, 1, 1)),  # no es promo: se descarta
        of("a", "s2", 9), of("b", "s2", 11), of("c", "s2", 6),
    ]
    r = comparar([item("a"), item("b"), item("c")], ofertas, sucs)
    det = {d["ean"]: d for d in r["por_sucursal"][0]["detalle"]}
    assert det["a"]["promo_desc"].startswith("Llevando 2") and det["a"]["promo_hasta"] == date(2026, 10, 18)
    assert det["b"]["es_promo"] is True and det["b"]["promo_desc"] == "Hasta Agotar Stock" and det["b"]["promo_hasta"] is None
    assert det["c"]["es_promo"] is False and det["c"]["promo_desc"] is None and det["c"]["promo_hasta"] is None
    items = {i["ean"]: i for b in r["mejor_combinacion"]["por_bandera"] for i in b["items"]}
    assert items["a"]["promo_hasta"] == date(2026, 10, 18) and items["a"]["promo_desc"].startswith("Llevando 2")
    assert items["c"]["sucursal_id"] == "s1" and items["c"]["promo_desc"] is None and items["c"]["promo_hasta"] is None
    # en el detalle de la otra sucursal ningún ítem es promo
    det2 = r["por_sucursal"][1]["detalle"]
    assert all(d["promo_desc"] is None and d["promo_hasta"] is None for d in det2)


def test_dinero_y_cantidad_json_nunca_lanzan_con_numeros_enormes():
    import time

    t0 = time.perf_counter()
    assert dinero(D("1E+40")) == 1e40                # quantize con el contexto por defecto lanzaría InvalidOperation
    assert dinero(D("12345678901234567890123456789.005")) > 1e28
    assert cantidad_json(D("1E+1000000")) == float("inf")   # sin evaluar el exponente
    assert cantidad_json(D("NaN")) != cantidad_json(D("NaN"))  # NaN -> float nan, sin excepción
    assert cantidad_json(D("1E-300")) == 1e-300
    assert time.perf_counter() - t0 < 0.5


def test_comparar_con_cantidades_gigantes_no_lanza():
    sucs = {"s1": suc("s1", "A")}
    r = comparar([item("a", "1E+30")], [of("a", "s1", "12345678.99")], sucs)
    assert r["por_sucursal"][0]["total"] > 1e30
    assert r["mejor_combinacion"]["total"] > 1e30
