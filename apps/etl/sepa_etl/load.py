"""Carga del ZIP diario a Postgres: filtro por provincia, streaming y upserts que «pisan» los precios vigentes."""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Callable

import psycopg

from . import config
from .download import leer_meta
from .normalize import (
    PROVINCIAS,
    FiltroProvincia,
    ean_valido,
    limpiar_ean,
    norm_texto,
    parse_coord,
    parse_precio,
)
from .parse import TIPOS_ARCHIVO, Cadena, LectorCsv, contar_cadenas, iter_cadenas
from .schema import Mapa

log = logging.getLogger("sepa_etl")

# Cajas (lat_min, lat_max, lng_min, lng_max) para descartar sucursales con coordenadas imposibles para la
# provincia declarada. La fuente trae errores (p. ej. locales Maxi de Escobar y Pinamar marcados como Salta).
# Solo hay caja para las provincias listadas; para el resto no se aplica el chequeo.
CAJAS_PROVINCIA: dict[str, tuple[float, float, float, float]] = {
    "AR-A": (-26.5, -21.9, -68.8, -62.1),
}

_MINUSCULAS = {"de", "del", "la", "las", "los", "el", "y", "e", "en"}


# ---------------------------------------------------------------- helpers de texto

def bonito(texto: str) -> str:
    """'SAN RAMON DE LA NUEVA ORAN' → 'San Ramon de la Nueva Oran' (solo si viene todo en mayúsculas)."""
    texto = texto.strip()
    if not texto or not texto.isupper():
        return texto
    palabras = texto.lower().split()
    return " ".join(p if (i and p in _MINUSCULAS) else p.capitalize() for i, p in enumerate(palabras))


# La fuente carga la misma localidad de varias formas; se unifican para que el filtro por localidad sirva.
_ALIAS_LOCALIDAD = [
    (re.compile(r"^(ciudad de salta|salta capital|capital)$"), "Salta"),
    (re.compile(r"casta.{0,6}ares"), "Salta"),  # barrio de la capital; en la fuente el «ñ» viene roto (U+FFFD)
    (re.compile(r"^(oran|san ramon de la nueva oran)$"), "Orán"),
]


def canonizar_localidad(localidad: str) -> str:
    clave = norm_texto(localidad)
    for patron, canonica in _ALIAS_LOCALIDAD:
        if patron.search(clave):
            return canonica
    return localidad


def normalizar_url(url: str) -> str | None:
    url = url.strip()
    if not url:
        return None
    if "://" not in url:
        url = "https://" + url
    esquema, _, resto = url.partition("://")
    host, sep, ruta = resto.partition("/")
    return f"{esquema.lower()}://{host.lower()}{sep}{ruta}".rstrip("/")


def codigo_producto(mapa: Mapa, fila: dict[str, str]) -> tuple[str, bool]:
    """(código, es_ean).

    En los datos reales `productos_ean` es un flag (1 = el código es un EAN, 0 = código interno de la cadena)
    y el código vive en `id_producto`. Si la columna no es un flag (formato anterior/alternativo), se usa tal cual.
    """
    flag = mapa.get(fila, "ean").strip()
    id_producto = mapa.get(fila, "id_producto")
    if mapa.columnas.get("id_producto") and flag in ("0", "1"):
        return limpiar_ean(id_producto), flag == "1"
    return limpiar_ean(flag or id_producto), True


def presentacion(mapa: Mapa, fila: dict[str, str]) -> str | None:
    cantidad = mapa.get(fila, "cantidad").strip()
    unidad = mapa.get(fila, "unidad").strip()
    texto = f"{cantidad} {unidad}".strip()
    return texto or None


# ---------------------------------------------------------------- estadísticas

