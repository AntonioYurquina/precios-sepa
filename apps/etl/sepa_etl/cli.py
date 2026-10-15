"""CLI del ETL: `python -m sepa_etl.cli <download|inspect|load|run>`."""

from __future__ import annotations

import argparse
import logging
import sys
from datetime import date
from pathlib import Path

from . import config


def cmd_download(_args: argparse.Namespace) -> Path:
    from .download import descargar, elegir_ultimo, listar_recursos, nueva_sesion

    sesion = nueva_sesion()
    recurso = elegir_ultimo(listar_recursos(sesion))
    print(f"Recurso más reciente: {recurso.nombre} (last_modified {recurso.last_modified.isoformat()})")
    return descargar(recurso, config.data_dir(), sesion)


def cmd_inspect(args: argparse.Namespace) -> None:
    from .inspect_zip import inspeccionar

    inspeccionar(Path(args.zip), filas=args.filas, max_cadenas=args.max_cadenas)


def cmd_load(args: argparse.Namespace) -> None:
    from .load import cargar_zip

    fecha = date.fromisoformat(args.fecha) if args.fecha else None
    resumen = cargar_zip(Path(args.zip), fecha=fecha, batch_size=args.batch)
    if resumen.cadenas_con_error and not resumen.filas_insertadas:
        sys.exit(1)


def cmd_run(args: argparse.Namespace) -> None:
    zip_path = cmd_download(args)
    args.zip = str(zip_path)
    args.fecha = None
    cmd_load(args)


def construir_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="sepa_etl", description="ETL de la base SEPA (Precios Claros)")
    parser.add_argument("-v", "--verbose", action="store_true", help="logs de depuración")
    sub = parser.add_subparsers(dest="comando", required=True)

    sub.add_parser("download", help="descarga el ZIP más reciente desde CKAN").set_defaults(func=cmd_download)

    p_inspect = sub.add_parser("inspect", help="muestra columnas, delimitador y encoding de cada cadena")
    p_inspect.add_argument("zip")
    p_inspect.add_argument("--filas", type=int, default=5, help="filas de muestra por CSV (default 5)")
    p_inspect.add_argument("--max-cadenas", type=int, default=None, help="limita la cantidad de cadenas a mostrar")
    p_inspect.set_defaults(func=cmd_inspect)

    p_load = sub.add_parser("load", help="carga un ZIP ya descargado a Postgres")
    p_load.add_argument("zip")
    p_load.add_argument("--fecha", help="fecha de los datos (YYYY-MM-DD); por defecto la del recurso descargado")
    p_load.add_argument("--batch", type=int, default=5000, help="filas por lote (default 5000)")
    p_load.set_defaults(func=cmd_load)

    p_run = sub.add_parser("run", help="download + load (uso diario)")
    p_run.add_argument("--batch", type=int, default=5000)
    p_run.set_defaults(func=cmd_run)
    return parser


def main(argv: list[str] | None = None) -> None:
    args = construir_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(message)s",
        datefmt="%H:%M:%S",
    )
    args.func(args)


if __name__ == "__main__":
    main()
