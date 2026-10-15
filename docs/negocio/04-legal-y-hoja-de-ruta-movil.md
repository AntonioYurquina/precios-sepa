# 04 · Legal y hoja de ruta móvil

> Informe de análisis de proyecto y plan de negocio de PreciosYa. Fecha de corte: 15/10/2026. Contiene las secciones 15 y 16.
> Convenciones: **Verificado** = leído en fuente oficial o del proveedor durante este trabajo; **Supuesto** = estimación mía; **A verificar con profesional** = norma o práctica que no pude confirmar en el texto oficial.

---

## 15 · Legal, datos y cumplimiento

**Esto no es asesoramiento legal ni contable.** Es un mapa de riesgos para llegar a la reunión con profesionales sabiendo qué preguntar. Un **abogado** (datos personales, consumo, marcas, contratos con cadenas) debe validar los puntos (a)–(e); un **contador** debe validar el (f). Varias fuentes secundarias que usé (estudios jurídicos, agregadores) no reemplazan el Boletín Oficial.

### 15.a Licencia y marco de SEPA

**Qué es.** El dataset «Precios Claros – Base SEPA» lo publica la Subsecretaría de Defensa del Consumidor y Lealtad Comercial (Dirección de Evaluación y Monitoreo de Precios) en datos.produccion.gob.ar: licencia **CC BY 4.0**, actualización diaria, más de 70.000 productos y unos 12 millones de registros por día. Es el mismo dato que ya consume el ETL (Verificado).

**Por qué las cadenas informan.** La **Resolución 12/2016** de la Secretaría de Comercio (BO 15/02/2016) creó el SEPA. Obliga a los comercios minoristas de consumo masivo a informar precios a diario por punto de venta (art. 1), con CUIT, domicilio y coordenadas, EAN, precio final y promociones (art. 3). Alcanza a almacenes, supermercados e hipermercados (art. 4) y excluye a las MiPyMEs (Ley 25.300), que pueden adherir voluntariamente. El incumplimiento se sanciona por las Leyes 22.802 y 24.240 (art. 7). La reglamentó la Disposición 7/2016 (declaración jurada por producto y punto de venta) y la Res. SCom 448/2016 la extendió a mayoristas con salón de venta. **Vigencia hoy: A verificar con profesional.** La ficha oficial muestra el «texto original» sin modificatorias, pero el organismo a cargo cambió de nombre desde 2016.

**Consecuencias para el producto.**
- Cubre **solo grandes superficies**: no hay almacenes chicos ni verdulerías, y el precio es de góndola, no de la tienda online.
- Los términos de Precios Claros dicen que el Gobierno «no es responsable por la veracidad de los datos proporcionados por parte de los comercios» y que las promos no las propone SEPA. Esa limitación no se hereda a PreciosYa: la responsabilidad frente al usuario es nuestra (15.c).
- **Uso comercial permitido.** CC BY permite uso comercial y adaptaciones. Se puede cobrar por el servicio (comparador, listas, alertas), no por «vender los datos». Alcanza con que la suscripción se justifique por el valor agregado.
- **Discrepancia a aclarar:** los términos del sitio preciosclaros.gob.ar hablan de CC BY **2.5** Argentina para sus diseños y contenidos, mientras la ficha del dataset dice **4.0**. Aplicamos 4.0 (la del dataset), guardamos una captura fechada de la ficha y se la consultamos al soporte SEPA por escrito.

**Atribución obligatoria (CC BY 4.0).** Hay que dar crédito, enlazar la fuente y la licencia, e indicar si se modificó el material (nosotros normalizamos, filtramos y recalculamos). No se puede sugerir aval oficial. Texto propuesto para la pantalla «Acerca de / Fuentes» y el pie de las comparaciones:

> *Precios de góndola informados por las cadenas a Precios Claros – Base SEPA (Secretaría de Comercio, datos.produccion.gob.ar), licencia CC BY 4.0. Datos al dd/mm/aaaa, procesados y modificados por PreciosYa. PreciosYa es un servicio privado, sin vínculo ni aval del Gobierno Nacional ni de las cadenas.*

La web ya muestra fuente, enlace, licencia y fecha en el `Footer`; en la app falta pasarlo a «Acerca de» con el enlace a la licencia y la aclaración de modificación. No usar logos ni diseños de Precios Claros (los términos los declaran propiedad del Gobierno).

### 15.b Protección de datos personales (Ley 25.326)

**Qué datos tratamos al lanzar la suscripción:** email e identificador de Apple/Google, listas de compras, localidad, estado de suscripción, token de notificaciones y métricas de uso. No hay datos sensibles ni ubicación precisa (si se agrega «sucursal cercana», que sea opt-in y solo en uso). Los datos de precios son públicos y **no contienen datos personales**, y conviene mantenerlos separados de los de usuarios (ver 16.1).

**Marco.** Ley 25.326 y Decreto 1558/2001, con la AAIP como autoridad. Principios: finalidad y calidad (arts. 4), consentimiento informado (art. 5), seguridad (art. 9), confidencialidad (art. 10), cesión (art. 11), transferencia internacional (art. 12), derechos de acceso, rectificación y supresión (arts. 14–16) y registro de bases (art. 21).

