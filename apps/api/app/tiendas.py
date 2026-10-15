"""Enlaces a la tienda online de cada cadena (por nombre de bandera).

Solo van URLs de las que estamos seguros. Si una bandera real de SEPA no matchea, se agrega
el alias acá (la clave se escribe ya normalizada: minúsculas, sin tildes, sin puntuación).
Una bandera sin tienda online conocida devuelve `None`; mejor eso que un enlace roto. (La API
cae a `comercios.url`, el sitio oficial que trae SEPA, cuando acá no hay match: ver `consultas.py`.)
"""

from __future__ import annotations

import re
import unicodedata

_CARREFOUR = "https://www.carrefour.com.ar"
_COTO = "https://www.cotodigital.com.ar"
_JUMBO = "https://www.jumbo.com.ar"
_DISCO = "https://www.disco.com.ar"
_VEA = "https://www.vea.com.ar"
_LA_ANONIMA = "https://www.laanonimaonline.com"
_LIBERTAD = "https://www.hiperlibertad.com.ar"
_DIA = "https://diaonline.supermercadosdia.com.ar"
_MAS_ONLINE = "https://www.masonline.com.ar"

TIENDAS_ONLINE: dict[str, str] = {
    "carrefour": _CARREFOUR,
    "carrefour market": _CARREFOUR,
    "carrefour express": _CARREFOUR,
    "carrefour maxi": _CARREFOUR,
    "hipermercado carrefour": _CARREFOUR,
    "coto": _COTO,
    "coto cicsa": _COTO,
    "coto digital": _COTO,
    "hipermercado coto": _COTO,
    "jumbo": _JUMBO,
    "disco": _DISCO,
    "vea": _VEA,
    "super vea": _VEA,
    "la anonima": _LA_ANONIMA,
    "libertad": _LIBERTAD,
    "hiper libertad": _LIBERTAD,
    "hipermercado libertad": _LIBERTAD,
    # Changomas vende online por Más Online (confirmado con comercios.url de los datos reales).
    "changomas": _MAS_ONLINE,
    "chango mas": _MAS_ONLINE,
    "superchangomas": _MAS_ONLINE,
    "hiperchangomas": _MAS_ONLINE,
    "dia": _DIA,
    "dia argentina": _DIA,
    "dia online": _DIA,
    "supermercados dia": _DIA,
    "mas online": _MAS_ONLINE,
    "masonline": _MAS_ONLINE,
}


def normalizar_bandera(nombre: str) -> str:
    """Minúsculas, sin tildes, solo letras/dígitos separados por un espacio."""
    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFKD", nombre) if not unicodedata.combining(c)
    )
    return re.sub(r"[^a-z0-9]+", " ", sin_tildes.lower()).strip()


def tienda_online_url(bandera: str | None) -> str | None:
    """URL de la tienda online de la bandera, o `None` si no la conocemos."""
    if not bandera:
        return None
    return TIENDAS_ONLINE.get(normalizar_bandera(bandera))


def resolver_tienda(bandera: str | None, url_comercio: str | None = None) -> str | None:
    """Tienda online de una sucursal: el mapeo conocido y, si no hay match, el sitio oficial
    de la bandera que informa SEPA (`comercios.url`). `None` si no hay ninguno."""
    return tienda_online_url(bandera) or ((url_comercio or "").strip() or None)