@dataclass
class EstadCadena:
    nombre: str
    sucursales_leidas: int = 0
    sucursales_ok: int = 0
    sucursales_inconsistentes: int = 0
    productos_leidos: int = 0
    filtradas: int = 0
    descartadas_parseo: int = 0
    sin_precio: int = 0
    sin_codigo: int = 0
    duplicadas: int = 0  # mismo producto en la misma sucursal más de una vez: gana la primera fila
    filas_nuevas: int = 0
    filas_actualizadas: int = 0  # ya existía ese precio (misma fecha) pero con otros valores
    purgadas: int = 0  # precios de fechas viejas borrados de las sucursales de esta cadena
    error: str | None = None
    # Defecto de la fuente que no deja precios viejos sin actualizar (p. ej. sub-ZIP vacío de una cadena que nunca cargamos).
    advertencia: str | None = None

    @property
    def filas_escritas(self) -> int:
        return self.filas_nuevas + self.filas_actualizadas

    def linea(self) -> str:
        return (
            f"{self.nombre}: sucursales {self.sucursales_ok}/{self.sucursales_leidas} · "
            f"filas leídas {self.productos_leidos}, filtradas {self.filtradas}, descartadas {self.descartadas_parseo} "
            f"(sin precio {self.sin_precio}, sin código {self.sin_codigo}, duplicadas {self.duplicadas}) · "
            f"precios nuevos {self.filas_nuevas}, actualizados {self.filas_actualizadas}, purgados {self.purgadas}"
        )


@dataclass
class Resumen:
    fecha: date
    cadenas: list[EstadCadena] = field(default_factory=list)
    # Filas borradas por la limpieza de huérfanos ({'productos': n, 'sucursales': n, 'comercios': n});
    # None si no corrió (hubo cadenas con error).
    huerfanos: dict[str, int] | None = None

    @property
    def filas_nuevas(self) -> int:
        return sum(c.filas_nuevas for c in self.cadenas)

    @property
    def filas_actualizadas(self) -> int:
        return sum(c.filas_actualizadas for c in self.cadenas)

    @property
    def filas_escritas(self) -> int:
        return self.filas_nuevas + self.filas_actualizadas

    @property
    def precios_purgados(self) -> int:
        return sum(c.purgadas for c in self.cadenas)

    @property
    def cadenas_con_error(self) -> list[EstadCadena]:
        return [c for c in self.cadenas if c.error]

    @property
    def cadenas_con_advertencia(self) -> list[EstadCadena]:
        return [c for c in self.cadenas if c.advertencia]


# ---------------------------------------------------------------- SQL

SQL_STAGING = (
    """CREATE TEMP TABLE IF NOT EXISTS stg_productos (
         ean TEXT, descripcion TEXT, marca TEXT, presentacion TEXT, ean_valido BOOLEAN)""",
    """CREATE TEMP TABLE IF NOT EXISTS stg_precios (
         fecha DATE, ean TEXT, sucursal_id TEXT,
         precio_lista NUMERIC(12,2), precio_promo1 NUMERIC(12,2), promo1_desc TEXT,
         precio_promo2 NUMERIC(12,2), promo2_desc TEXT)""",
)

SQL_UPSERT_COMERCIO = """
INSERT INTO comercios (id_comercio, id_bandera, razon_social, bandera, url)
VALUES (%s, %s, %s, %s, %s)
ON CONFLICT (id_comercio, id_bandera) DO UPDATE SET
  razon_social = COALESCE(EXCLUDED.razon_social, comercios.razon_social),
  bandera      = COALESCE(EXCLUDED.bandera, comercios.bandera),
  url          = COALESCE(EXCLUDED.url, comercios.url)
"""

SQL_UPSERT_SUCURSAL = """
INSERT INTO sucursales (id, id_comercio, id_bandera, nombre, tipo, provincia, localidad, direccion, lat, lng)
VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre, tipo = EXCLUDED.tipo, provincia = EXCLUDED.provincia,
  localidad = EXCLUDED.localidad, direccion = EXCLUDED.direccion, lat = EXCLUDED.lat, lng = EXCLUDED.lng
"""

# Dentro de un lote se deduplica por EAN (gana la descripción más larga); contra lo ya cargado, también.
SQL_UPSERT_PRODUCTOS = """
INSERT INTO productos (ean, descripcion, marca, presentacion, ean_valido)
SELECT DISTINCT ON (ean) ean, descripcion, marca, presentacion, ean_valido
FROM stg_productos
ORDER BY ean, length(descripcion) DESC
ON CONFLICT (ean) DO UPDATE SET
  descripcion  = EXCLUDED.descripcion,
  marca        = COALESCE(productos.marca, EXCLUDED.marca),
  presentacion = COALESCE(productos.presentacion, EXCLUDED.presentacion)
WHERE length(EXCLUDED.descripcion) > length(productos.descripcion)
   OR (productos.marca IS NULL AND EXCLUDED.marca IS NOT NULL)
   OR (productos.presentacion IS NULL AND EXCLUDED.presentacion IS NOT NULL)
"""