- **Registro de la base ante la AAIP.** El art. 21 exige inscribir bases públicas y privadas «destinadas a proporcionar informes»; la práctica del organismo alcanza a las bases privadas con datos de clientes. El trámite es online por TAD (la Res. 132/2018 aparece citada en fuentes secundarias). Si hace falta o no para una app de listas: **A verificar con profesional**. Mi recomendación es inscribirla igual, porque es barato frente al riesgo de sanción.
- **Transferencias internacionales.** Casi todos los proveedores (Supabase, RevenueCat, Sentry, PostHog, Expo, Apple, Google) tratan datos fuera del país. El art. 12 prohíbe transferir a países sin nivel adecuado, salvo excepciones. La vía práctica son las **cláusulas contractuales modelo** de la Disposición DNPDP 60-E/2016 (Anexo II, prestación de servicios), modificada por la Res. AAIP 34/2019, más las cláusulas de la Red Iberoamericana incorporadas por la **Res. AAIP 198/2023**. Elegir regiones UE/Brasil donde se pueda y firmar los DPA de cada proveedor. Qué países cuentan hoy como «adecuados»: **A verificar con profesional** (no pude confirmar el listado vigente).
- **Reforma.** A octubre de 2026 **no hay ley nueva vigente**: la AAIP sostiene que la 25.326 quedó obsoleta, y el 16/07/2026 se presentó en Diputados el expediente **3397-D-2026**, que reproduce el proyecto del Ejecutivo de 2023 (perdió estado parlamentario) y derogaría las Leyes 25.326 y 26.343. No encontré dictamen. Conviene diseñar hoy con estándares tipo GDPR (consentimiento granular, portabilidad, notificación de incidentes), sin esperar la ley.

**Checklist para este producto**
1. Política de privacidad en la web y dentro de la app: qué se recolecta, para qué, con quién se comparte (proveedores), retención, derechos y contacto. Es requisito de ambas stores.
2. Consentimiento libre, expreso e informado al crear cuenta (casilla no premarcada) y consentimiento aparte para analítica y notificaciones.
3. Canal para derechos ARCO por API/formulario (sin publicar correos en la landing) y respuesta en los plazos legales (**A verificar con profesional**).
4. Leyenda del art. 14 inc. 3 de la ley y de la AAIP en la política, con el texto exigido (**A verificar con profesional**).
5. Inscripción de la base en el Registro AAIP y registro interno de proveedores/DPA.
6. Borrado de cuenta in-app que elimine listas, tokens y analítica asociada (y avise de la retención fiscal legal).
7. Medidas de seguridad: TLS, JWT con expiración, RLS en la base de usuarios, secretos fuera del repo, backups cifrados, plan de respuesta a incidentes.
8. Minimización: sin ID publicitario, sin contactos ni ubicación continua.

### 15.c Defensa del consumidor y comercio electrónico

- **Ley 24.240:** información cierta, clara y detallada (art. 4), revocación a distancia en 10 días corridos (art. 34) y rescisión por el mismo medio de contratación (art. 10 ter). El CCyC regula los contratos a distancia (arts. 1105 y ss.; revocación en el art. 1110).
- **Disposición 954/2025** de la Subsecretaría de Defensa del Consumidor y Lealtad Comercial (BO 04/09/2025; algunas fuentes dicen 03/09): todo proveedor que venda a distancia debe mostrar, **en el primer acceso** del sitio, un «**Botón de arrepentimiento**» y un «**Botón de baja de servicio**», sin registro previo ni trámites adicionales. En 24 horas debe enviar un código de identificación por el mismo canal y concretar la solicitud. Dio 60 días corridos para adecuarse (ya vencidos) y fija horarios de atención. Según un estudio jurídico deroga las Res. 316/2018 (baja) y 424/2020 (arrepentimiento); otro texto que leí estaba truncado y no lo confirmaba, así que **A verificar con profesional contra el texto del BO**.
- **Tensión con las stores.** La baja real de una suscripción comprada por IAP se hace en Apple o Google. Propuesta de diseño: «Dar de baja» en la app y en la landing registra la solicitud, manda el código por email en menos de 24 h y lleva al usuario a la pantalla de gestión de la store; el arrepentimiento se atiende con guía para pedir el reembolso a la store. Si esto alcanza para la Disposición: **A verificar con profesional**.
- **Pantalla de oferta (paywall):** precio final con impuestos, periodicidad, renovación automática, fecha del primer cobro, duración de la prueba y cómo cancelar, usando el precio localizado que devuelve la store.
- **Leyenda de «precios orientativos».** Hoy está solo en el README (no hay aviso en la UI web). Debe figurar en cada pantalla de resultados: *«Precios de góndola informados por las cadenas a SEPA al dd/mm. Pueden diferir del precio en la tienda online o en el local; confirmá antes de comprar.»* Además, no prometer «ahorro garantizado»: usar «estimado» y mostrar siempre la fecha.
- **Responsabilidad por errores de datos.** Los términos pueden aclarar que los datos son de terceros, pero no pueden excluir toda responsabilidad (cláusulas abusivas, Ley 24.240 art. 37). Mitigar con fecha visible, enlace a «reportar precio incorrecto» y revisión de textos publicitarios por el abogado.

