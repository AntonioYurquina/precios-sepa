"""Tests de integración de la API contra la base `sepa_test` (ver conftest.py / seed.py)."""

from __future__ import annotations

import pytest
from seed import FECHA, ean

pytestmark = pytest.mark.usefixtures("engine_test")


def post_json(client, items, localidad=None, incluir_promos=None, **params):
    cuerpo = {"items": items}
    if incluir_promos is not None:
        cuerpo["incluir_promos"] = incluir_promos
    if localidad is not None:
        cuerpo["localidad"] = localidad
    return client.post("/listas/comparar", json=cuerpo, params=params)


# --- /health ---------------------------------------------------------------------------
def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    d = r.json()
    assert d["status"] == "ok" and d["ultima_fecha"] == FECHA.isoformat() and d["provincia"] == "salta"
    assert "ultima_actualizacion" in d  # null o ISO con zona; el detalle está en test_admin.py


def test_cors_para_el_front(client):
    r = client.options(
        "/productos", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"}
    )
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


# --- /productos ------------------------------------------------------------------------
def test_buscar_mermelada_con_query_corta(client):
    r = client.get("/productos", params={"q": "mermelada"})
    assert r.status_code == 200
    descs = [p["descripcion"] for p in r.json()]
    assert len(descs) == 3 and all("MERMELADA" in d for d in descs)  # similarity() pura se perdería varias


def test_buscar_trae_mejor_precio_con_promo_y_bandera(client):
    r = client.get("/productos", params={"q": "mermelada arcor ciruela"})
    primero = r.json()[0]
    assert primero["ean"] == ean("merm_ciruela")
    assert primero["mejor_precio"] == {"precio": 1399.0, "bandera": "Vea", "sucursal_id": "30-1-001", "es_promo": True}
    assert set(primero) == {"ean", "descripcion", "marca", "presentacion", "ean_valido", "mejor_precio"}


def test_buscar_tolera_typos_tildes_y_mayusculas(client):
    assert client.get("/productos", params={"q": "MERMELDA"}).json()  # typo
    assert client.get("/productos", params={"q": "azúcar"}).json()[0]["ean"] == ean("azucar")


def test_buscar_por_ean_exacto_y_producto_sin_precios(client):
    r = client.get("/productos", params={"q": ean("sin_precio")}).json()
    assert [p["ean"] for p in r] == [ean("sin_precio")]
    assert r[0]["mejor_precio"] is None
    assert client.get("/productos", params={"q": "1234567890123"}).json() == []


def test_buscar_sin_q_o_sin_resultados(client):
    assert client.get("/productos").json() == []
    assert client.get("/productos", params={"q": "zzzzqqqq"}).json() == []


def test_buscar_respeta_limit(client):
    assert len(client.get("/productos", params={"q": "leche", "limit": 2}).json()) == 2
    assert client.get("/productos", params={"q": "leche", "limit": 0}).status_code == 422


def test_buscar_con_fecha_sin_datos_devuelve_producto_sin_mejor_precio(client):
    r = client.get("/productos", params={"q": "mermelada", "fecha": "2026-10-14"}).json()
    assert r and all(p["mejor_precio"] is None for p in r)


def test_ficha_y_404(client):
    r = client.get(f"/productos/{ean('merm_ciruela')}")
    assert r.json() == {
        "ean": ean("merm_ciruela"), "descripcion": "MERMELADA ARCOR CIRUELA X 454 GR",
        "marca": "Arcor", "presentacion": "454.0 GRM", "ean_valido": True,
    }
    assert client.get(f"/productos/{ean('balanza')}").json()["ean_valido"] is False
    assert client.get("/productos/0000").status_code == 404


# --- /productos/{ean}/precios ----------------------------------------------------------
def test_precios_ordenados_por_mejor_precio_con_datos_de_sucursal(client):
    r = client.get(f"/productos/{ean('azucar')}/precios")
    assert r.status_code == 200
    filas = r.json()
    mejores = [f["mejor_precio"] for f in filas]
    assert mejores == sorted(mejores)
    assert [f["sucursal"]["id"] for f in filas] == ["30-1-001", "40-1-001", "20-1-001", "30-1-002", "10-1-001", "10-2-002", "50-1-001"]
    vea = filas[0]
    assert vea["mejor_precio"] == 990.0 and vea["es_promo"] is True
    assert vea["precio_lista"] == 1090.0 and vea["precio_promo1"] == 990.0 and vea["promo1_desc"] == "Promo semanal"
    assert vea["precio_promo2"] is None and vea["promo2_desc"] is None
    assert vea["sucursal"] == {
        "id": "30-1-001", "bandera": "Vea", "nombre": "Vea Salta Norte", "direccion": "Av. Reyes Católicos 100",
        "localidad": "Salta", "lat": -24.75, "lng": -65.4, "tienda_online_url": "https://www.vea.com.ar",
    }