# Los precios se «pisan»: si ya hay uno para (fecha, ean, sucursal) se actualiza, pero solo si cambió algo.
# `xmax = 0` distingue la fila insertada de la actualizada; las idénticas no se reescriben ni se devuelven.
# Postgres no deja leer columnas de sistema a través de la tabla particionada, así que se inserta directo en la
# partición del mes ({tabla}, ver `nombre_particion`): todas las filas de una corrida tienen la misma fecha.
SQL_INSERT_PRECIOS = """
INSERT INTO {tabla} AS precios (fecha, ean, sucursal_id, precio_lista, precio_promo1, promo1_desc, precio_promo2, promo2_desc)
SELECT fecha, ean, sucursal_id, precio_lista, precio_promo1, promo1_desc, precio_promo2, promo2_desc
FROM stg_precios
ON CONFLICT (fecha, ean, sucursal_id) DO UPDATE SET
  precio_lista  = EXCLUDED.precio_lista,
  precio_promo1 = EXCLUDED.precio_promo1,
  promo1_desc   = EXCLUDED.promo1_desc,
  precio_promo2 = EXCLUDED.precio_promo2,
  promo2_desc   = EXCLUDED.promo2_desc
WHERE (precios.precio_lista, precios.precio_promo1, precios.promo1_desc, precios.precio_promo2, precios.promo2_desc)
      IS DISTINCT FROM
      (EXCLUDED.precio_lista, EXCLUDED.precio_promo1, EXCLUDED.promo1_desc, EXCLUDED.precio_promo2, EXCLUDED.promo2_desc)
RETURNING (xmax = 0) AS nueva
"""

# Retención: precios anteriores a la ventana, de todas las sucursales (vengan o no en el archivo) de la cadena.
SQL_PURGAR_PRECIOS = """
DELETE FROM precios
WHERE fecha < %s
  AND sucursal_id IN (SELECT id FROM sucursales WHERE id_comercio = ANY(%s))
"""

# Huérfanos, en orden inverso a las FKs: primero lo que cuelga de `precios`, al final los comercios.
SQL_HUERFANOS = (
    ("productos", "DELETE FROM productos p WHERE NOT EXISTS (SELECT 1 FROM precios WHERE ean = p.ean)"),
    ("sucursales", "DELETE FROM sucursales s WHERE NOT EXISTS (SELECT 1 FROM precios WHERE sucursal_id = s.id)"),
    (
        "comercios",
        "DELETE FROM comercios c WHERE NOT EXISTS "
        "(SELECT 1 FROM sucursales s WHERE s.id_comercio = c.id_comercio AND s.id_bandera = c.id_bandera)",
    ),
)

# Migración idempotente de `etl_runs` para bases creadas con el esquema anterior.
SQL_ESQUEMA_ETL_RUNS = (
    "ALTER TABLE etl_runs ADD COLUMN IF NOT EXISTS origen TEXT",
    "ALTER TABLE etl_runs ADD COLUMN IF NOT EXISTS finalizado_en TIMESTAMPTZ",
)


def nombre_particion(fecha: date) -> str:
    return f"precios_{fecha.year}_{fecha.month:02d}"


def asegurar_particion(conn: psycopg.Connection, fecha: date) -> str:
    """Crea la partición mensual de `precios` si falta."""
    inicio = fecha.replace(day=1)
    fin = date(inicio.year + (inicio.month == 12), inicio.month % 12 + 1, 1)
    nombre = nombre_particion(fecha)
    conn.execute(
        f"CREATE TABLE IF NOT EXISTS {nombre} PARTITION OF precios "
        f"FOR VALUES FROM ('{inicio.isoformat()}') TO ('{fin.isoformat()}')"
    )
    return nombre


def asegurar_esquema(conn: psycopg.Connection) -> None:
    """Agrega a `etl_runs` las columnas que usa la corrida diaria (`origen`, `finalizado_en`) si faltan."""
    with conn.transaction():
        for ddl in SQL_ESQUEMA_ETL_RUNS:
            conn.execute(ddl)


