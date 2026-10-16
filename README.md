# PreciosYa

Comparador de precios de supermercados de **Salta** con los datos abiertos SEPA (Precios Claros).

Cargás tu **lista de compras del mes** (un CSV o a mano) y la app te dice **en qué súper conviene comprar**,
cuánto ahorrás y te lleva a la **tienda online** de esa cadena. También podés buscar un producto y ver en qué
sucursal está más barato. Los precios se **actualizan solos todos los días** y hay un panel de administración con
un botón para actualizarlos cuando quieras.

| Buscar | Recomendación | Mejor combinación | Administración |
| :---: | :---: | :---: | :---: |
| <img src="docs/capturas/buscar.png" width="200" alt="Búsqueda de productos con el mejor precio de cada uno"> | <img src="docs/capturas/recomendacion.png" width="200" alt="Recomendación: en qué súper comprar, total y comparación por cadena"> | <img src="docs/capturas/mejor-combinacion.png" width="200" alt="Mejor combinación por cadena, con vencimiento y condiciones de cada promo"> | <img src="docs/capturas/admin-progreso.png" width="200" alt="Panel de administración con una actualización de precios en curso"> |

<sub>Capturas con la base SEPA del 15/10/2026 y la lista de ejemplo. Más: [producto](docs/capturas/producto.png), [mi lista](docs/capturas/mi-lista.png), [administración](docs/capturas/admin.png).</sub>

## Cómo se usa

1. **Mi lista** → importá un CSV con columnas `ean,descripcion,cantidad` (ver [`docs/ejemplo-lista-mensual.csv`](docs/ejemplo-lista-mensual.csv)),
   probá la lista de ejemplo, o buscá productos y agregalos. Si una línea no tiene EAN, la app busca por la descripción.
2. **Comparar** → recomendación (en qué súper comprar todo, con su total y el botón a la tienda online), comparación
   por cadena con barras, y el ranking de sucursales (más productos encontrados primero, luego menor total).
3. **Mejor combinación** → si comprás cada producto donde está más barato, agrupado por tienda, con
   «Copiar lista» para pegarla en la tienda online.
4. Los productos dudosos se resuelven eligiendo entre candidatos; los que no están en SEPA se listan aparte.
5. **Incluir promociones** (activado por defecto) → las promos de SEPA traen su condición («20% con cualquier medio
   de pago», «llevando 2 unidades») y su vencimiento, que la app muestra en cada ítem. Una promo por cantidad solo se
   aplica si pedís esa cantidad. Apagalo para comparar solo con precio de lista. Las promos vencidas se ignoran.

> **Ojo con las promos.** Solo algunas cadenas las informan: en los datos de Salta del 15/10/2026, La Anónima y
> DIA con muchas, Carrefour con pocas, y Vea, Jumbo y Changomás con ninguna. Con la lista de ejemplo, la «mejor
> combinación» baja de $125.928 (sin promos) a $109.595 por las promos, y varias vencían en menos de una semana.
> El ahorro de combinar cadenas es el que más depende de ellas.

> **Ojo con los precios.** SEPA publica los precios de góndola que cada cadena informa por sucursal. La tienda
> online de la misma cadena puede mostrar precios o promociones distintos. Usá la recomendación para decidir
> *dónde* conviene mirar y confirmá el total en la tienda antes de comprar.

## Requisitos

- Docker con Compose v2
- Node ≥ 20.19 y npm ≥ 9 (para el front)
- Python ≥ 3.12 solo si querés correr el ETL o los tests fuera de Docker (en Debian/Ubuntu: `sudo apt install python3-venv`)

## Puesta en marcha desde cero

```bash
git clone git@github.com:AntonioYurquina/precios-sepa.git && cd precios-sepa
cp .env.example .env
echo "ADMIN_TOKEN=$(openssl rand -hex 24)" >> .env     # o: make token   (sin token, /admin queda deshabilitada)

docker compose up -d --build                 # Postgres 16 con el esquema + la API (con el ETL adentro)

npm install                                  # en la raíz (workspaces: apps/web y packages/shared)
npm run dev -w apps/web                      # http://localhost:5173
```

