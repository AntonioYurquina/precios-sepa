"""Lectura en streaming de los CSV de SEPA: sniffing de delimitador y encoding, filas basura, ZIPs anidados."""

from __future__ import annotations

import csv
import itertools
import re
import shutil
import tempfile
import zipfile
import zlib
from dataclasses import dataclass, field
from pathlib import Path
from typing import BinaryIO, Iterator

from .normalize import norm_header

DELIMITADORES = "|;,\t"
MUESTRA_LINEAS = 50
_BOM_UTF8 = b"\xef\xbb\xbf"

TIPOS_ARCHIVO = ("comercio", "sucursales", "productos")


# ---------------------------------------------------------------- encoding / delimitador

def detectar_encoding(lineas: list[bytes]) -> str:
    """'utf-8' si toda la muestra decodifica; si no, 'latin-1'."""
    try:
        for linea in lineas:
            linea.decode("utf-8")
    except UnicodeDecodeError:
        return "latin-1"
    return "utf-8"


def decodificar_linea(linea: bytes, encoding: str) -> str:
    """Decodifica con el encoding detectado; una línea suelta en otro encoding cae a latin-1."""
    if encoding == "utf-8":
        try:
            return linea.decode("utf-8")
        except UnicodeDecodeError:
            pass
    return linea.decode("latin-1")


def detectar_delimitador(lineas: list[str]) -> str:
    """Elige el delimitador que parte la muestra en la misma cantidad (>1) de campos en casi todas las filas."""
    lineas = [l for l in lineas if l.strip()]
    if not lineas:
        return "|"
    mejor, mejor_score = "|", (False, False, 0, 0.0)
    for d in DELIMITADORES:
        try:
            filas = list(csv.reader(lineas, delimiter=d))
        except csv.Error:
            continue
        if not filas:
            continue
        ancho = len(filas[0])
        # Las filas de un solo campo son basura (totales, «Última actualización: ...») y no cuentan.
        anchos = [len(f) for f in filas[1:] if len(f) > 1]
        consistencia = sum(a == ancho for a in anchos) / len(anchos) if anchos else 1.0
        score = (ancho > 1, consistencia >= 0.6, ancho, round(consistencia, 2))
        if score > mejor_score:
            mejor, mejor_score = d, score
    return mejor


def _usa_comillas(lineas: list[str], delimitador: str) -> bool:
    """¿Hay campos entrecomillados de verdad (comilla pegada a un delimitador o al borde de la línea)?"""
    patron = re.compile(r'(^|%s)"|"(%s|\r?\n?$)' % (re.escape(delimitador), re.escape(delimitador)))
    return any(patron.search(l) for l in lineas)


# ---------------------------------------------------------------- lector

@dataclass
class Estadisticas:
    leidas: int = 0
    vacias: int = 0
    descartadas: int = 0  # filas que no parsean (ancho incorrecto, comillas rotas, líneas de totales)


@dataclass
class InfoCsv:
    delimitador: str
    encoding: str
    comillas: bool
    encabezados: list[str]
    encabezados_originales: list[str]


class LectorCsv:
    """Lee un CSV binario por streaming (nunca materializa el archivo completo)."""

    def __init__(self, fp: BinaryIO):
        self._fp = fp
        muestra: list[bytes] = []
        for _ in range(MUESTRA_LINEAS):
            linea = fp.readline()
            if not linea:
                break
            muestra.append(linea)
        if muestra and muestra[0].startswith(_BOM_UTF8):
            muestra[0] = muestra[0][len(_BOM_UTF8):]
        while muestra and not muestra[0].strip():  # líneas vacías antes del encabezado
            muestra.pop(0)
        self._muestra = muestra
        self.stats = Estadisticas()

        encoding = detectar_encoding(muestra)
        texto = [decodificar_linea(l, encoding) for l in muestra]
        delimitador = detectar_delimitador(texto)
        comillas = _usa_comillas(texto, delimitador)
        originales: list[str] = []
        if texto:
            originales = next(csv.reader([texto[0]], delimiter=delimitador, quoting=self._quoting(comillas)), [])
        self.info = InfoCsv(
            delimitador=delimitador,
            encoding=encoding,
            comillas=comillas,
            encabezados=[norm_header(h) for h in originales],
            encabezados_originales=originales,
        )

    @staticmethod
    def _quoting(comillas: bool) -> int:
        return csv.QUOTE_MINIMAL if comillas else csv.QUOTE_NONE

    def _lineas(self) -> Iterator[str]:
        encoding = self.info.encoding
        for linea in itertools.chain(self._muestra, self._fp):
            yield decodificar_linea(linea, encoding)

    def filas(self) -> Iterator[dict[str, str]]:
        """Filas como dict {encabezado_normalizado: valor}. Descarta (y cuenta) las que no parsean."""
        encabezados = self.info.encabezados
        if not encabezados:
            return
        ancho = len(encabezados)
        lector = csv.reader(
            self._lineas(),
            delimiter=self.info.delimitador,
            quoting=self._quoting(self.info.comillas),
            quotechar='"',
        )
        try:
            next(lector)  # encabezado
        except (StopIteration, csv.Error):
            return
        while True:
            try:
                fila = next(lector)
            except StopIteration:
                return
            except csv.Error:
                self.stats.leidas += 1
                self.stats.descartadas += 1
                continue
            if not fila or not any(c.strip() for c in fila):
                self.stats.vacias += 1
                continue
            self.stats.leidas += 1
            if len(fila) > ancho and not any(c.strip() for c in fila[ancho:]):
                fila = fila[:ancho]  # delimitador sobrante al final de la línea
            if len(fila) != ancho:
                self.stats.descartadas += 1
                continue
            yield {h: v.strip() for h, v in zip(encabezados, fila)}