### 15.d Marcas de cadenas, enlaces y tiendas online

- **Uso nominativo.** Nombrar «Carrefour», «Coto» o «La Anónima» como texto para identificar de qué cadena es el precio es el uso más defendible. Hoy la web usa solo texto, sin logos. Mantenerlo: **sin logos, colores de marca ni capturas de sus webs**, con un aviso de «marcas de sus titulares, sin afiliación» (**A verificar con profesional**, Ley 22.362).
- **Enlaces.** La app abre la tienda online de cada bandera (mapeo curado en `apps/api/app/tiendas.py`). Un enlace simple es lícito. Si en el futuro hay **afiliación o comisión**, requiere contrato con la cadena, rótulo visible («enlace de afiliado») y `rel="sponsored"`.
- **Sin scraping.** Todo sale de SEPA vía CKAN y no se consulta ninguna tienda, lo que evita los términos de uso de los sitios. Mantener esa regla; ninguna promo ni precio de tienda online se muestra como propio.
- **Apple/Google.** Enlazar a supermercados (bienes físicos) no dispara la obligación de IAP: la guideline 3.1.3(e) admite otros medios para bienes y servicios consumidos fuera de la app.

### 15.e Políticas de Apple App Store y Google Play

| Tema | Apple (App Review Guidelines) | Google Play |
|---|---|---|
| Suscripciones | IAP obligatorio para desbloquear funciones (3.1.1); duración mínima 7 días, disponible en todos los dispositivos y descripción clara del valor y del precio antes de suscribir (3.1.2); mecanismo de «restaurar» | Google Play Billing para bienes digitales; informar precio, renovación y cancelación |
| Borrado de cuenta | Obligatorio **dentro de la app** si hay creación de cuenta (5.1.1(v)) | Ruta **in-app** más un **enlace web** para pedir el borrado, declarado en el formulario de Seguridad de los datos |
| Login | Si ofrecés Google como login principal, debés ofrecer una opción equivalente (4.8, p. ej. Sign in with Apple); no exigir login si no hay funciones de cuenta significativas (5.1.1(v)) | Sin equivalente |
| Privacidad | URL de política en App Store Connect y dentro de la app (5.1.1(i)); etiquetas de privacidad y privacy manifest | Formulario **Data safety** obligatorio para todas las apps + política |
| Notificaciones | No se pueden exigir para usar la app (5.1.2(i)) | Permiso en runtime (Android 13+) |
| Enlaces externos de pago | Fuera de EE. UU. y de storefronts con entitlement, **prohibidos** botones o enlaces a otro medio de compra (3.1.1(a)); Argentina no figura | No encontré Argentina entre los países con programas de ofertas externas (A verificar en Play Console) |
| Comisión | Small Business Program: 15 % hasta USD 1 M de proceeds (la página sugiere tarifa aún menor para renovaciones tras el año; A verificar) | 15 % en suscripciones (Supuesto; A verificar) |

**Metadatos:** nombre y capturas sin logos de cadenas, sin la palabra «oficial», con URL de privacidad, términos (EULA) y soporte. **Consecuencia directa:** **Mercado Pago no puede ser el medio de cobro dentro de la app** ni enlazarse desde iOS para la suscripción (ver 16.3).

### 15.f Estructura societaria e impositiva (alto nivel)

| Opción | A favor | En contra |
|---|---|---|
| **Monotributo** (persona humana) | Mínima carga administrativa y sin IVA discriminado (cuota única: impuestos + obra social + jubilación); factura C | Techo de facturación por categoría (se actualiza cada semestre; para K ronda los USD 80–110 mil/año según escala; **A verificar en ARCA**); responsabilidad ilimitada; poco serio ante cadenas o inversores |
| **SAS** (Ley 27.349, puede ser unipersonal) | Patrimonio separado, constitución digital rápida, mejor posición para contratos B2B y afiliados | Responsable Inscripto (IVA 21 %, Ganancias de sociedades), contador y balances desde el día 1, IIBB y posible Convenio Multilateral |

**Recomendación:** arrancar el piloto y la etapa 2 como **monotributista** (si el contador lo confirma). Pasar a **SAS unipersonal** cuando se dé cualquiera de estas tres: facturación anual proyectada por encima del 70 % del tope de tu categoría, primer contrato con una cadena o inversor, o lanzamiento nacional. Motivo: con ingresos chicos, ser Responsable Inscripto resta ~17 % del precio bruto en IVA sin crédito fiscal que compense.

**Incertidumbres para el contador:** (i) cómo se facturan y gravan los pagos que liquidan Apple y Google al desarrollador (IVA, exportación o no, IIBB provincial, Convenio Multilateral); (ii) qué incluyen los precios finales de las stores en Argentina (la RG 4240/2018 de IVA a servicios digitales del exterior, vigente según fuentes secundarias, aplica a proveedores no residentes, no a ti); (iii) retenciones y percepciones de Mercado Pago o pasarelas si hay cobro web; (iv) escala de Monotributo vigente (las fuentes secundarias se contradecían: no usar cifras sin ARCA). Registrar la marca en el INPI (clases 9, 35 y 42), previa búsqueda de anterioridades.