**Primera carga de datos.** Abrí http://localhost:5173/admin, entrá con tu `ADMIN_TOKEN` y tocá **«Actualizar
precios ahora»**: descarga el ZIP de SEPA (~310 MB) y carga Salta en 1 a 5 minutos, con barra de progreso. Alternativa
por línea de comandos:

```bash
cd apps/etl
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m sepa_etl.cli inspect data/*.zip --max-cadenas 3   # opcional: ver columnas, delimitador y encoding
python -m sepa_etl.cli run                   # consulta + descarga + carga + limpieza (la misma corrida que el botón)
python -m sepa_etl.cli status                # últimas corridas
```

Verificación rápida:

```bash
curl localhost:8000/health                   # {"status":"ok","ultima_fecha":"2026-10-15",...}
curl "localhost:8000/productos?q=mermelada"  # resultados con su mejor precio
```

Para empezar de cero con la base: `docker compose down -v && docker compose up -d`. También hay un `Makefile`
(`make help`) con los atajos: `make up`, `make test`, `make etl`, `make token`, etc.

## Administración y actualización diaria

- **Botón manual:** `/admin` (protegida con `ADMIN_TOKEN`). Muestra la fecha de los datos, los totales, la última
  corrida (origen, duración, resultado), el historial y la programación, y dispara una actualización con progreso en
  vivo. No permite dos corridas a la vez (hay un bloqueo en la base compartido con el CLI).
- **Actualización automática:** la API revisa a diario, desde las **13:30 (America/Argentina/Salta)**, si SEPA publicó
  datos más nuevos que los cargados y, si es así, los actualiza. Reintenta cada 30 minutos (hasta 4 veces por día) y,
  si el servidor estuvo apagado a esa hora, se pone al día al arrancar. Se desactiva con `ACTUALIZACION_AUTOMATICA=false`.
- **Los precios se pisan:** cada corrida reemplaza los precios vigentes. Por defecto solo se conserva la fecha más
  reciente (`SEPA_CONSERVAR_DIAS=1`; `0` conserva todo). Una cadena que falla **no** pierde sus precios anteriores, y
  los productos, sucursales y comercios sin precios se limpian solo si todas las cadenas cargaron bien. Los ZIP
  descargados se podan a los 2 más nuevos.
- **Estados:** `ok`, `error` y `interrumpida`. Un sub-archivo vacío de una cadena de la que no tenemos datos (hoy, el
  comercio 36 del archivo oficial) queda como **advertencia** en el detalle y la corrida sigue en `ok`; si la cadena ya
  tenía precios, es `error`.
- **Seguridad:** el token se compara en tiempo constante, nunca se registra ni se devuelve, y sin `ADMIN_TOKEN`
  todos los `/admin/*` responden 503. Los puertos de Postgres y de la API se publican solo en `127.0.0.1`: si la
  exponés a internet, poné HTTPS delante y un token largo.

## Variables de entorno (`.env`)

| Variable | Default | Para qué |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://sepa:sepa@localhost:5432/sepa` | ETL y API fuera de Docker (dentro de Docker la API usa el host `db`) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `sepa` | Credenciales del contenedor de Postgres |
| `SEPA_PROVINCIA` | `salta` | Provincia(s) a cargar: nombre o código ISO (`AR-A`), separadas por coma |
| `ADMIN_TOKEN` | *(vacío)* | Token de `/admin`; vacío = administración deshabilitada |
| `ACTUALIZACION_AUTOMATICA` | `true` | Actualización diaria dentro de la API |
| `SEPA_HORA_ACTUALIZACION` / `SEPA_TZ` | `13:30` / `America/Argentina/Salta` | Hora y zona de la actualización diaria |
| `SEPA_REINTENTO_MIN` / `SEPA_SCHEDULER_TICK_S` | `30` / `300` | Reintentos y frecuencia con que el programador revisa |
| `SEPA_CONSERVAR_DIAS` / `SEPA_CONSERVAR_ZIPS` | `1` / `2` | Fechas de precios y ZIP que se conservan |
| `SEPA_DATA_DIR` | `./data` (`/data` en Docker) | Dónde se guardan los ZIP descargados |
| `VITE_API_URL` | `http://localhost:8000` | URL de la API para el front |

