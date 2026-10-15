"""Búsqueda de productos por texto: decisión de métrica y umbrales.

Probado con datos reales de SEPA (descripciones largas tipo «MERMELADA DE DURAZNO EMETH POTE
X 420 GRS»): `similarity()` pura rinde mal con consultas cortas contra descripciones largas
(«mermelada» vs una descripción de 35 caracteres da ~0.25-0.31, o sea justo por debajo/encima
del umbral de 0.2 según el largo). En cambio `word_similarity(q, descripcion)` mide qué parte de
la consulta está contenida en la descripción: «mermelada» da 1.0 contra cualquier descripción
que la tenga, y tolera typos («mermelda» ~0.67, «yerva mate» ~0.57).

Decisión:
  * filtro: operador `<%` (word_similarity) -> usa el índice GIN `gin_trgm_ops` de
    `productos.descripcion`. El umbral se fija con `set_config('pg_trgm.word_similarity_threshold',
    ..., true)` (local a la transacción) porque los operadores no aceptan el umbral como argumento.
  * orden: word_similarity desc y, a igualdad (muy común: todo lo que contiene la palabra da
    1.0), `similarity` desc, que favorece a la descripción más corta/parecida; luego alfabético.
  * el piso de ruido de word_similarity entre palabras sin relación ronda 0.25-0.37, por eso el
    umbral de búsqueda es 0.4 (no el 0.2 de la spec, que era para `similarity` pura).
  * la consulta se normaliza (minúsculas, sin tildes, sin palabras vacías): casi todas las
    descripciones de SEPA vienen sin tildes y las pocas con tilde/ñ igual matchean por los demás
    trigramas.

Escala de `word_similarity` medida contra la base real (39.930 productos, Salta): una consulta
descriptiva con el producto en el catálogo («Aceite girasol Cocinero 900ml») da 0.7-0.9; con la
marca o la variante ausentes («Papel higiénico Elite 4 rollos», «Harina 000 Pureza») 0.6-0.65;
palabras sueltas que están en la descripción dan 1.0; texto sin sentido 0.3-0.4. Los umbrales de
resolución de listas (`resolucion.py`) salen de ahí.
"""

from __future__ import annotations

import re

from .textos import normalizar

UMBRAL_BUSQUEDA = 0.40  # /productos
MIN_CARACTERES = 2

# Palabras vacías que se sacan de la consulta: «nada de nada» le daba 0.88 contra «MERMELADA DE
# NARANJA» solo por los trigramas de «de». Se dejan «con» y «sin» (cambian el producto).
_STOPWORDS = frozenset("de del la las el los lo y e o u para a al en un una por".split())

# EAN «puro» (8 a 14 dígitos) o código interno de cadena que arma el ETL: INT-<id_comercio>-<codigo>
_RE_EAN = re.compile(r"[0-9]{8,14}")
_RE_INTERNO = re.compile(r"INT-[0-9A-Za-z]+-[^\s]+", re.IGNORECASE)


def es_busqueda_por_ean(q: str) -> bool:
    return bool(_RE_EAN.fullmatch(q) or _RE_INTERNO.fullmatch(q))


def normalizar_consulta(q: str) -> str:
    """Texto que se le pasa a pg_trgm: minúsculas, sin tildes, sin palabras vacías ni repetidas.

    Si todo eran palabras vacías («de la») se devuelve el texto normalizado tal cual.
    """
    base = normalizar(q)
    tokens = [t for t in dict.fromkeys(base.split()) if t not in _STOPWORDS]
    return " ".join(tokens) or base
