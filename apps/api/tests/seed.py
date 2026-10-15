"""Fixtures chicos para la base de pruebas `sepa_test`.

Se usa desde `conftest.py` (tests de DB) y también a mano para levantar la API local:

    TEST_DATABASE_URL=postgresql://sepa:sepa@localhost:5432/sepa_test \
        .venv/bin/python tests/seed.py

OJO: vacía las tablas antes de sembrar, por eso se niega a correr contra cualquier base
cuyo nombre no termine en `_test`.
"""

from __future__ import annotations

import os
import sys
from datetime import date
from decimal import Decimal
from pathlib import Path

import sqlalchemy as sa

FECHA = date(2026, 10, 15)
ESQUEMA = Path(__file__).resolve().parents[3] / "db" / "init" / "01_schema.sql"
URL_DEFAULT = "postgresql://sepa:sepa@localhost:5432/sepa_test"


def dv_ean13(base12: str) -> str:
    """Dígito verificador EAN-13."""
    suma = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(base12))
    return str((10 - suma % 10) % 10)


def ean13(base12: str) -> str:
    return base12 + dv_ean13(base12)


# --- comercios / banderas ------------------------------------------------------------
COMERCIOS = [
    # id_comercio, id_bandera, razon_social, bandera, url (sitio oficial, como lo trae SEPA)
    ("10", "1", "INC S.A.", "Hipermercado Carrefour", "https://www.carrefour.com.ar"),
    ("10", "2", "INC S.A.", "Carrefour Market", "https://www.carrefour.com.ar"),
    ("20", "1", "Libertad S.A.", "Hipermercado Libertad", "https://www.hiperlibertad.com.ar"),
    ("30", "1", "Cencosud S.A.", "Vea", "http://www.veadigital.com.ar"),
    # «Topsy» no está en `tiendas.py`: tiene que caer a comercios.url.
    ("40", "1", "La Anonima S.A.", "Topsy", "http://www.laanonima.com.ar"),
    # Sin url y sin match en `tiendas.py`: tienda_online_url = null.
    ("50", "1", "Kiosco S.A.", "Almacen del Barrio", None),
]

# --- sucursales ----------------------------------------------------------------------
SUCURSALES = [
    # id, id_comercio, id_bandera, nombre, tipo, provincia, localidad, direccion, lat, lng
    ("10-1-001", "10", "1", "Carrefour Salta Hiper", "Hipermercado", "Salta", "Salta", "Av. Bolivia 1500", -24.7600, -65.4100),
    ("10-2-002", "10", "2", "Carrefour Market Centro", "Supermercado", "SALTA", "SALTA", "Zuviría 300", -24.7880, -65.4110),
    ("20-1-001", "20", "1", "Libertad Salta", "Hipermercado", "Salta", "Salta", "Av. Paraguay 2000", -24.8000, -65.4200),
    ("30-1-001", "30", "1", "Vea Salta Norte", "Supermercado", "Salta", "Salta", "Av. Reyes Católicos 100", -24.7500, -65.4000),
    ("30-1-002", "30", "1", "Vea San Lorenzo", "Supermercado", "Salta", "San Lorenzo", "Av. Juan Carlos Dávalos 900", -24.7300, -65.4900),
    ("40-1-001", "40", "1", "Topsy Salta", "Supermercado", "Salta", "Salta", "Mitre 700", -24.7870, -65.4090),
    ("50-1-001", "50", "1", "Almacen Don Pepe", "Autoservicio", "Salta", "Salta", "Belgrano 50", -24.7860, -65.4080),
    # Una de otra provincia: la API NO la tiene que mostrar (SEPA_PROVINCIA=salta).
    ("30-1-099", "30", "1", "Vea Jujuy", "Supermercado", "Jujuy", "San Salvador de Jujuy", "Av. Fascio 1", -24.1858, -65.2995),
]

