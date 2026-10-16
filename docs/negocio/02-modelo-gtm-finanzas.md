# PreciosYa · Secciones 5, 6 y 7: negocio, go-to-market y finanzas

*Corte: 15/10/2026. Base: MVP de Salta (43 sucursales, 6 cadenas, 39.930 productos, 11.234 comparables). Cifras en **USD constantes**; tipo de cambio **Supuesto: ARS 1.500/USD** (no verificado, reemplazalo por el BNA/MEP del día). Lo no verificado dice «Supuesto» o «Incierto».*

**Veredicto.** Es un negocio real pero de margen fino: a US$2/mes cada suscriptor deja ~US$1,16 netos, así que cierra solo con escala (≈3.600 suscriptores para pagar tu tiempo, ≈625 para cubrir solo costos de bolsillo) y con más de una provincia. Salta es el laboratorio, no el negocio. Lo que más mueve el resultado es el valor por instalación (precio × conversión) y la comisión de tienda; el volumen de instalaciones casi no mueve nada.

---

## 5 · Modelo de negocio y precios

### 5.1 Modelo elegido: freemium + Premium por suscripción, prueba de 7 días

Elijo **freemium con paywall suave en el momento «wow»** (cuando la app muestra cuánto se ahorra con tu lista) y 7 días de prueba de Premium.

La evidencia juega en contra: en RevenueCat 2026, el hard paywall convierte 10,7 % a día 35 contra 2,1 % del freemium, y rinde US$3,09 vs US$0,38 por instalación a día 60. Igual elijo freemium por cuatro razones propias:

1. El valor solo se ve con **la lista del usuario ya cargada**; un muro antes de eso mata la activación.
2. Un usuario gratis cuesta ~0 (el ETL corre una vez por día, ~45 s).
3. Los gratuitos son la distribución: reseñas, WhatsApp, referidos.
4. Existe una alternativa oficial gratuita para consultar precios (Precios Claros; Supuesto: no la audité aquí), así que cobrar por «buscar» pierde y cobrar por «optimizar la lista» se defiende.

Se prueba la variante hard paywall en la web durante la beta: si rinde ≥2,5× ingreso por visitante sin dañar referidos, se adopta.

### 5.2 Planes

| | **Gratis** | **Premium** | **Familiar** (fase 2) |
|---|---|---|---|
| Búsqueda y mejor precio por producto | Ilimitada | Ilimitada | Ilimitada |
| Listas | 1 lista, hasta **10 productos** (CSV: 10 líneas) | Ilimitadas, hasta 100 productos | Lo de Premium, **lista compartida**, 4 integrantes |
| Recomendación «en qué súper» | 2 comparaciones por mes | Ilimitada | Ilimitada |
| «Mejor combinación» | Solo se ve el monto de ahorro (teaser) | Completa por cadena, promos con vencimiento, «Copiar lista» | Igual |
| Historial de precios y alertas de promos por vencer | No | Sí (alertas en fase 2: requieren push) | Sí |

El tope de 10 es deliberado: la lista medida (14 productos) ya es el caso «wow» y debe quedar del lado pago.

### 5.3 Precios, ancla de valor e indexación

| Plan | ARS (con IVA) | USD @1.500 | Nota |
|---|---|---|---|
| Mensual | **2.990** | 1,99 | Precio de referencia: **US$2,00** |
| Anual | **23.900** | 15,93 | = 8 meses (33 % de descuento) |
| Familiar | 4.990/mes · 39.900/año | 3,33 · 26,60 | Fase 2 |

**Ancla de valor.** Con la lista de 14 productos (15/10/2026), la mejor combinación ahorra **$12.881** sin promos (−9 %) y **$29.214** con promos (−21 %) frente a la mejor cadena única. El mensual cuesta **10,2 %** del ahorro con promos (el default de la app) y 23 % del ahorro sin promos. Regla: el mensual no supera el 10 % del ahorro mediano medido en la app con promos. Como el ahorro se mide en pesos de góndola, sube con la inflación y el porcentaje se sostiene si el precio sigue al IPC. Las listas reales de 40+ productos deberían ahorrar más (a medir en beta).

