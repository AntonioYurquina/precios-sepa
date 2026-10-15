# PreciosYa

Comparador de precios de supermercados de **Salta** con los datos abiertos SEPA (Precios Claros).

Cargás tu **lista de compras del mes** (un CSV o a mano) y la app te dice **en qué súper conviene comprar**,
cuánto ahorrás y te lleva a la **tienda online** de esa cadena. También podés buscar un producto y ver en qué
sucursal está más barato.

| Buscar | Mi lista → recomendación | Mejor combinación |
| :---: | :---: | :---: |
| <img src="docs/capturas/buscar.png" width="240" alt="Búsqueda de productos con el mejor precio de cada uno"> | <img src="docs/capturas/recomendacion.png" width="240" alt="Recomendación: en qué súper comprar, total y ranking de sucursales"> | <img src="docs/capturas/mejor-combinacion.png" width="240" alt="Mejor combinación por cadena, con vencimiento y condiciones de cada promo"> |

<sub>Capturas con la base SEPA del 15/10/2026 y la lista de ejemplo. Más: [producto](docs/capturas/producto.png), [mi lista](docs/capturas/mi-lista.png).</sub>

## Cómo se usa

1. **Mi lista** → importá un CSV con columnas `ean,descripcion,cantidad` (ver [`docs/ejemplo-lista-mensual.csv`](docs/ejemplo-lista-mensual.csv)),
   o buscá productos y agregalos. Si una línea no tiene EAN, la app busca por la descripción.
2. **Comparar** → ranking de sucursales (más productos encontrados primero, luego menor total), con la
   recomendación destacada y el botón para ir a la tienda online.
3. **Mejor combinación** → si comprás cada producto donde está más barato, agrupado por tienda, con
   «Copiar lista» para pegarla en la tienda online.
4. Los productos dudosos se resuelven eligiendo entre candidatos; los que no están en SEPA se listan aparte.
5. **Incluir promociones** (activado por defecto) → las promos de SEPA traen su condición («20% con cualquier medio
   de pago», «llevando 2 unidades») y su vencimiento, que la app muestra en cada ítem. Apagalo para comparar solo
   con precio de lista. Las promos ya vencidas se ignoran.

> **Ojo con las promos.** Solo algunas cadenas las informan: en los datos de Salta del 15/10/2026, La Anónima y
> DIA con muchas, Carrefour con pocas, y Vea, Jumbo y Changomás con ninguna. Con la lista de ejemplo, la «mejor
> combinación» baja de $125.928 (sin promos) a $108.295 por las promos, y 6 de ellas vencían en menos de una
> semana. En esa lista la cadena recomendada para comprar todo en un solo lugar es la misma con y sin promos; el
> ahorro de combinar cadenas es el que depende de ellas.

> **Ojo con los precios.** SEPA publica los precios de góndola que cada cadena informa por sucursal. La tienda
> online de la misma cadena puede mostrar precios o promociones distintos. Usá la recomendación para decidir
> *dónde* conviene mirar y confirmá el total en la tienda antes de comprar.

## Requisitos

- Docker con Compose v2
- Python ≥ 3.12 (en Debian/Ubuntu: `sudo apt install python3-venv`)
- Node ≥ 20.19 y npm ≥ 9

## Puesta en marcha desde cero

```bash
git clone git@github.com:AntonioYurquina/precios-sepa.git && cd precios-sepa
cp .env.example .env

docker compose up -d db                      # Postgres 16 con el esquema (primera vez: ~10 s)

cd apps/etl
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m sepa_etl.cli download              # ~310 MB, ~1–5 min según tu conexión
python -m sepa_etl.cli inspect data/*.zip --max-cadenas 3   # opcional: ver columnas, delimitador y encoding
python -m sepa_etl.cli run                   # download (si falta) + load: ~1 min
cd ../..

docker compose up -d --build api             # o: cd apps/api && uvicorn app.main:app --reload
npm install                                  # en la raíz (workspaces: apps/web y packages/shared)
npm run dev -w apps/web                      # http://localhost:5173
```

Verificación rápida:

```bash
curl localhost:8000/health                   # {"status":"ok","ultima_fecha":"2026-10-15",...}
curl "localhost:8000/productos?q=mermelada"  # resultados con su mejor precio
```

La primera corrida del ETL descarga cientos de MB: conviene correr `inspect` antes para validar el mapeo de
columnas. Para el uso diario alcanza con `python -m sepa_etl.cli run`.

Para empezar de cero con la base: `docker compose down -v && docker compose up -d db`.

## Variables de entorno (`.env`)

| Variable | Default | Para qué |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://sepa:sepa@localhost:5432/sepa` | ETL y API local (dentro de Docker la API usa el host `db`) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `sepa` | Credenciales del contenedor de Postgres |
| `SEPA_PROVINCIA` | `salta` | Provincia(s) a cargar: nombre o código ISO (`AR-A`), separadas por coma |
| `VITE_API_URL` | `http://localhost:8000` | URL de la API para el front |
| `SEPA_DATA_DIR` | `./data` | Dónde se guardan los ZIP descargados |

Los puertos de Postgres (5432) y de la API (8000) se publican solo en `127.0.0.1`.

## Estructura

