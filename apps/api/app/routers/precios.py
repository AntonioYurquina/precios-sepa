from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import consultas, promos
from ..db import get_session
from ..schemas import PrecioSucursalOut, SucursalOut

router = APIRouter(tags=["precios"])


@router.get(
    "/productos/{ean}/precios",
    response_model=list[PrecioSucursalOut],
    summary="Precios de un producto por sucursal",
)
def precios_del_producto(
    ean: str,
    localidad: str | None = Query(None, description="Filtra por localidad (sin distinguir mayúsculas ni tildes)."),
    fecha: date | None = Query(None, description="YYYY-MM-DD. Por defecto, la última fecha cargada."),
    session: Session = Depends(get_session),
):
    """Ordenado por `mejor_precio` ascendente (mínimo entre lista y promos). `es_promo` indica que
    ese mejor precio sale de una promo y es menor al de lista. `promo1_hasta`/`promo2_hasta` son el
    vencimiento que figura en la leyenda de la promo (`null` si no trae fecha). Las promos vencidas
    se tratan como si no existieran."""
    if consultas.producto_por_ean(session, ean) is None:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return consultas.precios_de_producto(
        session, ean, consultas.fecha_vigente(session, fecha), localidad, promos.referencia(fecha)
    )


@router.get("/sucursales", response_model=list[SucursalOut], summary="Sucursales de la provincia cargada")
def sucursales(
    localidad: str | None = Query(None, description="Filtra por localidad (sin distinguir mayúsculas ni tildes)."),
    session: Session = Depends(get_session),
):
    return consultas.listar_sucursales(session, localidad)