def _volcar(cur: psycopg.Cursor, tabla: str, productos: list[tuple], precios: list[tuple]) -> tuple[int, int]:
    """Vuelca un lote vía COPY a tablas temporales y los upsertea. Devuelve (precios nuevos, precios actualizados)."""
    if not precios:
        return 0, 0
    cur.execute("TRUNCATE stg_productos, stg_precios")
    with cur.copy("COPY stg_productos (ean, descripcion, marca, presentacion, ean_valido) FROM STDIN") as cp:
        for fila in productos:
            cp.write_row(fila)
    with cur.copy(
        "COPY stg_precios (fecha, ean, sucursal_id, precio_lista, precio_promo1, promo1_desc, "
        "precio_promo2, promo2_desc) FROM STDIN"
    ) as cp:
        for fila in precios:
            cp.write_row(fila)
    cur.execute(SQL_UPSERT_PRODUCTOS)
    cur.execute(SQL_INSERT_PRECIOS.format(tabla=tabla))
    nuevas = sum(1 for (nueva,) in cur.fetchall() if nueva)
    return nuevas, cur.rowcount - nuevas


# ---------------------------------------------------------------- carga por cadena

def _sucursal_coherente(codigo_prov: str, localidad: str, lat: float | None, lng: float | None) -> bool:
    caja = CAJAS_PROVINCIA.get(codigo_prov)
    if caja and lat is not None and lng is not None:
        lat_min, lat_max, lng_min, lng_max = caja
        if not (lat_min <= lat <= lat_max and lng_min <= lng <= lng_max):
            return False
    # Localidad que es, literalmente, el nombre de OTRA provincia (p. ej. «Jujuy» bajo Salta).
    nloc = norm_texto(localidad)
    for codigo, nombre in PROVINCIAS.items():
        if codigo != codigo_prov and nloc == norm_texto(nombre):
            return False
    return True


def _leer_comercios(cadena: Cadena) -> dict[tuple[str, str], tuple[str | None, str | None, str | None]]:
    comercios: dict[tuple[str, str], tuple[str | None, str | None, str | None]] = {}
    with cadena.abrir("comercio") as fp:
        lector = LectorCsv(fp)
        mapa = Mapa("comercio", lector.info.encabezados)
        if mapa.obligatorios_faltantes:
            raise ValueError(f"comercio.csv: columnas obligatorias sin mapear {mapa.obligatorios_faltantes}")
        for fila in lector.filas():
            clave = (mapa.get(fila, "id_comercio"), mapa.get(fila, "id_bandera"))
            if not all(clave):
                continue
            comercios[clave] = (
                mapa.get(fila, "razon_social") or None,
                mapa.get(fila, "bandera") or None,
                normalizar_url(mapa.get(fila, "url")),
            )
    return comercios


def _leer_sucursales(cadena: Cadena, filtro: FiltroProvincia, est: EstadCadena) -> dict[tuple[str, str, str], tuple]:
    """Sucursales que pasan el filtro de provincia: {(id_comercio, id_bandera, id_sucursal): fila_para_insertar}."""
    validas: dict[tuple[str, str, str], tuple] = {}
    with cadena.abrir("sucursales") as fp:
        lector = LectorCsv(fp)
        mapa = Mapa("sucursales", lector.info.encabezados)
        if mapa.obligatorios_faltantes:
            raise ValueError(f"sucursales.csv: columnas obligatorias sin mapear {mapa.obligatorios_faltantes}")
        for fila in lector.filas():
            est.sucursales_leidas += 1
            codigo_prov = filtro.codigo_de(mapa.get(fila, "provincia"))
            if not codigo_prov:
                continue
            ic, ib, is_ = (mapa.get(fila, c) for c in ("id_comercio", "id_bandera", "id_sucursal"))
            if not (ic and ib and is_):
                continue
            localidad = canonizar_localidad(bonito(mapa.get(fila, "localidad")))
            lat = parse_coord(mapa.get(fila, "lat"), 90)
            lng = parse_coord(mapa.get(fila, "lng"), 180)
            if not _sucursal_coherente(codigo_prov, localidad, lat, lng):
                est.sucursales_inconsistentes += 1
                log.warning(
                    "  sucursal descartada por datos inconsistentes: %s-%s-%s %s (%s, lat=%s lng=%s)",
                    ic, ib, is_, mapa.get(fila, "nombre"), localidad, lat, lng,
                )
                continue
            direccion = mapa.get(fila, "direccion")
            if not direccion:
                numero = mapa.get(fila, "numero")
                direccion = " ".join(p for p in (mapa.get(fila, "calle"), "" if numero in ("", "0") else numero) if p)
            validas[(ic, ib, is_)] = (
                f"{ic}-{ib}-{is_}", ic, ib,
                bonito(mapa.get(fila, "nombre")) or None,
                mapa.get(fila, "tipo") or None,
                PROVINCIAS[codigo_prov],
                localidad or None,
                bonito(direccion) or None,
                lat, lng,
            )
    est.sucursales_ok = len(validas)
    return validas


