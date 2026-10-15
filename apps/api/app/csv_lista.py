"""Parseo tolerante del CSV de la lista de compras (`ean,descripcion,cantidad`).

Tolera: delimitador `,` `;` tab o `|`, BOM, encoding UTF-8 o Windows-1252, encabezado en cualquier
mayúscula/orden/tildes, comillas, líneas vacías, la línea `sep=;` que mete Excel, EANs exportados
como `7790742000002.0` o con apóstrofe, y cantidades con coma decimal (`1,5`).
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

from .textos import normalizar

MAX_BYTES = 1_000_000  # 1 MB
MAX_ITEMS = 500
CANTIDAD_MAX = 9999  # tope de negocio por ítem (el front usa el mismo)

# Solo números simples: `2`, `1.5`, `1,5`, `.5`. Se valida el TEXTO antes de convertirlo, así una
# cantidad como `1e1000000` nunca llega a `Decimal` (evaluar ese exponente consume segundos de CPU).
_RE_CANTIDAD = re.compile(r"(?:\d{1,4}(?:[.,]\d{1,4})?|[.,]\d{1,4})")

_DELIMITADORES = [",", ";", "\t", "|"]

_ALIAS = {
    "ean": {"ean", "ean13", "codigo", "codigo ean", "codigo de barras", "cod barras", "barcode", "gtin", "cod"},
    "descripcion": {"descripcion", "producto", "nombre", "detalle", "articulo", "item", "q"},
    "cantidad": {"cantidad", "cant", "cantidades", "unidades", "qty"},
}


class CsvError(ValueError):
    """Error de formato del CSV (se traduce a HTTP 422 con el mensaje tal cual)."""


@dataclass(frozen=True)
class ItemEntrada:
    """Un renglón de la lista tal como lo pidió el usuario (todavía sin resolver)."""

    ean: str | None
    q: str | None
    cantidad: Decimal


def decodificar(contenido: bytes) -> str:
    try:
        return contenido.decode("utf-8-sig")
    except UnicodeDecodeError:
        return contenido.decode("cp1252", errors="replace")  # Excel en Windows


def detectar_delimitador(linea_encabezado: str) -> str:
    """El delimitador que más aparece (fuera de comillas) en el encabezado; empate -> coma."""
    cuentas = dict.fromkeys(_DELIMITADORES, 0)
    entre_comillas = False
    for ch in linea_encabezado:
        if ch == '"':
            entre_comillas = not entre_comillas
        elif not entre_comillas and ch in cuentas:
            cuentas[ch] += 1
    mejor = max(_DELIMITADORES, key=lambda d: (cuentas[d], d == ","))
    return mejor if cuentas[mejor] > 0 else ","


def limpiar_ean(valor: str) -> str | None:
    """`'7790742000002`, `7790742000002.0`, `7790 7420 00002` -> `7790742000002`."""
    v = valor.strip().strip("'\"").strip()
    if not v:
        return None
    v = re.sub(r"\.0+$", "", v)
    if re.fullmatch(r"[\d\s-]+", v):
        v = re.sub(r"[\s-]", "", v)
    return v or None


def parsear_cantidad(valor: str) -> Decimal | None:
    """Vacío -> None (queda el default 1). Acepta `2`, `1.5`, `1,5`, con 0 < cantidad <= 9999.

    Lanza ValueError si no sirve (notación científica, texto, negativos, 0, o pasa el tope).
    """
    v = valor.strip().strip("'\"").strip()
    if not v:
        return None
    if not _RE_CANTIDAD.fullmatch(v):
        raise ValueError(v[:30])
    try:
        cantidad = Decimal(v.replace(",", "."))
    except InvalidOperation as exc:  # no debería pasar tras el regex
        raise ValueError(v[:30]) from exc
    if cantidad <= 0 or cantidad > CANTIDAD_MAX:
        raise ValueError(v[:30])
    return cantidad


def _mapear_encabezado(celdas: list[str]) -> dict[str, int]:
    columnas: dict[str, int] = {}
    for idx, celda in enumerate(celdas):
        nombre = normalizar(celda).replace("_", " ")
        for canonico, alias in _ALIAS.items():
            if nombre in alias and canonico not in columnas:
                columnas[canonico] = idx
    return columnas


def parsear_csv(contenido: bytes, *, max_items: int = MAX_ITEMS) -> list[ItemEntrada]:
    """Devuelve los renglones del CSV o lanza `CsvError` con un mensaje claro."""
    texto = decodificar(contenido).replace("\x00", "")
    lineas = texto.splitlines()
    # Saltear líneas vacías iniciales y el «sep=;» de Excel.
    inicio = 0
    while inicio < len(lineas) and (not lineas[inicio].strip() or lineas[inicio].strip().lower().startswith("sep=")):
        inicio += 1
    if inicio >= len(lineas):
        raise CsvError("El CSV está vacío.")

    delimitador = detectar_delimitador(lineas[inicio])
    lector = csv.reader(io.StringIO("\n".join(lineas[inicio:])), delimiter=delimitador, quotechar='"')
    try:
        encabezado = next(lector)
    except (StopIteration, csv.Error) as exc:
        raise CsvError("No pude leer el encabezado del CSV.") from exc

    columnas = _mapear_encabezado(encabezado)
    if "ean" not in columnas and "descripcion" not in columnas:
        raise CsvError(
            "El CSV necesita un encabezado con las columnas ean, descripcion y cantidad "
            f"(encontré: {', '.join(c.strip() for c in encabezado if c.strip()) or 'ninguna'})."
        )

    def celda(fila: list[str], nombre: str) -> str:
        idx = columnas.get(nombre)
        return fila[idx] if idx is not None and idx < len(fila) else ""

    items: list[ItemEntrada] = []
    try:
        for fila in lector:
            nro_linea = lector.line_num + inicio  # aprox. 1-based sobre el archivo original
            if not any(c.strip() for c in fila):
                continue
            ean = limpiar_ean(celda(fila, "ean"))
            descripcion = celda(fila, "descripcion").strip() or None
            if ean is None and descripcion is None:
                raise CsvError(f"Línea {nro_linea}: falta el ean y la descripción.")
            try:
                cantidad = parsear_cantidad(celda(fila, "cantidad")) or Decimal(1)
            except ValueError as exc:
                raise CsvError(
                    f"Línea {nro_linea}: cantidad inválida ({exc.args[0]!r}); tiene que ser un número mayor a 0 y hasta {CANTIDAD_MAX}."
                ) from exc
            items.append(ItemEntrada(ean=ean, q=descripcion, cantidad=cantidad))
            if len(items) > max_items:
                raise CsvError(f"La lista admite como máximo {max_items} ítems.")
    except csv.Error as exc:
        raise CsvError(f"CSV mal formado: {exc}") from exc

    if not items:
        raise CsvError("El CSV no tiene ítems (solo el encabezado).")
    return items