### 15.g Tabla de cumplimiento

| # | Requisito | Fuente | Estado MVP | Acción | Prioridad |
|---|---|---|---|---|---|
| 1 | Atribución CC BY 4.0 | CC BY 4.0; ficha del dataset | **Parcial**: Footer web OK; falta «modificado» y enlace a licencia; no está en móvil | Pantalla «Fuentes» + pie en comparaciones | Alta |
| 2 | Aclarar licencia 4.0 vs 2.5 | Ficha vs términos Precios Claros | Falta | Captura fechada + consulta al soporte SEPA | Media |
| 3 | Vigencia Res. 12/2016 | Boletín Oficial | Falta | Verificar con abogado | Media |
| 4 | Leyenda «precios orientativos» | Ley 24.240 art. 4 | **Falta** en UI (solo README) | Aviso fijo en resultados | Alta |
| 5 | Política de privacidad | Ley 25.326; Apple 5.1.1(i); Play | Falta | Redactar y publicar (web e in-app) | **Bloqueante** |
| 6 | Términos y condiciones / EULA | Ley 24.240; Apple 3.1.2 | Falta | Redactar con abogado | **Bloqueante** |
| 7 | Consentimiento y ARCO | Ley 25.326 arts. 5, 14–16 | N/A (sin cuentas) | Casillas, canal ARCO, leyenda AAIP | Alta |
| 8 | Inscripción de base en AAIP | Ley 25.326 art. 21 | Falta | Trámite TAD (confirmar) | Media |
| 9 | Transferencias internacionales | Art. 12; Disp. 60-E/2016; Res. 198/2023 | Falta | DPA/cláusulas por proveedor; regiones UE/Brasil | Alta |
| 10 | Borrado de cuenta in-app + web | Apple 5.1.1(v); Play | Falta (sin cuentas) | Endpoint `DELETE /me` + enlace web | **Bloqueante** |
| 11 | Botones de baja y arrepentimiento | Disposición 954/2025 | Falta | Implementar flujo con código de 24 h | **Bloqueante** |
| 12 | Info clara de precio y renovación | Ley 24.240 art. 4; Apple 3.1.2 | Falta | Paywall con precio de la store | **Bloqueante** |
| 13 | IAP y Restore en iOS | Apple 3.1.1 | Falta (sin app) | RevenueCat + botón «Restaurar» | **Bloqueante** |
| 14 | Etiquetas de privacidad / Data safety | Apple, Google | Falta | Inventario de datos y formularios | **Bloqueante** |
| 15 | Uso nominativo de marcas | Ley 22.362 (A verificar) | **Cumple**: solo texto | Mantener sin logos + aviso | Media |
| 16 | No scraping | Términos de tiendas | **Cumple**: SEPA vía CKAN | Mantener; contratos si hay afiliación | Baja |
| 17 | Seguridad de la API | Ley 25.326 art. 9 | **Parcial**: sin auth, CORS configurable, puertos locales | JWT, rate limit, HTTPS en el despliegue | Alta |
| 18 | Estructura fiscal y facturación | ARCA; Ley 27.349 | Falta | Definir con contador | Alta |
| 19 | Registro de marca INPI | Ley 22.362 | Falta | Búsqueda + registro | Media |

### Decisiones recomendadas (sección 15)

1. Mostrar atribución CC BY 4.0 completa («procesado y modificado», enlaces) y la leyenda «precios orientativos» en toda pantalla de resultados.
2. Usar solo texto con nombres de cadenas, sin logos ni afiliación declarada, y mantener la regla de cero scraping.
3. Inscribir la base de usuarios en la AAIP y firmar DPA/cláusulas modelo con cada proveedor, eligiendo región UE o Brasil.
4. Diseñar con estándares tipo GDPR sin esperar la reforma (expediente 3397-D-2026, sin dictamen).
5. Implementar botón de baja y de arrepentimiento con código en 24 h, además de la gestión de la store.
6. Cobrar solo por IAP dentro de la app, sin enlaces a Mercado Pago en iOS ni en Android hasta confirmar el programa de ofertas externas para Argentina.
7. Operar como monotributista en piloto y etapa 2, y pasar a SAS unipersonal en los tres disparadores de 15.f.
8. Contratar una hora de abogado y otra de contador para validar los puntos «A verificar» antes del lanzamiento pago.

### Fuentes (sección 15)