# --- productos: (base12, descripcion, marca, presentacion) -----------------------------
_PRODUCTOS = {
    "merm_ciruela": ("779007031731", "MERMELADA ARCOR CIRUELA X 454 GR", "Arcor", "454.0 GRM"),
    "merm_durazno": ("779007031732", "MERMELADA ARCOR DURAZNO X 454 GR", "Arcor", "454.0 GRM"),
    "merm_frutilla": ("779007031733", "MERMELADA LIGHT ARCOR FRUTILLA X 390 GR", "Arcor", "390.0 GRM"),
    "leche_entera": ("779012000001", "LECHE ENTERA LA SERENISIMA SACHET 1 L", "La Serenisima", "1.0 LTR"),
    "leche_desc": ("779012000002", "LECHE DESCREMADA LA SERENISIMA SACHET 1 L", "La Serenisima", "1.0 LTR"),
    "leche_sancor": ("779013000001", "LECHE ENTERA SANCOR 1 L", "Sancor", "1.0 LTR"),
    "yerba_taragui": ("779014000001", "YERBA MATE TARAGUI CON PALO 1 KG", "Taragui", "1.0 KGM"),
    "yerba_playadito": ("779015000001", "YERBA MATE PLAYADITO SUAVE 500 G", "Playadito", "500.0 GRM"),
    "azucar": ("779016000001", "AZUCAR COMUN LEDESMA 1 KG", "Ledesma", "1.0 KGM"),
    "arroz": ("779017000001", "ARROZ LARGO FINO GALLO Oro 1 KG", "Gallo", "1.0 KGM"),
    "fideos": ("779018000001", "FIDEOS SPAGHETTI MATARAZZO 500 G", "Matarazzo", "500.0 GRM"),
    "aceite": ("779019000001", "ACEITE DE GIRASOL COCINERO 900 ML", "Cocinero", "900.0 MLT"),
    "galletitas": ("779020000001", "GALLETITAS CRIOLLITAS TERRABUSI 300 G", "Terrabusi", "300.0 GRM"),
    "coca": ("779021000001", "GASEOSA COCA COLA SABOR ORIGINAL 2.25 L", "Coca-Cola", "2.25 LTR"),
    "ddl": ("779022000001", "DULCE DE LECHE CLASICO LA SERENISIMA 400 G", "La Serenisima", "400.0 GRM"),
    "sin_precio": ("779023000001", "TE VERDE LA VIRGINIA 25 SAQUITOS", "La Virginia", "25.0 UNI"),
    "pepsi": ("779024000001", "GASEOSA PEPSI COLA 2.25 L", "Pepsi", "2.25 LTR"),
    "yogur": ("779025000001", "YOGUR FIRME FRUTILLA ILOLAY 125 G", "Ilolay", "125.0 GRM"),
}

PRODUCTOS: dict[str, tuple[str, str, str, str]] = {
    k: (ean13(b), d, m, p) for k, (b, d, m, p) in _PRODUCTOS.items()
}
# Código de balanza (EAN interno, dígito verificador inválido).
PRODUCTOS["balanza"] = ("2000012345678", "PAN FRANCES X KG", None, None)  # type: ignore[assignment]


def ean(clave: str) -> str:
    return PRODUCTOS[clave][0]


