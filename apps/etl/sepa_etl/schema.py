"""Mapeo de columnas SEPA → campos internos.

Los nombres son los esperados tras normalizar encabezados (minúsculas, sin tildes, `_`); cada campo admite
alias porque las cadenas varían levemente. Se valida con `python -m sepa_etl.cli inspect <zip>`.
"""

from __future__ import annotations

ALIAS: dict[str, dict[str, list[str]]] = {
    "comercio": {
        "id_comercio": ["id_comercio"],
        "id_bandera": ["id_bandera"],
        "razon_social": ["comercio_razon_social", "razon_social"],
        "bandera": ["comercio_bandera_nombre", "bandera_nombre", "comercio_bandera", "bandera"],
        "url": ["comercio_bandera_url", "bandera_url", "comercio_url"],
    },
    "sucursales": {
        "id_comercio": ["id_comercio"],
        "id_bandera": ["id_bandera"],
        "id_sucursal": ["id_sucursal"],
        "nombre": ["sucursales_nombre", "sucursal_nombre", "nombre"],
        "tipo": ["sucursales_tipo", "sucursal_tipo", "tipo"],
        "provincia": ["sucursales_provincia", "sucursal_provincia", "provincia"],
        "localidad": ["sucursales_localidad", "sucursal_localidad", "localidad"],
        "direccion": ["sucursales_direccion", "sucursal_direccion", "direccion"],
        "calle": ["sucursales_calle", "sucursal_calle", "calle"],
        "numero": ["sucursales_numero", "sucursal_numero", "numero"],
        "lat": ["sucursales_latitud", "sucursal_latitud", "latitud"],
        "lng": ["sucursales_longitud", "sucursal_longitud", "longitud"],
    },
    "productos": {
        "id_comercio": ["id_comercio"],
        "id_bandera": ["id_bandera"],
        "id_sucursal": ["id_sucursal"],
        # En los datos reales `productos_ean` es un flag (1 = el código es un EAN, 0 = código interno de la
        # cadena) y el código está en `id_producto`. Ver `load.codigo_producto`.
        "ean": ["productos_ean", "producto_ean", "ean"],
        "id_producto": ["id_producto", "producto_id"],
        "descripcion": ["productos_descripcion", "producto_descripcion", "descripcion"],
        "marca": ["productos_marca", "producto_marca", "marca"],
        "cantidad": ["productos_cantidad_presentacion", "cantidad_presentacion"],
        "unidad": ["productos_unidad_medida_presentacion", "unidad_medida_presentacion"],
        "precio_lista": ["productos_precio_lista", "precio_lista"],
        "precio_promo1": ["productos_precio_unitario_promo1", "productos_precio_promo1", "precio_promo1"],
        "promo1_desc": ["productos_leyenda_promo1", "productos_texto_promo1", "leyenda_promo1", "texto_promo1"],
        "precio_promo2": ["productos_precio_unitario_promo2", "productos_precio_promo2", "precio_promo2"],
        "promo2_desc": ["productos_leyenda_promo2", "productos_texto_promo2", "leyenda_promo2", "texto_promo2"],
    },
}

# Campos sin los cuales no se puede cargar el archivo.
OBLIGATORIOS: dict[str, tuple[str, ...]] = {
    "comercio": ("id_comercio", "id_bandera"),
    "sucursales": ("id_comercio", "id_bandera", "id_sucursal", "provincia"),
    "productos": ("id_comercio", "id_bandera", "id_sucursal", "ean", "descripcion", "precio_lista"),
}


class Mapa:
    """Resuelve, para un archivo concreto, qué columna real corresponde a cada campo interno."""

    def __init__(self, tipo: str, encabezados: list[str]):
        presentes = set(encabezados)
        self.tipo = tipo
        self.columnas: dict[str, str | None] = {}
        for campo, aliases in ALIAS[tipo].items():
            self.columnas[campo] = next((a for a in aliases if a in presentes), None)

    @property
    def faltantes(self) -> list[str]:
        return [c for c, col in self.columnas.items() if col is None]

    @property
    def obligatorios_faltantes(self) -> list[str]:
        return [c for c in OBLIGATORIOS[self.tipo] if self.columnas.get(c) is None]

    def get(self, fila: dict[str, str], campo: str) -> str:
        col = self.columnas.get(campo)
        return fila.get(col, "") if col else ""