- Resolución 12/2016, texto: https://www.argentina.gob.ar/normativa/nacional/258599/texto
- Dataset Precios Claros – Base SEPA: https://datos.produccion.gob.ar/dataset/sepa-precios
- Términos de Precios Claros: https://www.preciosclaros.gob.ar/
- CC BY 4.0: https://creativecommons.org/licenses/by/4.0/deed.es
- Disposición 954/2025 (análisis): https://abogados.com.ar/se-unifican-el-derecho-de-arrepentimiento-y-el-boton-de-baja-de-servicios/37500 · https://allende.com/administrativo/el-gobierno-refuerza-la-proteccion-al-consumidor-en-el-comercio-electronico-09-05-2025/
- Reforma de datos personales (expediente 3397-D-2026): https://www.diariojudicial.com/news-99786-datos-personales-libro-y-debate-en-agenda
- Disposición 60-E/2016: https://www.argentina.gob.ar/normativa/nacional/267922/texto · Res. 198/2023: https://www.marval.com/Publicacion/transferencia-internacional-de-datos-nuevas-clausulas-modelo-15673
- Apple App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/ · Small Business Program: https://developer.apple.com/app-store/small-business-program/
- Google Play, borrado de cuenta: https://support.google.com/googleplay/android-developer/answer/13327111 · Ofertas externas: https://support.google.com/googleplay/android-developer/answer/14372887
- RG 4240 (IVA servicios digitales): https://blogdelcontador.com.ar/resolucion-general-4240-afip-se-reglamenta-el-titulo-ii-de-la-ley-27430-iva-a-los-servicios-digitales/
- Monotributo: https://www.iprofesional.com/impuestos/453621-arca-confirmo-los-valores-del-monotributo-que-rigen-desde-mayo-2026-cuales-son (contrastar con ARCA)

---

## 16 · Hoja de ruta técnica a la app móvil

### 16.1 Arquitectura objetivo

**Reutilizable tal cual de `@precios/shared`** (TypeScript puro, ~2.500 líneas con tests, sin React ni DOM): cliente HTTP con `fetch` inyectable (`createApiClient`), lógica de lista (`agregarItem`, `fusionarItems`, `serializarLista`), CSV (`csv.ts`), comparación y resultado (`resultado.ts`), promos (`promos.ts`), formato y `textoCopiarLista`.

| Pieza web actual | En Expo / React Native |
|---|---|
| `localStorage` vía `lib/storage.ts` | `@react-native-async-storage/async-storage` detrás de una interfaz `KeyValueStorage` (hoy `ListaContext` usa claves `preciosya:lista:v1`) |
| `<input type=file>` en `ImportarCsv` | `expo-document-picker` + `expo-file-system` y luego `parsearCsv` de shared |
| `window.open` a la tienda | `Linking.openURL` (`expo-web-browser` para vista in-app) |
| `copiarAlPortapapeles` | `expo-clipboard` (se conserva `textoCopiarLista`) |
| `react-router-dom` | Expo Router (navegación por archivos: Buscar, Producto, Lista, Ajustes) |
| Tailwind | NativeWind (o estilos RN); los componentes de `apps/web/src/components` **se reescriben**, no se portan |
| `useFetch` | TanStack Query con persistencia en AsyncStorage |

Se agrega `apps/mobile` al workspace y se resuelve `@precios/shared` desde su TS fuente (Metro con `exports`: **verificar** en la primera semana, es el principal riesgo de arranque).

**Separación clave:** los **precios SEPA** (públicos, sin datos personales) quedan en Postgres propio detrás de la API FastAPI, y los **datos de usuario** en Supabase. Así el alcance de la Ley 25.326 se limita a un solo proveedor, y la API de precios sigue siendo casi sin estado (hoy `POST /listas/comparar` recibe la lista completa).

**Diagrama (nodos y aristas para dibujar)**

Nodos: **A** App Expo/RN · **B** `@precios/shared` (librería dentro de A) · **C** AsyncStorage/SQLite (caché local) · **D** Cloudflare (CDN/WAF) · **E** API FastAPI (VPS) · **F** Postgres SEPA · **G** ETL diario (cron) · **H** CKAN datos.produccion.gob.ar · **I** Supabase (Auth + Postgres de usuario + Edge Functions) · **J** RevenueCat · **K** App Store / Google Play (IAP/Billing) · **L** Worker de alertas · **M** Expo Push Service → APNs/FCM · **N** Sentry · **O** PostHog · **P** EAS Build/Update · **Q** GitHub Actions.

Aristas: A→B (importa) · A⇄C (lectura/escritura local) · A→D→E (`/v1/productos`, `/precios`, `/listas/comparar`) · E→F (consultas) · G→H (descarga ZIP) · G→F (carga diaria «pisando») · A⇄I (login, sync de listas) · A→J (SDK de compras) · J⇄K (recibos) · J→I (webhook de entitlements) · E→I (verifica JWT y entitlement) · G→L (al terminar el ETL) · L→F (compara seguimientos) · L→M (envía) · M→A (push) · A→N, A→O (errores, eventos) · E→N · Q→P (build/submit) · P→A (OTA y binarios) · P→K (EAS Submit).

### 16.2 Autenticación: dos opciones y decisión

| Criterio | A. Supabase Auth (gestionado) | B. Propia en FastAPI |
|---|---|---|
| Apple, Google y email | Incluidos; email por OTP o magic link | Hay que implementar verificación de ID tokens, emails, reset y rate limit |
| Costo | Incluido en el plan de Supabase (Free: 50.000 MAU; Pro: 100.000, Verificado) | USD 0 + email transaccional |
| Esfuerzo | S–M | L, con riesgo de seguridad sobre un único fundador |
| Dependencia | Alta, pero usa estándares (JWT, Postgres) y es migrable | Ninguna |
| Cumplimiento | Un DPA, región elegible | Datos de acceso en tu VPS |