# --- precios: (sucursal, producto, lista, promo1, promo1_desc, promo2, promo2_desc) ---------
_P = Decimal
PRECIOS = [
    # Carrefour hiper: tiene casi todo, promo en leche y yerba.
    ("10-1-001", "merm_ciruela", "1500.00", None, None, None, None),
    ("10-1-001", "merm_durazno", "1450.00", None, None, None, None),
    ("10-1-001", "leche_entera", "1200.00", "1000.00", "Precio Mi Carrefour", None, None),
    ("10-1-001", "yerba_taragui", "5200.00", "4800.00", "Promo Mi Carrefour", "4700.00", "Mi Carrefour + tarjeta"),
    ("10-1-001", "azucar", "1100.00", None, None, None, None),
    ("10-1-001", "arroz", "1300.00", None, None, None, None),
    ("10-1-001", "fideos", "1250.00", None, None, None, None),
    ("10-1-001", "aceite", "2400.00", None, None, None, None),
    ("10-1-001", "coca", "3500.00", "3500.00", "Promo igual a lista", None, None),
    ("10-1-001", "balanza", "2000.00", None, None, None, None),
    # Carrefour Market: más caro y le faltan cosas.
    ("10-2-002", "merm_ciruela", "1600.00", None, None, None, None),
    ("10-2-002", "leche_entera", "1250.00", None, None, None, None),
    ("10-2-002", "azucar", "1150.00", None, None, None, None),
    ("10-2-002", "arroz", "1350.00", None, None, None, None),
    ("10-2-002", "fideos", "1000.00", None, None, None, None),  # el más barato de todos
    # Libertad: barato en almacén, no tiene mermelada de durazno ni coca.
    ("20-1-001", "merm_ciruela", "1480.00", None, None, None, None),
    ("20-1-001", "leche_entera", "1150.00", None, None, None, None),
    ("20-1-001", "yerba_taragui", "5000.00", None, None, None, None),
    ("20-1-001", "azucar", "1050.00", None, None, None, None),
    ("20-1-001", "arroz", "1280.00", None, None, None, None),
    ("20-1-001", "fideos", "1200.00", None, None, None, None),
    ("20-1-001", "aceite", "2300.00", None, None, None, None),
    ("20-1-001", "galletitas", "1800.00", None, None, None, None),
    ("20-1-001", "ddl", "2900.00", None, None, None, None),
    ("20-1-001", "leche_desc", "1220.00", None, None, None, None),
    # Vea Norte: promo fuerte en coca y azúcar, lista nula en un producto (solo promo).
    ("30-1-001", "merm_ciruela", "1520.00", "1399.00", "Promo Vea Club", None, None),
    ("30-1-001", "merm_frutilla", "1700.00", None, None, None, None),
    ("30-1-001", "leche_entera", "1180.00", None, None, None, None),
    ("30-1-001", "yerba_playadito", "3100.00", None, None, None, None),
    ("30-1-001", "azucar", "1090.00", "990.00", "Promo semanal", None, None),
    ("30-1-001", "arroz", "1310.00", None, None, None, None),
    ("30-1-001", "coca", "3400.00", "3100.00", "Pack 2 unidades", None, None),
    ("30-1-001", "galletitas", None, "1750.00", "Precio exclusivo online", None, None),
    # Vea San Lorenzo (otra localidad)
    ("30-1-002", "merm_ciruela", "1510.00", None, None, None, None),
    ("30-1-002", "leche_entera", "1190.00", None, None, None, None),
    ("30-1-002", "azucar", "1080.00", None, None, None, None),
    # Topsy (cae a comercios.url) y el almacén (sin tienda online): solo azúcar y arroz muy baratos.
    ("40-1-001", "azucar", "1000.00", None, None, None, None),
    ("40-1-001", "arroz", "1250.00", None, None, None, None),
    ("50-1-001", "azucar", "1400.00", None, None, None, None),
    # Pepsi: promos con vigencia en la leyenda (con «hoy» = 2026-10-15 en los tests).
    ("10-1-001", "pepsi", "3300.00", "2500.00", "Hasta Agotar Stock o Finalice Vigencia.", None, None),      # sin fecha
    ("20-1-001", "pepsi", None, "2900.00", "Precio exclusivo. Hasta 20/10/2026", None, None),               # solo promo
    ("30-1-001", "pepsi", "3100.00", None, None, None, None),
    ("40-1-001", "pepsi", "3000.00", "2400.00", "Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026", None, None),
    ("50-1-001", "pepsi", "3200.00", "2000.00", "20% con cualquier medio de pago. Hasta el 10/10/2026", None, None),  # vencida
    # Yogur: promos con condición de cantidad (el precio de la promo es por unidad y exige llevar N).
    ("40-1-001", "yogur", "1000.00", "600.00", "Llevando 2 unidades - Vigencia: Desde el 07/10/2026 Hasta el 18/10/2026 - Stock: Hasta agotar stock.", None, None),
    ("20-1-001", "yogur", "950.00", "100.00", "Llevando 1800 unidades - Vigencia: Desde el 01/10/2026 Hasta el 21/10/2026", None, None),  # absurda
    ("30-1-001", "yogur", "900.00", None, None, "650.00", "33% de descuento. 3X2 YOGUR - Vigencia: Desde el 15/10/2026 hasta el 14/11/2026"),
    # Jujuy: tiene la leche a precio ridículo, pero no debe aparecer nunca.
    ("30-1-099", "leche_entera", "500.00", None, None, None, None),
]


