from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import consultas, promos
from ..db import get_session
from ..schemas import ProductoBusquedaOut, ProductoOut

router = APIRouter(prefix="/productos", tags=["productos"])


@router.get("", response_model=list[ProductoBusquedaOut], summary="Buscar productos")
def buscar(
    q: str = Query("", description="Texto (búsqueda difusa por trigramas) o EAN exacto de 8 a 14 dígitos."),
    limit: int = Query(20, ge=1, le=100),
    fecha: date | None = Query(None, description="YYYY-MM-DD. Por defecto, la última fecha cargada."),
    session: Session = Depends(get_session),
):
    """Cada resultado trae `mejor_precio`: el mínimo entre precio de lista y promos de la fecha
    vigente, entre todas las sucursales (o `null` si no hay precios ese día). Las promos vencidas
    (según el «hasta» de su leyenda) no cuentan."""
    return consultas.buscar_productos(
        session, q, limit, consultas.fecha_vigente(session, fecha), promos.referencia(fecha)
    )


@router.get("/{ean}", response_model=ProductoOut, summary="Ficha de un producto")
def ficha(ean: str, session: Session = Depends(get_session)):
    producto = consultas.producto_por_ean(session, ean)
    if producto is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return {
        "ean": producto.ean,
        "descripcion": producto.descripcion,
        "marca": producto.marca,
        "presentacion": producto.presentacion,
        "ean_valido": producto.ean_valido if producto.ean_valido is not None else True,
    }