**Regla de indexación (trimestral):** `ARS_nuevo = redondeo a …90 de max( ARS_actual × (1 + IPC acumulado INDEC del trimestre) ; US$1,80 × TC vendedor BNA )`. Piso en dólares para que una devaluación mayor que el IPC no te licúe contra costos en USD. Antes de subir a suscriptores existentes, verificar las reglas de aviso/consentimiento de Google y Apple (Incierto).

**Pricing test en beta** (web + link de Mercado Pago): mensual 2.490 / 2.990 / 3.990. Con ~100 vistas por variante solo se detectan diferencias grandes: sirve para descartar, no para afinar. Según el modelo, subir 40 % el precio es neutral si la conversión cae ~30 %, y pierde si cae 40 %.

### 5.4 Benchmarks verificados y cómo se usan

| Métrica | Benchmark | Uso en el modelo |
|---|---|---|
| Conversión mediana a día 35, freemium / hard paywall | 2,1 % / 10,7 % (RevenueCat 2026)¹ | Base: c = 2 % |
| Trial→pago: <4 días / 17–32 días | 25,5 % / 42,5 % (RevenueCat); 5–9 días: 37,4 % (cobertura secundaria) | Supuesto 33 % para 7 días (descuento por Argentina) |
| Retención anual a 1 año | 28 % (≈10,1 % de churn mensual equivalente) | Base: churn 10 % |
| Cancelaciones por fallo de cobro | 31 % Google Play, 14 % App Store | Dunning + alternativa Mercado Pago |
| Precios de apps comparables en Argentina | **No verificados** | Lo resuelve el pricing test |

¹ La fuente rotula la métrica «download-to-paid» en el gráfico y «trial-to-paid» en el texto.

### 5.5 Ingresos complementarios (por prioridad y riesgo)

| # | Fuente | Riesgo | Cuándo | Notas |
|---|---|---|---|---|
| 1 | **Referidos/afiliación con tiendas online** | Bajo-medio | Con ≥10k MAU | No encontré programa de afiliados público de Carrefour, Coto, Cencosud, La Anónima ni ChangoMás (dos búsquedas sin resultados). Mercado Libre tendría uno, pero no pude abrir sus condiciones (403) y no es supermercado. Plan: medir clics salientes con deep links con UTM desde el día 1 y ofrecer a cada cadena un acuerdo por pedido con cifras reales. **Regla: la comisión nunca altera el ranking.** |
| 2 | **Promos patrocinadas**, etiquetadas «Patrocinado» | Medio (confianza) | Con ≥20k MAU | Bloque separado del ranking de precios. |
| 3 | **B2B**: series agregadas y anonimizadas; white-label para cooperativas y almacenes | Alto (ciclo largo, datos personales) | Año 2, 2–3 pilotos | SEPA ya es abierta (CC BY 4.0): se vende el procesamiento, no el dato. Las listas de usuarios son datos personales (Ley 25.326): solo agregados con consentimiento. |

**NO hacer ahora:** publicidad display/AdMob (centavos y rompe la confianza), vender datos o listas individuales, cobrar a las cadenas por posición, delivery o marketplace propio, tráfico pago (ver 6.2), más de tres planes.

### 5.6 Mecánica de cobro e impuestos en Argentina

| Pieza | Qué pasa | Estado |
|---|---|---|
| Google Play Billing | **15 % plano** en suscripciones (Argentina entra en «all other markets»; el 10 % + 5 % rige solo en EEA, UK, US, AU, JP) | Verificado (Google Play Help) |
| Apple IAP | Small Business Program: **15 %** (hasta US$1 M); sin programa, 30 % el primer año y 15 % después | Programa verificado (Apple); 30/15 en fuente secundaria |
| RevenueCat | Gratis hasta US$2.500 de ingresos mensuales rastreados; luego 1 % (el modelo lo aplica sobre el total) | Verificado; ambiguo si el 1 % es sobre todo |
| Mercado Pago Suscripciones (web) | Plan por link sin código o API con reintentos. Comisión orden **3–6 % + IVA** según medio y plazo | **Incierto**: tarifa oficial no accesible (403), fuentes secundarias contradictorias |
| IVA 21 % servicios digitales del exterior | RG 4240/2018: los intermediarios de pago actúan como agentes de percepción; el consumidor no lo recupera, va dentro del precio | Verificado (Boletín Oficial y notas) |
| Percepción 30 % RG 5617/2024 | Pago a cuenta de Ganancias/Bienes Personales sobre pagos al exterior con tarjeta; los monotributistas pueden pedir devolución. Podría encarecer 30 % al usuario | **Incierto** si aplica a cobros en pesos de Play/Apple: probar con una compra real |
| Retenciones de Mercado Pago | Dejó de aplicar IVA/Ganancias en cobros online desde sept-2024 | Incierto (fuente secundaria) |
| Tu situación | Tratamiento de las liquidaciones de Google/Apple (¿exportación de servicios?), normativa cambiaria, IIBB Salta, tope de monotributo vs SAS | **Validar con contador**. El modelo usa carga local **Supuesto 10 %** |

