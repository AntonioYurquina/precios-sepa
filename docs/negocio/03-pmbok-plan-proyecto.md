# PreciosYa · Plan de gestión del proyecto (secciones 8 a 14)

*Informe de análisis de proyecto y plan de negocio · versión 1.0 · 15-oct-2026 · PMBOK 6.ª (procesos y áreas) y 7.ª (principios y dominios)*

**Punto de partida (verificado en el repo).** MVP terminado: ETL Python (carga de Salta en ~45 s), API FastAPI, web React/Vite/Tailwind y paquete `shared` en TypeScript con toda la lógica de negocio, listo para reutilizar en Expo. **290 tests** (ETL 54, API 126, shared 110). Datos de Salta: 43 sucursales, 6 cadenas, 39.930 productos, 284.343 precios. En curso: rediseño UX/UI, sección administrativa con actualización diaria (los precios se «pisan», sin histórico) y CI.

**Convenciones.** «Supuesto» = cifra no verificada, a validar en el gate indicado. Dinero en USD, con **1 USD = ARS 1.500 (Supuesto; recalcular en cada gate, sensibilidad ±20 %)**. Esfuerzo en semanas-persona (SP = 35 h, ya con desarrollo asistido por IA). Capacidad del fundador: **0,9 SP por semana calendario** (Supuesto) → 52 semanas − 3,5 de feriados y receso = **43,6 SP**.

**Enfoque híbrido y principios PMBOK 7.** *Adaptabilidad y Tailoring*: predictivo para lo que no se negocia (gates, hitos legales y de stores, presupuesto) y ágil para construir (sprints de 2 semanas, backlog MoSCoW, Kanban con WIP ≤ 2). *Valor*: cada fase termina en algo usable y en un gate con métrica. *Riesgo*: registro vivo, revisado en cada sprint. *Calidad*: pirámide de tests y definición de «hecho». *Interesados*: la fuente SEPA y las stores se tratan como interesados de poder alto. *Liderazgo y Equipo*: fundador único, gobernanza liviana con mentor externo. Cada sección indica los procesos (PMBOK 6) y dominios (PMBOK 7) que cubre.

---

## 8. Acta de constitución

*PMBOK 6: 4.1 Desarrollar el acta (Integración, Inicio). PMBOK 7: dominios Interesados y Planificación.*

**Propósito y justificación.** Convertir PreciosYa de MVP web gratuito en una app móvil (Android e iOS) por suscripción, para Salta primero. El MVP ya prueba el valor: con la lista de ejemplo, la mejor combinación baja de $125.928 a $108.295 (−14 %) con promos. Falta lo que una web no da: escáner, lista sincronizada, alertas y cobro recurrente. Un fundador único necesita un plan con puntos de salida baratos si la demanda no aparece.

**Objetivos SMART y criterios de éxito**

| # | Objetivo (específico, medible, plazo) | Criterio de éxito | Fecha |
|---|---|---|---|
| O1 | App v1.0 con los 9 Must publicada | Android en producción; iOS en producción | 19-jul-2027; 6-ago-2027 |
| O2 | Tracción en Salta | ≥ 4.000 MAU y ≥ 120 suscriptores (3 % de MAU) | 29-oct-2027 |
| O3 | Valor demostrable | Mediana de ahorro verificado ≥ ARS 15.000 por usuario activo por mes (≥ 5× el precio) | 24-sep-2027 |
| O4 | Datos confiables | ≥ 95 % de precios con EAN válido y frescura ≤ 36 h en ≥ 95 % de los días | desde 18-dic-2026 |
| O5 | Costo controlado | Gasto ≤ USD 6.758 (línea base escenario B), sin usar la reserva de gestión | 29-oct-2027 |

**Supuestos.** (1) SEPA sigue publicándose a diario y con licencia CC BY 4.0. (2) Precio de partida USD 2/mes (≈ ARS 3.000), comisión de stores 15 %. (3) El fundador dedica 0,9 SP/semana. (4) Android domina el mercado argentino (Supuesto; verificar con datos de la beta). (5) El código de `shared` se porta a Expo sin reescritura.

**Restricciones.** Un solo recurso; presupuesto de bolsillo (escenario B ≈ USD 7.300); hitos de stores y legales ajenos a nuestro control; datos de góndola y no de tienda online; **no se despliega en el VPS de DonWeb** (aloja solo BabaUrb y BonjourLeo, ~960 MB de RAM): PreciosYa tiene infraestructura propia; contacto con usuarios solo por formulario hacia la API, sin correo visible ni `mailto`.

**Riesgos de alto nivel** (detalle en 12): disposición a pagar (R11), calidad de la fuente (R02), dependencia del fundador (R13), cambios en SEPA (R01), brecha entre precio de góndola y real (R03).

**Hitos y presupuesto.** Tres gates y doce hitos en la sección 10 (G1 18-dic-2026, G2 2-jul-2027, G3 24-sep-2027). Inversión: A USD 3.200, **B USD 7.300 (recomendado)**, C USD 26.000 (sección 11).

**Interesados clave.** Usuarios de Salta, Secretaría de Comercio (fuente), cadenas de supermercados, Apple y Google, organismos de protección de datos; detalle en 13.