def _cargar_productos(
    conn: psycopg.Connection,
    cadena: Cadena,
    sucursales: dict[tuple[str, str, str], tuple],
    fecha: date,
    batch_size: int,
    est: EstadCadena,
) -> None:
    """Recorre productos.csv en streaming; solo se insertan precios de sucursales que pasaron el filtro."""
    productos: dict[str, tuple] = {}
    precios: list[tuple] = []
    # ON CONFLICT DO UPDATE no admite la misma clave dos veces en un lote: los repetidos se descartan desde acá.
    vistos: set[tuple[str, str]] = set()
    tabla = nombre_particion(fecha)
    with cadena.abrir("productos") as fp, conn.cursor() as cur:
        lector = LectorCsv(fp)
        mapa = Mapa("productos", lector.info.encabezados)
        if mapa.obligatorios_faltantes:
            raise ValueError(f"productos.csv: columnas obligatorias sin mapear {mapa.obligatorios_faltantes}")

        def volcar() -> None:
            nuevas, actualizadas = _volcar(cur, tabla, list(productos.values()), precios)
            est.filas_nuevas += nuevas
            est.filas_actualizadas += actualizadas
            productos.clear()
            precios.clear()

        for fila in lector.filas():
            est.productos_leidos += 1
            clave = (mapa.get(fila, "id_comercio"), mapa.get(fila, "id_bandera"), mapa.get(fila, "id_sucursal"))
            if clave not in sucursales:
                est.filtradas += 1
                continue
            codigo, es_ean = codigo_producto(mapa, fila)
            descripcion = mapa.get(fila, "descripcion")
            if not codigo or not descripcion:
                est.sin_codigo += 1
                continue
            lista = parse_precio(mapa.get(fila, "precio_lista"))
            promo1 = parse_precio(mapa.get(fila, "precio_promo1"))
            promo2 = parse_precio(mapa.get(fila, "precio_promo2"))
            if lista is None and promo1 is None and promo2 is None:
                est.sin_precio += 1
                continue
            if not es_ean:
                # Código interno de la cadena: se prefija para que no choque con el de otras cadenas.
                codigo = f"INT-{clave[0]}-{codigo}"
            sucursal_id = sucursales[clave][0]
            if (codigo, sucursal_id) in vistos:
                est.duplicadas += 1
                continue
            vistos.add((codigo, sucursal_id))
            valido = es_ean and ean_valido(codigo)
            actual = productos.get(codigo)
            if actual is None or len(descripcion) > len(actual[1]):
                productos[codigo] = (
                    codigo, descripcion, mapa.get(fila, "marca") or None, presentacion(mapa, fila), valido,
                )
            precios.append((
                fecha, codigo, sucursal_id, lista,
                promo1, (mapa.get(fila, "promo1_desc") or None) if promo1 is not None else None,
                promo2, (mapa.get(fila, "promo2_desc") or None) if promo2 is not None else None,
            ))
            if len(precios) >= batch_size:
                volcar()
        volcar()
        est.descartadas_parseo = lector.stats.descartadas


def _comercio_sin_datos(conn: psycopg.Connection, nombre_subzip: str) -> bool:
    """¿El comercio del sub-ZIP (`..._comercio-sepa-36_...`) no tiene ninguna sucursal cargada?"""
    m = re.search(r"comercio-sepa-(\d+)", nombre_subzip)
    if not m:
        return False  # sin saber de qué cadena es, mejor tratarlo como error
    fila = conn.execute("SELECT 1 FROM sucursales WHERE id_comercio = %s LIMIT 1", (m.group(1),)).fetchone()
    return fila is None


