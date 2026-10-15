# 01 · Mercado, competencia y segmentos

> Informe al 2026-10-15. **[V]** = dato verificado por búsqueda web (ver «Fuentes»). **[S]** = *Supuesto*, con su razonamiento. Lo que no se pudo verificar se dice expresamente.

## 3. Mercado y competencia en Argentina

### 3.1 Contexto macro

| Dato | Valor | Fecha / fuente | Estado |
| --- | --- | --- | --- |
| IPC general | 1,9 % mensual; 33,4 % interanual; 23,6 % acumulado 2026 | sep-2026, INDEC (F1, F2) | [V] vía prensa |
| Alimentos y bebidas no alcohólicas | 2,0 % mensual, sobre el nivel general | sep-2026 (F1, F2) | [V] |
| E-commerce total | $34,0 billones en 2025 (+55 %); el adelanto de CACE decía $35,3 billones (+60 %); 25,1 M de compradores | CACE, 2025 (F3, F4) | [V], dos versiones |
| E-commerce de alimentos, bebidas y limpieza | +64 % de facturación vs. +60 % del promedio | CACE, 2025 (F4) | [V] |
| Móviles e internet | 66,6 M de conexiones (145 % de la población); 41,6 M de usuarios de internet (90,6 %) | DataReportal, fines de 2025 (F5) | [V], fuente secundaria |
| Población | Argentina 46.044.703; Salta 1.440.672 | Censo 2022, provisorio (F6, F7) | [V] |

**Lectura:** con inflación interanual de un tercio, los precios relativos entre cadenas se mueven seguido y comparar tiene valor recurrente. El smartphone es casi universal y el e-commerce de alimentos crece por encima del promedio, lo que respalda el enlace a la tienda online.

**No pude verificar:** la participación del súper online, el uso de apps de ahorro y el porcentaje de hogares con smartphone (INDEC-MAUTIC no devolvió datos recientes). Cubrirlos con CACE/Kantar e INDEC.

### 3.2 Dimensionamiento bottom-up

Supuestos **[S]**:

- **3,2 personas por hogar** → 14,4 M de hogares (46.044.703 / 3,2). Salta, 3,4 → ~424 mil. Reemplazar con el dato censal de hogares.
- **90 % de hogares con smartphone**, anclado en el 90,6 % de personas con internet [V].
- **75 % compra habitualmente en cadenas**; el resto, en almacén, feria o mayorista.
- **Precio de referencia $3.500/mes ($42.000/año).** Con una compra mensual de $400.000 [S] y un ahorro del 9 % (caso medido sin promos), el ahorro ronda $36.000/mes y el precio es ~10 % de eso. Valores de oct-2026; la conversión a USD va en la sección financiera.
- **SAM = 40 % del TAM**: hogares que planifican y comparan.

| Nivel | Definición | Hogares | Ingreso anual potencial |
| --- | --- | ---: | ---: |
| TAM nacional | 14,4 M × 90 % × 75 % | 9,7 M | $408 mil millones |
| SAM nacional | 40 % del TAM | 3,9 M | $163 mil millones |
| SAM Salta | 424 mil × 67,5 % × 40 % | 114 mil | $4.805 millones |

**SOM: suscriptores pagos sobre el SAM.** Las penetraciones son hipótesis **[S]** sin benchmark propio: el MVP no tiene usuarios.

| Escenario | Salta, año 1 | Nacional, año 3 | Ingreso anual (Salta / Nacional) |
| --- | --- | --- | --- |
| Conservador | 0,5 % → 572 | 0,1 % → 3.900 | $24 M / $163 M |
| Base | 1,5 % → 1.716 | 0,3 % → 11.700 | $72 M / $490 M |
| Optimista | 3,0 % → 3.432 | 0,6 % → 23.300 | $144 M / $979 M |

**Conclusión:** Salta sirve para validar, no para sostener el negocio: $72 M anuales en el caso base no pagan un equipo. La tesis cierra solo con expansión provincial, que es barata porque SEPA es nacional y el ETL acepta varias provincias. Orden sugerido **[S]**: Jujuy y Tucumán (verificar si tienen las mismas cadenas), luego Córdoba, Mendoza y Santa Fe por tamaño.

### 3.3 Mapa competitivo