**Autoridad.** El fundador es patrocinador, director y product owner: aprueba el acta, los gates, los cambios mayores y el uso de la reserva. Contra el sesgo de decidir solo: criterios numéricos escritos antes de cada gate, espera de 24 h en cambios mayores y revisión de cada gate por un mentor externo (Supuesto: una persona de confianza, sin costo).

**Aprobación y cierre.** El acta se aprueba el 2-nov-2026. El proyecto cierra cuando: v1.0 está en ambas stores, G3 está decidido por escrito, hay manual de operación y accesos inventariados, y las lecciones están documentadas. Cierre anticipado si G1 o G3 dan «no-go» y no hay pivote aprobado.

---

## 9. Alcance

*PMBOK 6: 5.2 Recopilar requisitos, 5.3 Definir el alcance, 5.4 Crear la EDT, 5.5–5.6 Validar y controlar el alcance. PMBOK 7: dominios Planificación y Entrega.*

**Enunciado del alcance**

| Incluido | Excluido (v1.0) |
|---|---|
| App Expo Android/iOS para Salta; cuentas; listas sincronizadas; búsqueda y comparación (lógica de `shared`); escáner EAN; alertas de vencimiento de promos; suscripción; lectura offline | Compra o delivery dentro de la app; precios de tienda online; OCR de tickets; listas compartidas; gráficos de histórico; web con cobro propio |
| Backend: auth, listas, alertas, entitlements; admin y ETL diario; historial mínimo de 90 días; CI/CD y monitoreo | Cobertura nacional (solo piloto NOA en el mes 12); venta de datos a terceros; soporte 24/7 |
| Landing, validación de mercado, documentos legales, fichas de stores, lanzamiento en Salta | Tablet optimizada; integración con billeteras |

**Criterios de aceptación del producto:** los 9 Must funcionan en dispositivo real; ≥ 400 tests automáticos en verde (hoy 290); crash-free ≥ 99 % en beta; borrado de cuenta dentro de la app; atribución CC BY y aviso «precios de góndola» visibles; aprobación de ambas stores.

**EDT/WBS** (códigos de nivel 1 a 3)

```
1 Gestión del proyecto
  1.1 Inicio y gobierno (acta, gates, mentor)
  1.2 Planificación y control (sprints, riesgos, cambios, reportes)
  1.3 Cierre y lecciones aprendidas
2 Plataforma de datos y MVP
  2.1 Rediseño UX/UI web
  2.2 Administración y ETL diario
    2.2.1 Panel admin (corridas, calidad, cadenas)
    2.2.2 Programación diaria y alertas de falla
  2.3 CI/CD y producción
    2.3.1 Pipeline de CI
    2.3.2 Despliegue, backups y monitoreo
  2.4 Calidad de datos (EAN, frescura, normalización)
  2.5 Historial mínimo de 90 días
3 Validación de mercado
  3.1 Landing y lista de espera (contacto por API)
  3.2 Entrevistas y encuesta
  3.3 Prueba de disposición a pagar
4 Legal y cumplimiento
  4.1 Alta fiscal y cuenta de cobro
  4.2 Términos, privacidad y borrado de datos
  4.3 Registro de base de datos (AAIP)
  4.4 Cuentas de stores y acuerdos de pago
5 App móvil v1.0 (Expo)
  5.1 Andamiaje (apps/mobile + shared)
  5.2 Autenticación
  5.3 Lista sincronizada
    5.3.1 API de listas y sincronización
    5.3.2 Cliente y resolución de conflictos
  5.4 Búsqueda y comparación
  5.5 Escáner de código de barras
  5.6 Alertas y push
  5.7 Suscripción
    5.7.1 Productos de compra y entitlements
    5.7.2 Paywall y restauración
  5.8 Offline, atajos y widget
  5.9 UI móvil final y accesibilidad
6 Calidad y beta
  6.1 Tests automáticos y E2E
  6.2 Beta cerrada
  6.3 Seguridad y rendimiento
7 Publicación en stores
  7.1 Fichas, capturas y formularios de privacidad
  7.2 Envío y revisión Android
  7.3 Envío y revisión iOS
8 Lanzamiento y crecimiento
  8.1 Lanzamiento en Salta
  8.2 Soporte y analítica
  8.3 Expansión provincial piloto
  8.4 Optimización de conversión
```

**Diccionario de la EDT (6 paquetes críticos)**

| Código | Descripción, entregables y aceptación | Esf. (SP) | Depende de |
|---|---|---|---|
| 2.2 | Panel admin y corrida diaria automática del ETL con alerta si falla o si una cadena llega vacía. Aceptación: 7 días seguidos sin intervención; `etl_runs` visible; `/health` informa la última fecha. | 1,6 | — |
| 4.2–4.4 | Términos, privacidad (Ley 25.326), borrado de datos, registro AAIP, cuentas Apple/Google y acuerdos de pago. Aceptación: documentos revisados por abogado y publicados; ambas cuentas con pagos habilitados. | 1,6 | alta fiscal |
| 5.3 | API y cliente de lista sincronizada entre dispositivos. Aceptación: dos dispositivos convergen en < 5 s; sin pérdida de datos tras edición offline y reconexión (tests de conflicto). | 2,5 | 5.2 |
| 5.5 | Escáner EAN-13 que agrega a la lista o muestra mejores precios. Aceptación: ≥ 95 % de lectura en 20 productos reales, con luz baja; EAN no encontrado cae a búsqueda manual. | 1,1 | 5.1 |
| 5.7 | Suscripción mensual/anual con prueba gratuita, paywall, restauración y entitlements en el servidor. Aceptación: compra y restauración probadas en sandbox de ambas stores; el acceso se corta al vencer. | 2,5 | 4.4, 5.2 |
| 7.2–7.3 | Fichas, capturas, formularios de privacidad y envío a revisión. Aceptación: aprobadas ambas stores; cuenta demo y notas para el revisor listas. | 1,7 | 6, G2 |