def procesar_cadena(
    conn: psycopg.Connection, cadena: Cadena, filtro: FiltroProvincia, fecha: date, batch_size: int
) -> EstadCadena:
    est = EstadCadena(nombre=cadena.nombre.rsplit("/", 1)[-1])
    if cadena.error:
        # Sub-ZIP vacío o ilegible. Si de esa cadena no hay datos cargados, no se pierde nada: es una advertencia de la
        # fuente. Si ya tenía precios, quedarían desactualizados: es un error.
        if _comercio_sin_datos(conn, cadena.nombre):
            est.advertencia = f"{cadena.error} (la fuente la entrega vacía o ilegible; no hay datos previos de esta cadena)"
        else:
            est.error = cadena.error
        return est
    faltan = [t for t in TIPOS_ARCHIVO if not cadena.tiene(t)]
    if faltan:
        est.error = f"faltan archivos: {faltan}"
        return est

    comercios = _leer_comercios(cadena)
    sucursales = _leer_sucursales(cadena, filtro, est)
    ids_comercio = {ic for ic, _ in comercios} | {s[1] for s in sucursales.values()}
    if not sucursales:
        # Ninguna sucursal en la provincia: ni siquiera se lee productos.csv. Si la cadena dejó de operar acá, sus
        # precios viejos ya no corresponden (con sucursales.csv vacío no se purga: es más probable un archivo roto).
        if est.sucursales_leidas:
            with conn.transaction():
                _purgar_viejos(conn, ids_comercio, fecha, est)
        return est

    with conn.transaction():
        for (ic, ib) in sorted({(s[1], s[2]) for s in sucursales.values()}):
            razon, bandera, url = comercios.get((ic, ib), (None, None, None))
            conn.execute(SQL_UPSERT_COMERCIO, (ic, ib, razon, bandera, url))
        with conn.cursor() as cur:
            cur.executemany(SQL_UPSERT_SUCURSAL, list(sucursales.values()))
        _cargar_productos(conn, cadena, sucursales, fecha, batch_size, est)
        # Misma transacción que la carga: si algo falla, la cadena conserva sus precios anteriores.
        _purgar_viejos(conn, ids_comercio, fecha, est)
    return est


def _purgar_viejos(conn: psycopg.Connection, ids_comercio: set[str], fecha: date, est: EstadCadena) -> None:
    """Borra los precios con fecha < `fecha` − (N−1) días de las sucursales de la cadena (N = SEPA_CONSERVAR_DIAS)."""
    dias = config.conservar_dias()
    if dias <= 0 or not ids_comercio:
        return
    limite = fecha - timedelta(days=dias - 1)
    est.purgadas = conn.execute(SQL_PURGAR_PRECIOS, (limite, sorted(ids_comercio))).rowcount


def limpiar_huerfanos(conn: psycopg.Connection) -> dict[str, int]:
    """Borra productos sin precios, sucursales sin precios y comercios sin sucursales. Devuelve los conteos."""
    borrados: dict[str, int] = {}
    with conn.transaction():
        for tabla, sql in SQL_HUERFANOS:
            borrados[tabla] = conn.execute(sql).rowcount
    log.info(
        "Huérfanos borrados: %d productos, %d sucursales, %d comercios",
        borrados["productos"], borrados["sucursales"], borrados["comercios"],
    )
    return borrados


# ---------------------------------------------------------------- orquestación

def _fecha_de_datos(zip_path: Path, fecha: date | None) -> date:
    if fecha:
        return fecha
    meta = leer_meta(zip_path)
    if meta.get("fecha"):
        return date.fromisoformat(meta["fecha"])
    return datetime.fromtimestamp(zip_path.stat().st_mtime).date()