| Actor | Qué hace | Monetización | Debilidades / brecha |
| --- | --- | --- | --- |
| **Precios Claros** (oficial) [V, 15/10/2026, F8] | Búsqueda hasta 30 comercios; **compara hasta 4 sucursales**; «Mi lista» (imprimir o enviar por mail); promos A/B; EAN. La página no menciona app móvil | Ninguna (política pública) | Tope de 4 sucursales; no figuran importación de listas, «mejor combinación» ni enlace a la tienda online. Admite que no verifica los datos |
| **PrecioYa** [V, 9/9/2026, F9] | App con 6 cadenas (La Anónima, Carrefour, Disco, Jumbo, Vea, ChangoMás), lista que calcula la cadena conveniente por ítem, histórico, beneficios bancarios, «mejor día», folletos | No informada | **Competidor más directo, con nombre casi idéntico** (revisar marca en INPI). La nota no lista DIA, que en Salta tiene 24 de 43 sucursales. Cobertura geográfica y empresa no informadas |
| **Mirá Precios** [V, 20/8/2025, F10] | Escáner, carrito virtual con IA, exporta la lista a la web del súper; Carrefour, Jumbo, Disco, Coto | No informada | Escáner y exportación: paridad. No lista DIA |
| **Pricely, Precialo** [V, F10] | Webs con base diaria, escaneo y tendencias (Pricely); historial y alertas (Precialo) | No informada | Centradas en el producto suelto; sin total por tienda en la nota |
| **Servidos** [V, 15/10/2026, F11] | Comparador gratuito con datos SEPA, solo CABA y GBA, sin lista guardada | Probable publicidad (no confirmado) | Cobertura geográfica; es una herramienta secundaria |
| Billeteras, bancos y apps de cupones (MODO, Mercado Pago, Cuenta DNI) | **No relevadas por búsqueda** | — | Complementarias: descuentos por medio de pago que SEPA no refleja |

**Brecha que ocupa PreciosYa:** el flujo «mi lista mensual → total por cada sucursal de mi ciudad → mejor combinación → tienda online», con promos que muestran condición y vencimiento, y foco en el interior (6 cadenas y 43 sucursales en Salta). Precios Claros resuelve el producto suelto y la comparación de 4 comercios; de las apps privadas, solo Servidos informa cobertura (CABA/GBA).

### 3.4 Tendencias y amenazas

1. **Barrera de entrada baja.** Datos abiertos (CC BY 4.0) y varios comparadores. El diferencial no puede ser el dato.
2. **El Estado mejora Precios Claros.** Ya tiene lista, comparación y promos; con app e importación, lo básico queda gratis. Probabilidad media **[S]**.
3. **Las cadenas.** No hay evidencia de que comparen entre sí, y no les conviene. El riesgo es el tráfico: descuentos exclusivos en su canal propio **[S]**.
4. **PrecioYa.** Falta conocer su uso, cobertura y modelo.
5. **Dependencia de SEPA.** La disposición 494/2024 puede cambiar y la calidad es irregular (sub-ZIPs vacíos o corruptos y sucursales mal ubicadas, documentado en el README).
6. **Promos asimétricas.** En Salta, DIA y La Anónima informan muchas, Carrefour pocas y Vea, Jumbo y Changomás ninguna. El «ahorro con promos» favorece a quien las declara.

## 4. Propuesta de valor y segmentos

### 4.1 Segmentos priorizados

Tamaños **[S]** como % del SAM, no excluyentes; validar con el Censo 2022.

| # | Segmento | Tamaño [S] | Dolor | Trabajo a resolver (JTBD) | Pago hipotético [S] |
| --- | --- | --- | --- | --- | --- |
| 1 | **Hogares con compra mensual planificada** | Núcleo (100 %) | Recorrer varios súper o comparar a mano; ahorro imposible de verificar | «Cuando armo la compra del mes, quiero saber dónde sale más barata la lista completa, para gastar menos sin perder tiempo» | $2.500–4.500/mes |
| 2 | **Familias numerosas (4+)** | ~30–35 % | Compra grande, mucho en juego | Ídem, más repartir entre tiendas y cargar el carrito online | $3.500–6.000/mes |
| 3 | **Jubilados** | ~20 % | Ingreso fijo erosionado; sensibles a promos | «Que me digan dónde conviene y qué promo vence esta semana» | $1.500–3.000/mes; suele pagar un familiar |
| 4 | **Estudiantes y hogares chicos** | ~15 % | Compras chicas, ahorro absoluto bajo | Ver el precio mientras compro (escáner) | $0–2.000/mes; aportan tráfico, no ingresos |
| 5 | **Microcomercios y almacenes** | No estimable | Reposición cara; comparan mayoristas por WhatsApp | Saber dónde reponer más barato | $8.000–15.000/mes. **Hoy no hay mayoristas en la base de Salta**: hipótesis de fase 2 |

**Lanzamiento:** segmentos 1 y 2 juntos (mismo producto, más ahorro en el 2). El 3 llega por referido familiar. El 4 y el 5 se postergan.

### 4.2 Propuesta de valor

**En una frase:** *subí tu lista del mes y sabé en qué súper te conviene comprarla completa, cuánto ahorrás y cómo repartir la compra entre tiendas, con los precios oficiales de góndola.*

| Promesa medible | Métrica | Línea de base |
| --- | --- | --- |
| 1. Resultado rápido | Tiempo hasta el ranking de sucursales para una lista completa | 1,6 s de cómputo para 500 ítems (medido); falta medir de punta a punta en móvil |
| 2. Ahorro explicado en pesos | Diferencia entre cadena única y recomendada, y entre cadena única y combinación | Un caso de 14 productos: $138.809 en la mejor cadena única vs. $125.928 (−9 %) sin promos o $108.295 (−22 %) con promos |
| 3. Transparencia | % de ítems encontrados; promos con condición y vencimiento | 11.234 de 39.930 productos están en 2+ cadenas (28 %) |