**Backlog MoSCoW de la app v1.0**

| Prioridad | Ítems |
|---|---|
| **Must** (9) | Login (Apple, Google, correo); lista sincronizada; búsqueda y comparación con mejor combinación; **escáner de código de barras**; alerta de **vencimiento de promos** de mi lista; **suscripción** con paywall; **lectura offline** de lista y última recomendación; eliminación de cuenta y privacidad; onboarding con localidad |
| **Should** | Alerta de **baja de precio** (requiere historial 2.5); atajos rápidos (Quick Actions); edición offline con sincronización; confirmación «compré acá» para medir ahorro verificado |
| **Could** | **Widget** de lista (v1.1: exige código nativo en cada plataforma); modo oscuro; exportar lista a CSV |
| **Won't (v1.0)** | Listas familiares; OCR de tickets; gráficos de histórico; otras provincias en la app |

---

## 10. Cronograma

*PMBOK 6: 6.2–6.6 (actividades, secuencia, duración, cronograma, control). PMBOK 7: dominios Planificación, Entrega e Incertidumbre.*

**Roadmap de 12 meses (2-nov-2026 → 29-oct-2027, 52 semanas).** Capacidad por fase = semanas productivas × 0,9 SP.

| Fase | Fechas | Entregables principales | Esfuerzo / capacidad (SP) |
|---|---|---|---|
| F0 Cierre MVP y validación | 2-nov → 18-dic-2026 | MVP en producción con ETL diario y CI; landing; entrevistas; smoke test de pago | 5,3 / 6,3 |
| F1 Fundamentos | 21-dic → 5-feb-2027 | Cuentas de stores, documentos legales, historial 90 días, andamiaje Expo | 4,7 / 5,4 |
| F2 Construcción v1.0 | 8-feb → 4-jun | Los 9 Must; alfa interna 26-mar; prueba cerrada en Google desde 29-mar | 14,5 / 14,6 |
| F3 Beta y endurecimiento | 7-jun → 2-jul | Beta con 50 testers (Supuesto), correcciones, tests E2E | 2,9 / 3,6 |
| F4 Revisión de stores | 5-jul → 6-ago | Android 19-jul; iOS 6-ago (con 2 ciclos de rechazo de colchón) | 2,9 / 4,5 |
| F5 Lanzamiento y monetización | 9-ago → 24-sep | Paywall activo, campaña en Salta, v1.1 (Should) | 2,9 / 6,3 |
| F6 Consolidación | 27-sep → 29-oct | Piloto NOA en datos, plan del año 2, cierre y lecciones | 2,2 / 4,5 |

**Tabla de hitos**

| Hito | Fecha | Tipo |
|---|---|---|
| Acta aprobada; alta de cuentas Apple/Google iniciada | 2-nov-2026 | Predictivo |
| Landing y lista de espera en línea | 13-nov-2026 | Hito |
| MVP en producción (ETL diario + CI) | 4-dic-2026 | Hito |
| **G1 Go/no-go 1**: demanda validada | 18-dic-2026 | Gate |
| Cuentas de stores activas y documentos legales publicados | 5-feb-2027 | Hito regulatorio |
| Alfa interna; arranca prueba cerrada en Google | 26-mar-2027 | Hito |
| Feature complete de los Must | 4-jun-2027 | Hito |
| **G2 Go/no-go 2**: beta aprobada, enviar a stores | 2-jul-2027 | Gate |
| Android en producción | 19-jul-2027 | Hito stores |
| iOS en producción; paywall activo desde 9-ago | 6-ago-2027 | Hito stores |
| **G3 Go/no-go 3**: invertir en crecimiento y expansión | 24-sep-2027 | Gate |
| Cierre del proyecto y lecciones | 29-oct-2027 | Cierre |

**Criterios de los gates (Supuesto: calibrar con datos reales).** G1: ≥ 150 inscriptos orgánicos, ≥ 40 % de 15 entrevistados dispuestos a pagar el precio de partida y 3 % de conversión en el smoke test; si no, pivote o parada. G2: Must completos, crash-free ≥ 99 %, prueba cerrada cumplida, NPS de beta ≥ 30. G3: D30 ≥ 20 %, conversión ≥ 3 %, ahorro verificado ≥ ARS 15.000; si no, se frena la inversión en marketing y se itera el producto.