def test_precios_es_promo_solo_si_el_mejor_precio_baja_la_lista(client):
    coca = {f["sucursal"]["id"]: f for f in client.get(f"/productos/{ean('coca')}/precios").json()}
    assert coca["10-1-001"]["es_promo"] is False  # la promo iguala a la lista
    assert coca["30-1-001"]["es_promo"] is True and coca["30-1-001"]["mejor_precio"] == 3100.0
    yerba = {f["sucursal"]["id"]: f for f in client.get(f"/productos/{ean('yerba_taragui')}/precios").json()}
    assert yerba["10-1-001"]["mejor_precio"] == 4700.0  # gana promo2 sobre promo1 y lista
    solo_promo = client.get(f"/productos/{ean('galletitas')}/precios").json()
    vea = next(f for f in solo_promo if f["sucursal"]["id"] == "30-1-001")
    assert vea["precio_lista"] is None and vea["mejor_precio"] == 1750.0 and vea["es_promo"] is True


def test_precios_filtro_localidad_sin_distinguir_mayusculas(client):
    for loc in ("san lorenzo", "SAN LORENZO", "San Lorenzo"):
        filas = client.get(f"/productos/{ean('merm_ciruela')}/precios", params={"localidad": loc}).json()
        assert [f["sucursal"]["id"] for f in filas] == ["30-1-002"]
    assert client.get(f"/productos/{ean('merm_ciruela')}/precios", params={"localidad": "Cafayate"}).json() == []


def test_precios_no_incluye_sucursales_de_otra_provincia(client):
    ids = [f["sucursal"]["id"] for f in client.get(f"/productos/{ean('leche_entera')}/precios").json()]
    assert "30-1-099" not in ids and len(ids) == 5


def test_precios_fecha_sin_datos_y_producto_inexistente(client):
    assert client.get(f"/productos/{ean('azucar')}/precios", params={"fecha": "2026-10-14"}).json() == []
    assert client.get(f"/productos/{ean('sin_precio')}/precios").json() == []
    assert client.get("/productos/0000/precios").status_code == 404


# --- /sucursales -----------------------------------------------------------------------
def test_sucursales_solo_de_la_provincia_con_tienda_online(client):
    r = client.get("/sucursales").json()
    ids = {s["id"]: s for s in r}
    assert "30-1-099" not in ids  # Jujuy
    assert len(r) == 7
    assert ids["10-2-002"]["tienda_online_url"] == "https://www.carrefour.com.ar"
    assert ids["40-1-001"]["tienda_online_url"] == "http://www.laanonima.com.ar"  # cae a comercios.url
    assert ids["50-1-001"]["tienda_online_url"] is None
    assert set(ids["20-1-001"]) == {"id", "bandera", "nombre", "tipo", "direccion", "localidad", "lat", "lng", "tienda_online_url"}
    assert ids["10-2-002"]["localidad"] == "SALTA"  # provincia/localidad en mayúsculas igual cuentan


def test_sucursales_filtro_localidad(client):
    assert [s["id"] for s in client.get("/sucursales", params={"localidad": "san lorenzo"}).json()] == ["30-1-002"]
    assert len(client.get("/sucursales", params={"localidad": "salta"}).json()) == 6


# --- POST /listas/comparar (JSON) --------------------------------------------------------
LISTA_BASICA = [{"ean": ean("azucar"), "cantidad": 2}, {"ean": ean("leche_entera")}]


