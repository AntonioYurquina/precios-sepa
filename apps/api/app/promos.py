"""Elección del precio de una fila de `precios` (lista vs promos) y vigencia de las promos.

Funciones puras: la fecha de referencia («hoy») se pasa como argumento, así se prueban sin
depender del reloj. `hoy()` es el único punto que lee el reloj y se puede monkeypatchear.

Las promos de SEPA suelen tener una condición de cantidad escrita en la leyenda («Llevando 2
unidades», «3X2», «2DO AL 50%»): el precio de la promo es por unidad y vale solo si se llevan
esas unidades. `cantidad_minima` la lee y `elegir_precio` la aplica según la cantidad pedida.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal

from .config import get_settings


def hoy(ahora: datetime | None = None) -> date:
    """Fecha de HOY en la zona horaria de la tienda (`SEPA_TZ`, por defecto America/Argentina/Salta).

    Con el reloj del contenedor (UTC) las promos que vencen hoy desaparecerían a las 21:00 de Argentina.
    `ahora` permite probarlo sin depender del reloj; los tests también pueden monkeypatchear `hoy`.
    """
    ahora = ahora or datetime.now(timezone.utc)
    if ahora.tzinfo is None:
        ahora = ahora.replace(tzinfo=timezone.utc)
    return ahora.astimezone(get_settings().zona).date()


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


# Una promo que pide más de 99 unidades es un dato roto («Llevando 1800 unidades»): se ignora.
MAX_UNIDADES_PROMO = 99

_RE_LLEVANDO = re.compile(r"\b(?:llevando|lleve|llevan)\s+(\d{1,6})\b", re.IGNORECASE)
_RE_A_PARTIR = re.compile(r"\b(?:a partir de|desde|minimo|min\.?)\s+(\d{1,6})\s+unidades?\b", re.IGNORECASE)
# 3X2, 2X1, 4X3: «llevá N, pagá M» con M < N. Un solo dígito a cada lado, así «4X80M» (medidas del
# producto) o «6x30m» no se confunden con una promo.
_RE_NXM = re.compile(r"(?<![\w.,])([2-9])\s*[xX]\s*([1-8])(?![\w.,])")
# 2DO AL 50%, 2da unidad al 70%, segunda unidad 50%: hay que llevar 2 para que valga.
_RE_SEGUNDA = re.compile(
    r"(?<![\w.,])(?:2\s*(?:do|da|nd|º|°|ª)|segund[oa])\s*(?:unidad\s*)?(?:al\s*)?\d{1,3}\s*%", re.IGNORECASE
)


def cantidad_minima(leyenda: str | None) -> int | None:
    """Unidades que hay que llevar para que valga el precio de la promo, o `None` si no hay condición.

    Solo se deriva de textos inequívocos («Llevando N [unidades]», «NxM» con M < N, «2DO AL X%»,
    «a partir de N unidades»); ante la duda devuelve `None` y la promo se trata como sin condición.
    """
    if not leyenda:
        return None
    texto = "".join(c for c in unicodedata.normalize("NFKD", leyenda) if not unicodedata.combining(c))
    for patron in (_RE_LLEVANDO, _RE_A_PARTIR):
        m = patron.search(texto)
        if m:
            return int(m.group(1))
    m = _RE_NXM.search(texto)
    if m and int(m.group(2)) < int(m.group(1)):
        return int(m.group(1))
    if _RE_SEGUNDA.search(texto):
        return 2
    return None


def promo_absurda(leyenda: str | None) -> bool:
    n = cantidad_minima(leyenda)
    return n is not None and n > MAX_UNIDADES_PROMO


@dataclass(frozen=True)
class PrecioElegido:
    precio: Decimal  # por unidad (si la promo cubre solo parte de las unidades, es el promedio)
    es_promo: bool
    promo_desc: str | None = None  # leyenda de la promo usada (None si no es promo)
    promo_hasta: date | None = None


def promo_vigente(leyenda: str | None, hoy_: date) -> bool:
    """Una promo sin fecha en la leyenda se considera vigente; con fecha, hasta ese día inclusive."""
    hasta = parsear_vigencia(leyenda)
    return hasta is None or hasta >= hoy_


def promo_ignorada(leyenda: str | None, hoy_: date) -> bool:
    """Promo que no existe a efectos prácticos: vencida o con una condición de cantidad absurda."""
    return not promo_vigente(leyenda, hoy_) or promo_absurda(leyenda)


def _aplicar_condicion(
    precio: Decimal, leyenda: str | None, lista: Decimal | None, cantidad: Decimal
) -> tuple[Decimal, str | None] | None:
    """Precio unitario efectivo de una promo para `cantidad` unidades (y la leyenda a mostrar).

    * Sin condición de cantidad: el precio de la promo.
    * Con condición de N unidades: `None` si se llevan menos de N; si se llevan un múltiplo de N, el
      precio de la promo; si sobran unidades, la promo cubre las `(cantidad // N) * N` primeras y el
      resto va a precio de lista (se devuelve el promedio por unidad y se aclara en la leyenda).
    """
    n = cantidad_minima(leyenda)
    if n is None or n <= 1:
        return precio, leyenda
    n_dec = Decimal(n)
    if cantidad < n_dec:
        return None
    cubiertas = (cantidad // n_dec) * n_dec
    if cubiertas == cantidad or lista is None:
        return precio, leyenda
    promedio = (cubiertas * precio + (cantidad - cubiertas) * lista) / cantidad
    aclaracion = f"la promo cubre {cubiertas.normalize():f} de las {cantidad.normalize():f} unidades"
    return promedio, f"{leyenda} ({aclaracion})" if leyenda else aclaracion


def elegir_precio(
    lista: Decimal | None,
    promo1: Decimal | None,
    promo1_desc: str | None,
    promo2: Decimal | None,
    promo2_desc: str | None,
    *,
    hoy: date,
    incluir_promos: bool = True,
    cantidad: Decimal = Decimal(1),
) -> PrecioElegido | None:
    """Precio unitario que se usa para una fila de `precios`, o `None` si no hay ningún precio válido.

    - Los precios <= 0 y los nulos no existen (en SEPA hay filas con 0 que no son un precio real).
    - Las promos con vencimiento anterior a `hoy` o con una condición absurda (> 99 unidades) se ignoran
      como si no existieran.
    - Las promos con condición de cantidad («Llevando 2 unidades», «3X2», «2DO AL 50%») valen solo si
      `cantidad` llega al mínimo; ver `_aplicar_condicion`.
    - `incluir_promos=True`: el mínimo entre lista y promos aplicables. Es promo si el mínimo viene de
      una promo y es menor a la lista (o no hay lista válida). Una promo que iguala a la lista no
      cuenta como promo.
    - `incluir_promos=False`: el precio de lista; si no hay lista válida y sí una promo aplicable, se usa
      la promo (y entonces `es_promo` es verdadero).
    """
    lista_ok = lista if lista is not None and lista > 0 else None
    if not incluir_promos and lista_ok is not None:
        return PrecioElegido(lista_ok, False)

    promos: list[tuple[Decimal, str | None, str | None]] = []  # (precio unitario, leyenda a mostrar, leyenda original)
    for precio, desc in ((promo1, promo1_desc), (promo2, promo2_desc)):
        if precio is None or precio <= 0 or promo_ignorada(desc, hoy):
            continue
        aplicada = _aplicar_condicion(precio, desc, lista_ok, cantidad)
        if aplicada is not None:
            promos.append((aplicada[0], aplicada[1], desc))

    mejor_promo = min(promos, key=lambda p: p[0], default=None)  # empate: la primera (promo1)
    if mejor_promo is not None and (lista_ok is None or mejor_promo[0] < lista_ok):
        precio, mostrar, original = mejor_promo
        return PrecioElegido(precio, True, mostrar, parsear_vigencia(original))
    if lista_ok is not None:
        return PrecioElegido(lista_ok, False)
    return None