Recomendación de cobro: Android primero con Play Billing vía RevenueCat; Premium también comprable en la web con Mercado Pago sobre la misma cuenta (sale 9–12 puntos más barato y evita la percepción). Validar la política de pagos de Play antes de enlazar desde la app (Incierto). Apple Small Business Program desde el día 1. Requiere cuentas de usuario (hoy fuera del MVP).

---

## 6 · Cómo venderlo (go-to-market)

### 6.1 Posicionamiento y mensaje

Posicionamiento: **«tu lista del mes, en el súper que más te conviene»**, no «otro comparador». Mensaje principal: *«En una lista de 14 productos en Salta, combinar cadenas ahorra 9 % sin promos y hasta 21 % con promos»* (dato medido, con la aclaración honesta: precios de góndola SEPA, confirmá en la tienda). Activo propio: **«carrito de Salta del día»** y «promos que vencen esta semana», generados de la base sin costo marginal.

### 6.2 Canales priorizados

CAC por suscriptor = CPI/c con c = 2 % (CPI es **Supuesto**; LTV base US$11,59).

| # | Canal | CPI (US$) | CAC/sub | Veredicto |
|---|---|---|---|---|
| 1 | **Comunidades de ahorro, grupos y WhatsApp + referidos** (botón «Compartir mi ahorro»; 30 días Premium para ambos) | 0,10 | 5 | **Canal prioritario.** Lo operás vos; intención alta |
| 2 | Contenido corto TikTok/Instagram con datos propios | 0,15 | 7,5 | Motor de escala; 3 piezas/semana automatizables |
| 3 | ASO + SEO web (palabras: «precios supermercados Salta», «ahorrar en el súper») | 0 | ~0 | Compone en el tiempo; pedir reseña tras mostrar el ahorro |
| 4 | Prensa local (índice mensual de la canasta salteña con SEPA) | 0 | ~0 | Pico de lanzamiento; sin pauta |
| 5 | Alianzas: consumidores, gremios, universidades (UNSa, UCASAL), centros de jubilados | 0,30 | 15 | Solo sin gasto o si convierten >5 % |
| 6 | Anuncios pagos (Meta/Google) | 0,70 (Supuesto) | 35 | **No.** Exigiría c ≈ 18 % para LTV/CAC = 3. Solo microtest de US$100–150 para medir CPI real |

### 6.3 Plan de los primeros 90 días (desde el 19/10/2026)

| Sem | Hito |
|---|---|
| 1 | Landing con lista de espera. Contacto por formulario que postea a la API, sin correo visible. Eventos de analítica |
| 2 | Captación en grupos y WhatsApp de Salta (meta: 150 anotados). Paywall «fake door» en la web |
| 3–4 | **Pricing test** web con link de Mercado Pago (3 precios). Primeras piezas de contenido |
| 3–6 | Armar app Expo + RevenueCat + Play Billing (README: roadmap mobile) |
| 5–6 | 3 videos/semana «carrito del día». Entrevistas a 10 anotados |
| 7 | **Compra real con tarjeta argentina** en Play: medir IVA y percepciones. Define si pesa el canal web |
| 8 | Beta cerrada (Play closed testing) con 100–150 anotados. Encuesta «muy decepcionado» |
| 9–10 | Ajuste de paywall y trial. Referidos v1. Test de hard paywall en web |
| 11 | Alianzas piloto: 1 asociación de consumidores, 1 universidad, 1 centro de jubilados |
| 12 | Kit de prensa con el índice de canasta. Ficha de la tienda y reseñas |
| 13 | **Go/no-go** y fecha de lanzamiento público (≈ feb-2027, vuelta a clases) |

