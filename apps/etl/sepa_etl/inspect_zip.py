"""`inspect`: valida el mapeo de columnas antes de cargar (delimitador, encoding, encabezados, muestra)."""

from __future__ import annotations

from collections import Counter
from itertools import islice
from pathlib import Path

from . import config
from .normalize import FiltroProvincia
from .parse import TIPOS_ARCHIVO, LectorCsv, iter_cadenas
from .schema import Mapa


def _recortar(texto: str, largo: int = 110) -> str:
    return texto if len(texto) <= largo else texto[: largo - 1] + "…"


def inspeccionar(zip_path: Path, filas: int = 5, max_cadenas: int | None = None) -> None:
    filtro = FiltroProvincia(config.provincias())
    print(f"ZIP: {zip_path}  ({zip_path.stat().st_size / 1_048_576:.1f} MB)")
    print(f"Filtro de provincia: {', '.join(config.provincias())}  →  códigos {sorted(filtro.codigos)}\n")

    resumen: Counter[tuple[str, str, str]] = Counter()
    provincias_vistas: Counter[str] = Counter()
    cadenas_con_salta = 0
    total = 0

    for cadena in iter_cadenas(zip_path, config.data_dir()):
        total += 1
        if max_cadenas is not None and total > max_cadenas:
            break
        print("=" * 100)
        print(f"CADENA {cadena.nombre}")
        if cadena.error:
            print(f"  !! sub-ZIP ilegible: {cadena.error}\n")
            continue
        print(f"  archivos: {cadena.miembros}")
        faltan = [t for t in TIPOS_ARCHIVO if not cadena.tiene(t)]
        if faltan:
            print(f"  !! faltan archivos: {faltan}")

        sucursales_salta = 0
        for tipo in TIPOS_ARCHIVO:
            if not cadena.tiene(tipo):
                continue
            with cadena.abrir(tipo) as fp:
                lector = LectorCsv(fp)
                info = lector.info
                print(f"\n  [{tipo}.csv] delimitador={info.delimitador!r} encoding={info.encoding} comillas={info.comillas}")
                print(f"    encabezados normalizados: {info.encabezados}")
                mapa = Mapa(tipo, info.encabezados)
                if mapa.faltantes:
                    marca = "!! OBLIGATORIOS SIN MAPEAR" if mapa.obligatorios_faltantes else "sin mapear (opcionales)"
                    print(f"    {marca}: {mapa.faltantes}")
                resumen[(tipo, info.delimitador, info.encoding)] += 1

                muestra = list(islice(lector.filas(), filas)) if filas else []
                for i, fila in enumerate(muestra, 1):
                    print(f"    fila {i}: {_recortar(str(fila), 400)}")

                if tipo == "sucursales":
                    for fila in [*muestra, *lector.filas()]:
                        prov = mapa.get(fila, "provincia")
                        provincias_vistas[prov] += 1
                        if filtro.coincide(prov):
                            sucursales_salta += 1
                    print(f"    sucursales que pasan el filtro de provincia: {sucursales_salta}")
        if sucursales_salta:
            cadenas_con_salta += 1
        print()

    print("=" * 100)
    print(f"RESUMEN: {total} cadenas, {cadenas_con_salta} con sucursales en el filtro")
    for (tipo, delim, enc), n in sorted(resumen.items()):
        print(f"  {tipo:<11} delimitador={delim!r:<5} encoding={enc:<8} → {n} archivos")
    print("  valores de provincia (top 30):")
    for prov, n in provincias_vistas.most_common(30):
        marca = "  ← pasa el filtro" if filtro.coincide(prov) else ""
        print(f"    {prov!r:<40} {n}{marca}")
