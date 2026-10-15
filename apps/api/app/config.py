"""Configuración de la API a partir de variables de entorno.

Para correr fuera de Docker también se lee el `.env` de la raíz del repo (si existe),
con un loader mínimo que NO pisa variables ya definidas en el entorno.
"""

from __future__ import annotations

import logging
import os
import re
from dataclasses import dataclass
from datetime import time
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .textos import sin_tildes

log = logging.getLogger(__name__)

CORS_DEFAULT = "http://localhost:5173,http://127.0.0.1:5173"
TZ_DEFAULT = "America/Argentina/Salta"
HORA_DEFAULT = "13:30"
DATABASE_URL_DEFAULT = "postgresql://sepa:sepa@localhost:5432/sepa"

# Códigos ISO 3166-2:AR. El ETL acepta tanto el nombre como el código («Salta», «AR-A»), así
# que acá filtramos las sucursales por cualquiera de los dos.
_CODIGOS_PROVINCIA = {
    "salta": "ar-a", "buenos aires": "ar-b", "capital federal": "ar-c", "ciudad autonoma de buenos aires": "ar-c",
    "san luis": "ar-d", "entre rios": "ar-e", "la rioja": "ar-f", "santiago del estero": "ar-g",
    "chaco": "ar-h", "san juan": "ar-j", "catamarca": "ar-k", "la pampa": "ar-l", "mendoza": "ar-m",
    "misiones": "ar-n", "formosa": "ar-p", "neuquen": "ar-q", "rio negro": "ar-r", "santa fe": "ar-s",
    "tucuman": "ar-t", "chubut": "ar-u", "tierra del fuego": "ar-v", "corrientes": "ar-w",
    "cordoba": "ar-x", "jujuy": "ar-y", "santa cruz": "ar-z",
}


def normalizar_provincia(valor: str) -> str:
    """minúsculas, sin tildes, espacios colapsados («  SALTA » -> «salta»)."""
    return re.sub(r"\s+", " ", sin_tildes(valor).strip().lower())


def alias_provincia(valor: str) -> list[str]:
    """Valores (normalizados) con los que puede venir guardada la provincia en `sucursales`."""
    norm = normalizar_provincia(valor)
    por_codigo = {c: n for n, c in _CODIGOS_PROVINCIA.items()}
    alias = {norm}
    if norm in _CODIGOS_PROVINCIA:
        alias.add(_CODIGOS_PROVINCIA[norm])
    if norm in por_codigo:
        alias.add(por_codigo[norm])
    return sorted(alias)


def cargar_dotenv(ruta: Path | None = None) -> None:
    """Carga un `.env` simple (KEY=VALUE) sin pisar variables ya definidas.

    Sin `ruta`, busca hacia arriba la raíz del repo (el directorio que tiene `.env` y
    `docker-compose.yml`); dentro de la imagen Docker no existe y no hace nada.
    """
    if ruta is None:
        for carpeta in Path(__file__).resolve().parents:
            if (carpeta / ".env").is_file() and (carpeta / "docker-compose.yml").is_file():
                ruta = carpeta / ".env"
                break
    if ruta is None or not ruta.is_file():
        return
    for linea in ruta.read_text(encoding="utf-8-sig").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#"):
            continue
        if linea.startswith("export "):
            linea = linea[len("export "):].lstrip()
        if "=" not in linea:
            continue
        clave, _, valor = linea.partition("=")
        clave, valor = clave.strip(), valor.strip()
        if not clave:
            continue
        if len(valor) >= 2 and valor[0] == valor[-1] and valor[0] in "\"'":
            valor = valor[1:-1]
        else:
            valor = re.split(r"\s+#", valor, maxsplit=1)[0].strip()
        os.environ.setdefault(clave, valor)


def url_sqlalchemy(url: str) -> str:
    """`postgresql://` (el esquema que pasa docker-compose) -> `postgresql+psycopg://`."""
    for prefijo in ("postgresql://", "postgres://"):
        if url.startswith(prefijo):
            return "postgresql+psycopg://" + url[len(prefijo):]
    return url


def _booleano(valor: str | None, default: bool) -> bool:
    if valor is None or not valor.strip():
        return default
    return valor.strip().lower() in {"1", "true", "t", "yes", "y", "si", "sí", "on"}


def _entero(valor: str | None, default: int, minimo: int = 1) -> int:
    try:
        return max(minimo, int(str(valor).strip())) if valor not in (None, "") else default
    except ValueError:
        log.warning("Valor entero inválido %r; uso %s", valor, default)
        return default


def parsear_hora(valor: str | None, default: str = HORA_DEFAULT) -> time:
    """«13:30» -> time(13, 30). Si no se entiende, cae al default (y avisa en el log)."""
    for candidato in (valor, default):
        if not candidato:
            continue
        m = re.fullmatch(r"\s*(\d{1,2}):(\d{2})\s*", candidato)
        if m and int(m.group(1)) < 24 and int(m.group(2)) < 60:
            return time(int(m.group(1)), int(m.group(2)))
        log.warning("Hora de actualización inválida %r; uso %s", candidato, default)
    return time(13, 30)


def cargar_zona(nombre: str | None) -> ZoneInfo:
    for candidato in (nombre, TZ_DEFAULT):
        try:
            if candidato:
                return ZoneInfo(candidato.strip())
        except (ZoneInfoNotFoundError, ValueError):
            log.warning("Zona horaria inválida %r; uso %s", candidato, TZ_DEFAULT)
    return ZoneInfo("UTC")


@dataclass(frozen=True)
class Settings:
    database_url: str
    provincia: str
    cors_origins: tuple[str, ...]
    # Administración y actualización automática (ver `routers/admin.py` y `programacion.py`)
    admin_token: str | None = None
    actualizacion_automatica: bool = True
    hora_actualizacion: time = time(13, 30)
    zona_horaria: str = TZ_DEFAULT
    reintento_min: int = 30
    scheduler_tick_s: int = 300
    conservar_dias: int = 1

    @property
    def provincia_alias(self) -> list[str]:
        return alias_provincia(self.provincia)

    @property
    def database_url_psycopg(self) -> str:
        """URL para psycopg directo (el ETL y las migraciones): `postgresql://` sin el driver."""
        return self.database_url.replace("postgresql+psycopg://", "postgresql://", 1)

    @property
    def zona(self) -> ZoneInfo:
        return cargar_zona(self.zona_horaria)


@lru_cache
def get_settings() -> Settings:
    cargar_dotenv()
    env = os.environ.get
    origenes = env("CORS_ORIGINS") or CORS_DEFAULT
    return Settings(
        database_url=url_sqlalchemy(env("DATABASE_URL") or DATABASE_URL_DEFAULT),
        provincia=(env("SEPA_PROVINCIA") or "salta").strip(),
        cors_origins=tuple(o.strip() for o in origenes.split(",") if o.strip()),
        admin_token=(env("ADMIN_TOKEN") or "").strip() or None,
        actualizacion_automatica=_booleano(env("ACTUALIZACION_AUTOMATICA"), True),
        hora_actualizacion=parsear_hora(env("SEPA_HORA_ACTUALIZACION")),
        zona_horaria=(env("SEPA_TZ") or TZ_DEFAULT).strip(),
        reintento_min=_entero(env("SEPA_REINTENTO_MIN"), 30),
        scheduler_tick_s=_entero(env("SEPA_SCHEDULER_TICK_S"), 300),
        conservar_dias=_entero(env("SEPA_CONSERVAR_DIAS"), 1),
    )
