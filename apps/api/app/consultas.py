"""Todas las consultas a la base (solo lectura) de la API."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy import Numeric, Select, case, desc, func, literal, select, text
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from .busqueda import MIN_CARACTERES, UMBRAL_BUSQUEDA, es_busqueda_por_ean, normalizar_consulta
from .comparador import Oferta, dinero
from .config import get_settings
from .models import Comercio, Precio, Producto, Sucursal
from .promos import elegir_precio, parsear_vigencia, promo_ignorada
from .resolucion import MAX_CANDIDATOS, UMBRAL_CANDIDATO, Candidato
from .textos import normalizar
from .tiendas import resolver_tienda

_ACENTOS = "áéíóúüñÁÉÍÓÚÜÑ"
_SIN_ACENTOS = "aeiouunAEIOUUN"


# --------------------------------------------------------------------------------------
# Fragmentos SQL reutilizables
# --------------------------------------------------------------------------------------
def _valido(col: ColumnElement) -> ColumnElement:
    """Un precio <= 0 no es un precio: se trata como NULL."""
    return case((col > 0, col), else_=None)


MEJOR_PRECIO = func.least(
    _valido(Precio.precio_lista),
    _valido(Precio.precio_promo1),
    _valido(Precio.precio_promo2),
    type_=Numeric(12, 2),
)  # LEAST ignora los NULL; devuelve NULL solo si todos lo son.

BANDERA = func.coalesce(Comercio.bandera, Comercio.razon_social, Sucursal.id_bandera)


def _norm_sql(col: ColumnElement) -> ColumnElement:
    """minúsculas + sin tildes + recortado, para comparar texto sin distinguir mayúsculas/tildes."""
    return func.lower(func.btrim(func.translate(col, _ACENTOS, _SIN_ACENTOS)))


def _en_provincia() -> ColumnElement:
    return _norm_sql(Sucursal.provincia).in_(get_settings().provincia_alias)


def _precios_join(stmt: Select) -> Select:
    return stmt.select_from(Precio).join(Sucursal, Sucursal.id == Precio.sucursal_id).join(
        Comercio,
        (Comercio.id_comercio == Sucursal.id_comercio) & (Comercio.id_bandera == Sucursal.id_bandera),
    )


def _filtro_localidad(stmt: Select, localidad: str | None) -> Select:
    if localidad and localidad.strip():
        stmt = stmt.where(_norm_sql(Sucursal.localidad) == normalizar(localidad))
    return stmt


def _set_umbral(session: Session, umbral: float) -> None:
    session.execute(select(func.set_config("pg_trgm.word_similarity_threshold", str(umbral), True)))


# --------------------------------------------------------------------------------------
# Fechas
# --------------------------------------------------------------------------------------
def ultima_fecha(session: Session) -> date | None:
    """Última `fecha` con precios cargados: es la «fecha vigente» de TODA la API.

    Es el `max(fecha)` global a propósito. El ETL carga por cadena (una transacción cada una), así que
    mientras corre —o si una cadena falla— la fecha más nueva puede tener solo parte de las cadenas, y
    eso es lo que ve la API. Se acepta porque la política es «pisar»: la corrida deja un único día en
    la base y el ETL limpia los anteriores, de modo que no queda una fecha vieja completa a la cual
    volver; con otra política habría que elegir la última fecha con `etl_runs.estado = 'ok'` o la que
    tenga todas las banderas de la anterior. Quien necesite otro día puede pasar `?fecha=`.
    """
    return session.execute(select(func.max(Precio.fecha))).scalar()


def fecha_vigente(session: Session, fecha: date | None) -> date | None:
    return fecha if fecha is not None else ultima_fecha(session)


# --------------------------------------------------------------------------------------
# Productos
# --------------------------------------------------------------------------------------
def producto_por_ean(session: Session, ean: str) -> Producto | None:
    return session.get(Producto, ean)


def mejores_precios(
    session: Session, eans: Sequence[str], fecha: date | None, hoy: date
) -> dict[str, dict[str, Any]]:
    """Mejor precio de cada EAN (entre todas las sucursales de la provincia) en UNA query.

    Se traen las filas de todos los EANs juntos (≤ 100 productos × las sucursales de la provincia)
    y el mínimo se saca en Python: así se ignoran las promos vencidas (la vigencia viene en el
    texto de la leyenda, no en una columna).
    """
    if not eans or fecha is None:
        return {}
    stmt = _precios_join(
        select(
            Precio.ean,
            Precio.sucursal_id,
            BANDERA.label("bandera"),
            Precio.precio_lista,
            Precio.precio_promo1,
            Precio.promo1_desc,
            Precio.precio_promo2,
            Precio.promo2_desc,
        )
    ).where(
        Precio.fecha == fecha,
        Precio.ean.in_(list(eans)),
        MEJOR_PRECIO.is_not(None),
        _en_provincia(),
    ).order_by(Precio.ean, Precio.sucursal_id)
    resultado: dict[str, dict[str, Any]] = {}
    for r in session.execute(stmt):
        elegido = elegir_precio(
            r.precio_lista, r.precio_promo1, r.promo1_desc, r.precio_promo2, r.promo2_desc, hoy=hoy
        )
        if elegido is None:
            continue
        previo = resultado.get(r.ean)
        if previo is None or dinero(elegido.precio) < previo["precio"]:  # empate: gana la sucursal de menor id
            resultado[r.ean] = {
                "precio": dinero(elegido.precio),
                "bandera": r.bandera,
                "sucursal_id": r.sucursal_id,
                "es_promo": elegido.es_promo,
            }
    return resultado


def buscar_productos(
    session: Session, q: str, limit: int, fecha: date | None, hoy: date
) -> list[dict[str, Any]]:
    """Productos por EAN exacto o por texto (ver `busqueda.py`), con su mejor precio vigente."""
    q = q.strip()
    if not q:
        return []
    if es_busqueda_por_ean(q):
        # Los códigos internos los guarda el ETL con el prefijo en mayúsculas: INT-<comercio>-<codigo>.
        ean = "INT-" + q[4:] if q[:4].upper() == "INT-" else q
        productos = session.execute(select(Producto).where(Producto.ean == ean)).scalars().all()
    else:
        qn = normalizar_consulta(q)
        if len(qn) < MIN_CARACTERES:
            return []
        _set_umbral(session, UMBRAL_BUSQUEDA)
        stmt = (
            select(Producto)
            .where(literal(qn).op("<%")(Producto.descripcion))
            .order_by(
                desc(func.word_similarity(qn, Producto.descripcion)),
                desc(func.similarity(Producto.descripcion, qn)),
                Producto.descripcion,
                Producto.ean,
            )
            .limit(limit)
        )
        productos = session.execute(stmt).scalars().all()

    mejores = mejores_precios(session, [p.ean for p in productos], fecha, hoy)
    return [
        {
            "ean": p.ean,
            "descripcion": p.descripcion,
            "marca": p.marca,
            "presentacion": p.presentacion,
            "ean_valido": p.ean_valido if p.ean_valido is not None else True,
            "mejor_precio": mejores.get(p.ean),
        }
        for p in productos
    ]


def descripciones_por_ean(session: Session, eans: Sequence[str]) -> dict[str, str]:
    if not eans:
        return {}
    filas = session.execute(select(Producto.ean, Producto.descripcion).where(Producto.ean.in_(list(eans))))
    return {ean: desc_ for ean, desc_ in filas}


def candidatos_por_texto(session: Session, textos: Sequence[str], fecha: date | None) -> dict[str, list[Candidato]]:
    """Top-3 de productos por cada texto, en UNA sola query (LATERAL + índice GIN).

    Cada texto ya viene normalizado (`busqueda.normalizar_consulta`). Ver `busqueda.py` por qué `<%`.
    Solo cuentan productos con precio en la `fecha` vigente (uno sin precios no se puede
    comparar) y, a igual similitud, gana el que está en más sucursales: para comparar precios
    conviene resolver «leche entera» a la leche que venden casi todos, no a la más corta.
    """
    if not textos or fecha is None:
        return {}
    _set_umbral(session, UMBRAL_CANDIDATO)
    filas = session.execute(
        text(
            """
            SELECT t.q, c.ean, c.descripcion, c.score
            FROM unnest(CAST(:textos AS text[])) AS t(q)
            CROSS JOIN LATERAL (
                SELECT p.ean, p.descripcion,
                       word_similarity(t.q, p.descripcion) AS score,
                       similarity(p.descripcion, t.q) AS sim,
                       n.sucursales
                FROM productos p
                CROSS JOIN LATERAL (
                    SELECT count(*) AS sucursales FROM precios pr
                    WHERE pr.fecha = :fecha AND pr.ean = p.ean
                ) n
                WHERE t.q <% p.descripcion AND n.sucursales > 0
                ORDER BY score DESC, n.sucursales DESC, sim DESC, p.ean
                LIMIT :n
            ) c
            ORDER BY t.q, c.score DESC, c.sucursales DESC, c.sim DESC, c.ean
            """
        ),
        {"textos": list(textos), "fecha": fecha, "n": MAX_CANDIDATOS},
    )
    resultado: dict[str, list[Candidato]] = {}
    for q, ean, descripcion, score in filas:
        resultado.setdefault(q, []).append(Candidato(ean, descripcion, float(score)))
    return resultado


# --------------------------------------------------------------------------------------
# Sucursales y precios
# --------------------------------------------------------------------------------------
def listar_sucursales(session: Session, localidad: str | None) -> list[dict[str, Any]]:
    stmt = (
        select(Sucursal, BANDERA.label("bandera"), Comercio.url.label("url_comercio"))
        .join(
            Comercio,
            (Comercio.id_comercio == Sucursal.id_comercio) & (Comercio.id_bandera == Sucursal.id_bandera),
        )
        .where(_en_provincia())
        .order_by(BANDERA, Sucursal.localidad, Sucursal.nombre, Sucursal.id)
    )
    stmt = _filtro_localidad(stmt, localidad)
    return [
        {
            "id": s.id,
            "bandera": bandera,
            "nombre": s.nombre,
            "tipo": s.tipo,
            "direccion": s.direccion,
            "localidad": s.localidad,
            "lat": s.lat,
            "lng": s.lng,
            "tienda_online_url": resolver_tienda(bandera, url),
        }
        for s, bandera, url in session.execute(stmt)
    ]


def precios_de_producto(
    session: Session, ean: str, fecha: date | None, localidad: str | None, hoy: date
) -> list[dict[str, Any]]:
    """Precios de un EAN por sucursal, del más barato al más caro.

    Las promos vencidas (fecha «hasta» anterior a `hoy`) o con una condición absurda se tratan
    como si no existieran: no entran en `mejor_precio` y no se muestran. Cada promo trae su
    vencimiento (`promoN_hasta`). `mejor_precio` es el precio de UNA unidad: una promo que exige
    llevar 2 («Llevando 2 unidades», «3X2», «2DO AL 50%») no entra, aunque se sigue mostrando
    en `precio_promoN`/`promoN_desc` para que el cliente vea la condición.
    """
    if fecha is None:
        return []
    stmt = _precios_join(
        select(
            Sucursal,
            BANDERA.label("bandera"),
            Comercio.url.label("url_comercio"),
            Precio.precio_lista,
            Precio.precio_promo1,
            Precio.promo1_desc,
            Precio.precio_promo2,
            Precio.promo2_desc,
        )
    ).where(
        Precio.fecha == fecha,
        Precio.ean == ean,
        MEJOR_PRECIO.is_not(None),
        _en_provincia(),
    )
    stmt = _filtro_localidad(stmt, localidad)

    def dec(v: Decimal | None) -> float | None:
        return dinero(v) if v is not None else None

    filas = []
    for r in session.execute(stmt):
        elegido = elegir_precio(
            r.precio_lista, r.precio_promo1, r.promo1_desc, r.precio_promo2, r.promo2_desc, hoy=hoy
        )
        if elegido is None:
            continue
        vigente1 = r.precio_promo1 is not None and not promo_ignorada(r.promo1_desc, hoy)
        vigente2 = r.precio_promo2 is not None and not promo_ignorada(r.promo2_desc, hoy)
        s = r.Sucursal
        filas.append(
            {
                "sucursal": {
                    "id": s.id,
                    "bandera": r.bandera,
                    "nombre": s.nombre,
                    "direccion": s.direccion,
                    "localidad": s.localidad,
                    "lat": s.lat,
                    "lng": s.lng,
                    "tienda_online_url": resolver_tienda(r.bandera, r.url_comercio),
                },
                "precio_lista": dec(r.precio_lista),
                "precio_promo1": dec(r.precio_promo1) if vigente1 else None,
                "promo1_desc": r.promo1_desc if vigente1 else None,
                "promo1_hasta": parsear_vigencia(r.promo1_desc) if vigente1 else None,
                "precio_promo2": dec(r.precio_promo2) if vigente2 else None,
                "promo2_desc": r.promo2_desc if vigente2 else None,
                "promo2_hasta": parsear_vigencia(r.promo2_desc) if vigente2 else None,
                "mejor_precio": dinero(elegido.precio),
                "es_promo": elegido.es_promo,
            }
        )
    filas.sort(key=lambda f: (f["mejor_precio"], f["sucursal"]["id"]))
    return filas


def ofertas_de_lista(
    session: Session,
    eans: Sequence[str],
    fecha: date | None,
    localidad: str | None,
    hoy: date,
    incluir_promos: bool = True,
    cantidades: Mapping[str, Decimal] | None = None,
) -> tuple[list[Oferta], dict[str, dict[str, Any]]]:
    """Ofertas (precio unitario a usar por EAN y sucursal) y la info de las sucursales involucradas.

    Reglas de precio en `promos.elegir_precio`: promos vencidas ignoradas, promos por cantidad
    («Llevando 2 unidades») solo si `cantidades[ean]` llega al mínimo, y `incluir_promos=False`
    usa el precio de lista.
    """
    if not eans or fecha is None:
        return [], {}
    stmt = _precios_join(
        select(
            Precio.ean,
            Precio.sucursal_id,
            Precio.precio_lista,
            Precio.precio_promo1,
            Precio.promo1_desc,
            Precio.precio_promo2,
            Precio.promo2_desc,
            Sucursal.nombre,
            Sucursal.direccion,
            Sucursal.localidad,
            BANDERA.label("bandera"),
            Comercio.url.label("url_comercio"),
        )
    ).where(
        Precio.fecha == fecha,
        Precio.ean.in_(list(eans)),
        MEJOR_PRECIO.is_not(None),
        _en_provincia(),
    )
    stmt = _filtro_localidad(stmt, localidad)

    ofertas: list[Oferta] = []
    sucursales: dict[str, dict[str, Any]] = {}
    for r in session.execute(stmt):
        elegido = elegir_precio(
            r.precio_lista, r.precio_promo1, r.promo1_desc, r.precio_promo2, r.promo2_desc,
            hoy=hoy, incluir_promos=incluir_promos, cantidad=(cantidades or {}).get(r.ean, Decimal(1)),
        )
        if elegido is None:
            continue
        ofertas.append(
            Oferta(r.ean, r.sucursal_id, elegido.precio, elegido.es_promo, elegido.promo_desc, elegido.promo_hasta)
        )
        if r.sucursal_id not in sucursales:
            sucursales[r.sucursal_id] = {
                "id": r.sucursal_id,
                "bandera": r.bandera,
                "nombre": r.nombre,
                "direccion": r.direccion,
                "localidad": r.localidad,
                "tienda_online_url": resolver_tienda(r.bandera, r.url_comercio),
            }
    return ofertas, sucursales