**Métricas go/no-go (semana 13):** ≥500 en lista de espera; activación en beta (lista cargada) ≥50 %; retorno a correr la lista a 30 días ≥35 %; ≥10 % de quienes ven el paywall inician trial o pago (entre 5 y 10 %: iterar; <5 %: no lanzar); ≥40 % «muy decepcionado» si desaparece (heurística de Sean Ellis, no verificada aquí); compra de prueba y carga fiscal documentadas; ETL sin fallas 30 días.

### 6.4 Embudo y metas (por 100 instalaciones)

| Etapa | Conservador | Base | Optimista |
|---|---|---|---|
| Instalaciones | 100 | 100 | 100 |
| Activan (cargan/importan lista) | 35 | 45 | 55 |
| Ven el paywall (mejor combinación) | 20 | 30 | 40 |
| Inician prueba | 4 | 6 | 10 |
| Pagan (trial→pago 25 / 33 / 35 %) | **1,0** | **2,0** | **3,5** |
| Siguen pagando a 3 meses | 0,6 | 1,4 | 2,6 |

Todo **Supuesto**, calibrado contra el 2,1 % del freemium global.

### 6.5 Por qué Salta primero y cuándo expandir

Datos ya validados (6 cadenas, 11.234 comparables); mercado chico para llegar con comunidades y prensa (1,44 M de habitantes, Censo 2022); costo casi nulo (VPS pequeño, ETL de ~45 s); y se puede medir antes de gastar. El modelo muestra que **solo Salta no alcanza** (resultado mensual a 36 meses US$−1.255 vs +382 con expansión).

Expansión por etapas (ETL con `SEPA_PROVINCIA`, verificar antes ≥3 cadenas comparables por provincia):

| Etapa | Mercado (Censo 2022) | Gatillo |
|---|---|---|
| NOA: Tucumán + Jujuy (mes 7) | 2,5 M | ≥100 suscriptores, retorno 30 días ≥35 %, churn ≤10 % |
| Córdoba, Santa Fe, Mendoza (mes 13) | 9,4 M | ≥400 suscriptores, payback de CAC ≤4 meses |
| Buenos Aires + CABA (mes 25) | 20,6 M | Contenido/alianzas escalados; mayor competencia |

---

## 7 · Proyecciones financieras y unit economics

### 7.1 Fórmulas

- `Inst_t = Σ_p Pob_p × ι_p(t)`, con `ι_p(t) = min(ι0·(1+g)^(t−t_p), ιmax)`; `t_p` = mes de lanzamiento de la provincia.
- `MAU_t = r·MAU_{t−1} + Inst_t`; `Subs_t = (1−churn)·Subs_{t−1} + c·Inst_t`.
- `ARPU_neto = Σ mix_i · P_i /1,21 · (1−0,15) · (1−0,10) / TC`. Mix de suscriptores (Supuesto): 55 % mensual, 38 % anual, 7 % familiar → **US$1,159** (mensual puro US$1,26; anual US$0,84/mes).
- `Ingreso neto = Subs·ARPU − RC`, donde RC = 1 % de ingresos rastreados si superan US$2.500/mes.
- `Costos = infra + herramientas + legal/contable + soporte + marketing + fundador`.
- `LTV = ARPU/churn`; `CAC = CPI/c`; `Payback CAC = CAC/ARPU`; `Subs_equilibrio = Fijos/(ARPU − costo variable por sub)`.
- ARS nominal = USD × TC_t (no proyectar pesos nominales a 36 meses).

### 7.2 Supuestos

