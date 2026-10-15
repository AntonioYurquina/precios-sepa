"""Elección del precio de una fila de `precios` (lista vs promos) y vigencia de las promos.

Funciones puras: la fecha de referencia («hoy») se pasa como argumento, así se prueban sin
depender del reloj. `hoy()` es el único punto que lee el reloj y se puede monkeypatchear.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from datetime import date
from decimal import Decimal


def hoy() -> date:
    """Fecha de referencia para descartar promos vencidas (inyectable en los tests)."""
    return date.today()


def referencia(fecha_solicitada: date | None) -> date:
    """Fecha contra la que se juzga si una promo venció.

    Por defecto es hoy (los datos pueden estar viejos: una promo que ya venció no cuenta aunque
    figure en la última carga). Si el cliente pidió una `?fecha=` explícita se evalúa a esa fecha,
    para que mirar un día pasado no descarte promos que entonces estaban vigentes.
    """
    return fecha_solicitada if fecha_solicitada is not None else hoy()


# «Hasta el 18/10/2026», «hasta 18/10/2026», «Hasta  el  18-10-26», «vence el 18.10.2026»...
# Día/mes/año (formato argentino). «Hasta Agotar Stock o Finalice Vigencia» NO matchea: no hay fecha.
_RE_HASTA = re.compile(
    r"\b(?:hasta|vence|vto|vencimiento)\b\.?:?\s*(?:el\s+|dia\s+)?"
    r"(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4}|\d{2})\b",
    re.IGNORECASE,
)


def parsear_vigencia(leyenda: str | None) -> date | None:
    """Fecha de vencimiento («hasta») que figura en la leyenda de una promo, o `None`.

    Si la leyenda no trae fecha, o trae una fecha imposible (31/02), devuelve `None`.
    """
    if not leyenda:
        return None
    texto = "".join(c for c in unicodedata.normalize("NFKD", leyenda) if not unicodedata.combining(c))
    m = _RE_HASTA.search(texto)
    if m is None:
        return None
    dia, mes, anio = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if anio < 100:
        anio += 2000
    try:
        return date(anio, mes, dia)
    except ValueError:
        return None


@dataclass(frozen=True)
class PrecioElegido:
    precio: Decimal
    es_promo: bool
    promo_desc: str | None = None  # leyenda de la promo usada (None si no es promo)
    promo_hasta: date | None = None


def promo_vigente(leyenda: str | None, hoy_: date) -> bool:
    """Una promo sin fecha en la leyenda se considera vigente; con fecha, hasta ese día inclusive."""
    hasta = parsear_vigencia(leyenda)
    return hasta is None or hasta >= hoy_


def elegir_precio(
    lista: Decimal | None,
    promo1: Decimal | None,
    promo1_desc: str | None,
    promo2: Decimal | None,
    promo2_desc: str | None,
    *,
    hoy: date,
    incluir_promos: bool = True,
) -> PrecioElegido | None:
    """Precio que se usa para una fila de `precios`, o `None` si no hay ningún precio válido.

    - Los precios <= 0 y los nulos no existen (en SEPA hay filas con 0 que no son un precio real).
    - Las promos con vencimiento anterior a `hoy` se ignoran como si no existieran.
    - `incluir_promos=True`: el mínimo entre lista y promos vigentes. Es promo si el mínimo viene de
      una promo y es menor a la lista (o no hay lista válida). Una promo que iguala a la lista no
      cuenta como promo.
    - `incluir_promos=False`: el precio de lista; si no hay lista válida y sí una promo vigente, se usa
      la promo (y entonces `es_promo` es verdadero).
    """
    lista_ok = lista if lista is not None and lista > 0 else None
    promos = [
        (precio, desc)
        for precio, desc in ((promo1, promo1_desc), (promo2, promo2_desc))
        if precio is not None and precio > 0 and promo_vigente(desc, hoy)
    ]
    if not incluir_promos and lista_ok is not None:
        return PrecioElegido(lista_ok, False)

    mejor_promo = min(promos, key=lambda p: p[0], default=None)  # empate: la primera (promo1)
    if mejor_promo is not None and (lista_ok is None or mejor_promo[0] < lista_ok):
        precio, desc = mejor_promo
        return PrecioElegido(precio, True, desc, parsear_vigencia(desc))
    if lista_ok is not None:
        return PrecioElegido(lista_ok, False)
    return None
