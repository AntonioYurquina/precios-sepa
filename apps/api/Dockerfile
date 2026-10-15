# Se construye con el contexto en la RAÍZ del repo (la imagen lleva la API y el ETL):
#   docker build -f apps/api/Dockerfile -t preciosya-api .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    SEPA_DATA_DIR=/data

WORKDIR /src

# 1) Solo las dependencias (se cachea la capa mientras no cambien los pyproject.toml).
#    psycopg[binary] trae libpq y tzdata trae las zonas horarias: la imagen slim no necesita nada del sistema.
COPY apps/etl/pyproject.toml /src/etl/pyproject.toml
COPY apps/api/pyproject.toml /src/api/pyproject.toml
RUN python - <<'PY' > /tmp/requirements.txt \
    && pip install --no-cache-dir -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt
import tomllib
for ruta in ("/src/etl/pyproject.toml", "/src/api/pyproject.toml"):
    with open(ruta, "rb") as fh:
        print("\n".join(tomllib.load(fh)["project"]["dependencies"]))
PY

# 2) El código del ETL y de la API (la API importa `sepa_etl.pipeline` para actualizar los precios).
COPY apps/etl /src/etl
COPY apps/api /src/api
RUN pip install --no-cache-dir --no-deps /src/etl /src/api \
    && rm -rf /src/etl /src/api

# Los ZIPs de SEPA se bajan a /data (en docker-compose va un volumen).
RUN useradd --system --no-create-home api \
    && mkdir -p /data \
    && chown api /data
USER api
VOLUME ["/data"]

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