| Supuesto | Conservador | Base | Optimista | Fundamento |
|---|---|---|---|---|
| c: instalación→pago | 1,0 % | 2,0 % | 3,5 % | RevenueCat freemium 2,1 % |
| Churn mensual (mezcla) | 14 % | 10 % | 7 % | 28 % de retención anual ≈ 10,1 % |
| r: retención mensual de MAU | 55 % | 65 % | 72 % | Supuesto (solo afecta costos variables) |
| ι0 (instalaciones/mes por millón de hab.) | 300 | 600 | 1.000 | Supuesto |
| Crecimiento g · tope ιmax | 2 % · 800 | 3 % · 1.500 | 4 % · 2.500 | Supuesto |
| Lanzamiento NOA / Centro-Cuyo / BA+CABA | m10 / m19 / nunca | m7 / m13 / m25 | m6 / m10 / m19 | Gatillos de 6.5 |
| CPI mezcla (45 % ASO, 20 % contenido, 20 % comunidades, 10 % alianzas, 5 % prensa) | 0,08 | 0,08 | 0,08 | Supuesto (6.2) |
| Comisión tienda · IVA · carga local | 15 % · 21 % · 10 % | igual | igual | Verificado · verificado · Supuesto |
| Infra | US$20 + 4 por 1.000 MAU | igual | igual | Supuesto (VPS actual alcanza hoy) |
| Herramientas · legal/contable · soporte | US$40 · US$90/mes + 800 inicial · 0,006 por MAU | igual | igual | Supuesto |
| Marketing fijo | US$100/mes | igual | igual | Supuesto |
| **Tu tiempo, valorado** | **US$1.200/mes** | igual | igual | Supuesto (dedicación parcial; se muestra aparte) |

### 7.3 Resultados por escenario

| | Conservador | Base | Optimista |
|---|---|---|---|
| MAU / suscriptores mes 12 | 2.594 / 50 | 7.648 / 305 | 38.729 / 2.070 |
| MAU / suscriptores mes 24 | 10.227 / 228 | 32.449 / 1.611 | 153.391 / 11.018 |
| MAU / suscriptores mes 36 | 13.181 / 375 | 92.202 / 4.797 | 246.264 / 23.476 |
| Ingreso neto/mes en m36 (USD · ARS @1.500) | 434 · 0,65 M | 5.473 · 8,2 M | 26.787 · 40,2 M |
| Resultado mensual m36, con tu tiempo (USD) | −1.633 | **+382** | +16.986 |
| Resultado mensual m36, sin tu tiempo (USD) | −433 | +1.582 | +18.186 |
| LTV · CAC caja · LTV/CAC | 8,28 · 8,0 · 1,0 | 11,59 · 4,0 · 2,9 | 16,56 · 2,3 · 7,3 |
| Payback de CAC (meses) | 6,9 | 3,5 | 2,0 |
| **Equilibrio mensual** con / sin tu tiempo | nunca / nunca | **mes 34 / mes 20** | mes 14 / mes 9 |
| Caja acumulada ≥0 con / sin tu tiempo | nunca / nunca | nunca / mes 35 | mes 23 / mes 14 |
| Pico de caja propia a financiar (sin tu tiempo) | US$14.400 | **US$6.100** | US$2.500 |

Márgenes operativos en m36 (base): 29 % sin tu tiempo, 7 % con tu tiempo. Equilibrio en suscriptores (base, m36): ≈625 sin tu tiempo, ≈3.600 con tu tiempo. El conservador tiene LTV/CAC ≈1: es el que dispara la regla de corte (ver decisión 12).

### 7.4 Sensibilidad (Base, ±20 % por supuesto)

| Supuesto | Resultado mensual m36 (USD) | Caja acumulada a 36 meses (USD) |
|---|---|---|
| Conversión c (y precio, con conversión constante) | −1.095 / +1.095 | −12.700 / +12.700 |
| Comisión de tienda 30 % en vez de 15 % | −981 | −11.400 |
| Tu tiempo (US$1.440 / US$960) | −240 / +240 | −8.600 / +8.600 |
| CPI | −544 / +544 | −7.900 / +7.900 |
| Churn (12 % / 8 %) | −571 / +696 | −5.500 / +6.600 |
| Instalaciones | −366 / +366 | −2.300 / +2.300 |
| Soporte | −111 / +111 | −1.500 / +1.500 |
| Sin expansión (solo Salta) | −1.637 | −9.000 |
| 100 % de cobros por Mercado Pago a 6 % (techo teórico) | +589 | +6.900 |