**Recomendación: A (Supabase Auth)** con Sign in with Apple, Google y email OTP sin contraseña. Cumple la guideline 4.8, evita guardar contraseñas y deja el borrado de cuenta como una función. La app funciona **sin cuenta** (Apple 5.1.1(v)); la cuenta se pide para sincronizar, alertas y suscripción.

### 16.3 Suscripciones y rol de Mercado Pago

**RevenueCat** envuelve Apple IAP y Google Play Billing: un SDK, validación de recibos, entitlements y webhooks. **Costo verificado:** gratis hasta USD 2.500 de ingresos mensuales rastreados (MTR) y 1 % desde ahí. Flujo: la app identifica al usuario con su `user_id` de Supabase → compra por la store → RevenueCat envía un webhook a una Edge Function → se actualiza `entitlements` → la API verifica JWT y entitlement. La app incluye «Restaurar compras» y acceso a la gestión de la suscripción.

**Mercado Pago:** como las stores obligan al IAP para suscripciones digitales (y Apple prohíbe enlazar a otro medio de pago en Argentina), **queda fuera de v1.0**. Posible rol futuro: suscripción web (v1.2) con el entitlement guardado en Supabase y reconocido por la app, con consulta previa al abogado (guideline 3.1.3(b)). Quedan pendientes retenciones e IIBB de la pasarela (15.f).

### 16.4 Sincronización, offline, escáner, push

- **Sync:** tabla `listas(user_id, items jsonb, updated_at, version)` con RLS. La app guarda local primero; al loguearse se **fusiona** la lista local con la de la nube usando `fusionarItems`/`claveItem` de shared (idempotente), y después sincroniza con «última escritura gana» por lista con control de `version`. El conflicto entre dos dispositivos es raro y se resuelve por ítem.
- **Offline:** `ultima_fecha` (de `/health`) define la frescura; caché persistente de la última comparación, de productos vistos y de la lista, con TTL hasta el próximo ETL. Pantalla con «Datos al dd/mm (sin conexión)». La búsqueda y el escáner solo resuelven lo cacheado hasta que vuelve la red.
- **Escáner de códigos de barras:** `expo-camera` (`CameraView`, `onBarcodeScanned`, tipos EAN-13/EAN-8/UPC-A; `expo-barcode-scanner` está discontinuado). Flujo: leer EAN → validar el dígito verificador en el cliente (función nueva en shared) → `GET /productos/{ean}` y `/productos/{ean}/precios?localidad=` → mostrar sucursal más barata y botón «Agregar a lista». Casos borde: 404 («no está en SEPA») y códigos internos (`ean_valido=false`, p. ej. balanza). La imagen no se guarda ni se envía.
- **Push:** Expo Push Service (**gratis**, tope de 600 notificaciones por segundo por proyecto, Verificado; en SDK 53+ no funciona en Expo Go, hace falta development build). Dos alertas: **promos por vencer** (la API ya extrae `promo1_hasta`/`promo2_hasta`) y **baja de precio**. Como el ETL «pisa» y no guarda histórico, una tabla `seguimientos(user_id, ean, localidad, precio_ref, umbral)` guarda el precio de referencia **solo de lo que el usuario sigue**; el worker corre tras cada ETL, compara contra la carga nueva y envía. Sin historial general. El permiso de notificaciones se pide en contexto y nunca es obligatorio.
- **Analítica y errores:** Sentry en la app y en FastAPI (Free: 5.000 errores y 1 usuario; Team USD 29/mes con 50.000 errores, Verificado); PostHog (región UE, plan gratuito: **cupos A verificar**) con eventos mínimos (búsquedas, escaneos, comparaciones, paywall) y consentimiento, sin PII. No usar ID publicitario ni ATT.

### 16.5 CI/CD, versiones y releases

- **GitHub Actions** en cada PR: `npm test -w packages/shared`, typecheck, pytest de la API. Perfiles EAS `development`, `preview` (interna) y `production`; `eas submit` a TestFlight y a Play (pista interna). `autoIncrement` en buildNumber/versionCode.
- **EAS Update** por canal (`preview`, `production`) para correcciones solo de JS, con `runtimeVersion` atada a la versión nativa. Los cambios nativos (SDK, permisos) van por store.
- **Versiones:** semver de app (1.0.0, 1.0.x correcciones, 1.x funciones); API bajo `/v1`, con endpoint de versión mínima para forzar actualización. Compatibilidad de la API hacia atrás por dos versiones.
- **Releases:** TestFlight interno y luego externo; en Google, prueba cerrada (las cuentas personales nuevas pueden requerir un mínimo de testers y días: **A verificar en Play Console**). Despliegue por etapas (iOS «phased release» de 7 días; Android 10 % → 50 % → 100 %). Reservar 1–2 semanas de margen para rechazos de revisión.
- **Costo EAS (Verificado):** Free incluye 15 builds Android y 15 iOS y 1.000 MAU de EAS Update (con tope); Starter USD 19/mes (3.000 MAU); Production USD 199/mes (50.000 MAU).

