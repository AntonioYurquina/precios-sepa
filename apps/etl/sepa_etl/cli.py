"""CLI del ETL: `python -m sepa_etl.cli <download|inspect|load|run|status>`."""

from __future__ import annotations

import argparse
import logging
import sys
from datetime import date
from pathlib import Path

from . import config


def cmd_download(_args: argparse.Namespace) -> Path:
    from .download import descargar, elegir_ultimo, listar_recursos, nueva_sesion, podar_zips

    sesion = nueva_sesion()
    recurso = elegir_ultimo(listar_recursos(sesion))
    print(f"Recurso más reciente: {recurso.nombre} (last_modified {recurso.last_modified.isoformat()})")
    destino = descargar(recurso, config.data_dir(), sesion)
    podar_zips(config.data_dir(), config.conservar_zips(), proteger=destino)
    return destino


def cmd_inspect(args: argparse.Namespace) -> None:
    from .inspect_zip import inspeccionar

    inspeccionar(Path(args.zip), filas=args.filas, max_cadenas=args.max_cadenas)


def cmd_load(args: argparse.Namespace) -> None:
    from .load import cargar_zip

    fecha = date.fromisoformat(args.fecha) if args.fecha else None
    resumen = cargar_zip(Path(args.zip), fecha=fecha, batch_size=args.batch)
    if resumen.cadenas_con_error and not resumen.filas_escritas:
        sys.exit(1)


def cmd_run(_args: argparse.Namespace) -> None:
    """Corrida completa (la misma que dispara la API). Salida: 0 ok, 1 error, 3 ya hay una en curso."""
    from .pipeline import ActualizacionEnCurso, Progreso, actualizar

    impreso = {"fase": None, "pct": -10}

    def mostrar(p: Progreso) -> None:
        # Una línea por cambio de fase y, dentro de una fase, cada 10 % de avance.
        pct = p.porcentaje if p.porcentaje is not None else impreso["pct"]
        if p.fase != impreso["fase"] or pct >= impreso["pct"] + 10:
            impreso.update(fase=p.fase, pct=pct)
            print(f"[{pct:3d}%] {p.fase}: {p.mensaje}", flush=True)

    try:
        res = actualizar(progreso=mostrar, origen="cli")
    except ActualizacionEnCurso:
        print("Ya hay una actualización en curso; no se hace nada.", file=sys.stderr)
        sys.exit(3)
    print(
        f"Corrida #{res.run_id} ({res.estado}): datos del {res.fecha}, {res.filas_nuevas} precios nuevos, "
        f"{res.filas_actualizadas} actualizados, {res.cadenas} cadenas ({res.cadenas_con_error} con error)."
    )
    print(res.detalle)
    sys.exit(0 if res.estado == "ok" else 1)


def cmd_status(_args: argparse.Namespace) -> None:
    """Últimas 5 corridas registradas en `etl_runs`."""
    import psycopg

    from .pipeline import asegurar_esquema

    with psycopg.connect(config.database_url(), autocommit=True) as conn:
        asegurar_esquema(conn)  # una base anterior a estas columnas se migra acá
        filas = conn.execute(
            "SELECT id, creado_en, finalizado_en, origen, estado, fecha_datos, filas_precios, detalle "
            "FROM etl_runs ORDER BY id DESC LIMIT 5"
        ).fetchall()
    if not filas:
        print("Todavía no hay corridas registradas.")
    for id_, creado, finalizado, origen, estado, fecha_datos, filas_precios, detalle in filas:
        duracion = f"{(finalizado - creado).total_seconds():.0f} s" if finalizado else "sin terminar"
        print(
            f"#{id_} {creado:%Y-%m-%d %H:%M} · {estado} · origen {origen or '-'} · datos del {fecha_datos or '-'} · "
            f"{filas_precios if filas_precios is not None else '-'} precios · {duracion}"
        )
        if detalle:
            print(f"    {detalle}")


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

    p_run = sub.add_parser("run", help="consulta + descarga + carga + limpieza (uso diario; exit 0 ok, 1 error, 3 en curso)")
    p_run.set_defaults(func=cmd_run)

    sub.add_parser("status", help="muestra las últimas 5 corridas registradas").set_defaults(func=cmd_status)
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
