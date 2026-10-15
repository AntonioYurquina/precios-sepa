-- Esquema de PreciosYa. Postgres lo ejecuta una sola vez, al inicializar el volumen
-- (para recrearlo: docker compose down -v).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE comercios (
  id_comercio   TEXT NOT NULL,
  id_bandera    TEXT NOT NULL,
  razon_social  TEXT,
  bandera       TEXT,            -- nombre visible: "Carrefour", "Coto"...
  url           TEXT,            -- sitio oficial de la bandera (comercio_bandera_url de SEPA)
  PRIMARY KEY (id_comercio, id_bandera)
);

CREATE TABLE sucursales (
  id            TEXT PRIMARY KEY, -- id_comercio||'-'||id_bandera||'-'||id_sucursal
  id_comercio   TEXT NOT NULL,
  id_bandera    TEXT NOT NULL,
  nombre        TEXT,
  tipo          TEXT,
  provincia     TEXT,
  localidad     TEXT,
  direccion     TEXT,
  lat           DOUBLE PRECISION,
  lng           DOUBLE PRECISION,
  FOREIGN KEY (id_comercio, id_bandera) REFERENCES comercios
);
CREATE INDEX idx_suc_localidad ON sucursales (provincia, localidad);

CREATE TABLE productos (
  ean           TEXT PRIMARY KEY,
  descripcion   TEXT NOT NULL,
  marca         TEXT,
  presentacion  TEXT,            -- "454.0 GRM"
  ean_valido    BOOLEAN DEFAULT TRUE
);
CREATE INDEX idx_prod_desc_trgm ON productos USING gin (descripcion gin_trgm_ops);

CREATE TABLE precios (
  fecha         DATE NOT NULL,
  ean           TEXT NOT NULL REFERENCES productos,
  sucursal_id   TEXT NOT NULL REFERENCES sucursales,
  precio_lista  NUMERIC(12,2),
  precio_promo1 NUMERIC(12,2),
  promo1_desc   TEXT,
  precio_promo2 NUMERIC(12,2),
  promo2_desc   TEXT,
  PRIMARY KEY (fecha, ean, sucursal_id)
) PARTITION BY RANGE (fecha);
-- El ETL crea la partición mensual si no existe:
-- CREATE TABLE precios_2026_10 PARTITION OF precios
--   FOR VALUES FROM ('2026-10-01') TO ('2026-11-01');

CREATE TABLE etl_runs (
  id            SERIAL PRIMARY KEY,
  fecha_datos   DATE,
  recurso_url   TEXT,
  filas_precios INT,
  estado        TEXT,            -- en_curso | ok | error | interrumpida
  detalle       TEXT,
  creado_en     TIMESTAMPTZ DEFAULT now(),
  origen        TEXT,            -- quién la disparó: manual, programada, cli...
  finalizado_en TIMESTAMPTZ      -- NULL mientras está en curso
);
-- Las bases creadas antes de estas dos columnas se migran solas (sepa_etl.pipeline.asegurar_esquema).