### 16.6 Escala: datos, infraestructura y costos

**Por qué hay que «pisar».** Una fila de `precios` con índice pesa ~170 bytes (**Supuesto**). Con histórico, 12 M de filas diarias serían ~2 GB por día, ~60 GB por mes: inviable en un VPS. Hoy el ETL inserta con `ON CONFLICT DO NOTHING` en particiones mensuales y acumula; para escalar hay que pasar a **carga de reemplazo**: cargar a una tabla de staging y hacer swap de partición (o `TRUNCATE` + `COPY` en una transacción), con un solo día vigente más `seguimientos`. La fuente es la copia de seguridad (SEPA publica un archivo por día de la semana, 7 recursos), por lo que la base de precios es **reconstruible** corriendo el ETL.

| | Etapa 1 · Salta piloto | Etapa 2 · NOA | Etapa 3 · País |
|---|---|---|---|
| Filas de precios por día | ~284 mil (medido) | ~1 M (Supuesto: escala por población, ~3,7× Salta) | ~12 M (publicado por SEPA) |
| Tamaño del día vigente con índices | ~50 MB | ~180 MB | ~2 GB |
| Pico durante la carga | ~100 MB | ~400 MB | ~5 GB más staging y WAL |
| Usuarios activos (Supuesto) | ≤ 1.000 | ~5.000 | ~50.000 |
| Suscriptores pagos (Supuesto) | ≤ 100 | ~400 | ~4.000 |
| Infra de precios | 1 VPS 2 vCPU / 4 GB con Docker | 1 VPS 4 vCPU / 8 GB | 2 VPS API + Postgres gestionado |

**Cuándo pasar de VPS a Postgres gestionado:** (1) la base supera ~5 GB o el ETL hace subir el p95 de la API; (2) hay más de ~500 suscriptores y una caída de más de 1 hora ya cuesta plata o reseñas; (3) no podés probar una restauración en menos de 1 hora. Sin esos disparadores, la base de precios se queda en VPS. La base de **usuarios** nace gestionada (Supabase) por backups y por menor riesgo legal.

**Caché y límites.** Cloudflare gratis adelante de la API, con `Cache-Control` público y `ETag` basado en `ultima_fecha` para `/productos/{ean}/precios`, y purga tras cada ETL. En la app, TanStack Query con `staleTime` hasta fin de día. Sin Redis hasta la etapa 3. Límites: rate limit por IP y por usuario (p. ej. 60 req/min, **Supuesto**), tope de 500 ítems y 1 MB por comparación (ya vigente en `csv_lista.py`) y cuota diaria de comparaciones en el plan gratis.

**Observabilidad y backups.** `/health` ya informa `ultima_fecha`: alertar si es anterior a ayer y si `etl_runs` registra `estado=error`; monitor de uptime gratuito, Sentry en FastAPI, `pg_stat_statements`. Backups: Supabase diarios (plan Pro) más `pg_dump` semanal cifrado a un bucket de objetos; para precios, snapshot del VPS y ETL reproducible. Probar la restauración una vez por trimestre.

**Costos mensuales estimados (USD)**

| Concepto | Etapa 1 | Etapa 2 | Etapa 3 | Estado |
|---|---|---|---|---|
| Cómputo API + ETL + DB | 7 | 15 | 30 | VPS 2 vCPU/4 GB/20 TB: especificación verificada; precio ~€5,49 + IPv4 según agregador de agosto de 2026, no oficial, tras la suba de Hetzner de junio. Resto **Supuesto** |
| Postgres SEPA gestionado | – | – | 85 | Neon Launch: USD 0,106 por CU-hora y USD 0,35 por GB-mes (Verificado); 1 CU 24/7 + 10 GB (Supuesto) |
| Supabase (Auth + datos de usuario) | 25 | 25 | 40 | Pro desde USD 25: 100.000 MAU, 8 GB (Verificado); adicional de cómputo **Supuesto** |
| RevenueCat | 0 | 0 | ~80 | 1 % del MTR sobre USD 2.500 (Verificado); MTR USD 8.000 (Supuesto: 4.000 pagos × USD 2) |
| Expo EAS | 0 | 29 | 199 | Free/Starter + 2.000 MAU × USD 0,005/Production (Verificado) |
| Sentry | 0 | 0–29 | 29 | Verificado |
| PostHog | 0 | 0 | 0–50 | **Supuesto** (cupos sin verificar) |
| Push (Expo) | 0 | 0 | 0 | Verificado |
| Backups, dominio, email, monitoreo | 3 | 5 | 20 | **Supuesto** |
| Cuotas de stores | 8 | 8 | 8 | Apple USD 99/año (Verificado) + Google USD 25 únicos (Supuesto) |
| **Total aprox.** | **~45** (≈15 con Supabase Free) | **~80–110** | **~500–550** | |

No incluye comisiones de las stores (15–30 % de los ingresos), impuestos ni honorarios. En la etapa 3 la infraestructura pesa ~6–7 % del MTR supuesto; el costo dominante es EAS Update, que se puede reevaluar (limitar OTA a hotfixes).