**Qué mueve más:** conversión × precio, comisión, y tu tiempo. El volumen de instalaciones mueve poco (cada instalación extra aporta casi lo que cuesta). Primero se arregla el valor por suscriptor y después se crece. La retención de MAU queda fuera: en el modelo solo afecta costos.

### 7.5 Escenario base, 24 meses (USD constantes; ARS = USD × TC)

Costos incluye tu tiempo (US$1.200/mes); `resultado = ingresos netos − costos`. Mes 1 = lanzamiento público tras los 90 días; antes hay US$800 de costos iniciales (marca, términos, cuentas de tienda).

| mes | usuarios_activos | suscriptores | ingresos_netos | costos | resultado |
|---:|---:|---:|---:|---:|---:|
| 1 | 864 | 17 | 20 | 1528 | -1508 |
| 2 | 1452 | 33 | 39 | 1536 | -1497 |
| 3 | 1861 | 48 | 56 | 1542 | -1486 |
| 4 | 2154 | 62 | 72 | 1547 | -1475 |
| 5 | 2373 | 76 | 88 | 1552 | -1464 |
| 6 | 2545 | 88 | 102 | 1556 | -1453 |
| 7 | 4187 | 130 | 151 | 1694 | -1544 |
| 8 | 5330 | 169 | 196 | 1712 | -1516 |
| 9 | 6152 | 206 | 239 | 1726 | -1488 |
| 10 | 6766 | 241 | 279 | 1739 | -1460 |
| 11 | 7249 | 274 | 317 | 1751 | -1433 |
| 12 | 7648 | 305 | 354 | 1761 | -1408 |
| 13 | 13643 | 448 | 519 | 2280 | -1761 |
| 14 | 17799 | 582 | 675 | 2343 | -1668 |
| 15 | 20769 | 708 | 820 | 2394 | -1573 |
| 16 | 22976 | 826 | 958 | 2438 | -1480 |
| 17 | 24694 | 939 | 1089 | 2478 | -1389 |
| 18 | 26104 | 1046 | 1213 | 2515 | -1302 |
| 19 | 27322 | 1149 | 1332 | 2552 | -1220 |
| 20 | 28424 | 1247 | 1446 | 2587 | -1142 |
| 21 | 29460 | 1342 | 1556 | 2623 | -1068 |
| 22 | 30464 | 1434 | 1636 | 2660 | -1023 |
| 23 | 31455 | 1524 | 1739 | 2697 | -958 |
| 24 | 32449 | 1611 | 1839 | 2735 | -896 |

### 7.6 Lectura

- En el base, el negocio solo paga tu tiempo recién hacia el mes 34. Sin valorar tu tiempo, el equilibrio llega en el mes 20 y el desembolso propio máximo es ~US$6.100.
- Los ingresos complementarios (afiliación, promos, B2B) **no están modelados**: son el upside que mueve el base hacia el optimista.
- Cada ola de expansión empeora el resultado un par de meses (más instalaciones, marketing antes que suscriptores).

---

## Supuestos clave a validar

1. Conversión instalación→pago ≈2 % con precio US$2 (pricing test + beta).
2. Si Play/Apple cobran la percepción del 30 % o solo el IVA en cobros en pesos (compra real, semana 7).
3. Tratamiento fiscal de las liquidaciones del exterior, IIBB Salta y tope de monotributo (contador); carga local 10 % es Supuesto.
4. Churn mensual ≈10 %, con 31 % de cancelaciones por fallo de cobro en Google Play: depende de la tarjeta argentina.
5. Mercado Pago: tarifa real de suscripciones y acreditación (panel oficial).
6. Que cada provincia tenga ≥3 cadenas con comparables suficientes (correr el ETL antes de lanzar).
7. Ahorro real de listas de 40+ productos (hoy medido solo con 14).
8. Programas de afiliados o acuerdos con cadenas (consulta directa a e-commerce de cada una).
9. Política de Google/Apple sobre vender Premium en la web para la misma cuenta.
10. Tipo de cambio ARS 1.500/USD y tu tiempo a US$1.200/mes: ambos son Supuestos.

## Decisiones recomendadas