def _borrar_y_crear_schema_si_falta(conn: sa.Connection) -> None:
    existe = conn.execute(sa.text("SELECT to_regclass('public.precios') IS NOT NULL")).scalar()
    if not existe:
        sql = ESQUEMA.read_text(encoding="utf-8")
        # Texto crudo: psycopg acepta varias sentencias juntas si no hay parámetros.
        conn.exec_driver_sql(sql)


def sembrar(engine: sa.Engine) -> None:
    nombre = engine.url.database or ""
    if not nombre.endswith("_test"):
        raise RuntimeError(f"Me niego a sembrar la base {nombre!r}: el nombre tiene que terminar en '_test'.")
    with engine.begin() as conn:
        _borrar_y_crear_schema_si_falta(conn)
        conn.execute(sa.text("TRUNCATE precios, sucursales, comercios, productos RESTART IDENTITY CASCADE"))
        conn.execute(
            sa.text(
                "CREATE TABLE IF NOT EXISTS precios_2026_10 PARTITION OF precios "
                "FOR VALUES FROM ('2026-10-01') TO ('2026-11-01')"
            )
        )
        conn.execute(
            sa.text(
                "INSERT INTO comercios (id_comercio, id_bandera, razon_social, bandera, url) "
                "VALUES (:a, :b, :c, :d, :u)"
            ),
            [dict(a=a, b=b, c=c, d=d, u=u) for a, b, c, d, u in COMERCIOS],
        )
        conn.execute(
            sa.text(
                "INSERT INTO sucursales (id, id_comercio, id_bandera, nombre, tipo, provincia, localidad, direccion, lat, lng) "
                "VALUES (:id, :ic, :ib, :n, :t, :p, :l, :d, :lat, :lng)"
            ),
            [
                dict(id=i, ic=ic, ib=ib, n=n, t=t, p=p, l=l, d=d, lat=la, lng=ln)
                for i, ic, ib, n, t, p, l, d, la, ln in SUCURSALES
            ],
        )
        conn.execute(
            sa.text(
                "INSERT INTO productos (ean, descripcion, marca, presentacion, ean_valido) "
                "VALUES (:e, :d, :m, :p, :v)"
            ),
            [
                dict(e=e, d=d, m=m, p=p, v=(e != ean("balanza")))
                for e, d, m, p in PRODUCTOS.values()
            ],
        )
        conn.execute(
            sa.text(
                "INSERT INTO precios (fecha, ean, sucursal_id, precio_lista, precio_promo1, promo1_desc, "
                "precio_promo2, promo2_desc) VALUES (:f, :e, :s, :l, :p1, :d1, :p2, :d2)"
            ),
            [
                dict(
                    f=FECHA, e=ean(prod), s=suc,
                    l=_P(l) if l else None, p1=_P(p1) if p1 else None, d1=d1,
                    p2=_P(p2) if p2 else None, d2=d2,
                )
                for suc, prod, l, p1, d1, p2, d2 in PRECIOS
            ],
        )


if __name__ == "__main__":
    url = os.environ.get("TEST_DATABASE_URL", URL_DEFAULT)
    url = url.replace("postgresql://", "postgresql+psycopg://", 1) if url.startswith("postgresql://") else url
    eng = sa.create_engine(url)
    sembrar(eng)
    print(f"Sembrado OK en {eng.url.render_as_string(hide_password=True)}", file=sys.stderr)