### 16.7 Backlog técnico v1.0 (S/M/L = esfuerzo relativo)

| # | Ítem | Esf. | Prio | Dependencias |
|---|---|---|---|---|
| 1 | `apps/mobile` Expo + workspace + Metro con `@precios/shared` | M | P0 | – |
| 2 | Interfaz `KeyValueStorage` + AsyncStorage; contexto de lista móvil | S | P0 | 1 |
| 3 | Pantallas Buscar, Producto, Mi lista, Recomendación y Mejor combinación | L | P0 | 1, 2 |
| 4 | Importar CSV, `Linking`, portapapeles | S | P0 | 3 |
| 5 | Despliegue de la API: HTTPS, `/v1`, rate limit, headers de caché | M | P0 | – |
| 6 | Auth Supabase (Apple/Google/email) + `DELETE /me` y borrado in-app | M | P0 | 3 |
| 7 | Legales in-app: privacidad, términos, atribución, leyenda, baja y arrepentimiento | M | P0 | 6 |
| 8 | RevenueCat, paywall, entitlements, restaurar, gestión | L | P0 | 6, 7 |
| 9 | Sync de listas con fusión local-nube | M | P0 | 6 |
| 10 | Escáner EAN (`expo-camera`) + validación de dígito verificador | M | P1 | 3, 5 |
| 11 | Sentry y PostHog con consentimiento | S | P0 | 6 |
| 12 | CI/CD con EAS, fichas de las stores, TestFlight/Play interno | M | P0 | 3 |
| 13 | Offline: caché persistente y estado «sin conexión» | M | P1 | 3 |
| 14 | ETL multi-provincia con carga de reemplazo (NOA) | M | P1 | 5 |
| 15 | Push: seguimientos, worker post-ETL, tokens | L | P1 (v1.1) | 6, 14 |

**Riesgos técnicos principales**
1. **Metro y el monorepo:** la resolución de `exports` y de TS fuente de `@precios/shared` puede romper el arranque; probarlo primero.
2. **Rechazo en revisión de Apple:** 4.8, 3.1.2, 5.1.1(v) y 4.2 (apps que parecen web); mitigar con uso sin cuenta, paywall claro, borrado in-app y funciones nativas (escáner).
3. **Datos SEPA:** fallas o cambios de formato de la fuente, sub-ZIP corruptos (ya vistos) y calidad variable por cadena; alertas de frescura y tolerancia en el ETL.
4. **Escala nacional:** índices y ventana de carga con 12 M de filas; probar con carga sintética antes de la etapa 3.
5. **Precios de suscripción en pesos:** la inflación erosiona el precio fijado en la store; revisar precios cada trimestre (**A verificar** cómo fija cada store el precio local).
6. **Dependencia de proveedores** (Supabase, RevenueCat, Expo): mitigada con estándares abiertos (JWT, Postgres) y exportación periódica.

### Decisiones recomendadas (sección 16)

1. Construir `apps/mobile` con React Native + Expo (Expo Router), reutilizando `@precios/shared` sin cambios y aislando storage, archivos, enlaces y portapapeles detrás de interfaces.
2. Mantener la API de precios en FastAPI + Postgres propio, y los datos de usuario en Supabase (Auth + Postgres con RLS), separados.
3. Autenticar con Supabase Auth (Apple, Google y email OTP), y permitir usar la app sin cuenta.
4. Cobrar con RevenueCat sobre Apple IAP y Google Play Billing; dejar Mercado Pago fuera de v1.0.
5. Pasar el ETL a carga de reemplazo sin histórico general, guardando solo `seguimientos` para las alertas de baja de precio.
6. Usar `expo-camera` para el escáner EAN y push por Expo Push Service con worker posterior al ETL.
7. Medir con Sentry y PostHog (UE), con consentimiento y sin PII.
8. Releases con GitHub Actions + EAS Build/Submit, EAS Update solo para hotfixes de JS y despliegue por etapas.
9. Mantener la base de precios en VPS hasta cumplir un disparador (5 GB, 500 suscriptores o restauración lenta) y entonces pasar a Postgres gestionado.
10. Lanzar v1.0 con los ítems P0 y dejar escáner, offline completo y push para v1.0/v1.1 según avance.

### Fuentes (sección 16)

- RevenueCat: https://www.revenuecat.com/pricing/
- Expo EAS: https://expo.dev/pricing · Push: https://docs.expo.dev/push-notifications/faq/
- Supabase: https://supabase.com/pricing
- Neon: https://neon.com/pricing
- Sentry: https://sentry.io/pricing/
- Apple Developer Program: https://developer.apple.com/programs/whats-included/
- Hetzner (especificaciones): https://www.hetzner.com/cloud/cost-optimized/ · precio y suba de junio 2026: https://northflank.com/blog/hetzner-cloud-server-price-increases
- Repo: `README.md`, `packages/shared/src/*`, `apps/api/app/*`, `apps/web/src/*`, `db/init/*.sql` (estado del MVP al 15/10/2026)
