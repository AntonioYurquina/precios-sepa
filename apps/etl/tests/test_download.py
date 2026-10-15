"""Descarga (con una sesión HTTP simulada), poda de ZIPs viejos y variables de retención."""

import os
import time
from datetime import datetime, timezone

import pytest

from sepa_etl import config, download
from sepa_etl.download import Recurso, descargar, podar_zips, ruta_destino, ruta_meta

RECURSO = Recurso(
    nombre="sepa_jueves",
    url="https://ejemplo.invalid/sepa_jueves.zip",
    last_modified=datetime(2026, 10, 15, 1, 10, tzinfo=timezone.utc),
    size=None,
)


class _Respuesta:
    def __init__(self, datos: bytes):
        self._datos = datos
        self.headers = {"Content-Length": str(len(datos))}

    def raise_for_status(self):
        pass

    def iter_content(self, chunk_size):
        for i in range(0, len(self._datos), 1000):
            yield self._datos[i : i + 1000]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class _Sesion:
    def __init__(self, datos: bytes):
        self.datos, self.pedidos = datos, 0

    def get(self, url, stream=True, timeout=None):
        self.pedidos += 1
        return _Respuesta(self.datos)


# ---------------------------------------------------------------- descargar

def test_descargar_informa_el_progreso_en_bytes(tmp_path):
    avances = []
    destino = descargar(RECURSO, tmp_path, _Sesion(b"z" * 3500), progreso=lambda hecho, total: avances.append((hecho, total)))
    assert destino == ruta_destino(RECURSO, tmp_path) and destino.stat().st_size == 3500
    assert avances == [(1000, 3500), (2000, 3500), (3000, 3500), (3500, 3500)]


def test_descargar_sin_progreso_sigue_andando(tmp_path):
    assert descargar(RECURSO, tmp_path, _Sesion(b"z" * 10)).stat().st_size == 10


def test_descargar_no_repite_ni_informa_progreso_si_ya_esta(tmp_path):
    sesion = _Sesion(b"z" * 3500)
    descargar(RECURSO, tmp_path, sesion)
    avances = []
    descargar(RECURSO, tmp_path, sesion, progreso=lambda hecho, total: avances.append(hecho))
    assert sesion.pedidos == 1 and avances == []


# ---------------------------------------------------------------- podar_zips

def _zip_viejo(carpeta, nombre, antiguedad_dias):
    zip_path = carpeta / nombre
    zip_path.write_bytes(b"x")
    ruta_meta(zip_path).write_text("{}")
    antes = time.time() - antiguedad_dias * 86400
    os.utime(zip_path, (antes, antes))
    return zip_path


def test_podar_zips_deja_los_mas_nuevos_con_su_meta(tmp_path):
    for dias in (4, 3, 2, 1):
        _zip_viejo(tmp_path, f"sepa_{dias}.zip", dias)
    borrados = podar_zips(tmp_path, 2)
    assert sorted(z.name for z in borrados) == ["sepa_3.zip", "sepa_4.zip"]
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "sepa_1.zip", "sepa_1.zip.meta.json", "sepa_2.zip", "sepa_2.zip.meta.json",
    ]


def test_podar_zips_no_toca_el_protegido_ni_borra_con_cero(tmp_path):
    viejo = _zip_viejo(tmp_path, "sepa_viejo.zip", 9)
    _zip_viejo(tmp_path, "sepa_nuevo.zip", 1)
    assert podar_zips(tmp_path, 1, proteger=viejo) == []
    assert viejo.exists()
    assert podar_zips(tmp_path, 0) == [] and len(list(tmp_path.glob("*.zip"))) == 2


def test_podar_zips_en_carpeta_vacia(tmp_path):
    assert podar_zips(tmp_path, 2) == []


# ---------------------------------------------------------------- config

def test_conservar_dias_y_zips_por_defecto(monkeypatch):
    monkeypatch.delenv("SEPA_CONSERVAR_DIAS", raising=False)
    monkeypatch.delenv("SEPA_CONSERVAR_ZIPS", raising=False)
    assert (config.conservar_dias(), config.conservar_zips()) == (1, 2)


@pytest.mark.parametrize("bruto, esperado", [("3", 3), ("0", 0), (" 2 ", 2), ("", 1), ("mucho", 1), ("-1", 1)])
def test_conservar_dias_lee_el_entorno(monkeypatch, bruto, esperado):
    monkeypatch.setenv("SEPA_CONSERVAR_DIAS", bruto)
    assert config.conservar_dias() == esperado