**Dependencias y ruta crítica.** Con un solo recurso, la ruta crítica es una *cadena crítica* (dependencias + capacidad): 2.2 → 2.3 → **G1** → 5.1 → 5.2 → 5.3 → 5.7 (necesita 4.4: cuentas y acuerdos de pago) → 6.2 beta → **G2** → 7.2/7.3 revisión → 8.1 lanzamiento. Con holgura: 5.5, 5.9, 2.5, 5.8 (~3 semanas). Los paquetes legales 4.x tienen holgura formal, pero su plazo externo es largo y los trato como cuasi-críticos. Fast tracking: la prueba cerrada de Google corre en paralelo a la construcción desde el 29-mar.

**Estimaciones PERT por paquete (SP; E = (O + 4M + P) / 6)**

| Paquete | O | M | P | E | Paquete | O | M | P | E |
|---|---|---|---|---|---|---|---|---|---|
| 1 Gestión | 2 | 2,5 | 3,5 | 2,6 | 5.4 Comparación | 0,5 | 1,5 | 2,5 | 1,5 |
| 2.1 Rediseño | 0,5 | 0,75 | 1,5 | 0,8 | 5.5 Escáner | 0,5 | 1 | 2 | 1,1 |
| 2.2 Admin + ETL | 1 | 1,5 | 2,5 | 1,6 | 5.6 Alertas/push | 1 | 2 | 3,5 | 2,1 |
| 2.3 CI/CD y prod | 0,5 | 0,75 | 1,5 | 0,8 | 5.7 Suscripción | 1 | 2,5 | 4 | 2,5 |
| 2.4 Calidad de datos | 0,5 | 0,75 | 1,5 | 0,8 | 5.8 Offline/atajos | 0,5 | 1,5 | 3 | 1,6 |
| 2.5 Historial 90 d | 0,5 | 1 | 1,5 | 1,0 | 5.9 UI y accesibilidad | 0,5 | 1 | 2 | 1,1 |
| 3 Validación | 1 | 1,5 | 3 | 1,7 | 6 Calidad y beta | 1,5 | 2,5 | 4,5 | 2,7 |
| 4 Legal | 0,5 | 1,5 | 3 | 1,6 | 7 Stores | 1 | 1,5 | 3 | 1,7 |
| 5.1 Andamiaje | 0,5 | 1 | 1,5 | 1,0 | 8 Lanzamiento y crecimiento | 3 | 5 | 8 | 5,2 |
| 5.2 Auth | 0,5 | 1,5 | 3 | 1,6 | 5.3 Lista sincronizada | 1 | 2,5 | 4 | 2,5 |

**Total: O = 18, M = 33,8, P = 59, E = 35,3 SP, σ = 1,7.** E + 2σ = 38,7 SP ≤ 43,6 SP de capacidad: el plan absorbe la incertidumbre con ~11 % de reserva de cronograma, concentrada en F5–F6. Regla de control: si al cierre de F2 el atraso supera 2 semanas, se recortan los Should.

**Cuellos de botella.** (1) *Revisión de stores*: iOS puede rechazar por funcionalidad mínima, pagos o borrado de cuenta; Google exige una prueba cerrada previa a la producción en cuentas personales nuevas (verificado; el criterio exacto de testers y días hay que confirmarlo, Supuesto: ≥ 12 testers por 14 días). Colchón de 5 semanas en F4. (2) *Legales y cobro*: registro AAIP, documentos, y alta fiscal y bancaria para cobrar de las stores (Supuesto: hasta 12 semanas de plazo); arrancan el 2-nov. (3) *Validación de mercado*: sin G1 no se gasta en la app móvil. (4) *Capacidad única del fundador*.

---

## 11. Presupuesto, recursos y adquisiciones

*PMBOK 6: 7.2 Estimar costos, 7.3 Presupuesto, 9.2 Estimar recursos, 12.1 Planificar adquisiciones. PMBOK 7: dominios Planificación e Incertidumbre.*

**Tarifas de stores y proveedores (verificadas el 15-oct-2026)**