def test_comparar_json_totales_orden_y_recomendacion(client):
    r = post_json(client, LISTA_BASICA, "Salta")
    assert r.status_code == 200
    d = r.json()
    assert d["fecha"] == FECHA.isoformat()
    assert [x["ean"] for x in d["resueltos"]] == [ean("azucar"), ean("leche_entera")]
    assert d["ambiguos"] == [] and d["no_encontrados"] == []
    orden = [(s["sucursal"]["id"], s["total"], s["items_encontrados"]) for s in d["por_sucursal"]]
    assert orden == [
        ("30-1-001", 3160.0, 2), ("10-1-001", 3200.0, 2), ("20-1-001", 3250.0, 2),
        ("10-2-002", 3550.0, 2), ("40-1-001", 2000.0, 1), ("50-1-001", 2800.0, 1),
    ]  # (Vea San Lorenzo queda afuera: la localidad es «Salta»)
    assert d["recomendacion"] == {"sucursal_id": "30-1-001", "ahorro_vs_segunda": 40.0, "ahorro_vs_mas_cara": 390.0}
    vea = d["por_sucursal"][0]
    assert vea["sucursal"] == {
        "id": "30-1-001", "bandera": "Vea", "nombre": "Vea Salta Norte", "direccion": "Av. Reyes Católicos 100",
        "localidad": "Salta", "tienda_online_url": "https://www.vea.com.ar",
    }
    assert vea["items_faltantes"] == []
    assert vea["detalle"][0] == {
        "ean": ean("azucar"), "descripcion": "AZUCAR COMUN LEDESMA 1 KG", "cantidad": 2,
        "precio_usado": 990.0, "subtotal": 1980.0, "es_promo": True,
        "promo_desc": "Promo semanal", "promo_hasta": None,
    }
    topsy = next(s for s in d["por_sucursal"] if s["sucursal"]["id"] == "40-1-001")
    assert topsy["items_faltantes"] == [ean("leche_entera")]


def test_comparar_mejor_combinacion(client):
    mc = post_json(client, LISTA_BASICA, "Salta").json()["mejor_combinacion"]
    # azúcar: Vea promo 990 x2; leche: Carrefour hiper promo 1000
    assert mc["total"] == 2980.0 and mc["ahorro_vs_recomendada"] == 180.0 and mc["items_faltantes"] == []
    assert [(b["bandera"], b["tienda_online_url"], b["subtotal"]) for b in mc["por_bandera"]] == [
        ("Vea", "https://www.vea.com.ar", 1980.0),
        ("Hipermercado Carrefour", "https://www.carrefour.com.ar", 1000.0),
    ]
    assert mc["por_bandera"][1]["items"] == [{
        "ean": ean("leche_entera"), "descripcion": "LECHE ENTERA LA SERENISIMA SACHET 1 L", "cantidad": 1,
        "precio_usado": 1000.0, "subtotal": 1000.0, "sucursal_id": "10-1-001", "es_promo": True,
        "promo_desc": "Precio Mi Carrefour", "promo_hasta": None,
    }]


def test_comparar_agrupa_banderas_de_la_misma_tienda(client):
    # «balanza» solo lo vende Hipermercado Carrefour y los fideos más baratos están en Carrefour
    # Market: son dos banderas pero UNA tienda online (carrefour.com.ar) -> un solo grupo.
    r = post_json(client, [{"ean": ean("balanza")}, {"ean": ean("fideos")}], "Salta").json()
    mc = r["mejor_combinacion"]
    assert len(mc["por_bandera"]) == 1
    g = mc["por_bandera"][0]
    assert g["tienda_online_url"] == "https://www.carrefour.com.ar"
    assert g["bandera"] == "Carrefour Market"  # empate 1 a 1 en frecuencia -> orden alfabético
    assert {i["sucursal_id"] for i in g["items"]} == {"10-1-001", "10-2-002"}
    assert g["subtotal"] == 3000.0 and mc["total"] == 3000.0


def test_comparar_localidad_filtra_sucursales(client):
    d = post_json(client, LISTA_BASICA, "san lorenzo").json()
    assert [s["sucursal"]["id"] for s in d["por_sucursal"]] == ["30-1-002"]
    assert d["recomendacion"] == {"sucursal_id": "30-1-002", "ahorro_vs_segunda": None, "ahorro_vs_mas_cara": None}
    sin = post_json(client, LISTA_BASICA, "Narnia").json()
    assert sin["por_sucursal"] == [] and sin["recomendacion"] is None and sin["mejor_combinacion"] is None
    assert len(sin["resueltos"]) == 2  # los ítems igual se resuelven


def test_comparar_sin_localidad_usa_toda_la_provincia(client):
    d = post_json(client, LISTA_BASICA).json()
    assert len(d["por_sucursal"]) == 7