```
apps/etl        ETL en Python (download · inspect · load · run)
apps/api        API REST con FastAPI + SQLAlchemy 2 (docs en /docs)
apps/web        SPA React 18 + Vite + TypeScript + Tailwind
packages/shared tipos, cliente de la API y TODA la lógica de negocio del front (reutilizable en Expo)
db/init         esquema SQL que Postgres ejecuta al crear el volumen
docs            lista de ejemplo
```

## Sobre los datos (lo que aprendimos con datos reales)

Fuente: [datos.produccion.gob.ar/dataset/sepa-precios](https://datos.produccion.gob.ar/dataset/sepa-precios),
API CKAN (sin scraping). El ETL elige el recurso **ZIP** con `last_modified` más reciente (el dataset también
trae un XLSX y un PDF que hay que ignorar), lo guarda como `data/sepa_<día>_<fecha>.zip` y filtra por provincia
antes de insertar. Detalles que el `inspect` sacó a la luz y el ETL maneja:

- **`productos_ean` es un flag (1/0)**, no el EAN: el código está en `id_producto`. Los códigos internos de una
  cadena (flag 0, p. ej. balanza) se guardan como `INT-<id_comercio>-<código>` con `ean_valido = false`, para que el
  «123» de una cadena no se compare con el «123» de otra.
- La provincia viene como código ISO (`AR-A`); se aceptan también nombres sin importar mayúsculas ni tildes.
- La dirección viene partida en `calle` + `numero` (el número `0` significa «sin número»).
- `comercio.csv` trae una línea final «Última actualización: …»; las filas que no parsean se descartan y se cuentan.
- **Errores de la fuente:** hay sucursales marcadas como Salta que están en Escobar, Pinamar o Jujuy. El ETL
  descarta las que tienen coordenadas fuera de la provincia o una localidad que es el nombre de *otra* provincia.
- Algunos sub-ZIP del archivo oficial vienen **vacíos o corruptos** (hoy, el comercio 36): se registran en
  `etl_runs` (`estado = error`, con el detalle) y la corrida sigue con el resto.
- `comercios.url` guarda el sitio de la bandera según SEPA; algunos ya no resuelven (p. ej. `veadigital.com.ar`),
  por eso la API tiene un mapeo curado de tiendas online que tiene prioridad.
- La misma localidad viene escrita de varias formas («Salta», «Ciudad de Salta», «Barrio Castañares» con el `ñ`
  roto en la fuente, «Oran», «San Ramon de la Nueva Oran»); el ETL las unifica para que el filtro por localidad
  del front sirva.
- Las promos vienen como precio + leyenda de texto libre; la API extrae el vencimiento («Hasta el 18/10/2026») de
  la leyenda cuando existe. Algunas dicen solo «Hasta agotar stock» y quedan sin fecha.
- La búsqueda usa `word_similarity` de `pg_trgm` y no `similarity` pura: con consultas cortas («mermelada») contra
  descripciones largas, `similarity` rinde muy mal. Por la misma razón los umbrales para decidir si un ítem de la
  lista es «ambiguo» (0,65 resuelto, 0,45 piso de candidatos) no son los 0,35 de la spec original, que estaban
  pensados para otra métrica y resolvían texto sin sentido a un producto cualquiera. Son constantes en
  `apps/api/app/resolucion.py`.

Carga idempotente: `comercios`, `sucursales` y `productos` se upsertean (en la descripción gana la más larga) y
`precios` se inserta con `ON CONFLICT DO NOTHING`, así que re-ejecutar el mismo día no duplica filas. `precios`
está particionada por mes (el ETL crea la partición si falta) y cada fila lleva su fecha, lo que deja la base
lista para un histórico.

## Tests

```bash
# ETL (ya tenés el venv de la puesta en marcha)
cd apps/etl && python -m pytest                    # parser, filtro de provincia y carga contra una base temporal

# API (venv propio)
cd apps/api && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
.venv/bin/python -m pytest                         # comparador, promos, CSV y endpoints

# Front
npm test -w packages/shared                        # lista, CSV, ambiguos, promos y cliente (desde la raíz)
npm run typecheck -w apps/web && npm run build -w apps/web
```

Los tests de la API usan una base aparte, que hay que crear una sola vez
(`docker compose exec db psql -U sepa -d sepa -c "CREATE DATABASE sepa_test"`); después se siembra sola y se
niega a correr contra una base cuyo nombre no termine en `_test`, así que nunca toca los datos reales. Los del ETL
crean y borran su propia base temporal. Los tests con base se saltean si no hay servidor.

## Roadmap mobile (Expo)

Toda la lógica de negocio del front vive en `packages/shared` (sin React ni DOM): cálculo y formato de totales,
manejo de ambiguos, parseo del CSV del usuario, armado del request y cliente HTTP con `fetch` inyectable. La app
Expo solo tiene que:

1. Agregar `apps/mobile` al workspace y depender de `@precios/shared` (Metro consume el TypeScript fuente).
2. Reemplazar `localStorage` por `AsyncStorage` en el almacenamiento de la lista (la interfaz ya está aislada).
3. Reemplazar el input de archivo por `expo-document-picker` + `expo-file-system` para importar el CSV.
4. Abrir la tienda online con `Linking.openURL` y copiar la lista con `expo-clipboard`.

Fuera de alcance del MVP: autenticación, deploy, notificaciones de ofertas y gráficos de histórico (los precios
ya se guardan con fecha).

## Atribución

Fuente: Precios Claros – Base SEPA, Secretaría de Comercio (datos.produccion.gob.ar), licencia
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es).