| Concepto | Valor | Fuente |
|---|---|---|
| Apple Developer Program | USD 99 por año (con pago en moneda local donde esté disponible) | [developer.apple.com/support/enrollment](https://developer.apple.com/support/enrollment/) |
| Google Play Console | USD 25 único | [support.google.com/googleplay/android-developer/answer/6112435](https://support.google.com/googleplay/android-developer/answer/6112435) |
| Comisión Apple | 15 % con Small Business Program (hasta USD 1 M de proceeds) | [developer.apple.com/app-store/small-business-program](https://developer.apple.com/app-store/small-business-program/) |
| Comisión Google | 15 % en suscripciones | [support.google.com/googleplay/android-developer/answer/10632485](https://support.google.com/googleplay/android-developer/answer/10632485) |
| RevenueCat | Gratis hasta USD 2.500 de ingresos mensuales rastreados; 1 % sobre el excedente | [revenuecat.com/pricing](https://www.revenuecat.com/pricing/) |

No incluyen impuestos ni percepciones por pagar en USD con tarjeta desde Argentina: consultar al contador. El resto de las cifras siguientes son Supuestos hasta cotizar.

**Estimación por categoría y escenarios (USD)**

| Categoría | A Austero | B Recomendado | C Acelerado |
|---|---|---|---|
| Cuentas de stores | 124 | 124 | 124 |
| Infraestructura (VPS propio, backups, dominio) | 300 | 550 | 1.200 |
| Herramientas SaaS (build, errores, analítica, correo) | 150 | 360 | 800 |
| Asistente de IA para desarrollo | 1.200 | 1.200 | 1.200 |
| Legal y contable | 300 | 1.100 | 2.500 |
| Diseño de assets de stores | 0 | 300 | 900 |
| Dispositivos de prueba | 0 | 400 | 400 |
| Marketing de lanzamiento y ASO | 600 | 1.800 | 6.000 |
| Incentivos a testers | 0 | 200 | 400 |
| Desarrollador React Native freelance (3 meses) y revisión de seguridad | 0 | 0 | 8.000 |
| **Subtotal** | 2.674 | 6.034 | 21.524 |
| Contingencia 12 % (riesgos identificados, dentro de la línea base) | 321 | 724 | 2.583 |
| **Línea base** | 2.995 | 6.758 | 24.107 |
| Reserva de gestión 8 % (desconocidos; la autoriza el fundador) | 240 | 541 | 1.929 |
| **Inversión inicial total** | **≈ 3.200** | **≈ 7.300** | **≈ 26.000** |
| Equivalente en ARS (a 1.500) | ≈ 4,9 M | ≈ 10,9 M | ≈ 39,1 M |

**Infraestructura por etapa (B).** nov–feb: VPS de 4 GB, USD 20/mes. mar–jul (beta, stores, lanzamiento): VPS más staging y backups externos, USD 40/mes. ago–oct: VPS mayor o base separada, USD 90/mes. Backups con restauración probada trimestralmente.

**Decisión: escenario B.** Tiempo de llegada a stores cercano a C con una fracción del gasto, porque la lógica ya está en `shared`. C solo se activa si G3 es «go» y aparece un socio o inversor. El costo recurrente tras el lanzamiento es ≈ USD 245/mes; con USD 2/mes y 15 % de comisión (neto USD 1,70), el equilibrio operativo exige ≈ 145 suscriptores (Supuesto). El cobro por parte de las stores se concilia contra RevenueCat cada mes.

**Matriz RACI** (R ejecuta, A responde, C consulta, I informado). El asistente de IA ejecuta, pero nunca responde.

| Actividad | Fundador | Asistente IA | Abogado | Contador | Diseñador | Mentor | Testers |
|---|---|---|---|---|---|---|---|
| Acta, gates y cambios mayores | A/R | I | — | — | — | C | — |
| Backlog y priorización | A/R | C | — | — | — | C | C |
| ETL, datos y calidad | A | R | — | — | — | — | — |
| App móvil y backend | A | R | — | — | C | — | — |
| Legal y datos personales | A | — | R | C | — | — | — |
| Cuentas de stores y cobros | A/R | — | C | C | — | — | — |
| Presupuesto y pagos | A/R | — | — | C | — | I | — |
| QA y beta | A/R | R | — | — | — | — | C |
| Marketing y lanzamiento | A/R | C | C | — | R | C | — |

**Plan de adquisiciones (hacer o comprar).** Regla: se construye lo que es ventaja competitiva (datos SEPA, comparador, lista, alerta de promos y el cálculo de ahorro verificado); se compra lo que es commodity o regulado.

| Componente | Decisión | Opción | Costo |
|---|---|---|---|
| Autenticación | **Comprar** | Servicio gestionado (candidatos: Firebase Auth, Supabase Auth) con Apple, Google y correo; FastAPI solo valida el token. Spike de 2 días en S5 | free tier |
| Pagos y suscripción | **Comprar** | Compra integrada de cada store (obligatoria para contenido digital) + RevenueCat para recibos y entitlements | 0 hasta USD 2.500/mes |
| Analítica de producto | **Comprar** | PostHog o Firebase Analytics, sin datos personales; ahorro verificado calculado en nuestro backend | free tier |
| Push | **Comprar** + hacer | Expo Push/FCM/APNs (envío); la lógica de alertas (promos por vencer × mi lista) se construye | 0 |
| Soporte | **Hacer** mínimo | FAQ + formulario que llama a la API (el destino del correo vive solo en el servidor); respuesta en 48 h | 0 |
| Errores y crashes | **Comprar** | Sentry (free tier, Supuesto) | 0 |
| Legal, contable, diseño de assets | **Comprar** | Paquetes cerrados por entregable | ver tabla |

**Criterios de selección** (ponderados, puntaje 1–5): costo a 12 meses y a 10× escala (30 %); tiempo de integración ≤ 3 días (25 %); riesgo de dependencia y exportabilidad de datos (20 %); cumplimiento de protección de datos (15 %); soporte de Expo y calidad de la documentación (10 %). Contratos: SaaS mensual sin permanencia; servicios profesionales a precio cerrado por entregable, con pago contra aceptación.

---

## 12. Registro de riesgos

*PMBOK 6: 11.2 Identificar, 11.3 Análisis cualitativo, 11.5 Planificar respuestas, 11.7 Monitorear. PMBOK 7: dominio Incertidumbre; principio Riesgo.*

Escala 1–5 en probabilidad (P) e impacto (I); puntaje = P × I (≥ 15 crítico, 10–14 alto, ≤ 9 medio). Responsable: F = fundador. Los 20 riesgos incluyen los vistos en el MVP (R02, R03, R04, R19).

| ID | Causa → evento → consecuencia | P | I | Pt | Respuesta y acciones | Disparador | Resp. | Contingencia |
|---|---|---|---|---|---|---|---|---|
| R01 | Fuente única estatal → cambio de formato, recurso caído o cese de SEPA → app sin precios | 3 | 5 | 15 | **Mitigar/escalar**: parser tolerante, `inspect` en CI, alerta de frescura; vínculo formal con la Secretaría | ETL falla 2 días o columnas nuevas | F | Mostrar último dato con fecha; consulta a Precios Claros |
| R02 | Fuente con errores (flag `productos_ean` ≠ EAN, sucursales con otra provincia, sub-ZIP vacío, localidades en 5 formas) → recomendaciones erróneas → pérdida de confianza | 4 | 4 | 16 | **Mitigar**: validaciones y normalización del ETL, reglas por cadena, reporte diario en admin, botón «reportar precio» | % EAN válido < 95 % | F | Excluir cadena o sucursal afectada con aviso |
| R03 | Precio de góndola ≠ tienda online → usuario ve otro total → reseñas malas y ahorro sobrestimado | 5 | 3 | 15 | **Mitigar**: mensaje «dónde mirar», nunca «total exacto»; confirmación «compré acá» | > 15 % reportes de precio distinto | F | Mostrar rango y reforzar aviso |
| R04 | Precios que se «pisan» → sin historial → alerta de baja y ahorro verificado imposibles | 4 | 3 | 12 | **Evitar**: paquete 2.5 (90 días, tabla ya particionada por fecha) | 2.5 no cerrado al 5-feb | F | Lanzar solo alerta de vencimiento |
| R05 | Ley 25.326 (datos personales, ubicación) → incumplimiento o requerimiento → bloqueo de stores o sanción | 3 | 4 | 12 | **Mitigar**: abogado, registro AAIP, minimizar datos, borrado en la app | Observación legal | Abogado | Lanzar sin ubicación precisa |
| R06 | Uso de marcas o reclamo de cadenas → carta documento → retiro de contenido | 2 | 4 | 8 | **Evitar**: sin logos sin permiso, texto neutral, atribución CC BY | Reclamo recibido | F | Retirar logos; respuesta legal |
| R07 | iOS rechaza (funcionalidad mínima, pagos, borrado de cuenta) → ciclos extra → demora de 1–4 semanas | 4 | 3 | 12 | **Mitigar**: leer pautas, Sign in with Apple, cuenta demo, TestFlight, Android primero | Primer rechazo | F | Corregir y reenviar; web mientras tanto |
| R08 | Prueba cerrada o verificación de identidad en Google → producción negada → demora | 3 | 4 | 12 | **Mitigar**: alta el 2-nov, testers de la lista de espera, fast tracking | Rechazo de acceso a producción | F | Extender prueba; evaluar cuenta de organización |
| R09 | Cambios de comisión o políticas de las stores → menor margen | 3 | 3 | 9 | **Aceptar**: modelar 15 %, plan anual | Aviso de política | F | Reajustar precio |
| R10 | Inflación y devaluación → precio en ARS pierde valor y costos en USD suben → margen negativo | 4 | 3 | 12 | **Mitigar**: revisión trimestral de precio, plan anual, reserva | Devaluación > 15 % en un trimestre | F | Subir precio; reducir infraestructura |
| R11 | Usuario acostumbrado a lo gratis → baja disposición a pagar → conversión < 2 % | 4 | 5 | 20 | **Mitigar**: G1 con smoke test, freemium con límites, prueba gratuita, ahorro verificado visible | Smoke test < 3 % | F | Pivote: afiliación a tiendas, B2B o publicidad |
| R12 | Apps gratuitas o mejora de la app oficial → diferenciación diluida | 3 | 4 | 12 | **Mitigar**: foco en lista mensual, mejor combinación y alertas | Competidor lanza una función equivalente | F | Nicho por provincia |
| R13 | Fundador único (enfermedad, agotamiento, otros proyectos) → capacidad < 0,9 SP → atrasos | 4 | 4 | 16 | **Mitigar**: WIP ≤ 2, CI, documentación, mentor, reserva de 11 % | 2 sprints con < 70 % de lo planificado | F | Recortar Should; freelance (escenario C) |
| R14 | Alcance creciente (widget, otras provincias) → retrabajo → atraso | 4 | 3 | 12 | **Evitar**: MoSCoW y control de cambios | Cambio sin análisis | F | Pasar a v1.1 |
| R15 | `shared` o librerías nativas (escáner, push) no portan limpio a Expo → retrabajo | 3 | 3 | 9 | **Mitigar**: spike de 3 días en 5.1, SDK fijo, librerías gestionadas | Spike falla | F | Capa adaptadora; reemplazar librería |
| R16 | VPS único, sin restauración probada → caída o pérdida de datos → disponibilidad < 99,5 % | 3 | 4 | 12 | **Mitigar**: VPS propio, backups diarios, monitoreo | Caída > 1 h | F | Restaurar en ≤ 4 h |
| R17 | API pública → abuso, scraping o brecha → costo y reputación | 2 | 4 | 8 | **Transferir/mitigar**: auth y pagos a proveedores, rate limiting, secretos fuera del repo | Pico anómalo de tráfico | F | Rotar secretos; bloquear |
| R18 | Soporte sin canal visible de correo → respuestas lentas → mala calificación | 3 | 2 | 6 | **Aceptar**: FAQ y formulario por API, respuesta en 48 h | Cola > 20 casos | F | Respuestas modelo |
| R19 | Corrida diaria falla en silencio (como el sub-ZIP vacío) y los datos se pisaron → datos viejos | 3 | 4 | 12 | **Mitigar**: `etl_runs` con alerta, `/health` con última fecha | Fecha de datos < ayer | F | Recarga manual; backup |
| R20 | Régimen fiscal (monotributo, IVA) y cobros de stores → exceder categoría | 3 | 3 | 9 | **Transferir**: contador; evaluar SAS antes de G3 | Facturación > 70 % del tope | Contador | Cambio de régimen |

**Matriz P × I (resumida; IDs por celda).**

| P \ I | 2 | 3 | 4 | 5 |
|---|---|---|---|---|
| 5 | | R03 | | |
| 4 | | R04, R07, R10, R14 | R02, R13 | R11 |
| 3 | R18 | R09, R15, R20 | R05, R08, R12, R16, R19 | R01 |
| 2 | | | R06, R17 | |

**Top-5 explicado.** **R11 (20)** es el riesgo existencial: si no se paga, no hay negocio; por eso G1 exige validar disposición a pagar *antes* de construir. **R02 (16)** y **R19** son el riesgo real que ya vivimos: la fuente miente en formas sorprendentes y cada error erosiona la confianza; se mitiga con validación continua y con el KPI de EAN válidos. **R13 (16)**: todo el proyecto depende de una persona; se mitiga con capacidad realista, automatización y recortes pre-acordados. **R01 (15)**: la fuente es única y estatal; se mitiga con alertas y diálogo con la Secretaría. **R03 (15)** es casi seguro (P = 5), por eso el producto nunca promete un total exacto: reduce el impacto, no la probabilidad.

---

## 13. Interesados y comunicaciones

*PMBOK 6: 13.1 Identificar interesados, 13.2 Planificar su involucramiento, 10.1 Planificar las comunicaciones. PMBOK 7: dominio Interesados.*

| Interesado | Poder | Interés | Expectativas | Estrategia |
|---|---|---|---|---|
| Usuarios finales (Salta) | M | A | Ahorro real, rapidez, confianza | **Informar y co-crear**: beta, NPS, release notes |
| Secretaría de Comercio (fuente SEPA) | A | B | Atribución CC BY, uso responsable, sin sobrecarga | **Mantener satisfecho**: atribución visible, descarga diaria única, contacto formal |
| Supermercados (cadenas) | M | M | Que no se los perjudique ni se use su marca sin permiso | **Mantener satisfecho**: texto neutral, enlaces a sus tiendas online |
| Apple y Google | A | B | Cumplimiento de políticas y pagos | **Mantener satisfecho**: leer pautas, cuentas en regla |
| Procesadores de pago (compra integrada, RevenueCat) | M | B | Cobros correctos, sin fraude | **Monitorear**: conciliación mensual |
| AAIP y Defensa del Consumidor | A | B | Protección de datos e información veraz | **Mantener satisfecho**: registro, privacidad, avisos claros |
| Asociaciones de consumidores | B | A | Herramienta útil, honesta, sin conflicto de interés | **Informar**: demo y difusión; posibles avales |
| Inversores o socios potenciales | A | M | Tracción, unit economics, equipo | **Gestionar de cerca** en G3: informe mensual |
| Proveedores (hosting, SaaS, abogado, contador) | B | B | Pago en término, requisitos claros | **Monitorear** |

**Matriz poder/interés**

| | Interés bajo | Interés alto |
|---|---|---|
| **Poder alto** | Mantener satisfecho: Secretaría, Apple/Google, AAIP | Gestionar de cerca: inversores/socios |
| **Poder bajo/medio** | Monitorear: proveedores, procesadores de pago | Informar y co-crear: usuarios, asociaciones, cadenas |

**Plan de comunicaciones**

| Qué | A quién | Cuándo | Canal |
|---|---|---|---|
| Review y retro de sprint (1 página: logrado, velocidad, riesgos, EVM) | Fundador y mentor | Cada 2 semanas | Documento en el repo |
| Informe de gate con criterios y resultado | Mentor e inversores | 18-dic, 2-jul, 24-sep | Documento + llamada de 30 min |
| Novedades de versión | Usuarios | Cada release | Notas de stores y aviso en la app |
| Novedades y lanzamiento | Lista de espera | Mensual y en lanzamiento | Correo transaccional |
| Incidentes de datos o servicio | Usuarios | ≤ 2 h del incidente | Banner en la app y página de estado |
| Atribución y novedades de uso de datos | Secretaría de Comercio | Trimestral y ante cambios | Canal oficial del portal de datos |
| Estado de envíos y políticas | Apple y Google | En cada envío | Consolas de cada store |
| Soporte y feedback | Usuarios | Respuesta en 48 h | Formulario → API → correo (destino solo en el servidor) |
| Avance legal y fiscal | Abogado y contador | Mensual | Reunión corta + checklist |

---

## 14. Calidad, KPIs y control de cambios

*PMBOK 6: 8.1 Planificar, 8.2 Gestionar y 8.3 Controlar la calidad; 4.6 Control integrado de cambios; 4.4 Gestionar el conocimiento; 4.7 Cerrar fase. PMBOK 7: dominios Medición y Entrega; principios Calidad y Cambio.*

**Plan de calidad.** *Pirámide de tests*: base amplia de unitarios y de integración que ya existe (290: `shared` 110, API 126 con base `_test` aislada, ETL 54 con base temporal); capa media de contrato API ↔ cliente móvil (sobre `shared`); cima chica de E2E en dispositivo con 5 flujos críticos (registro, lista, comparación, escáner, compra en sandbox). Meta: ≥ 400 tests al cierre de F2. *Revisión de código*: con un solo desarrollador, CI obligatorio en cada PR a `main` (tests, tipos, build) más revisión asistida por IA antes de fusionar; decisiones de arquitectura en notas breves. *Monitoreo*: crashes (Sentry), uptime, `/health` con última fecha de datos, `etl_runs`, p95 de latencia.

**Definición de «hecho»** (por historia): código fusionado con CI en verde; tests nuevos para la lógica; probado en un dispositivo real; accesibilidad básica (tamaños y contraste); sin datos personales en logs; analítica del evento instrumentada; documentación actualizada.

**KPIs** (norte: ahorro verificado por usuario por mes)

| KPI | Definición y fórmula | Meta (Supuesto) | Frecuencia |
|---|---|---|---|
| **Ahorro verificado por usuario por mes** (norte) | Mediana, por usuario activo, de Σ (total mediano de las sucursales comparables de su localidad − total de la sucursal donde marcó «compré acá»), solo listas con ≥ 80 % de ítems encontrados | ≥ ARS 15.000 (≥ 5× el precio) | Mensual |
| Activación | Nuevos usuarios que comparan una lista de ≥ 5 ítems en 24 h / nuevos usuarios | ≥ 50 % | Semanal |
| Retención D30 | Usuarios de una cohorte activos en el día 30 ± 3 / usuarios de la cohorte | ≥ 20 % | Mensual por cohorte |
| Conversión a pago | Suscriptores activos de pago / MAU | ≥ 3 % | Mensual |
| NPS | % promotores − % detractores, encuesta tras la 2.ª comparación | ≥ 30 | Trimestral |
| % de EAN válidos | Precios cuyo producto tiene `ean_valido` / precios cargados | ≥ 95 % | Diaria |
| Frescura | Días con `ultima_fecha` ≥ ayer / días del mes | ≥ 95 % | Diaria |
| Disponibilidad | Minutos con `/health` OK / minutos totales | ≥ 99,5 % | Mensual |
| Tiempos de respuesta | p95 de búsqueda; p95 de comparación de lista de 40 ítems | ≤ 800 ms; ≤ 2 s (medir línea base en F0) | Semanal |
| Crash-free sessions | Sesiones sin cierre inesperado / sesiones | ≥ 99,5 % | Mensual |
| Desempeño del proyecto | SPI y CPI del valor ganado, en SP y USD | ≥ 0,9 | Quincenal |

**Control integrado de cambios.** (1) *Registrar*: todo cambio entra como issue con etiqueta `cambio`. (2) *Evaluar* impacto en alcance, cronograma, costo, riesgo y calidad, en 5 líneas. (3) *Clasificar*: **menor** (≤ 0,5 SP, sin tocar un Must, un hito ni el presupuesto): lo decide el director en la review del sprint; **mayor** (todo lo demás, o > USD 100 no presupuestados): espera 24 h, se consulta al mentor y se decide por escrito. (4) *Decidir*: aprobar, diferir a v1.1 o rechazar. (5) *Actualizar* líneas base (EDT, cronograma, presupuesto) con versión en `docs/`. (6) *Comunicar* en la siguiente review. El uso de la reserva de gestión es siempre cambio mayor.

**Lecciones aprendidas.** Retro de 15 minutos por sprint con tres preguntas (qué sirvió, qué falló, qué cambio), registrada en `docs/lecciones.md`; revisión consolidada en cada gate. Semilla, ya aprendida en el MVP: inspeccionar la fuente real antes de cargarla; no confiar en flags ni en nombres de localidad; los umbrales de similitud se calibran con datos propios; los tests con base aislada evitan tocar datos reales.

**Criterios de cierre de cada fase**

| Fase | Se cierra cuando |
|---|---|
| F0 | MVP en producción 7 días sin intervención; landing activa; G1 decidido por escrito |
| F1 | Cuentas de stores con pagos habilitados; documentos legales publicados; historial de 90 días cargando; spike de Expo aprobado |
| F2 | 9 Must completos con DoD; ≥ 400 tests en verde; alfa en 10 dispositivos; prueba cerrada de Google cumplida |
| F3 | Crash-free ≥ 99 %; sin errores bloqueantes; NPS de beta ≥ 30; G2 decidido |
| F4 | Android y iOS en producción; entitlements verificados con compras reales |
| F5 | KPIs de G3 medidos con ≥ 6 semanas de datos; G3 decidido |
| F6 | Informe de cierre, lecciones, plan del año 2 y accesos inventariados |