def test_comparar_resuelve_texto_suma_repetidos_y_clasifica(client):
    d = post_json(
        client,
        [
            {"ean": ean("merm_ciruela"), "cantidad": 2},
            {"q": "mermelada arcor ciruela", "cantidad": 1},     # mismo producto por texto -> suma 3
            {"q": "Leche entera", "cantidad": 2},
            {"ean": "9999999999999"},                              # EAN que no existe, sin descripción
            {"ean": "9999999999998", "q": "azúcar ledesma"},       # EAN inexistente -> cae a la descripción
            {"q": "xyzzy qqqq"},
        ],
        "Salta",
    ).json()
    res = {r["ean"]: r for r in d["resueltos"]}
    assert res[ean("merm_ciruela")]["cantidad"] == 3
    assert res[ean("leche_entera")]["cantidad"] == 2  # la «entera» con precios (no la Sancor, sin precios)
    assert ean("azucar") in res
    assert d["no_encontrados"] == [
        {"ean": "9999999999999", "q": None, "cantidad": 1},
        {"ean": None, "q": "xyzzy qqqq", "cantidad": 1},
    ]
    assert d["ambiguos"] == []


def test_comparar_producto_conocido_pero_sin_precios_queda_en_items_faltantes(client):
    d = post_json(client, [{"ean": ean("sin_precio")}, {"ean": ean("azucar")}], "Salta").json()
    assert ean("sin_precio") in [r["ean"] for r in d["resueltos"]]
    assert d["mejor_combinacion"]["items_faltantes"] == [ean("sin_precio")]
    assert all(ean("sin_precio") in s["items_faltantes"] for s in d["por_sucursal"])


def test_comparar_todo_no_encontrado(client):
    d = post_json(client, [{"q": "zzzzzzzz yyyy"}]).json()
    assert d["resueltos"] == [] and d["por_sucursal"] == []
    assert d["recomendacion"] is None and d["mejor_combinacion"] is None
    assert d["fecha"] == FECHA.isoformat()


def test_comparar_con_fecha_explicita_sin_datos(client):
    d = post_json(client, LISTA_BASICA, fecha="2026-10-14").json()
    assert d["fecha"] == "2026-10-14" and d["por_sucursal"] == [] and len(d["resueltos"]) == 2


# --- POST /listas/comparar (CSV multipart) -----------------------------------------------
def post_csv(client, contenido: bytes, **campos):
    return client.post("/listas/comparar", files={"archivo": ("lista.csv", contenido, "text/csv")}, data=campos)


def test_comparar_csv_multipart_punto_y_coma_bom_y_localidad(client):
    csv = (
        f"﻿EAN;Descripcion;Cantidad\r\n{ean('azucar')};Azúcar;2\r\n\r\n;Leche entera la serenisima;1\r\n"
    ).encode("utf-8")
    r = post_csv(client, csv, localidad="Salta")
    assert r.status_code == 200
    d = r.json()
    assert [(x["ean"], x["cantidad"]) for x in d["resueltos"]] == [(ean("azucar"), 2), (ean("leche_entera"), 1)]
    assert d["recomendacion"]["sucursal_id"] == "30-1-001"
    assert d["mejor_combinacion"]["total"] == 2980.0


def test_comparar_csv_ean_inexistente_cae_a_la_descripcion(client):
    d = post_csv(client, b"ean,descripcion,cantidad\n0000000000000,Yerba mate taragui,1\n").json()
    assert [x["ean"] for x in d["resueltos"]] == [ean("yerba_taragui")]


def test_comparar_csv_errores(client):
    assert post_csv(client, b"foo,bar\n1,2\n").status_code == 422
    assert client.post("/listas/comparar", data={"localidad": "Salta"}, files={"otro": ("x.csv", b"a")}).status_code == 422
    grande = ("ean,descripcion,cantidad\n" + "\n".join(f",leche {i},1" for i in range(501))).encode()
    r = post_csv(client, grande)
    assert r.status_code == 422 and "500" in r.json()["detail"]
    r = post_csv(client, b"ean,descripcion,cantidad\n" + b"x" * 1_100_000)
    assert r.status_code == 413