# ---------------------------------------------------------------- ZIPs

@dataclass
class Cadena:
    """Una cadena/comercio: comercio.csv + sucursales.csv + productos.csv dentro de un (sub-)ZIP."""

    nombre: str
    zf: zipfile.ZipFile | None = None
    miembros: dict[str, str] = field(default_factory=dict)
    error: str | None = None

    def tiene(self, tipo: str) -> bool:
        return tipo in self.miembros

    def abrir(self, tipo: str) -> BinaryIO:
        assert self.zf is not None
        return self.zf.open(self.miembros[tipo])


def _clasificar(nombre_miembro: str) -> str | None:
    base = Path(nombre_miembro).name.lower()
    if not base.endswith((".csv", ".txt")) or base.startswith(("._", "~")):
        return None
    if base.startswith("comercio"):
        return "comercio"
    if base.startswith("sucursal"):
        return "sucursales"
    if base.startswith("producto"):
        return "productos"
    return None


def _miembros_de(zf: zipfile.ZipFile, prefijo: str | None = None) -> dict[str, str]:
    encontrados: dict[str, str] = {}
    for info in zf.infolist():
        if info.is_dir():
            continue
        if prefijo is not None and str(Path(info.filename).parent) != prefijo:
            continue
        tipo = _clasificar(info.filename)
        if tipo and tipo not in encontrados:
            encontrados[tipo] = info.filename
    return encontrados


def _subzips(externo: zipfile.ZipFile) -> list[str]:
    return sorted(n for n in externo.namelist() if n.lower().endswith(".zip") and not n.endswith("/"))


def _carpetas(externo: zipfile.ZipFile) -> list[str]:
    return sorted({str(Path(i.filename).parent) for i in externo.infolist() if not i.is_dir()})


def contar_cadenas(zip_path: Path) -> int:
    """Cuántas cadenas va a entregar `iter_cadenas` (para mostrar el avance)."""
    with zipfile.ZipFile(zip_path) as externo:
        anidados = _subzips(externo)
        if anidados:
            return len(anidados)
        return sum(1 for carpeta in _carpetas(externo) if _miembros_de(externo, carpeta))


def iter_cadenas(zip_path: Path, tmp_dir: Path | None = None) -> Iterator[Cadena]:
    """Itera las cadenas del ZIP diario.

    Soporta el formato habitual (un sub-ZIP por cadena) y el plano (CSVs sueltos, agrupados por carpeta).
    Un sub-ZIP corrupto se entrega con `error` en vez de abortar la iteración. Los sub-ZIPs se extraen a un
    archivo temporal en disco (no en memoria); el archivo vive mientras el consumidor procesa la cadena.
    """
    with zipfile.ZipFile(zip_path) as externo:
        anidados = _subzips(externo)
        if anidados:
            for nombre in anidados:
                try:
                    with tempfile.TemporaryFile(dir=tmp_dir) as tmp:
                        with externo.open(nombre) as origen:
                            shutil.copyfileobj(origen, tmp, length=1 << 20)
                        tmp.seek(0)
                        with zipfile.ZipFile(tmp) as interno:
                            yield Cadena(nombre=nombre, zf=interno, miembros=_miembros_de(interno))
                except (zipfile.BadZipFile, OSError, EOFError, zlib.error) as exc:
                    yield Cadena(nombre=nombre, error=f"{type(exc).__name__}: {exc}")
            return
        for carpeta in _carpetas(externo):
            miembros = _miembros_de(externo, carpeta)
            if miembros:
                yield Cadena(nombre=carpeta if carpeta != "." else zip_path.name, zf=externo, miembros=miembros)

