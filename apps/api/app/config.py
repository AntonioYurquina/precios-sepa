"""Configuración de la API a partir de variables de entorno.

Para correr fuera de Docker también se lee el `.env` de la raíz del repo (si existe),
con un loader mínimo que NO pisa variables ya definidas en el entorno.
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from .textos import sin_tildes

CORS_DEFAULT = "http://localhost:5173,http://127.0.0.1:5173"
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


@dataclass(frozen=True)
class Settings:
    database_url: str
    provincia: str
    cors_origins: tuple[str, ...]

    @property
    def provincia_alias(self) -> list[str]:
        return alias_provincia(self.provincia)


@lru_cache
def get_settings() -> Settings:
    cargar_dotenv()
    origenes = os.environ.get("CORS_ORIGINS") or CORS_DEFAULT
    return Settings(
        database_url=url_sqlalchemy(os.environ.get("DATABASE_URL") or DATABASE_URL_DEFAULT),
        provincia=(os.environ.get("SEPA_PROVINCIA") or "salta").strip(),
        cors_origins=tuple(o.strip() for o in origenes.split(",") if o.strip()),
    )