# --- POST /listas/comparar (errores JSON) ------------------------------------------------
def test_comparar_json_errores(client):
    assert client.post("/listas/comparar", content="hola", headers={"content-type": "text/plain"}).status_code == 415
    assert post_json(client, []).status_code == 422
    assert post_json(client, [{"cantidad": 1}]).status_code == 422          # ni ean ni q
    assert post_json(client, [{"q": "leche", "cantidad": 0}]).status_code == 422
    assert post_json(client, [{"q": "leche", "cantidad": -3}]).status_code == 422
    r = post_json(client, [{"q": f"leche {i}"} for i in range(501)])
    assert r.status_code == 422 and "500" in r.json()["detail"]
    assert client.post("/listas/comparar", content="{", headers={"content-type": "application/json"}).status_code == 422


def test_openapi_documenta_ambos_formatos(client):
    op = client.get("/openapi.json").json()["paths"]["/listas/comparar"]["post"]
    assert set(op["requestBody"]["content"]) == {"application/json", "multipart/form-data"}
    assert "archivo" in op["requestBody"]["content"]["multipart/form-data"]["schema"]["properties"]
    assert "incluir_promos" in op["requestBody"]["content"]["multipart/form-data"]["schema"]["properties"]
    assert "incluir_promos" in op["requestBody"]["content"]["application/json"]["schema"]["properties"]


# --- Promos: condiciones, vencimiento e `incluir_promos` -----------------------------------
# «Hoy» fijo = fecha de los datos, para que los vencimientos de las leyendas sean deterministas.
PROMO_TOPSY = "Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026"


@pytest.fixture
def hoy(monkeypatch):
    """Permite cambiar el «hoy» de la API: `hoy(date(...))`."""
    from datetime import date

    actual = {"d": date(2026, 10, 15)}
    monkeypatch.setattr("app.promos.hoy", lambda: actual["d"])
    return lambda d: actual.update(d=d)


def por_sucursal(d):
    return {s["sucursal"]["id"]: s for s in d["por_sucursal"]}


PEPSI = [{"ean": ean("pepsi"), "cantidad": 2}]


def test_comparar_trae_leyenda_y_vencimiento_de_la_promo_usada(client, hoy):
    d = post_json(client, PEPSI, "Salta").json()
    assert d["incluir_promos"] is True
    s = por_sucursal(d)
    assert [x["sucursal"]["id"] for x in d["por_sucursal"]] == ["40-1-001", "10-1-001", "20-1-001", "30-1-001", "50-1-001"]
    assert s["40-1-001"]["detalle"] == [{
        "ean": ean("pepsi"), "descripcion": "GASEOSA PEPSI COLA 2.25 L", "cantidad": 2, "precio_usado": 2400.0,
        "subtotal": 4800.0, "es_promo": True, "promo_desc": PROMO_TOPSY, "promo_hasta": "2026-10-18",
    }]
    # promo sin fecha legible: se usa, con promo_hasta null
    d_carrefour = s["10-1-001"]["detalle"][0]
    assert d_carrefour["es_promo"] is True and d_carrefour["precio_usado"] == 2500.0
    assert d_carrefour["promo_desc"] == "Hasta Agotar Stock o Finalice Vigencia." and d_carrefour["promo_hasta"] is None
    # lista nula + promo: es promo
    assert s["20-1-001"]["detalle"][0]["promo_hasta"] == "2026-10-20"
    # sin promo: los dos campos en null
    vea = s["30-1-001"]["detalle"][0]
    assert vea["es_promo"] is False and vea["promo_desc"] is None and vea["promo_hasta"] is None


def test_comparar_ignora_promos_vencidas(client, hoy):
    almacen = por_sucursal(post_json(client, PEPSI, "Salta").json())["50-1-001"]["detalle"][0]
    assert almacen["precio_usado"] == 3200.0  # la promo de 2000 venció el 10/10
    assert almacen["es_promo"] is False and almacen["promo_desc"] is None and almacen["promo_hasta"] is None


def test_comparar_el_dia_del_vencimiento_la_promo_sigue_vigente_y_al_dia_siguiente_no(client, hoy):
    from datetime import date

    hoy(date(2026, 10, 18))
    assert por_sucursal(post_json(client, PEPSI, "Salta").json())["40-1-001"]["detalle"][0]["precio_usado"] == 2400.0
    hoy(date(2026, 10, 19))
    d = por_sucursal(post_json(client, PEPSI, "Salta").json())
    assert d["40-1-001"]["detalle"][0]["precio_usado"] == 3000.0 and d["40-1-001"]["detalle"][0]["es_promo"] is False
    assert d["20-1-001"]["detalle"][0]["precio_usado"] == 2900.0  # esta vence el 20/10
    hoy(date(2026, 10, 21))
    assert "20-1-001" not in por_sucursal(post_json(client, PEPSI, "Salta").json())  # solo tenía la promo vencida