### 4.3 Diferenciales y defendibilidad

| Diferencial | Frente a | Defendibilidad |
| --- | --- | --- |
| Lista completa → **total por cada sucursal** | Precios Claros (4) | Media; el Estado puede replicarlo |
| **Mejor combinación** con y sin promos | Todos los relevados | Media-alta: depende del algoritmo y de resolver productos dudosos |
| Promos con condición y vencimiento | Precios Claros (la página no menciona vencimiento) | Media: es limpieza de texto libre |
| Enlace a tienda online y «Copiar lista» | Mirá Precios ya exporta | **Paridad** |
| Escáner de código de barras (a construir) | Mirá Precios y Pricely ya escanean | **Paridad**: requisito de entrada |
| Foco en el interior (DIA, Vea, La Anónima) | Apps sin cobertura informada | Media: es cobertura, no tecnología |

El foso real es la **calidad de la recomendación y el hábito mensual** (lista guardada, histórico), no el dato.

### 4.4 Qué NO prometer

- **«El precio final que vas a pagar».** SEPA publica precios de góndola informados por cada cadena y la tienda online puede diferir. Promesa correcta: *«te decimos dónde conviene mirar; confirmá el total antes de comprar»*.
- **«Ahorrás 22 %».** Es un caso de 14 productos. Mostrar el ahorro de cada lista, nunca un promedio sin respaldo.
- **Promos comparables entre cadenas.** Vea, Jumbo y Changomás no informan promos: pueden parecer más caras solo por no declararlas.
- **Stock en tiempo real ni descuentos por billetera o banco** que SEPA no recoja.
- **Cobertura total.** En Salta hay 6 cadenas y 43 sucursales; no hay almacenes, mayoristas ni ferias.

## Supuestos clave a validar

1. Hogares por provincia (3,2 y 3,4 personas) contra el dato censal.
2. Que el 40 % de los hogares planifica y compara (SAM): entrevistas en Salta.
3. Disposición a pagar $3.500/mes: test de precio con 30+ hogares.
4. Compra mensual ($400.000) y ahorro real (~9 %): medir con listas reales, no con una de 14 ítems.
5. Penetración y conversión freemium del SOM: pilotear antes de proyectar.
6. Diferencia entre precio SEPA y tienda online, en una muestra por cadena.
7. Alcance real de PrecioYa: cobertura, usuarios, modelo y marca.
8. Si el Estado planea una app oficial de Precios Claros.

## Fuentes (consultadas el 2026-10-15)

- F1. Canal 26, inflación de septiembre, 13/10/2026: https://www.canal26.com/economia/2026/10/13/la-inflacion-de-septiembre-fue-de-19-y-acumula-un-alza-de-236-en-lo-que-va-del-2026/
- F2. iProUP, INDEC confirma 1,9 % en septiembre (oct-2026): https://www.iproup.com/finanzas/72300-indec-confirma-inflacion-de-19-en-septiembre-categorias-con-mayor-aumento.amp (sin consultar el informe técnico de INDEC)
- F3. Mercado, estudio anual CACE 2025: https://mercado.com.ar/tendencias/comercio-electronico-el-estudio-anual-de-cace-midio-34-033-238-millones-en-2025
- F4. Mercado, adelanto CACE (5/2/2026): https://mercado.com.ar/tendencias/cace-el-ecommerce-facturo-35-326-983-millones-en-2025-y-subio-60
- F5. DataReportal, Digital 2026 Argentina (datos de fines de 2025): https://datareportal.com/reports/digital-2026-argentina
- F6. BAE Negocios, Censo 2022 (31/1/2023): https://www.baenegocios.com/sociedad/resultados-del-censo-2022-argentina-tiene-46-044-703-habitantes-20230131-0059.html
- F7. La Voz, habitantes por provincia, Censo 2022 provisorio (2023): https://grupoclarin-la-voz-prod.cdn.arcpublishing.com/ciudadanos/censo-2022-una-por-una-cuantos-habitantes-hay-en-cada-provincia-segun-los-primeros-datos
- F8. Precios Claros, sitio oficial (15/10/2026): https://www.preciosclaros.gob.ar
- F9. InfoNegocios, PrecioYa (9/9/2026): https://infonegocios.info/plus/precioya-la-app-que-compara-precios-de-supermercados-en-tiempo-real-con-diferencias-de-hasta-81-por-el-mismo-producto
- F10. Canal 26, apps para comparar precios (20/8/2025): https://www.canal26.com/economia/2025/08/20/tecnologia-al-servicio-del-ahorro-las-apps-para-comparar-precios-que-estan-revolucionando-el-bolsillo/
- F11. Servidos (15/10/2026): https://servidos.ar/comparador-precios-supermercados
- Datos propios: base SEPA de Salta del 15/10/2026 (README).
