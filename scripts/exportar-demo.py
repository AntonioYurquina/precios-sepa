#!/usr/bin/env python3
"""Exporta una captura congelada de los precios como JSON estático, para la demo en GitHub Pages.

Solo lee (la conexión es de solo lectura). Usa las MISMAS reglas de precio que la API
(`app.promos.elegir_precio`) para calcular el mejor precio de cada producto a la fecha de la captura.

Uso (con el venv de la API y la API/DB levantadas):
    apps/api/.venv/bin/python scripts/exportar-demo.py [directorio_de_salida]
Por defecto escribe en apps/web/public/demo-data (ignorado por git).
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "apps" / "api"))
os.environ.setdefault("DATABASE_URL", "postgresql://sepa:sepa@localhost:5432/sepa")

import psycopg  # noqa: E402

from app.promos import elegir_precio  # noqa: E402

API = os.environ.get("DEMO_API_URL", "http://localhost:8000")
DB = os.environ.get("DATABASE_URL", "postgresql://sepa:sepa@localhost:5432/sepa")
SHARDS = 64


def shard(ean: str) -> int:
    """Mismo cálculo que `fragmentoDe` en packages/shared/src/demo."""
    return sum(ord(c) for c in ean) % SHARDS


def num(v: Decimal | None) -> float | None:
    return None if v is None else round(float(v), 2)


def escribir(ruta: Path, datos) -> int:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    ruta.write_text(texto, encoding="utf-8")
    return len(texto.encode("utf-8"))


def main() -> None:
    salida = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / "apps" / "web" / "public" / "demo-data"
    with urllib.request.urlopen(f"{API}/sucursales", timeout=20) as r:
        sucursales = json.load(r)
    health = json.load(urllib.request.urlopen(f"{API}/health", timeout=20))
    idx_suc = {s["id"]: i for i, s in enumerate(sucursales)}
    bandera_de = {s["id"]: s["bandera"] for s in sucursales}

    with psycopg.connect(DB, autocommit=True, options="-c default_transaction_read_only=on") as conn:
        fecha = conn.execute("SELECT max(fecha) FROM precios").fetchone()[0]
        productos = {
            ean: (desc, marca, pres, valido)
            for ean, desc, marca, pres, valido in conn.execute(
                "SELECT ean, descripcion, marca, presentacion, ean_valido FROM productos"
            )
        }

        leyendas: dict[str, int] = {}

        def ley(texto: str | None) -> int:
            if not texto:
                return -1
            return leyendas.setdefault(texto, len(leyendas))

        fragmentos: dict[int, dict[str, list]] = defaultdict(lambda: defaultdict(list))
        mejor: dict[str, tuple] = {}
        nsuc: dict[str, int] = defaultdict(int)
        filas = 0
        with conn.transaction(), conn.cursor(name="precios_demo") as cur:
            cur.execute(
                "SELECT ean, sucursal_id, precio_lista, precio_promo1, promo1_desc, precio_promo2, promo2_desc "
                "FROM precios WHERE fecha = %s ORDER BY ean, sucursal_id",
                (fecha,),
            )
            for ean, sid, lista, p1, d1, p2, d2 in cur:
                if sid not in idx_suc:
                    continue
                filas += 1
                fragmentos[shard(ean)][ean].append([idx_suc[sid], num(lista), num(p1), ley(d1), num(p2), ley(d2)])
                elegido = elegir_precio(lista, p1, d1, p2, d2, hoy=fecha)
                if elegido is None:
                    continue
                nsuc[ean] += 1
                precio = round(float(elegido.precio), 2)
                if ean not in mejor or precio < mejor[ean][0]:
                    mejor[ean] = (precio, bandera_de[sid], sid, elegido.es_promo)

    indice = []
    for ean, (desc, marca, pres, valido) in sorted(productos.items(), key=lambda kv: kv[1][0]):
        if ean not in mejor:
            continue  # sin ningún precio vigente: no aporta a la demo
        precio, bandera, sid, es_promo = mejor[ean]
        indice.append([ean, desc, marca, pres, 1 if valido is not False else 0, nsuc[ean], precio, bandera, sid, 1 if es_promo else 0])

    tam = {}
    tam["sucursales.json"] = escribir(salida / "sucursales.json", sucursales)
    tam["leyendas.json"] = escribir(salida / "leyendas.json", [t for t, _ in sorted(leyendas.items(), key=lambda kv: kv[1])])
    tam["productos.json"] = escribir(salida / "productos.json", indice)
    total_frag = 0
    for n in range(SHARDS):
        total_frag += escribir(salida / "precios" / f"{n}.json", fragmentos.get(n, {}))
    tam["precios/*.json"] = total_frag
    meta = {
        "fecha_datos": fecha.isoformat(),
        "generado": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "provincia": health.get("provincia", "salta"),
        "ultima_actualizacion": health.get("ultima_actualizacion"),
        "totales": {"sucursales": len(sucursales), "productos": len(indice), "precios": filas},
        "fragmentos": SHARDS,
    }
    tam["meta.json"] = escribir(salida / "meta.json", meta)
    print(f"Captura del {fecha}: {len(sucursales)} sucursales, {len(indice)} productos con precio, {filas} precios")
    for k, v in tam.items():
        print(f"  {k:<18} {v / 1_048_576:6.2f} MB")
    print(f"→ {salida}")


if __name__ == "__main__":
    main()