def test_comparar_fecha_explicita_juzga_la_vigencia_a_esa_fecha(client, hoy):
    from datetime import date

    hoy(date(2027, 6, 1))  # «hoy» muy posterior: sin ?fecha las promos con fecha ya no valen...
    assert por_sucursal(post_json(client, PEPSI, "Salta").json())["40-1-001"]["detalle"][0]["precio_usado"] == 3000.0
    # ...pero si piden el día 2026-10-15 explícitamente, a ese día estaban vigentes
    d = por_sucursal(post_json(client, PEPSI, "Salta", fecha="2026-10-15").json())
    assert d["40-1-001"]["detalle"][0]["precio_usado"] == 2400.0


def test_comparar_incluir_promos_false_usa_lista(client, hoy):
    d = client.post("/listas/comparar", json={"items": PEPSI, "localidad": "Salta", "incluir_promos": False}).json()
    assert d["incluir_promos"] is False
    s = por_sucursal(d)
    usados = {k: (v["detalle"][0]["precio_usado"], v["detalle"][0]["es_promo"]) for k, v in s.items()}
    assert usados == {
        "10-1-001": (3300.0, False), "30-1-001": (3100.0, False), "40-1-001": (3000.0, False),
        "50-1-001": (3200.0, False),
        "20-1-001": (2900.0, True),  # sin lista y con promo: se usa la promo
    }
    assert s["40-1-001"]["detalle"][0]["promo_desc"] is None and s["40-1-001"]["detalle"][0]["promo_hasta"] is None
    assert s["20-1-001"]["detalle"][0]["promo_hasta"] == "2026-10-20"
    assert d["recomendacion"]["sucursal_id"] == "20-1-001"
    mc = d["mejor_combinacion"]
    assert mc["total"] == 5800.0 and mc["por_bandera"][0]["items"][0]["promo_desc"] is not None


def test_comparar_incluir_promos_false_como_campo_de_formulario(client, hoy):
    csv = f"ean,descripcion,cantidad\n{ean('pepsi')},,2\n".encode()
    d = client.post(
        "/listas/comparar", files={"archivo": ("l.csv", csv, "text/csv")}, data={"localidad": "Salta", "incluir_promos": "false"}
    ).json()
    assert d["incluir_promos"] is False
    assert por_sucursal(d)["40-1-001"]["detalle"][0]["precio_usado"] == 3000.0
    # sin el campo, o vacío, o `true`: default true
    for datos in ({"localidad": "Salta"}, {"incluir_promos": ""}, {"incluir_promos": "TRUE"}):
        d = client.post("/listas/comparar", files={"archivo": ("l.csv", csv, "text/csv")}, data=datos).json()
        assert d["incluir_promos"] is True
    r = client.post("/listas/comparar", files={"archivo": ("l.csv", csv, "text/csv")}, data={"incluir_promos": "quizas"})
    assert r.status_code == 422 and "incluir_promos" in r.json()["detail"]


def test_comparar_incluir_promos_null_o_ausente_en_json_es_true(client, hoy):
    base = {"items": PEPSI, "localidad": "Salta"}
    assert client.post("/listas/comparar", json=base).json()["incluir_promos"] is True
    assert client.post("/listas/comparar", json={**base, "incluir_promos": None}).json()["incluir_promos"] is True
    assert client.post("/listas/comparar", json={**base, "incluir_promos": "no-es-bool"}).status_code == 422


def test_comparar_respuesta_vacia_incluye_incluir_promos(client, hoy):
    d = client.post("/listas/comparar", json={"items": [{"q": "zzzz qqqq"}], "incluir_promos": False}).json()
    assert d["incluir_promos"] is False and d["por_sucursal"] == []