1. Modelo: freemium con paywall suave en el «wow» y prueba de 7 días; probar hard paywall en la web durante la beta.
2. Precio de referencia US$2/mes: mensual ARS 2.990, anual ARS 23.900 (8 meses), familiar ARS 4.990/39.900 en fase 2.
3. Gratis limitado a 1 lista de 10 productos y 2 comparaciones por mes; todo lo demás es Premium.
4. Indexar cada trimestre por IPC INDEC con piso de US$1,80 al BNA vendedor.
5. Android primero con Play Billing vía RevenueCat; Premium también en la web con Mercado Pago sobre la misma cuenta.
6. Inscribirse en el Small Business Program de Apple desde el día 1.
7. Hacer una compra real con tarjeta argentina antes de lanzar, para medir IVA y percepciones.
8. Canal prioritario: comunidades, WhatsApp y referidos con 30 días de Premium; contenido corto con el «carrito del día» como motor de escala.
9. Cero anuncios pagos mientras el CAC medido supere un tercio del LTV; solo un microtest de US$100–150 para medir CPI real.
10. Cumplir el plan de 90 días y lanzar solo si pasan las métricas go/no-go de la semana 13.
11. Expandir a Tucumán y Jujuy en el mes 7 si se cumple el gatillo; Salta sola no sostiene el negocio.
12. Regla de corte: si al mes 12 hay <100 suscriptores y conversión <1 %, pivotar a B2B/white-label o cerrar (pérdida de bolsillo acotada a ~US$4.300).
13. Afiliación con cadenas: medir clics salientes desde el día 1 y negociar con cifras; la comisión nunca toca el ranking.
14. Contratar contador antes del primer cobro y fijar tu tiempo valorado en el reporte mensual.

## Fuentes

Consultadas el 15/10/2026.

- RevenueCat, *State of Subscription Apps 2026*: https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026.md
- Cifra trial→pago 5–9 días (secundaria): https://pricepush.app/blog/trial-to-paid-conversion-rate-benchmarks y https://thesocialoutline.com/blog/trial-to-paid-conversion-rate-benchmarks
- Google Play, comisiones de servicio: https://support.google.com/googleplay/android-developer/answer/112622
- Apple, Small Business Program: https://developer.apple.com/app-store/small-business-program/ (30 %→15 %, secundaria: https://magora-systems.com/app-store-small-business-program/)
- RevenueCat, precios: https://www.revenuecat.com/pricing/
- Mercado Pago, suscripciones: https://www.mercadopago.com.ar/developers/es/docs/subscriptions. Tarifas (secundarias, contradictorias): https://presupuestofamiliar.com.ar/emprendedores-que-comision-cobra-mercado-pago-en-cada-provincia/ y https://fortunaweb.com.ar/blog/cuanto-cobran-realmente-las-pasarelas-de-pago-por-vender-online. Retenciones: https://www.lmneuquen.com/pais/mercado-pago-dejara-aplicar-retenciones-iva-y-ganancias-cobros-online-como-impactara-los-usuarios-n1140148
- IVA servicios digitales, RG 4240/2018: https://www.boletinoficial.gob.ar/detalleAviso/primera/183569/20180514 y https://blogdelcontador.com.ar/resolucion-general-4240-afip-se-reglamenta-el-titulo-ii-de-la-ley-27430-iva-a-los-servicios-digitales/
- Percepción 30 % RG 5617: https://www.consejosalta.org.ar/wp-content/uploads/ARCA-5617.pdf y https://www.iprofesional.com/impuestos/419311-dolar-arca-ex-afip-mantuvo-30-por-ciento-percepcion-ganancias (fechas de las notas inconsistentes; verificar en ARCA)
- Población, Censo 2022 (INDEC) vía https://es.wikipedia.org/wiki/Anexo:Provincias_de_Argentina_por_poblaci%C3%B3n
- Afiliados: sin resultados públicos en búsqueda web; página de Mercado Libre y tarifas oficiales de Mercado Pago devolvieron 403.
- Datos del MVP: `README.md` del repositorio (SEPA, 15/10/2026).
- Modelo: reproducible con los parámetros de 7.1–7.2 (el script de cálculo no está en el repo).