def cargar_cadenas(
    conn: psycopg.Connection,
    zip_path: Path,
    resumen: Resumen,
    batch_size: int = 5000,
    progreso: Callable[[int, int], None] | None = None,
) -> None:
    """Carga todas las cadenas del ZIP con una conexión en autocommit, acumulando en `resumen`.

    `progreso(i, n)` se llama al empezar cada cadena (i de n, desde 1). Una cadena con problemas se loguea y se
    sigue con el resto. No registra la corrida ni limpia huérfanos: eso lo hace quien llama.
    """
    filtro = FiltroProvincia(config.provincias())
    log.info("Cargando %s (datos del %s) · provincias: %s", zip_path.name, resumen.fecha, sorted(filtro.codigos))
    asegurar_particion(conn, resumen.fecha)
    for ddl in SQL_STAGING:
        conn.execute(ddl)
    total = contar_cadenas(zip_path)
    for i, cadena in enumerate(iter_cadenas(zip_path, config.data_dir()), start=1):
        if progreso:
            progreso(i, total)
        try:
            est = procesar_cadena(conn, cadena, filtro, resumen.fecha, batch_size)
        except Exception as exc:  # una cadena rota no aborta la corrida (su transacción ya se revirtió)
            est = EstadCadena(nombre=cadena.nombre.rsplit("/", 1)[-1], error=f"{type(exc).__name__}: {exc}")
        if est.error:
            log.error("%s: ERROR %s", est.nombre, est.error)
        elif est.advertencia:
            log.warning("%s: ADVERTENCIA %s", est.nombre, est.advertencia)
        elif est.sucursales_ok or est.productos_leidos:
            log.info(est.linea())
        elif est.purgadas:
            log.info("%s: sin sucursales en el filtro · purgados %d precios viejos", est.nombre, est.purgadas)
        else:
            log.debug("%s: sin sucursales en el filtro", est.nombre)
        resumen.cadenas.append(est)


def detalle_corrida(resumen: Resumen) -> str:
    """Texto para `etl_runs.detalle`."""
    con_sucursales = sum(1 for c in resumen.cadenas if c.sucursales_ok)
    texto = (
        f"{len(resumen.cadenas)} cadenas, {con_sucursales} con sucursales en el filtro, "
        f"{resumen.filas_nuevas} precios nuevos, {resumen.filas_actualizadas} actualizados, "
        f"{resumen.precios_purgados} purgados."
    )
    if resumen.huerfanos is not None:
        texto += (
            f" Huérfanos borrados: {resumen.huerfanos['productos']} productos, "
            f"{resumen.huerfanos['sucursales']} sucursales, {resumen.huerfanos['comercios']} comercios."
        )
    con_error = resumen.cadenas_con_error
    if con_error:
        texto += " Sin limpieza de huérfanos por cadenas con error. Con error: "
        texto += "; ".join(f"{c.nombre} ({c.error})" for c in con_error)
    con_advertencia = resumen.cadenas_con_advertencia
    if con_advertencia:
        texto += " Advertencias de la fuente: " + "; ".join(f"{c.nombre} ({c.advertencia})" for c in con_advertencia)
    return texto


def cargar_zip(
    zip_path: Path,
    fecha: date | None = None,
    batch_size: int = 5000,
    database_url: str | None = None,
    progreso: Callable[[int, int], None] | None = None,
) -> Resumen:
    """Carga un ZIP diario (pisa precios, purga fechas viejas, limpia huérfanos) y registra la corrida en `etl_runs`."""
    fecha = _fecha_de_datos(zip_path, fecha)
    meta = leer_meta(zip_path)
    resumen = Resumen(fecha=fecha)
    inicio = time.monotonic()

    with psycopg.connect(database_url or config.database_url(), autocommit=True) as conn:
        asegurar_esquema(conn)
        try:
            cargar_cadenas(conn, zip_path, resumen, batch_size, progreso)
            if not resumen.cadenas_con_error:
                resumen.huerfanos = limpiar_huerfanos(conn)
        except Exception as exc:
            _registrar_corrida(conn, fecha, meta.get("url"), resumen.filas_escritas, "error", f"{type(exc).__name__}: {exc}")
            raise
        detalle = detalle_corrida(resumen)
        estado = "error" if resumen.cadenas_con_error else "ok"
        _registrar_corrida(conn, fecha, meta.get("url"), resumen.filas_escritas, estado, detalle)

    log.info("Listo en %.0f s. %s", time.monotonic() - inicio, detalle)
    return resumen


def _registrar_corrida(conn: psycopg.Connection, fecha: date, url: str | None, filas: int, estado: str, detalle: str) -> None:
    conn.execute(
        "INSERT INTO etl_runs (fecha_datos, recurso_url, filas_precios, estado, detalle, origen, finalizado_en) "
        "VALUES (%s, %s, %s, %s, %s, 'cli', now())",
        (fecha, url, filas, estado, detalle),
    )