def test_comparar_mejor_combinacion_con_promo(client, hoy):
    mc = post_json(client, PEPSI, "Salta").json()["mejor_combinacion"]
    item = mc["por_bandera"][0]["items"][0]
    assert item["sucursal_id"] == "40-1-001" and item["precio_usado"] == 2400.0
    assert item["promo_desc"] == PROMO_TOPSY and item["promo_hasta"] == "2026-10-18" and item["es_promo"] is True


def test_precios_del_producto_con_vencimiento_de_promos(client, hoy):
    filas = {f["sucursal"]["id"]: f for f in client.get(f"/productos/{ean('pepsi')}/precios").json()}
    # mejor_precio es el de UNA unidad: la promo de Topsy exige llevar 2, así que no cuenta (pero se muestra)
    assert [f["sucursal"]["id"] for f in client.get(f"/productos/{ean('pepsi')}/precios").json()] == [
        "10-1-001", "20-1-001", "40-1-001", "30-1-001", "50-1-001",
    ]
    topsy = filas["40-1-001"]
    assert topsy["mejor_precio"] == 3000.0 and topsy["es_promo"] is False
    assert topsy["promo1_hasta"] == "2026-10-18" and topsy["promo1_desc"] == PROMO_TOPSY and topsy["precio_promo1"] == 2400.0
    assert topsy["promo2_hasta"] is None and topsy["precio_promo2"] is None
    assert filas["10-1-001"]["promo1_hasta"] is None and filas["10-1-001"]["precio_promo1"] == 2500.0  # sin fecha legible
    assert filas["10-1-001"]["mejor_precio"] == 2500.0 and filas["10-1-001"]["es_promo"] is True
    assert filas["20-1-001"]["promo1_hasta"] == "2026-10-20"
    # La promo vencida se trata como si no existiera: ni precio, ni leyenda, ni vencimiento.
    almacen = filas["50-1-001"]
    assert almacen["mejor_precio"] == 3200.0 and almacen["es_promo"] is False
    assert almacen["precio_promo1"] is None and almacen["promo1_desc"] is None and almacen["promo1_hasta"] is None


def test_precios_del_producto_los_productos_sin_promo_traen_hasta_null(client, hoy):
    f = client.get(f"/productos/{ean('azucar')}/precios").json()[0]
    assert "promo1_hasta" in f and "promo2_hasta" in f and f["promo2_hasta"] is None and f["promo1_hasta"] is None


def test_buscar_mejor_precio_ignora_promos_vencidas_y_las_que_piden_mas_unidades(client, hoy):
    # Almacén tiene una promo de 2000 VENCIDA y Topsy una de 2400 que exige llevar 2: ninguna cuenta para 1 unidad.
    mp = client.get("/productos", params={"q": "pepsi"}).json()[0]["mejor_precio"]
    assert mp == {"precio": 2500.0, "bandera": "Hipermercado Carrefour", "sucursal_id": "10-1-001", "es_promo": True}


# --- Promos con condición de cantidad y límites de cantidad --------------------------------------------
YOGUR = ean("yogur")


def comparar_yogur(client, cantidad, **extra):
    return por_sucursal(client.post("/listas/comparar", json={
        "items": [{"ean": YOGUR, "cantidad": cantidad}], "localidad": "Salta", **extra,
    }).json())


def test_promo_llevando_2_no_se_aplica_comprando_1(client, hoy):
    s = comparar_yogur(client, 1)
    topsy = s["40-1-001"]["detalle"][0]
    assert (topsy["precio_usado"], topsy["es_promo"], topsy["promo_desc"], topsy["promo_hasta"]) == (1000.0, False, None, None)
    assert s["30-1-001"]["detalle"][0]["precio_usado"] == 900.0 and s["30-1-001"]["detalle"][0]["es_promo"] is False  # 3X2 pide 3
    assert s["20-1-001"]["detalle"][0]["precio_usado"] == 950.0                                     # la de 1800 unidades se ignora


def test_promo_llevando_2_se_aplica_comprando_2_y_explica_la_condicion(client, hoy):
    d = client.post("/listas/comparar", json={"items": [{"ean": YOGUR, "cantidad": 2}], "localidad": "Salta"}).json()
    s = por_sucursal(d)
    topsy = s["40-1-001"]["detalle"][0]
    assert topsy["precio_usado"] == 600.0 and topsy["subtotal"] == 1200.0 and topsy["es_promo"] is True
    assert topsy["promo_desc"].startswith("Llevando 2 unidades") and topsy["promo_hasta"] == "2026-10-18"
    assert d["recomendacion"]["sucursal_id"] == "40-1-001"
    assert d["mejor_combinacion"]["por_bandera"][0]["items"][0]["promo_desc"].startswith("Llevando 2 unidades")


