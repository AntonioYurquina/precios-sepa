"""Descarga del ZIP diario de SEPA vía la API CKAN de datos.produccion.gob.ar (sin scraping)."""

from __future__ import annotations

import json
import logging
import re
import sys
import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Callable

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

CKAN_URL = "https://datos.produccion.gob.ar/api/3/action/package_show?id=sepa-precios"
USER_AGENT = "precios-sepa-etl/0.1 (+https://datos.produccion.gob.ar/dataset/sepa-precios)"

log = logging.getLogger("sepa_etl")


@dataclass(frozen=True)
class Recurso:
    nombre: str
    url: str
    last_modified: datetime
    size: int | None

    @property
    def fecha(self) -> str:
        return self.last_modified.date().isoformat()


def nueva_sesion() -> requests.Session:
    sesion = requests.Session()
    sesion.headers["User-Agent"] = USER_AGENT
    reintentos = Retry(total=4, backoff_factor=1.5, status_forcelist=(429, 500, 502, 503, 504))
    sesion.mount("https://", HTTPAdapter(max_retries=reintentos))
    return sesion


def _es_zip(recurso: dict) -> bool:
    # El dataset también trae un XLSX (traductor de provincias) y un PDF (metadata):
    # hay que descartarlos antes de comparar `last_modified`.
    formato = (recurso.get("format") or "").strip().lower()
    url = (recurso.get("url") or "").lower().split("?")[0]
    return formato == "zip" or url.endswith(".zip")


def listar_recursos(sesion: requests.Session | None = None) -> list[Recurso]:
    sesion = sesion or nueva_sesion()
    resp = sesion.get(CKAN_URL, timeout=60)
    resp.raise_for_status()
    datos = resp.json()
    if not datos.get("success"):
        raise RuntimeError(f"CKAN respondió success=false: {datos.get('error')}")
    recursos = []
    for r in datos["result"]["resources"]:
        if not _es_zip(r) or not r.get("last_modified"):
            continue
        size = r.get("size")
        recursos.append(
            Recurso(
                nombre=r.get("name") or "",
                url=r["url"],
                last_modified=datetime.fromisoformat(r["last_modified"]),
                size=int(size) if size not in (None, "") else None,
            )
        )
    return recursos


def elegir_ultimo(recursos: list[Recurso]) -> Recurso:
    """El recurso con `last_modified` más reciente (no se elige por nombre del día)."""
    if not recursos:
        raise RuntimeError("El dataset no devolvió ningún recurso ZIP")
    return max(recursos, key=lambda r: r.last_modified)


def ruta_destino(recurso: Recurso, data_dir: Path) -> Path:
    # sepa_jueves.zip se reutiliza cada semana: se le suma la fecha para no confundir
    # el chequeo de «mismo nombre y tamaño» con datos de otra semana.
    base = Path(recurso.url.split("?")[0]).stem or "sepa"
    base = re.sub(r"[^A-Za-z0-9_-]", "_", base)
    return data_dir / f"{base}_{recurso.fecha}.zip"


def ruta_meta(zip_path: Path) -> Path:
    return zip_path.with_suffix(zip_path.suffix + ".meta.json")


def leer_meta(zip_path: Path) -> dict:
    try:
        return json.loads(ruta_meta(zip_path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _barra(descargado: int, total: int | None, inicio: float) -> str:
    mb = descargado / 1_048_576
    velocidad = mb / max(time.monotonic() - inicio, 1e-6)
    if total:
        pct = 100 * descargado / total
        return f"{pct:5.1f}%  {mb:7.1f}/{total / 1_048_576:.1f} MB  {velocidad:5.1f} MB/s"
    return f"{mb:7.1f} MB  {velocidad:5.1f} MB/s"


def descargar(
    recurso: Recurso,
    data_dir: Path,
    sesion: requests.Session | None = None,
    progreso: Callable[[int, int | None], None] | None = None,
) -> Path:
    """Descarga el recurso a `data_dir` (si ya está completo, lo reusa).

    `progreso(bytes_descargados, bytes_totales)` se llama por cada bloque; el total puede ser None. No se llama
    si el archivo ya estaba descargado.
    """
    sesion = sesion or nueva_sesion()
    destino = ruta_destino(recurso, data_dir)
    meta = leer_meta(destino)

    if destino.exists():
        tamanios_validos = {t for t in (recurso.size, meta.get("size")) if t}
        if not tamanios_validos or destino.stat().st_size in tamanios_validos:
            print(f"Ya descargado: {destino.name} ({destino.stat().st_size / 1_048_576:.1f} MB), no se repite.")
            return destino

    parcial = destino.with_suffix(".zip.part")
    print(f"Descargando {recurso.nombre or destino.name} ({recurso.fecha}) → {destino}")
    inicio = time.monotonic()
    ultimo_print = 0.0
    with sesion.get(recurso.url, stream=True, timeout=(15, 120)) as resp:
        resp.raise_for_status()
        total = int(resp.headers.get("Content-Length") or 0) or recurso.size
        descargado = 0
        with parcial.open("wb") as fh:
            for bloque in resp.iter_content(chunk_size=1 << 20):
                fh.write(bloque)
                descargado += len(bloque)
                if progreso:
                    progreso(descargado, total)
                ahora = time.monotonic()
                if ahora - ultimo_print >= 0.5:
                    ultimo_print = ahora
                    fin = "\r" if sys.stderr.isatty() else "\n"
                    if sys.stderr.isatty() or int(ahora - inicio) % 10 == 0:
                        print(_barra(descargado, total, inicio), end=fin, file=sys.stderr, flush=True)
    if total and descargado != total:
        parcial.unlink(missing_ok=True)
        raise RuntimeError(f"Descarga incompleta: {descargado} de {total} bytes")
    parcial.replace(destino)
    print(f"\nListo: {destino.name} ({descargado / 1_048_576:.1f} MB) en {time.monotonic() - inicio:.0f} s", file=sys.stderr)

    ruta_meta(destino).write_text(
        json.dumps(
            {
                "url": recurso.url,
                "nombre": recurso.nombre,
                "last_modified": recurso.last_modified.isoformat(),
                "fecha": recurso.fecha,
                "size": destino.stat().st_size,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    return destino


def podar_zips(data_dir: Path, conservar: int, proteger: Path | None = None) -> list[Path]:
    """Deja en `data_dir` solo los `conservar` ZIPs más nuevos (con su `.meta.json`); `proteger` nunca se borra.

    `conservar <= 0` no borra nada. Devuelve los ZIPs eliminados.
    """
    if conservar <= 0:
        return []
    zips = sorted(data_dir.glob("*.zip"), key=lambda z: z.stat().st_mtime, reverse=True)
    borrados = []
    for viejo in zips[conservar:]:
        if proteger is not None and viejo.resolve() == proteger.resolve():
            continue
        try:
            viejo.unlink()
            ruta_meta(viejo).unlink(missing_ok=True)
        except OSError as exc:
            log.warning("No se pudo borrar %s: %s", viejo.name, exc)
            continue
        borrados.append(viejo)
    if borrados:
        log.info("ZIPs viejos borrados de %s: %s", data_dir, ", ".join(z.name for z in borrados))
    return borrados
