# Revisión de código independiente — PreciosYa

Revisión de solo lectura sobre el estado commiteado de `main` (commit `94d968b`). La cerré antes de terminar el
barrido completo por pedido del coordinador: al final hay una sección «Qué quedó sin revisar» y cada hallazgo dice si
lo **reproduje** o si sale **solo de leer el código**.

## Resumen ejecutivo

- Los números que ve el usuario tienen dos problemas de fondo, ambos verificados con la base real (copia temporal de
  `sepa`): las promos «Llevando 2 unidades» (324 filas, todas de La Anónima) se aplican con cualquier cantidad, y hay
  160 precios de Changomas de entre $0,10 y $9,90 (comida preparada) que el ETL deja pasar y que salen como «mejor
  precio» en búsqueda y comparación.
- Hay un DoS sin autenticación por cantidades enormes: por JSON da `500` y por CSV una cantidad `1e1000000` hace que
  `cantidad_json` tarde ~11,5 s de CPU en un solo request (con exponentes mayores no terminó en mi prueba).
- Lo demás está bastante bien armado: SQL siempre parametrizado, no se extrae nada del ZIP por nombre (sin zip-slip),
  el front valida todos los `href`, usa `rel="noopener noreferrer"`, no usa `dangerouslySetInnerHTML` y el CSV que
  se descarga es una plantilla estática (no hay inyección de fórmulas).
- Robustez del ETL: aceptable (transacción por cadena, upserts idempotentes), pero cada corrida queda en `estado='error'`
  por un sub-ZIP corrupto conocido, y la API muestra la fecha más nueva aunque esté cargada a medias.

## Tabla de hallazgos (por severidad)

| # | Sev. | Dónde | Resumen | Verificación |
|---|------|-------|---------|--------------|
| 1 | Alto | `apps/api/app/promos.py:74-109` | Promos condicionadas por cantidad («Llevando 2 unidades») se usan siempre | Reproducido (API + datos reales) |
| 2 | Alto | `apps/etl/sepa_etl/normalize.py:51-71`, `load.py:330-334` | Precios placeholder ($0,10) y `0.004 -> 0.00` entran como precio válido | Reproducido |
| 3 | Alto | `apps/api/app/comparador.py:63-66`, `schemas.py:98`, `csv_lista.py:74-85` | Cantidad enorme: `500` por JSON y CPU/memoria por CSV | Reproducido |
| 4 | Medio | `apps/api/app/routers/listas.py:123-167` | Multipart sin tope real: el cuerpo se recibe entero (a disco) antes de chequear 1 MB | Solo por lectura |
| 5 | Medio | `apps/api/app/consultas.py:74-79` | La «fecha vigente» es `max(fecha)` global: una carga parcial/fallida pasa a ser lo que ve todo el mundo | Solo por lectura |
| 6 | Medio | `apps/api/app/promos.py:16-18`, `apps/api/Dockerfile` | «Hoy» se calcula en UTC: las promos que vencen hoy desaparecen a las 21:00 de Argentina | Solo por lectura |
| 7 | Medio | `apps/etl/sepa_etl/load.py:432`, `cli.py:29-35` | Cada corrida termina en `error` por un sub-ZIP roto crónico; el código de salida no distingue | Reproducido en `etl_runs` |
| 8 | Medio | `apps/etl/sepa_etl/load.py:205-213` | Un campo con NUL (u otro valor que rechace COPY) tira abajo toda la cadena | Solo por lectura |
| 9 | Bajo | `apps/api/app/promos.py:33-71` | Se ignora el «Desde» de la promo; sin fecha «hasta» una promo nunca vence | Datos reales: hoy no pega |
| 10 | Bajo | `apps/etl/sepa_etl/download.py:107-122` | No se valida esquema/host de la URL de descarga ni se limita el tamaño | Solo por lectura |
| 11 | Bajo | `apps/etl/sepa_etl/parse.py:133-170` | Sin tope de largo de línea; comilla sin cerrar se come hasta 128 KB de filas | Solo por lectura |
| 12 | Bajo | `docker-compose.yml:7,24`, `db/init/01_schema.sql` | La API se conecta como superusuario con `sepa/sepa` | Solo por lectura |
| 13 | Bajo | `apps/api/pyproject.toml:10-17`, `Dockerfile` | Dependencias sin tope ni lockfile en la imagen | Solo por lectura |
| 14 | Bajo | `apps/api/app/comparador.py:154-163,236-246` | Subtotales redondeados por ítem vs. total redondeado una vez: puede diferir 1 centavo | Solo por lectura |
| 15 | Bajo | `apps/web/src/pages/Buscar.tsx:100` | Mientras carga una búsqueda nueva se muestran resultados viejos rotulados con la consulta nueva | Solo por lectura |