def test_promo_por_cantidad_con_unidades_que_sobran_va_en_parte_a_lista(client, hoy):
    s = comparar_yogur(client, 3)
    topsy = s["40-1-001"]["detalle"][0]
    assert topsy["subtotal"] == 2200.0                      # 2 x 600 + 1 x 1000
    assert topsy["precio_usado"] == 733.33 and topsy["es_promo"] is True
    assert "la promo cubre 2 de las 3 unidades" in topsy["promo_desc"]
    vea = s["30-1-001"]["detalle"][0]                       # 3X2 con 3 unidades: las 3 a 650
    assert vea["subtotal"] == 1950.0 and vea["es_promo"] is True and "3X2" in vea["promo_desc"]
    assert s["20-1-001"]["detalle"][0]["subtotal"] == 2850.0  # sin promo: la de 1800 unidades no existe
    assert list(s)[0] == "30-1-001"                         # la más barata para 3 unidades


def test_la_condicion_vencida_gana_la_vigencia(client, hoy):
    from datetime import date

    hoy(date(2026, 10, 19))  # la de Topsy venció el 18/10
    assert comparar_yogur(client, 2)["40-1-001"]["detalle"][0]["precio_usado"] == 1000.0


def test_promo_con_condicion_absurda_se_ignora_con_cualquier_cantidad(client, hoy):
    libertad = comparar_yogur(client, 2000)["20-1-001"]["detalle"][0]
    assert libertad["precio_usado"] == 950.0 and libertad["es_promo"] is False


def test_incluir_promos_false_ignora_las_condiciones_y_usa_lista(client, hoy):
    s = comparar_yogur(client, 2, incluir_promos=False)
    assert s["40-1-001"]["detalle"][0]["precio_usado"] == 1000.0


def test_productos_mejor_precio_es_el_de_una_unidad(client, hoy):
    mp = client.get("/productos", params={"q": "yogur ilolay"}).json()[0]["mejor_precio"]
    assert mp == {"precio": 900.0, "bandera": "Vea", "sucursal_id": "30-1-001", "es_promo": False}
    filas = {f["sucursal"]["id"]: f for f in client.get(f"/productos/{YOGUR}/precios").json()}
    assert filas["40-1-001"]["mejor_precio"] == 1000.0 and filas["40-1-001"]["precio_promo1"] == 600.0  # se muestra la condición
    assert filas["20-1-001"]["precio_promo1"] is None  # la absurda no se muestra


@pytest.mark.parametrize("cantidad", [1e22, 1e30, 1e300, 10000, 9999.01, -1, 0, "1e1000000", "abc"])
def test_cantidad_fuera_de_rango_en_json_da_422_y_no_500(client, cantidad):
    r = client.post("/listas/comparar", json={"items": [{"q": "leche", "cantidad": cantidad}]})
    assert r.status_code == 422, r.text


def test_cantidad_en_el_limite_en_json_anda(client, hoy):
    r = client.post("/listas/comparar", json={"items": [{"ean": ean("azucar"), "cantidad": 9999}], "localidad": "Salta"})
    assert r.status_code == 200
    assert r.json()["resueltos"][0]["cantidad"] == 9999
    assert r.json()["por_sucursal"][0]["total"] > 0


def test_json_con_exponente_gigante_literal_se_rechaza_rapido(client):
    import time

    t0 = time.perf_counter()
    r = client.post("/listas/comparar", content=b'{"items":[{"q":"leche","cantidad":1e1000000}]}', headers={"content-type": "application/json"})
    assert r.status_code == 422 and time.perf_counter() - t0 < 2


def test_csv_con_cantidad_gigante_da_422_sin_consumir_cpu(client):
    import time

    for cantidad in ("1e1000000", "10000", "9e999999999"):
        t0 = time.perf_counter()
        r = client.post("/listas/comparar", files={"archivo": ("l.csv", f"ean,descripcion,cantidad\n,leche,{cantidad}\n".encode(), "text/csv")})
        assert r.status_code == 422 and "cantidad inválida" in r.json()["detail"], r.text
        assert time.perf_counter() - t0 < 2
