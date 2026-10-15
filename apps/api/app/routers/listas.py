"""POST /listas/comparar: el endpoint central (lista de compras -> en qué súper conviene)."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy.orm import Session
from starlette.datastructures import UploadFile

from ..csv_lista import MAX_BYTES, MAX_ITEMS, CsvError, ItemEntrada, parsear_csv
from ..db import get_session
from ..schemas import ComparacionIn, ComparacionOut
from ..servicio_listas import comparar_lista, entradas_desde_json

router = APIRouter(prefix="/listas", tags=["listas"])

# Un poco más que MAX_BYTES para dejar lugar al sobre multipart (boundary, headers del campo).
_MAX_CONTENT_LENGTH = MAX_BYTES + 64 * 1024

_EJEMPLO_JSON = {
    "items": [
        {"ean": "7790742000002", "cantidad": 2},
        {"q": "mermelada arcor ciruela", "cantidad": 1},
    ],
    "localidad": "Salta",
    "incluir_promos": True,
}

_REQUEST_BODY_OPENAPI: dict[str, Any] = {
    "required": True,
    "description": (
        "Dos formatos en la misma ruta: **JSON** con los ítems, o **multipart/form-data** con un CSV "
        f"(`ean,descripcion,cantidad`; separador `,` o `;`; máx. 1 MB y {MAX_ITEMS} ítems)."
    ),
    "content": {
        "application/json": {
            "schema": {
                "type": "object",
                "required": ["items"],
                "properties": {
                    "items": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": MAX_ITEMS,
                        "description": "Cada ítem necesita `ean` o `q`.",
                        "items": {
                            "type": "object",
                            "properties": {
                                "ean": {"type": "string", "nullable": True},
                                "q": {"type": "string", "nullable": True, "description": "Texto a buscar."},
                                "cantidad": {"type": "number", "exclusiveMinimum": 0, "default": 1},
                            },
                        },
                    },
                    "localidad": {"type": "string", "nullable": True, "description": "Sin distinguir mayúsculas."},
                    "incluir_promos": {
                        "type": "boolean",
                        "default": True,
                        "description": (
                            "Con `false`, `precio_usado` es el precio de lista (si no hay lista y sí promo, la promo)."
                        ),
                    },
                },
            },
            "example": _EJEMPLO_JSON,
        },
        "multipart/form-data": {
            "schema": {
                "type": "object",
                "required": ["archivo"],
                "properties": {
                    "archivo": {
                        "type": "string",
                        "format": "binary",
                        "description": "CSV con columnas ean,descripcion,cantidad. Si falta el EAN se usa la descripción.",
                    },
                    "localidad": {"type": "string", "description": "Opcional."},
                    "incluir_promos": {
                        "type": "boolean",
                        "default": True,
                        "description": "Opcional. `false` para comparar solo con precios de lista.",
                    },
                },
            },
            "encoding": {"archivo": {"contentType": "text/csv"}},
        },
    },
}


def _validacion(errores: list[dict[str, Any]]) -> RequestValidationError:
    return RequestValidationError([{**e, "loc": ("body", *e["loc"])} for e in errores])


@router.post(
    "/comparar",
    response_model=ComparacionOut,
    summary="Comparar una lista de compras entre sucursales",
    openapi_extra={"requestBody": _REQUEST_BODY_OPENAPI},
    responses={
        413: {"description": "El archivo o el cuerpo supera 1 MB."},
        415: {"description": "Content-Type no soportado (usar application/json o multipart/form-data)."},
        422: {"description": "Lista vacía, más de 500 ítems, CSV mal formado o ítems inválidos."},
    },
)
async def comparar(
    request: Request,
    fecha: date | None = Query(None, description="YYYY-MM-DD. Por defecto, la última fecha cargada."),
    session: Session = Depends(get_session),
):
    """Resuelve cada ítem a un producto (por EAN o por similitud de texto) y calcula el total por
    sucursal, la recomendada (mayor cobertura, luego menor total) y la mejor combinación
    repartiendo la compra entre tiendas. Ver `ComparacionOut` para la forma de la respuesta.

    Promos: por defecto `precio_usado` es el mínimo entre lista y promos, y cada ítem trae la leyenda
    (`promo_desc`) y el vencimiento (`promo_hasta`) de la promo usada. Las promos vencidas se ignoran.
    Con `incluir_promos=false` se compara con precios de lista."""
    tipo = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
    largo = request.headers.get("content-length")
    if largo and largo.isdigit() and int(largo) > _MAX_CONTENT_LENGTH:
        raise HTTPException(status_code=413, detail=f"El cuerpo supera el máximo de {MAX_BYTES // 1_000_000} MB.")

    if tipo == "multipart/form-data":
        entradas, localidad, incluir_promos = await _entradas_desde_multipart(request)
    elif tipo == "application/json":
        entradas, localidad, incluir_promos = await _entradas_desde_json(request)
    else:
        raise HTTPException(
            status_code=415, detail="Content-Type no soportado: usá application/json o multipart/form-data."
        )

    if not entradas:
        raise HTTPException(status_code=422, detail="La lista no tiene ítems.")
    if len(entradas) > MAX_ITEMS:
        raise HTTPException(
            status_code=422, detail=f"La lista admite como máximo {MAX_ITEMS} ítems (recibí {len(entradas)})."
        )
    return await run_in_threadpool(comparar_lista, session, entradas, localidad, fecha, incluir_promos)


async def _entradas_desde_json(request: Request) -> tuple[list[ItemEntrada], str | None, bool]:
    partes: list[bytes] = []
    leido = 0
    async for trozo in request.stream():  # corta apenas se pasa, aunque no venga Content-Length
        leido += len(trozo)
        if leido > MAX_BYTES:
            raise HTTPException(status_code=413, detail=f"El cuerpo supera el máximo de {MAX_BYTES // 1_000_000} MB.")
        partes.append(trozo)
    cuerpo = b"".join(partes)
    try:
        datos = ComparacionIn.model_validate_json(cuerpo)
    except ValidationError as exc:
        raise _validacion(exc.errors(include_url=False, include_context=False, include_input=False)) from exc
    return entradas_desde_json(datos.items), (datos.localidad or "").strip() or None, datos.incluir_promos


async def _entradas_desde_multipart(request: Request) -> tuple[list[ItemEntrada], str | None, bool]:
    form = await request.form()
    archivo = form.get("archivo")
    if not isinstance(archivo, UploadFile):
        raise HTTPException(status_code=422, detail="Falta el archivo CSV en el campo 'archivo'.")
    contenido = await archivo.read(MAX_BYTES + 1)
    if len(contenido) > MAX_BYTES:
        raise HTTPException(status_code=413, detail=f"El archivo supera el máximo de {MAX_BYTES // 1_000_000} MB.")
    try:
        entradas = parsear_csv(contenido)
    except CsvError as exc:
        # Si es por la cantidad de ítems, que lo diga igual que el formato JSON.
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    localidad = form.get("localidad")
    return (
        entradas,
        (localidad.strip() if isinstance(localidad, str) else "") or None,
        _booleano_de_formulario(form.get("incluir_promos"), "incluir_promos"),
    )


_VERDADEROS = {"true", "1", "si", "sí", "yes", "on", "t", "y"}
_FALSOS = {"false", "0", "no", "off", "f", "n"}


def _booleano_de_formulario(valor: Any, campo: str, default: bool = True) -> bool:
    """`incluir_promos=false` en el multipart (vacío o ausente = default)."""
    if not isinstance(valor, str) or not valor.strip():
        return default
    v = valor.strip().lower()
    if v in _VERDADEROS:
        return True
    if v in _FALSOS:
        return False
    raise HTTPException(status_code=422, detail=f"El campo '{campo}' tiene que ser true o false (recibí {valor!r}).")