## Detalle

### 1. [Alto] Promos «Llevando N unidades» se aplican sin mirar la cantidad

- **Dónde:** `apps/api/app/promos.py:74-109` (`elegir_precio`), consumido por `consultas.py` y `comparador.py`.
- **Qué pasa:** la leyenda de la promo trae la condición, pero `elegir_precio` solo mira vigencia («hasta») y toma el
  mínimo. En los datos reales hay 324 filas «Llevando 2 unidades» (323) y «Llevando 1800 unidades» (1), todas de La
  Anónima (comercio 2). Ejemplo real: EAN `7702018913688`, lista $12.900, promo $6.450 «Llevando 2 unidades».
  Pedido: `POST /listas/comparar` con `{"items":[{"ean":"7702018913688","cantidad":1}]}` → La Anónima `precio_usado`
  6450, total 6450 y recomendada, contra Carrefour 14.365. Comprando 1 unidad cuesta 12.900 (el total correcto de
  la promo de 2 unidades es 12.900, o sea 6.450 c/u solo cuando se llevan de a 2). Con cantidad 3 también se subestima
  (3 × 6.450 = 19.350 vs. 12.900 + 12.900 = 25.800). Con «Llevando 1800 unidades» es absurdo.
  Esto además puede cambiar la sucursal recomendada y el «mejor combinación».
- **Cómo lo verifiqué:** consulta a la copia de la base + request a la API local. La UI sí muestra la leyenda
  (`PromoDetalle`), pero el total, el ranking y los ahorros ya salen contaminados.
- **Arreglo:** extraer la condición en `promos.py` (p. ej. `re.search(r"llevando\s+(\d+)\s+unidades", leyenda, re.I)` →
  `min_unidades`) y pasar la cantidad a `elegir_precio`. Si `cantidad < min_unidades`, descartar esa promo. Para
  cantidades mayores, calcular `(cantidad // n) * n * promo + (cantidad % n) * lista` en el comparador. Mientras
  tanto, lo mínimo es tratar como «no aplicable» toda leyenda con «unidades» cuando `cantidad < N`.

### 2. [Alto] Precios placeholder y redondeo a cero en el ETL

- **Dónde:** `apps/etl/sepa_etl/normalize.py:51-71` (`parse_precio`), `load.py:330-334`.
- **Qué pasa (datos):** en la base real hay 160 filas de Changomas (comercio 11) con precio entre $0,10 y $9,90
  (platos preparados: «SC TARTA ENSALADA», «HP POLLO PAP O ENS»…) y 2 de Carrefour a $1,00. `GET
  /productos?q=SC+TARTA+ENSALADA` devuelve `mejor_precio: 0.1`. Cualquier lista con esos productos hace ver más
  barato a Changomas. Además hay 13 precios de lista < 20 % de la mediana del mismo EAN (p. ej. alcohol en gel a
  $205,20 contra mediana $3.890), probable error de unidad/carga de la fuente.
