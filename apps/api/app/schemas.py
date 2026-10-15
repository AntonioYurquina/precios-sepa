"""Esquemas Pydantic (entrada y salida) de la API. Los precios salen como `float` (2 decimales)."""

from __future__ import annotations

from datetime import date
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Cantidad = int | float


# ----------------------------------------------------------------------------------------
# Salud
# ----------------------------------------------------------------------------------------
class HealthOut(BaseModel):
    status: str = "ok"
    ultima_fecha: date | None
    provincia: str
    ultima_actualizacion: str | None = None  # ISO 8601 con zona: fin de la última corrida ok del ETL


# ----------------------------------------------------------------------------------------
# Productos
# ----------------------------------------------------------------------------------------
class MejorPrecioOut(BaseModel):
    precio: float
    bandera: str | None
    sucursal_id: str
    es_promo: bool


class ProductoBusquedaOut(BaseModel):
    ean: str
    descripcion: str
    marca: str | None
    presentacion: str | None
    ean_valido: bool
    mejor_precio: MejorPrecioOut | None


class ProductoOut(BaseModel):
    ean: str
    descripcion: str
    marca: str | None
    presentacion: str | None
    ean_valido: bool

    model_config = ConfigDict(from_attributes=True)


# ----------------------------------------------------------------------------------------
# Sucursales y precios
# ----------------------------------------------------------------------------------------
class SucursalOut(BaseModel):
    id: str
    bandera: str | None
    nombre: str | None
    tipo: str | None
    direccion: str | None
    localidad: str | None
    lat: float | None
    lng: float | None
    tienda_online_url: str | None


class SucursalPrecioOut(BaseModel):
    id: str
    bandera: str | None
    nombre: str | None
    direccion: str | None
    localidad: str | None
    lat: float | None
    lng: float | None
    tienda_online_url: str | None


class PrecioSucursalOut(BaseModel):
    sucursal: SucursalPrecioOut
    precio_lista: float | None
    precio_promo1: float | None
    promo1_desc: str | None
    promo1_hasta: date | None
    precio_promo2: float | None
    promo2_desc: str | None
    promo2_hasta: date | None
    mejor_precio: float
    es_promo: bool


# ----------------------------------------------------------------------------------------
# POST /listas/comparar — entrada (JSON)
# ----------------------------------------------------------------------------------------
class ItemIn(BaseModel):
    """Un renglón de la lista: tiene que traer `ean` o `q` (o los dos)."""

    ean: str | None = Field(None, description="EAN del producto.")
    q: str | None = Field(None, description="Texto a buscar si no se conoce el EAN (o si el EAN no existe).")
    cantidad: float = Field(1, gt=0, le=9999, allow_inf_nan=False, description="Mayor a 0 y hasta 9999. Default 1.")

    @field_validator("ean", mode="before")
    @classmethod
    def _ean_a_texto(cls, v: Any) -> Any:
        return str(v) if isinstance(v, int) and not isinstance(v, bool) else v

    @model_validator(mode="after")
    def _ean_o_q(self) -> ItemIn:
        self.ean = (self.ean or "").strip() or None
        self.q = (self.q or "").strip() or None
        if self.ean is None and self.q is None:
            raise ValueError("cada ítem necesita 'ean' o 'q'")
        return self


class ComparacionIn(BaseModel):
    items: list[ItemIn]
    localidad: str | None = None
    incluir_promos: bool = Field(
        True,
        description="Con `false`, `precio_usado` es el precio de lista (si no hay lista y sí promo, la promo).",
    )

    @field_validator("incluir_promos", mode="before")
    @classmethod
    def _null_es_default(cls, v: Any) -> Any:
        return True if v is None else v


# ----------------------------------------------------------------------------------------
# POST /listas/comparar — salida
# ----------------------------------------------------------------------------------------
class ItemResueltoOut(BaseModel):
    ean: str
    descripcion: str
    cantidad: Cantidad


class CandidatoOut(BaseModel):
    ean: str
    descripcion: str


class ItemAmbiguoOut(BaseModel):
    q: str | None
    cantidad: Cantidad
    candidatos: list[CandidatoOut]


class ItemNoEncontradoOut(BaseModel):
    ean: str | None
    q: str | None
    cantidad: Cantidad


class SucursalComparacionOut(BaseModel):
    id: str
    bandera: str | None
    nombre: str | None
    direccion: str | None
    localidad: str | None
    tienda_online_url: str | None


class DetalleItemOut(BaseModel):
    ean: str
    descripcion: str
    cantidad: Cantidad
    precio_usado: float
    subtotal: float
    es_promo: bool
    promo_desc: str | None = Field(None, description="Leyenda de la promo cuyo precio se usó (null si `es_promo` es false).")
    promo_hasta: date | None = Field(None, description="Vencimiento que figura en la leyenda, si se pudo leer.")


class PorSucursalOut(BaseModel):
    sucursal: SucursalComparacionOut
    total: float
    items_encontrados: int
    items_faltantes: list[str]
    detalle: list[DetalleItemOut]


class RecomendacionOut(BaseModel):
    sucursal_id: str
    ahorro_vs_segunda: float | None
    ahorro_vs_mas_cara: float | None


class ItemCombinacionOut(BaseModel):
    ean: str
    descripcion: str
    cantidad: Cantidad
    precio_usado: float
    subtotal: float
    sucursal_id: str
    es_promo: bool
    promo_desc: str | None = Field(None, description="Leyenda de la promo cuyo precio se usó (null si `es_promo` es false).")
    promo_hasta: date | None = Field(None, description="Vencimiento que figura en la leyenda, si se pudo leer.")


class PorBanderaOut(BaseModel):
    bandera: str | None
    tienda_online_url: str | None
    subtotal: float
    items: list[ItemCombinacionOut]


class MejorCombinacionOut(BaseModel):
    total: float
    ahorro_vs_recomendada: float | None
    items_faltantes: list[str]
    por_bandera: list[PorBanderaOut]


class ComparacionOut(BaseModel):
    fecha: date | None
    incluir_promos: bool
    resueltos: list[ItemResueltoOut]
    ambiguos: list[ItemAmbiguoOut]
    no_encontrados: list[ItemNoEncontradoOut]
    por_sucursal: list[PorSucursalOut]
    recomendacion: RecomendacionOut | None
    mejor_combinacion: MejorCombinacionOut | None