## Estructura

```
apps/etl        ETL en Python (download · inspect · load · run · status) y pipeline de actualización
apps/api        API REST con FastAPI + SQLAlchemy 2 (docs en /docs), sección /admin y programación diaria
apps/web        SPA React 18 + Vite + TypeScript + Tailwind (Buscar, Producto, Mi lista, Administración)
scripts         exportar-demo.py (captura de datos para la versión de prueba)
packages/shared tipos, cliente de la API y TODA la lógica de negocio del front (reutilizable en Expo)
db/init         esquema SQL que Postgres ejecuta al crear el volumen
docs            lista de ejemplo, capturas, informe de negocio (docs/negocio) y revisión de código
.github         CI: tests del ETL, la API y el front, y build de la imagen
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
- **Precios basura:** hay valores centinela menores a $1 (p. ej. platos preparados a $0,10) y redondeos que
  desbordarían la columna; se descartan.
- Algunos sub-ZIP del archivo oficial vienen **vacíos o corruptos** (hoy, el comercio 36): ver «Estados» arriba.
- `comercios.url` guarda el sitio de la bandera según SEPA; algunos ya no resuelven (p. ej. `veadigital.com.ar`),
  por eso la API tiene un mapeo curado de tiendas online que tiene prioridad.
- La misma localidad viene escrita de varias formas («Salta», «Ciudad de Salta», «Barrio Castañares» con el `ñ`
  roto en la fuente, «Oran», «San Ramon de la Nueva Oran»); el ETL las unifica para que el filtro por localidad
  del front sirva.
- Las promos vienen como precio + leyenda de texto libre; la API extrae el vencimiento («Hasta el 18/10/2026») y la
  cantidad mínima («Llevando 2 unidades») de la leyenda cuando existen. Algunas dicen solo «Hasta agotar stock» y
  quedan sin fecha.
- La búsqueda usa `word_similarity` de `pg_trgm` y no `similarity` pura: con consultas cortas («mermelada») contra
  descripciones largas, `similarity` rinde muy mal. Por la misma razón los umbrales para decidir si un ítem de la
  lista es «ambiguo» (0,65 resuelto, 0,45 piso de candidatos) no son los 0,35 de la spec original, que estaban
  pensados para otra métrica y resolvían texto sin sentido a un producto cualquiera. Son constantes en
  `apps/api/app/resolucion.py`.

Carga idempotente: `comercios`, `sucursales` y `productos` se upsertean (en la descripción gana la más larga) y
`precios` se inserta o se actualiza solo si cambió (`ON CONFLICT DO UPDATE … WHERE … IS DISTINCT FROM`), así que
re-ejecutar el mismo día no duplica ni reescribe filas. `precios` está particionada por mes (el ETL crea la
partición si falta) y cada fila lleva su fecha.

## Tests y calidad

```bash
# ETL
cd apps/etl && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
.venv/bin/python -m pytest                         # parser, filtro, carga, «pisar», pipeline y bloqueo (99 tests)

# API (instala también el ETL, que dispara desde /admin)
cd apps/api && python3 -m venv .venv && .venv/bin/pip install -e ../etl -e ".[dev]"
.venv/bin/python -m pytest                         # comparador, promos, CSV, endpoints, admin y programación (268 tests)