- **Qué pasa (código):** `parse_precio` chequea `d <= 0` **antes** de `quantize`: `parse_precio('0.004')` →
  `Decimal('0.00')` (se guarda un precio 0; la API lo trata como NULL por `_valido`, pero igual cuenta como fila con
  precio). Y `parse_precio('9999999999.999')` → `Decimal('10000000000.00')`, que **desborda `NUMERIC(12,2)`** y hace
  fallar el COPY/INSERT de **toda la cadena** (ver #8). Ambos reproducidos.
- **Arreglo:** cuantizar primero y validar después: `d = d.quantize(Decimal("0.01")); if d < MIN_PRECIO or d >= _LIMITE_PRECIO: return None`
  con `MIN_PRECIO = Decimal("1.00")` (y contar/loguear lo descartado en `EstadCadena`). Para los outliers, un filtro
  relativo en la API (ignorar precios < 10 % de la mediana con ≥ 3 sucursales) o una marca `sospechoso` en el ETL.

### 3. [Alto] Cantidad enorme: `500` por JSON y CPU/memoria por CSV

- **Dónde:** `schemas.py:98` (`cantidad: float`, `gt=0`, sin máximo), `csv_lista.py:74-85` (`Decimal` sin máximo),
  `comparador.py:58-66` (`dinero`, `cantidad_json`).
- **JSON:** `{"items":[{"ean":"7702018913688","cantidad":1e30}]}` → `decimal.InvalidOperation` en `dinero()`
  (`quantize` no entra en 28 dígitos de precisión) → **HTTP 500** (con `1e20` anda; el corte está cerca de 1e22).
  Reproducido.
- **CSV (`multipart`):** `parsear_cantidad` acepta `1e1000000`. `cantidad_json` hace `int(valor)` sobre ese `Decimal`
  (`comparador.py:66`): medí **11,5 s** de CPU para exponente 10⁶ en un solo request; con 10⁷ no terminó dentro de mi
  tope de 90 s (crece de forma superlineal; con exponentes del orden de 10⁹, que `Decimal` acepta, es CPU y memoria
  sin cota). Es una llamada de C que no cede el hilo. 1 MB de CSV alcanza para repetirlo en 500 ítems.
- **Arreglo:** tope de negocio en ambos caminos (el front ya usa `CANTIDAD_MAX = 9999`): `Field(1, gt=0, le=9999, allow_inf_nan=False)`
  y en `parsear_cantidad` rechazar `cantidad > 9999` **antes** de usarla (y limitar el largo del texto a ~12
  caracteres). Defensa extra: `except decimal.DecimalException` → 422.

### 4. [Medio] Multipart sin tope real de tamaño (solo por lectura)

- **Dónde:** `routers/listas.py:123-127,163-169`.
- **Qué pasa:** el límite de 1 MB se aplica con `Content-Length` (que un cliente con `Transfer-Encoding: chunked` no
  manda) y, para el multipart, **después** de `await request.form()`, que parsea y spoolea el cuerpo completo a
  archivo temporal. El JSON sí está bien (streaming con corte en `MAX_BYTES`). Un POST multipart chunked de varios GB
  llena el disco del contenedor antes de devolver el 413. No lo reproduje.
- **Arreglo:** leer `request.stream()` con contador (igual que `_entradas_desde_json`) y recién entonces parsear; o
  poner el límite en el proxy delante de uvicorn (`client_max_body_size`) y documentarlo.

### 5. [Medio] La fecha vigente es `max(fecha)` global (solo por lectura)

- **Dónde:** `consultas.py:74-79`.
- **Qué pasa:** el ETL carga por cadena en transacciones separadas. En cuanto entra la primera cadena de un día nuevo,
  `ultima_fecha()` pasa a ese día y todos los endpoints ven solo lo cargado; si otra cadena falla (hoy una falla
  siempre, ver #7) esa cadena desaparece de la comparación hasta el día siguiente, y las recomendaciones cambian
  sin que nadie lo note. Durante la carga (~1 min) pasa lo mismo.
- **Arreglo:** que `/health` y la API usen la última fecha con `etl_runs.estado = 'ok'`, o la última fecha en la que
  están todas las banderas que estaban en la fecha anterior; alternativamente, resolver por sucursal el último día
  disponible.

### 6. [Medio] «Hoy» en UTC (solo por lectura)

- **Dónde:** `promos.py:16-18` (`date.today()`), imagen `python:3.12-slim` sin `TZ`.
- **Qué pasa:** el contenedor corre en UTC; de 21:00 a 24:00 hora de Argentina `hoy` ya es el día siguiente, así que
  una promo «hasta 15/10/2026» se descarta a las 21:00 del 15/10. El front (`fechaIsoLocal`) usa hora local del
  navegador, por lo que el aviso «vence hoy» y el precio usado pueden contradecirse.
- **Arreglo:** `datetime.now(ZoneInfo("America/Argentina/Salta")).date()` (agregar `tzdata` a las dependencias).

### 7. [Medio] Corridas siempre en `error` y exit code engañoso

- **Dónde:** `load.py:432`, `cli.py:29-35`.
- **Qué pasa:** en `etl_runs` de la base real las 4 corridas del 15/10 están en `estado='error'` por el sub-ZIP del
  comercio 36 (`BadZipFile`), conocido y permanente. Un monitor que mire el estado ve rojo siempre (se pierde la
  señal cuando falle algo de verdad). Además `cmd_load` sale con código 1 solo si hubo error **y** 0 filas
  insertadas: una corrida con una cadena real fallada pero otras insertadas sale con 0, y re-correr el mismo día
  (0 filas nuevas) sale con 1.
- **Arreglo:** lista de «errores conocidos» por nombre de sub-ZIP (estado `ok_con_avisos`) y distinguir en el exit code
  «falló una cadena que tenía sucursales en el filtro».

### 8. [Medio] Un valor rechazado por COPY aborta toda la cadena (solo por lectura)

- **Dónde:** `load.py:205-213` y el `except Exception` de `load.py:412`.
- **Qué pasa:** cualquier fila que Postgres rechace (NUL en `descripcion`/`marca`/leyenda, el desborde de #2) revierte
  la transacción de la cadena entera (decenas de miles de precios) y solo queda una línea de error. En Python ≥ 3.11
  `csv` ya no frena por NUL, así que el NUL llega hasta psycopg. No lo reproduje.
- **Arreglo:** sanear en `LectorCsv.filas` (`v.replace("\x00", "")`) y validar rangos en el ETL; opcionalmente cargar por
  lotes con savepoint para aislar el lote malo.

### 9. [Bajo] Vigencia: se ignora el «Desde» y la falta de «hasta» es «vigente para siempre»

- **Dónde:** `promos.py:33-71`.
- Las leyendas reales traen «Desde el 07/10/2026 Hasta el 18/10/2026»; solo se usa el «hasta». Con la carga actual no
  pega (todos los «desde» son ≤ 15/10), pero con `?fecha=` en el pasado o datos pre-cargados una promo futura cuenta.
  Las leyendas «Hasta agotar stock o finalice vigencia» (miles de filas de DIA) nunca vencen: es lo esperable, pero
  conviene que la UI lo diga. Revisé con la base real que **toda** leyenda con fecha parseable queda cubierta por la
  regex (ninguna escapa), y no vi riesgo de backtracking catastrófico.

### 10. [Bajo] Descarga del ETL: sin validar URL ni tamaño

- **Dónde:** `download.py:107-122`.
- `recurso.url` viene del JSON de CKAN y se descarga tal cual (permite `http://`, sigue redirecciones, el reintento
  solo está montado en `https://`). Tampoco hay tope de bytes (si no hay `Content-Length` se escribe hasta llenar el
  disco). CKAN es un dominio oficial y se consulta por HTTPS, así que el riesgo es bajo.
- **Arreglo:** exigir `urlparse(url).scheme == "https"` y `hostname.endswith(".produccion.gob.ar")` (también tras la
  redirección con `resp.url`), y cortar si `descargado > 5 * size_esperado`.

### 11. [Bajo] Parser CSV del ETL: memoria y pérdida silenciosa

- **Dónde:** `parse.py:133-170`.
- `for linea in self._fp` no limita el largo de línea (un archivo sin saltos de línea se lee entero a memoria). Una
  comilla de apertura sin cierre al inicio de un campo hace que `csv.reader` junte líneas hasta el límite de 128 KB
  (`field_size_limit`) y luego descarte todo eso contado como **una sola** fila descartada; no hay log por fila.
- **Arreglo:** leer con `readline(MAX_LINEA)`; loguear `descartadas` por archivo cuando supere un umbral.

### 12. [Bajo] Credenciales y privilegios

- **Dónde:** `docker-compose.yml:7,24`, `.env.example`.
- Puertos solo en `127.0.0.1` (bien). Pero la API usa el usuario `sepa` (superusuario de la imagen) con clave `sepa`; la
  protección de solo lectura es una opción de conexión que cambia con un `SET` si alguna vez hubiera una inyección.
  **Arreglo:** rol `api_ro` con `GRANT SELECT` en `db/init` y clave real en `.env` para producción.

### 13. [Bajo] Dependencias

- `fastapi>=0.115`, `uvicorn>=0.30`, etc., instaladas desde `pyproject.toml` sin lockfile: cada build puede traer otra
  versión. Fijar con `pip-compile`/`uv lock` y correr `pip-audit` en CI. (No corrí auditoría de vulnerabilidades.)

### 14. [Bajo] Redondeo

- `comparador.py` redondea cada subtotal al mostrarlo y el total una sola vez sobre la suma exacta. Con cantidades
  fraccionarias (0,5 kg × $1,01 = $0,505 por dos ítems) la suma visible puede diferir en $0,01 del total. Es cosmético;
  si importa, sumar los subtotales ya cuantizados.

### 15. [Bajo] Front: resultados viejos con rótulo nuevo

- `Buscar.tsx:100`: durante la recarga se muestran los `data` anteriores con el texto «N resultados para «<consulta nueva>»»
  (y `role="status"` lo anuncia). No hay condición de carrera de datos (el `useFetch` aborta y descarta respuestas
  viejas), solo el rótulo engañoso.

## Verificado y sin problemas

- **Inyección SQL:** todas las consultas de la API usan parámetros enlazados (incluido `unnest(CAST(:textos AS text[]))`
  y el operador `<%`). El único SQL armado con f-string, `asegurar_particion` (`load.py:188`), se compone de un objeto `date`
  (nombre `precios_YYYY_MM` y fechas ISO): no es inyectable. Diciembre→enero está bien (`date(year + (month == 12), month % 12 + 1, 1)`).
- **Zip-slip / archivos temporales:** los miembros del ZIP nunca se extraen por nombre; los sub-ZIP van a `TemporaryFile` anónimo
  y se leen por stream. `ruta_destino` sanea el nombre del archivo descargado.
- **Descarte con log:** filas filtradas, sin precio, sin código y descartadas por parseo se cuentan por cadena y se loguean; las
  sucursales inconsistentes se loguean una por una.
- **Datos reales:** no hay EAN que difieran solo en ceros a la izquierda (la unificación entre cadenas funciona hoy);
  ningún precio ≤ 0; ninguna leyenda con fecha escapa a `parsear_vigencia`.
- **Comparador:** orden por cobertura y total con desempate por id (determinista), `ahorro_vs_recomendada` compara solo
  los ítems que tiene la recomendada, `fusionar_items` suma duplicados, agrupación por tienda online. Lo leí con
  atención y no encontré errores de lógica aparte de #1 y #14.
- **Subida de archivos:** el JSON se corta en streaming a 1 MB; el CSV se decodifica con `utf-8-sig`/`cp1252`, se quitan NUL, tope de 500 ítems
  y mensajes de error sin trazas. Los errores de base devuelven 503 genérico.
- **CORS:** lista explícita de orígenes (solo localhost por defecto), sin credenciales.
- **Contenedor y red:** la API corre como usuario no root con `HEALTHCHECK`; los puertos se publican en `127.0.0.1`.
- **Front:** no hay `dangerouslySetInnerHTML`/`innerHTML`/`eval`; todos los `href` dinámicos pasan por `urlSegura` (solo
  http/https) y los enlaces `_blank` llevan `rel="noopener noreferrer"`; `localStorage` está envuelto en `try/catch` y
  `deserializarLista` descarta lo que no tiene forma; el único archivo que se descarga es la plantilla CSV estática, así que **no hay
  inyección de fórmulas**; la comparación guarda una `firma` del request y avisa si la lista cambió; `useFetch`
  cancela y descarta respuestas viejas; `MiLista.comparar` aborta el pedido anterior.

## Huecos de tests

- Ningún test cubre **promos condicionadas por cantidad** (#1), así que el comportamiento actual no está documentado ni protegido.
- Falta un test de **cantidades extremas** (`1e30` por JSON, `1e1000000` por CSV) y de `cantidad` fraccionaria con redondeo.
- `parse_precio` no tiene casos de borde de redondeo (`0.004`, `9999999999.999`) ni de precios placeholder/outliers.
- Sin test de **carga parcial**: qué ve la API si el día nuevo solo tiene algunas cadenas (#5).
- Sin test de `ETL` con **NUL**, comilla sin cerrar o línea gigante; ni de reanudación tras una cadena fallida (que las demás queden).
- Sin test de zona horaria para `promo_vigente` en el borde 21:00–24:00 (#6) ni de `?fecha=` en el pasado con promos vencidas hoy.
- Sin test del límite de 1 MB en **multipart chunked** (solo el caso con `Content-Length`).
- Búsqueda: no hay caso de `q` con NUL / muy largo, ni de consulta de una sola palabra genérica («leche») que se **resuelve sola** con
  puntaje 1,0 a un producto cualquiera sin pedir confirmación (no verificado, ver abajo).
- Del lado del front no hay tests de componentes (solo `packages/shared`): ni el aviso de lista desactualizada, ni `urlSegura` aplicada a cada enlace.

## Qué quedó sin revisar o sin verificar

- **No** corrí `git log -p` buscando secretos en el historial, ni audité dependencias (`pip-audit`, `npm audit`).
- **No** medí el costo de `POST /listas/comparar` con 500 ítems de una palabra genérica (LATERAL + `count(*)` por candidato) ni de un `q`
  de ~16 KB en `/productos`; el `statement_timeout` de 30 s acota cada consulta, pero con el pool por defecto (5 + 10) unos pocos
  requests concurrentes pueden agotarlo. Es el próximo punto que miraría.
- **No** reproduje #4, #5, #6, #8 ni #10: salen de leer el código.
- **No** verifiqué que `q=%00` o un `ean` con NUL produzca 503 (psycopg rechaza NUL en parámetros y el handler global lo traduce a «base no disponible»).
- **No** revisé a fondo el contenido de los tests del ETL/API ni `packages/shared/*.test.ts`, ni accesibilidad más allá de roles/etiquetas obvios.
- Resolución de ítems: una palabra suelta tiene `word_similarity = 1,0` contra cualquier descripción que la contenga, así que `resolucion.py` la
  marca «resuelta» (≥ 0,65) y elige el producto presente en más sucursales sin avisar de la ambigüedad. Lo derivé de la documentación de
  `busqueda.py` y de la consulta, no lo corrí con la base real.
- Limpieza: la base temporal `rev_main` y `.venv-rev` se borraron al terminar; no toqué la base `sepa` (solo lecturas con
  `default_transaction_read_only=on` para copiar datos).
