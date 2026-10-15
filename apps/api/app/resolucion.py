"""Resolución de los renglones de una lista a productos (EAN) — lógica pura.

Las dos consultas a la base (por EAN y por texto) se inyectan como funciones, así esto se
prueba con dobles sin DB. La implementación real está en `consultas.py`.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from decimal import Decimal

from .comparador import ItemResuelto, cantidad_json
from .csv_lista import ItemEntrada
from .busqueda import normalizar_consulta

# Umbral de «ambiguo» de la spec (0.35), reescalado: la spec pensaba en `similarity()`, cuyos
# valores para una coincidencia correcta contra descripciones largas rondan 0.3-0.5. Con
# `word_similarity` (que mide cuánto de la consulta está contenido en la descripción) la misma
# coincidencia da 0.6-0.9, y el texto sin sentido llega a 0.37, así que 0.35 resolvía basura (ver
# `busqueda.py`). 0.65 deja resueltos los casos claros y manda a «ambiguo» (el usuario elige entre
# hasta 3) los que les falta la marca o la variante.
UMBRAL_RESUELTO = 0.65
# Similitud mínima para que algo califique siquiera como candidato; por debajo es «no encontrado».
UMBRAL_CANDIDATO = 0.45
MAX_CANDIDATOS = 3
MIN_CARACTERES_Q = 2


@dataclass(frozen=True)
class Candidato:
    ean: str
    descripcion: str
    score: float


BuscarPorEan = Callable[[Sequence[str]], Mapping[str, str]]
BuscarPorTexto = Callable[[Sequence[str]], Mapping[str, Sequence[Candidato]]]


@dataclass
class Resolucion:
    resueltos: list[ItemResuelto] = field(default_factory=list)
    ambiguos: list[dict] = field(default_factory=list)
    no_encontrados: list[dict] = field(default_factory=list)

    def salida(self) -> dict:
        return {
            "resueltos": [
                {"ean": i.ean, "descripcion": i.descripcion, "cantidad": cantidad_json(i.cantidad)}
                for i in self.resueltos
            ],
            "ambiguos": self.ambiguos,
            "no_encontrados": self.no_encontrados,
        }


def resolver_entradas(
    entradas: Sequence[ItemEntrada],
    buscar_por_ean: BuscarPorEan,
    buscar_por_texto: BuscarPorTexto,
) -> Resolucion:
    """Clasifica cada renglón en resuelto / ambiguo / no encontrado.

    - EAN que existe -> resuelto.
    - EAN inexistente con descripción -> se busca por la descripción; sin descripción -> no encontrado.
    - Texto: mejor candidato >= UMBRAL_RESUELTO -> resuelto; algún candidato >= UMBRAL_CANDIDATO ->
      ambiguo (hasta 3); ninguno -> no encontrado.
    - Repetidos (mismo EAN, o mismo texto) suman cantidades. Se conserva el orden de aparición.
    """
    eans = list(dict.fromkeys(e.ean for e in entradas if e.ean))
    encontrados = buscar_por_ean(eans) if eans else {}

    def texto_de(e: ItemEntrada) -> str:
        return normalizar_consulta(e.q) if e.q else ""

    textos = list(
        dict.fromkeys(
            texto_de(e)
            for e in entradas
            if not (e.ean and e.ean in encontrados) and len(texto_de(e)) >= MIN_CARACTERES_Q
        )
    )
    candidatos = buscar_por_texto(textos) if textos else {}

    res = Resolucion()
    por_ean: dict[str, ItemResuelto] = {}
    ambiguos: dict[str, dict] = {}
    no_enc: dict[tuple[str | None, str | None], dict] = {}

    def sumar_resuelto(ean: str, descripcion: str, cantidad: Decimal) -> None:
        previo = por_ean.get(ean)
        por_ean[ean] = ItemResuelto(ean, descripcion, cantidad + (previo.cantidad if previo else 0))

    for e in entradas:
        if e.ean and e.ean in encontrados:
            sumar_resuelto(e.ean, encontrados[e.ean], e.cantidad)
            continue
        norm = texto_de(e)
        cands = list(candidatos.get(norm, ())) if len(norm) >= MIN_CARACTERES_Q else []
        cands = [c for c in cands if c.score >= UMBRAL_CANDIDATO]
        if cands and cands[0].score >= UMBRAL_RESUELTO:
            sumar_resuelto(cands[0].ean, cands[0].descripcion, e.cantidad)
        elif cands:
            previo = ambiguos.get(norm)
            if previo is None:
                ambiguos[norm] = {
                    "q": e.q,
                    "cantidad": e.cantidad,
                    "candidatos": [{"ean": c.ean, "descripcion": c.descripcion} for c in cands[:MAX_CANDIDATOS]],
                }
            else:
                previo["cantidad"] += e.cantidad
        else:
            clave = (e.ean, e.q)
            previo = no_enc.get(clave)
            if previo is None:
                no_enc[clave] = {"ean": e.ean, "q": e.q, "cantidad": e.cantidad}
            else:
                previo["cantidad"] += e.cantidad

    res.resueltos = list(por_ean.values())
    res.ambiguos = [{**a, "cantidad": cantidad_json(a["cantidad"])} for a in ambiguos.values()]
    res.no_encontrados = [{**n, "cantidad": cantidad_json(n["cantidad"])} for n in no_enc.values()]
    return res


__all__ = ["Candidato", "Resolucion", "resolver_entradas", "UMBRAL_RESUELTO", "UMBRAL_CANDIDATO", "MAX_CANDIDATOS"]
