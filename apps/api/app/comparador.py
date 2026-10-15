"""Lógica pura (sin DB ni HTTP) para comparar una lista de compras entre sucursales.

Todo el dinero se calcula con `Decimal` y recién al armar la salida se pasa a `float`
redondeado a 2 decimales (así los totales no arrastran errores de coma flotante).
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Context, Decimal, InvalidOperation
from typing import Any

CENTAVO = Decimal("0.01")
# Contexto propio con precisión de sobra: `quantize` con el contexto por defecto (28 dígitos) lanza
# InvalidOperation si el número es muy grande; el comparador no tiene que depender de eso.
_CTX = Context(prec=60)


# --------------------------------------------------------------------------------------
# Tipos de entrada
# --------------------------------------------------------------------------------------
@dataclass(frozen=True)
class ItemResuelto:
    """Un producto de la lista ya identificado por EAN."""

    ean: str
    descripcion: str
    cantidad: Decimal


@dataclass(frozen=True)
class Oferta:
    """Precio a usar de un EAN en una sucursal (ya elegido entre lista y promos, ver `promos.py`)."""

    ean: str
    sucursal_id: str
    precio: Decimal
    es_promo: bool
    promo_desc: str | None = None  # leyenda de la promo usada (None si no es promo)
    promo_hasta: date | None = None


# La info de cada sucursal es un dict simple:
# {"id","bandera","nombre","direccion","localidad","tienda_online_url"}
InfoSucursal = Mapping[str, Any]


# --------------------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------------------
def a_decimal(valor: Any) -> Decimal:
    """Convierte int/float/str/Decimal a Decimal sin arrastrar ruido binario (0.1 -> 0.1)."""
    if isinstance(valor, Decimal):
        return valor
    return Decimal(str(valor))


def dinero(valor: Decimal) -> float:
    """Decimal -> float redondeado a 2 decimales (half up). Nunca lanza `InvalidOperation`."""
    try:
        return float(valor.quantize(CENTAVO, rounding=ROUND_HALF_UP, context=_CTX))
    except InvalidOperation:
        return float(valor)


def cantidad_json(valor: Decimal) -> int | float:
    """2 -> 2 (entero) y 1.5 -> 1.5, para que el JSON no muestre `2.0`."""
    if not valor.is_finite() or valor.adjusted() > 15:  # nada de evaluar exponentes gigantes
        return float(valor)
    if valor == valor.to_integral_value():
        return int(valor)
    return float(valor)


def clave_tienda(info: InfoSucursal) -> str:
    """Clave de agrupación de `mejor_combinacion`: una tienda online = un grupo.

    Carrefour Hiper / Maxi / Market / Express comparten sitio, así que son una sola «tienda».
    Si la bandera no tiene tienda online, se agrupa por nombre de bandera.
    """
    url = info.get("tienda_online_url")
    if url:
        return f"url:{url.strip().lower().rstrip('/')}"
    return f"bandera:{(info.get('bandera') or '').strip().lower()}"


def fusionar_items(items: Iterable[ItemResuelto]) -> list[ItemResuelto]:
    """Suma las cantidades de EANs repetidos conservando el orden de primera aparición."""
    por_ean: dict[str, ItemResuelto] = {}
    for it in items:
        previo = por_ean.get(it.ean)
        if previo is None:
            por_ean[it.ean] = it
        else:
            por_ean[it.ean] = ItemResuelto(it.ean, previo.descripcion, previo.cantidad + it.cantidad)
    return list(por_ean.values())


# --------------------------------------------------------------------------------------
# Comparación
# --------------------------------------------------------------------------------------
def _sucursal_out(info: InfoSucursal) -> dict[str, Any]:
    return {
        "id": info["id"],
        "bandera": info.get("bandera"),
        "nombre": info.get("nombre"),
        "direccion": info.get("direccion"),
        "localidad": info.get("localidad"),
        "tienda_online_url": info.get("tienda_online_url"),
    }


def comparar(
    items: Sequence[ItemResuelto],
    ofertas: Iterable[Oferta],
    sucursales: Mapping[str, InfoSucursal],
) -> dict[str, Any]:
    """Arma `por_sucursal`, `recomendacion` y `mejor_combinacion`.

    `ofertas` puede traer cualquier EAN/sucursal: se ignoran las que no corresponden a la
    lista o a una sucursal desconocida. Si no queda ninguna oferta, todo vuelve vacío/`None`.
    """
    items = fusionar_items(items)
    cantidades = {it.ean: it for it in items}

    # ean -> sucursal_id -> oferta (si hubiera duplicados nos quedamos con la más barata)
    por_ean: dict[str, dict[str, Oferta]] = {}
    for of in ofertas:
        if of.ean not in cantidades or of.sucursal_id not in sucursales:
            continue
        actual = por_ean.setdefault(of.ean, {}).get(of.sucursal_id)
        if actual is None or of.precio < actual.precio:
            por_ean[of.ean][of.sucursal_id] = of

    por_sucursal = _por_sucursal(items, por_ean, sucursales)
    recomendacion = _recomendacion(por_sucursal)
    combinacion = _mejor_combinacion(items, por_ean, sucursales, por_sucursal)
    return {
        "por_sucursal": [_salida_sucursal(s) for s in por_sucursal],
        "recomendacion": recomendacion,
        "mejor_combinacion": combinacion,
    }


@dataclass
class _Calculo:
    info: InfoSucursal
    total: Decimal
    detalle: list[dict[str, Any]]
    subtotales: dict[str, Decimal]  # ean -> subtotal (para el ahorro de la combinación)
    faltantes: list[str]


def _por_sucursal(
    items: Sequence[ItemResuelto],
    por_ean: Mapping[str, Mapping[str, Oferta]],
    sucursales: Mapping[str, InfoSucursal],
) -> list[_Calculo]:
    sucursal_ids = {sid for ofs in por_ean.values() for sid in ofs}
    resultado: list[_Calculo] = []
    for sid in sucursal_ids:
        total = Decimal(0)
        detalle: list[dict[str, Any]] = []
        subtotales: dict[str, Decimal] = {}
        faltantes: list[str] = []
        for it in items:
            of = por_ean.get(it.ean, {}).get(sid)
            if of is None:
                faltantes.append(it.ean)
                continue
            subtotal = of.precio * it.cantidad
            total += subtotal
            subtotales[it.ean] = subtotal
            detalle.append(
                {
                    "ean": it.ean,
                    "descripcion": it.descripcion,
                    "cantidad": cantidad_json(it.cantidad),
                    "precio_usado": dinero(of.precio),
                    "subtotal": dinero(subtotal),
                    "es_promo": of.es_promo,
                    "promo_desc": of.promo_desc if of.es_promo else None,
                    "promo_hasta": of.promo_hasta if of.es_promo else None,
                }
            )
        resultado.append(_Calculo(sucursales[sid], total, detalle, subtotales, faltantes))
    # Mayor cobertura primero; a igual cobertura, menor total; desempate estable por id.
    resultado.sort(key=lambda c: (-len(c.detalle), c.total, c.info["id"]))
    return resultado


def _salida_sucursal(c: _Calculo) -> dict[str, Any]:
    return {
        "sucursal": _sucursal_out(c.info),
        "total": dinero(c.total),
        "items_encontrados": len(c.detalle),
        "items_faltantes": c.faltantes,
        "detalle": c.detalle,
    }


def _recomendacion(por_sucursal: Sequence[_Calculo]) -> dict[str, Any] | None:
    if not por_sucursal:
        return None
    primera = por_sucursal[0]
    cobertura = len(primera.detalle)
    misma_cobertura = [c for c in por_sucursal if len(c.detalle) == cobertura]
    ahorro_segunda = None
    if len(por_sucursal) > 1 and len(por_sucursal[1].detalle) == cobertura:
        ahorro_segunda = dinero(por_sucursal[1].total - primera.total)
    ahorro_mas_cara = None
    if len(misma_cobertura) > 1:  # con una sola no hay contra quién comparar
        ahorro_mas_cara = dinero(max(c.total for c in misma_cobertura) - primera.total)
    return {
        "sucursal_id": primera.info["id"],
        "ahorro_vs_segunda": ahorro_segunda,
        "ahorro_vs_mas_cara": ahorro_mas_cara,
    }


def _mejor_combinacion(
    items: Sequence[ItemResuelto],
    por_ean: Mapping[str, Mapping[str, Oferta]],
    sucursales: Mapping[str, InfoSucursal],
    por_sucursal: Sequence[_Calculo],
) -> dict[str, Any] | None:
    """Cada ítem va a la oferta más barata de TODAS las sucursales; se agrupa por tienda online.

    Ante un empate de precio se prefiere la tienda de la sucursal recomendada (menos tiendas
    distintas a visitar) y después, por determinismo, el nombre de bandera y el id de sucursal.
    """
    if not por_sucursal:
        return None
    tienda_preferida = clave_tienda(por_sucursal[0].info)

    elegidas: list[tuple[ItemResuelto, Oferta]] = []
    faltantes: list[str] = []
    for it in items:
        ofertas = por_ean.get(it.ean)
        if not ofertas:
            faltantes.append(it.ean)
            continue
        mejor = min(
            ofertas.values(),
            key=lambda o: (
                o.precio,
                0 if clave_tienda(sucursales[o.sucursal_id]) == tienda_preferida else 1,
                sucursales[o.sucursal_id].get("bandera") or "",
                o.sucursal_id,
            ),
        )
        elegidas.append((it, mejor))

    grupos: dict[str, list[tuple[ItemResuelto, Oferta]]] = {}
    for it, of in elegidas:
        grupos.setdefault(clave_tienda(sucursales[of.sucursal_id]), []).append((it, of))

    total = Decimal(0)
    por_bandera: list[tuple[Decimal, str, dict[str, Any]]] = []
    subtotal_por_ean: dict[str, Decimal] = {}
    for filas in grupos.values():
        # Nombre visible: la bandera más frecuente del grupo (empate -> orden alfabético).
        cuenta = Counter((sucursales[of.sucursal_id].get("bandera") or "") for _, of in filas)
        nombre = sorted(cuenta.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        url = next(
            (sucursales[of.sucursal_id].get("tienda_online_url") for _, of in filas
             if sucursales[of.sucursal_id].get("tienda_online_url")),
            None,
        )
        subtotal_grupo = Decimal(0)
        out_items = []
        for it, of in filas:
            subtotal = of.precio * it.cantidad
            subtotal_grupo += subtotal
            subtotal_por_ean[it.ean] = subtotal
            out_items.append(
                {
                    "ean": it.ean,
                    "descripcion": it.descripcion,
                    "cantidad": cantidad_json(it.cantidad),
                    "precio_usado": dinero(of.precio),
                    "subtotal": dinero(subtotal),
                    "sucursal_id": of.sucursal_id,
                    "es_promo": of.es_promo,
                    "promo_desc": of.promo_desc if of.es_promo else None,
                    "promo_hasta": of.promo_hasta if of.es_promo else None,
                }
            )
        total += subtotal_grupo
        por_bandera.append(
            (
                subtotal_grupo,
                nombre,
                {
                    "bandera": nombre,
                    "tienda_online_url": url,
                    "subtotal": dinero(subtotal_grupo),
                    "items": out_items,
                },
            )
        )
    por_bandera.sort(key=lambda t: (-t[0], t[1]))

    # Ahorro frente a la sucursal recomendada, comparando SOLO los ítems que ella tiene.
    recomendada = por_sucursal[0]
    combinacion_mismos_items = sum(
        (subtotal_por_ean[ean] for ean in recomendada.subtotales if ean in subtotal_por_ean),
        Decimal(0),
    )
    ahorro = max(Decimal(0), recomendada.total - combinacion_mismos_items)

    return {
        "total": dinero(total),
        "ahorro_vs_recomendada": dinero(ahorro),
        "items_faltantes": faltantes,
        "por_bandera": [t[2] for t in por_bandera],
    }
