"""Orquesta `POST /listas/comparar`: resolver ítems -> traer precios -> comparar."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from . import consultas
from .comparador import comparar
from .csv_lista import ItemEntrada
from .resolucion import resolver_entradas


def comparar_lista(
    session: Session, entradas: list[ItemEntrada], localidad: str | None, fecha: date | None
) -> dict[str, Any]:
    fecha_efectiva = consultas.fecha_vigente(session, fecha)

    resolucion = resolver_entradas(
        entradas,
        buscar_por_ean=lambda eans: consultas.descripciones_por_ean(session, eans),
        buscar_por_texto=lambda textos: consultas.candidatos_por_texto(session, textos, fecha_efectiva),
    )

    if resolucion.resueltos:
        ofertas, sucursales = consultas.ofertas_de_lista(
            session, [i.ean for i in resolucion.resueltos], fecha_efectiva, localidad
        )
        calculo = comparar(resolucion.resueltos, ofertas, sucursales)
    else:
        calculo = {"por_sucursal": [], "recomendacion": None, "mejor_combinacion": None}

    return {"fecha": fecha_efectiva, **resolucion.salida(), **calculo}


def entradas_desde_json(items: list[Any]) -> list[ItemEntrada]:
    return [ItemEntrada(ean=i.ean, q=i.q, cantidad=Decimal(str(i.cantidad))) for i in items]
