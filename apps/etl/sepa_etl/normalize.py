"""Normalización de textos, EANs, precios y provincias."""

from __future__ import annotations

import re
import unicodedata
from decimal import Decimal, InvalidOperation


def sin_tildes(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


def norm_texto(texto: str | None) -> str:
    """Minúsculas, sin tildes y con espacios colapsados."""
    if not texto:
        return ""
    return re.sub(r"\s+", " ", sin_tildes(texto).lower()).strip()


def norm_header(texto: str) -> str:
    """Encabezado normalizado: `Productos_Descripción ` → `productos_descripcion`."""
    texto = texto.replace("﻿", "").strip().strip("\"'")
    return re.sub(r"[^a-z0-9]+", "_", norm_texto(texto)).strip("_")


# ---------------------------------------------------------------- EAN

def limpiar_ean(valor: str | None) -> str:
    ean = (valor or "").strip().strip("'\"")
    if re.fullmatch(r"\d+\.0+", ean):  # "7790742000002.0" (exportado desde planilla)
        ean = ean.split(".")[0]
    return ean


def ean_valido(ean: str) -> bool:
    """Dígito verificador GTIN (EAN-13; también EAN-8, UPC-12 y GTIN-14)."""
    if not ean.isascii() or not ean.isdigit() or len(ean) not in (8, 12, 13, 14):
        return False
    cuerpo, verificador = ean[:-1], int(ean[-1])
    suma = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(cuerpo)))
    return (10 - suma % 10) % 10 == verificador


# ---------------------------------------------------------------- números

_LIMITE_PRECIO = Decimal("1e10")  # NUMERIC(12,2) admite hasta 10 dígitos enteros
# Debajo de $1 la fuente trae valores centinela o por unidad (p. ej. platos preparados a $0,10): se descartan.
_PRECIO_MINIMO = Decimal("1")


def parse_precio(valor: str | None) -> Decimal | None:
    """'1190.5' | '1.190,50' | '$ 1190' → Decimal con 2 decimales. None si no es un precio válido (>0)."""
    if valor is None:
        return None
    s = valor.strip().replace("$", "").replace(" ", "")
    if not s:
        return None
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        d = Decimal(s)
    except InvalidOperation:
        return None
    if not d.is_finite() or d < _PRECIO_MINIMO or d >= _LIMITE_PRECIO:
        return None
    d = d.quantize(Decimal("0.01"))
    # El redondeo puede empujar a 10^10 (9999999999.999) y desbordar NUMERIC(12,2): tumbaría la carga de la cadena.
    return None if d >= _LIMITE_PRECIO else d


def parse_coord(valor: str | None, limite: float) -> float | None:
    if not valor:
        return None
    try:
        n = float(valor.strip().replace(",", "."))
    except ValueError:
        return None
    if n == 0 or abs(n) > limite:
        return None
    return n


# ---------------------------------------------------------------- provincias

# ISO 3166-2:AR
PROVINCIAS: dict[str, str] = {
    "AR-A": "Salta",
    "AR-B": "Buenos Aires",
    "AR-C": "Ciudad Autónoma de Buenos Aires",
    "AR-D": "San Luis",
    "AR-E": "Entre Ríos",
    "AR-F": "La Rioja",
    "AR-G": "Santiago del Estero",
    "AR-H": "Chaco",
    "AR-J": "San Juan",
    "AR-K": "Catamarca",
    "AR-L": "La Pampa",
    "AR-M": "Mendoza",
    "AR-N": "Misiones",
    "AR-P": "Formosa",
    "AR-Q": "Neuquén",
    "AR-R": "Río Negro",
    "AR-S": "Santa Fe",
    "AR-T": "Tucumán",
    "AR-U": "Chubut",
    "AR-V": "Tierra del Fuego",
    "AR-W": "Corrientes",
    "AR-X": "Córdoba",
    "AR-Y": "Jujuy",
    "AR-Z": "Santa Cruz",
}

_ALIAS_PROVINCIAS = {
    "caba": "AR-C",
    "capital federal": "AR-C",
    "ciudad de buenos aires": "AR-C",
    "tierra del fuego antartida e islas del atlantico sur": "AR-V",
}


def _clave_codigo(texto: str) -> str:
    """'ar-a' | 'AR A' | 'ARA' → 'AR-A' (si tiene forma de código)."""
    m = re.fullmatch(r"ar[\s_-]?([a-z])", norm_texto(texto))
    return f"AR-{m.group(1).upper()}" if m else ""


class FiltroProvincia:
    """Acepta nombre (sin importar mayúsculas/tildes) o código ISO (AR-A) de las provincias pedidas."""

    def __init__(self, pedidas: list[str]):
        self.codigos: set[str] = set()
        for p in pedidas:
            codigo = _clave_codigo(p)
            if not codigo:
                np = norm_texto(p)
                codigo = _ALIAS_PROVINCIAS.get(np, "")
                if not codigo:
                    codigo = next((c for c, n in PROVINCIAS.items() if norm_texto(n) == np), "")
            if not codigo or codigo not in PROVINCIAS:
                raise ValueError(f"Provincia desconocida en SEPA_PROVINCIA: {p!r}")
            self.codigos.add(codigo)
        self._por_nombre = {norm_texto(PROVINCIAS[c]): c for c in self.codigos}
        for alias, c in _ALIAS_PROVINCIAS.items():
            if c in self.codigos:
                self._por_nombre[alias] = c

    def codigo_de(self, valor: str | None) -> str | None:
        """Código ISO si `valor` corresponde a una provincia pedida; si no, None."""
        if not valor:
            return None
        codigo = _clave_codigo(valor)
        if codigo:
            return codigo if codigo in self.codigos else None
        return self._por_nombre.get(norm_texto(valor))

    def coincide(self, valor: str | None) -> bool:
        return self.codigo_de(valor) is not None

    def nombre_canonico(self, valor: str | None) -> str | None:
        codigo = self.codigo_de(valor)
        return PROVINCIAS[codigo] if codigo else None
