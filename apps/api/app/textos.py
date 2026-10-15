"""Normalización de texto compartida (consultas de búsqueda, localidades, encabezados)."""

from __future__ import annotations

import re
import unicodedata


def sin_tildes(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", texto) if not unicodedata.combining(c))


def normalizar(texto: str) -> str:
    """minúsculas, sin tildes (ñ -> n), espacios colapsados y recortados."""
    return re.sub(r"\s+", " ", sin_tildes(texto).lower()).strip()