# Front
npm test -w packages/shared                        # lista, CSV, ambiguos, promos, cliente, admin y motor de la demo (217 tests)
npm run typecheck -w apps/web && npm run build -w apps/web
```

Los tests de la API usan una base aparte, que hay que crear una sola vez
(`docker compose exec db psql -U sepa -d sepa -c "CREATE DATABASE sepa_test"`, o `make test-api`); después se siembra
sola y se niega a correr contra una base cuyo nombre no termine en `_test`, así que nunca toca los datos reales. Los del
ETL crean y borran su propia base temporal. Los tests con base se saltean si no hay servidor.

La integración continua (`.github/workflows/ci.yml`) corre las tres suites y construye la imagen de la API.
[`docs/REVISION-CODIGO.md`](docs/REVISION-CODIGO.md) es una revisión independiente de seguridad y robustez; sus
hallazgos más graves (promos por cantidad, precios centinela, cantidades enormes, «hoy» en UTC) ya están corregidos.
Quedan abiertos los de severidad baja y media: la API se conecta como superusuario de la base, la descarga del ETL no
valida el host de la URL de CKAN, un `multipart` sin `Content-Length` se guarda a disco antes de rechazarse, y las
dependencias no tienen lockfile en Python.

## Versión de prueba (GitHub Pages)

Hay una **captura congelada** publicada para recibir opiniones: https://antonioyurquina.github.io/precios-sepa-demo/
(repo público aparte, `precios-sepa-demo`, que solo contiene el sitio compilado; este repo sigue privado). No tiene
servidor: la búsqueda y la comparación corren en el navegador con las mismas reglas de la API, y se verificó que dan los
mismos totales, recomendaciones y combinaciones que la API real. La búsqueda por texto es una aproximación.

Para regenerarla con datos nuevos (con la base y la API locales levantadas):

```bash
apps/api/.venv/bin/python scripts/exportar-demo.py     # captura de la base → apps/web/public/demo-data (ignorado por git)
npm run build:demo -w apps/web                         # build con VITE_DEMO=1 y base /precios-sepa-demo/
cp apps/web/dist/index.html apps/web/dist/404.html     # los enlaces directos funcionan con el truco del 404.html
# copiar apps/web/dist/ al repo precios-sepa-demo (rama main, con .nojekyll) y hacer push
```

La demo no incluye la administración, el informe de negocio ni el código del proyecto; para dejar una opinión usa un
formulario de GitHub (sin mostrar correos ni teléfonos).

## Informe de negocio

[`docs/negocio/`](docs/negocio/) tiene el análisis para convertir PreciosYa en una app móvil por suscripción:
mercado y competencia, modelo de negocio y precios, go-to-market, proyecciones, plan del proyecto según PMBOK
(acta, EDT, cronograma, presupuesto, riesgos, interesados, KPIs), marco legal y hoja de ruta técnica. Cifras en USD
constantes, con los supuestos marcados.

## Roadmap mobile (Expo)

Toda la lógica de negocio del front vive en `packages/shared` (sin React ni DOM): cálculo y formato de totales,
manejo de ambiguos, parseo del CSV del usuario, armado del request, promos, agrupación por cadena y cliente HTTP con
`fetch` inyectable. La app Expo solo tiene que:

1. Agregar `apps/mobile` al workspace y depender de `@precios/shared` (Metro consume el TypeScript fuente).
2. Reemplazar `localStorage` por `AsyncStorage` en el almacenamiento de la lista (la interfaz ya está aislada).
3. Reemplazar el input de archivo por `expo-document-picker` + `expo-file-system` para importar el CSV.
4. Abrir la tienda online con `Linking.openURL` y copiar la lista con `expo-clipboard`.

Fuera de alcance por ahora: cuentas de usuario, despliegue en producción, notificaciones de ofertas y gráficos de
histórico (los precios se pisan a propósito; para alertas de baja de precio habría que guardar un seguimiento por
usuario).

## Atribución

Fuente: Precios Claros – Base SEPA, Secretaría de Comercio (datos.produccion.gob.ar), licencia
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es). Los datos se procesan y modifican (se normalizan,
filtran y recalculan); PreciosYa no tiene vínculo ni aval del Gobierno Nacional ni de las cadenas.
