# CLAUDE.md — reglas esenciales de Clara

Clara es un **prototipo local** de finanzas personales (React + TypeScript + Vite).
Sin backend, sin cuentas de usuario, sin conexión bancaria y sin IA dentro del producto.
Interfaz en español, inglés, portugués y francés (`src/i18n/es.ts`, `en.ts`, `pt.ts`, `fr.ts`). Antes se llamaba «Margen»: las
claves internas (`margen.data.v1`, `margen-backup`, cachés `margen-`) NO se renombran.

## App nativa de iOS (en curso: `docs/NATIVE-PLAN.md`, decisiones 152–163)

Clara se está convirtiendo también en app de iPhone con Capacitor, reutilizando toda la web. La PWA no cambia. Cuatro
reglas de este documento cambian, **cada una solo desde la fase que la implementa** (hasta entonces rige lo de siempre):

- «Sin IA dentro del producto» → IA **en el dispositivo** (Fase 5, **vigente**: `ClaraAIPlugin.swift`,
  `domain/deviceAi.ts`), opcional y apagada por defecto (`state/deviceAiSetting.ts`), que nunca envía datos ni guarda
  sola: cada propuesta cita su trozo literal, el importe lo lee el analizador de siempre y, si falla o propone menos,
  manda este.
- «Nada se guarda sin confirmar» → excepción para las capturas automáticas (Fase 2, **vigente**: `captureImport.ts`):
  con «Guardar automáticamente» entran como movimiento real marcado «Por revisar»; apagado, solo como propuestas.
  Nunca en la demostración ni sin presupuesto, y la cola del iPhone solo se vacía después de guardar.
- «Una moneda por presupuesto» → sigue para los totales; cada movimiento puede guardar su moneda original y la tasa
  usada (Fase 3, **vigente**: `domain/fx.ts`, `original`, esquema 16; modo viaje en `domain/trips.ts`). Nunca se
  inventa una tasa: sin tasa escrita no hay importe.
- «Sin conexiones a otros sitios» → excepción opcional para las tasas del Banco de Canadá (Fase 3, **vigente**,
  decisión 181; `docs/BOC-VALET.md`): apagada por defecto y del dispositivo (`state/bocRates.ts`, Ajustes › Formato),
  solo con presupuesto en CAD, `connect-src` abre solo `https://www.bankofcanada.ca` (`vite.config.ts`); GET
  sin cabeceras propias, credenciales ni Referer, con la serie y dos fechas y nada de la persona. Lo puro en
  `domain/boc.ts` (valor como texto exacto, última observación ≤ la fecha del gasto y como mucho 10 días antes,
  `rateSource: 'boc'`); caché local acotada solo de lo definitivo, fuera de las copias. Orden: tasa del viaje → banco →
  cargo real; sin conexión o sin tasa, nada se inventa (las capturas quedan como propuesta).

Fase 4 (decisiones 183–186): «Registrar desde texto en Clara» solo añade el texto de un aviso del banco a la cola
(`bank_text`, sin importe); `domain/bankAlert.ts` lo lee con formatos REALES (`BANK_ALERT_PATTERNS`, vacía hasta tener
ejemplos de Victor; nunca se inventa el formato de un banco) y, si no lo conoce, queda como propuesta `unparsed` con,
como mucho, la sugerencia del único importe escrito con su moneda. El texto (`review.rawText`) solo vive mientras espera
revisión: el historial (`historyValue`) y la papelera (`withoutCaptureText`) no lo guardan. «Nuevo gasto en Clara» y el
control (extensión `ClaraWidgets`, fuentes en `ios/ClaraWidgetsSources/`, se crea en Xcode) piden una pantalla por
nombre (`ClaraScreen`); el plugin `ClaraLaunch` la entrega con `take()` y la web decide la ruta
(`platform/nativeLaunch.ts`). `nativeProject.test.ts` vigila el proyecto de Xcode sin compilarlo.

Fase 5 (decisiones 187–190): dictado solo en el teléfono (`ClaraSpeech`, nunca el de la web dentro de la app), recibos
con Vision y la cámara de documentos (`ClaraVision`, hasta 5; `domain/ocrLines.ts` junta las líneas) e IA del iPhone
(`ClaraAI`). Contratos sin Capacitor en `platform/nativeAssistant.ts`; lo que ofrece el iPhone se PREGUNTA
(`availability`) y llega con `useNativeServices`; textos en el paquete `device`. Sin Foundation Models compila con
`CLARA_NO_AI`.

Lo nativo tiene tres estados y no se salta ninguno: **escrito**, **compila** (en el Mac de Victor) y **probado en
iPhone**. Nunca se dice que algo funciona en el iPhone si Victor no lo probó.

## Comandos (ejecutar antes de cada commit)

```bash
npm run typecheck      # tsc -b (app, pruebas y config)
npm run lint           # oxlint
npm test               # Vitest: lógica financiera y almacenamiento (incluye qa/, la auditoría de 2026-10)
npm run test:e2e       # Playwright: celular, celular 320 px y escritorio (+ axe)
npm run build
```

En entornos con Chromium preinstalado: `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/ruta/a/chrome npm run test:e2e`.

App de iPhone (solo en un Mac con Xcode; ver `docs/IOS-NATIVE.md`): `npm run ios:sync` compila la web y la copia al
proyecto de `ios/`; `npm run ios:open` abre Xcode. Nada de `ios/` se compila ni se prueba en CI ni en Linux: lo que
no se haya compilado y abierto en un iPhone se dice como «sin probar».

## Arquitectura (no mezclar capas)

- `src/domain/` — **lógica financiera pura**. Sin React, sin `localStorage`, sin `Date.now()`
  implícito: "hoy" y "ahora" llegan como parámetros (`OpContext`). Aquí viven todas las
  fórmulas y validaciones. Toda regla nueva lleva prueba en `*.test.ts`.
- `src/storage/` — persistencia detrás de `DataRepository` (IndexedDB; `localStorage` si no hay; en la app de iPhone,
  `NativeRepository`: un archivo propio de la app con la revisión en su primera línea, ver `docs/STORAGE.md`; ahí
  también las copias locales, `NativeLocalBackups`, y una copia del PIN y las preferencias, `platform/deviceMirror.ts`,
  que vuelve si iOS vacía el WebView; la copia previa a una migración se lee con `preMigrationCopy()` en los tres),
  copias de seguridad (`backup.ts`), migraciones (`migrations.ts`) y borradores (`drafts.ts`).
- `src/state/` — estado en memoria (`AppStore`) y hooks. Aplica resultados de
  `domain/operations.ts`; no calcula dinero.
- `src/ui/` — pantallas y componentes. Solo muestran y llaman operaciones.
- `ios/` — **cáscara nativa** de iPhone (Capacitor 8, Swift Package Manager): abre la misma web dentro de una app.
  No contiene lógica financiera ni textos de la interfaz: el Swift transporta, no calcula. La acción «Registrar pago en
  Clara» (`RecordPaymentIntent.swift`) solo añade líneas a `captures.jsonl` (`ClaraCaptureQueue.swift`, Application
  Support o App Group); sus textos y frases están en `Localizable.xcstrings`/`AppShortcuts.xcstrings`. El Swift sin
  iOS se prueba con `swift test` en `ios/ClaraNativeTests` (enlaces a las fuentes de la app).
- `src/platform/` — **capa de plataforma** (decisión 152): lo único de `src/` que sabe si corre en el navegador o en la
  app (`isNativeIOS()`, lee `window.Capacitor`). **Ningún import de Capacitor fuera de `src/platform/`**; dentro, solo
  en `src/platform/native/`, que se carga con `import()` dentro de la app (una prueba lo exige), así el JS inicial de
  la web no crece. Cada función tiene una implementación web que hace exactamente lo de siempre. Decide cómo se hace
  algo y qué se EXPLICA, nunca cifras ni datos. `ios/App/App/public/` lo
  escribe `cap sync` y no se versiona.
- `src/i18n/` — todos los textos visibles. **Nunca** escribir texto de interfaz
  directamente en componentes: añadir cada clave a `es.ts`, `en.ts`, `pt.ts` **y** `fr.ts`
  (el tipo compartido obliga a tener todas las claves en los cuatro). Los textos de pantallas poco visitadas (Legal,
  Galería, Importar CSV, «¿Qué cambió?», plan ante faltante, capturas por revisar, revisión semanal, presupuestos por
  periodo y viajes, «Pagado en otra moneda») son paquetes diferidos fuera del JS inicial: archivos `src/i18n/packs/<paquete>.<idioma>.json` (mismas
  claves en los cuatro: `packs/packKeys.ts` lo exige en `tsc`) pedidos con `fetch` por `usePack` (`src/i18n/packs.ts`):
  estados `loading`, `ready` (con `fallback` si el texto salió en español porque el idioma pedido no cargó; la pantalla
  marca ese contenido con `lang="es"`) y `failed`; un fallo nunca se guarda como paquete ni se enseña una clave;
  `PackNotice` muestra el estado con «Reintentar» y «Recargar la app» (auditoría 2026-11-02, P3). Cada intento tiene
  identidad propia y señal de cancelación (auditoría 2026-11-04, F3): al vencer el plazo (`PACK_LOAD_TIMEOUT_MS`) se
  cancela la petición y se retira el intento, el reintento pide la dirección con otra marca (`retryUrl`: petición nueva
  de verdad, sin la caché HTTP; antes el `import()` pendiente se reutilizaba y el navegador no pedía nada) y un intento
  viejo que termine tarde ni entra en memoria ni retira al nuevo. Con el español de respaldo, el contenido va en
  `PackLangScope` (`lang="es"` y el traductor del contexto en español, así ningún texto de la interfaz queda con la
  marca de otro idioma); la cabecera y `PackNotice` van fuera. Un texto de la interfaz nunca se traduce con el paquete
  (`packTranslator`: claves del paquete del paquete, el resto del traductor de la interfaz). Una pantalla con muchos
  componentes envuelve su cuerpo en `PackBody` y cada componente lee `usePackT()` (`ui/components/packTexts.ts`). Textos de la app de iPhone
  (decisión 164): el paquete `nativeApp` solo se pide dentro de la app (`platform/texts.ts` → `import()` de
  `i18n/nativeTexts.ts`); sus claves que YA existen en el diccionario principal sustituyen al texto de la web (el que
  habla del navegador, de Safari o de pestañas) y las `nativeApp.*` son de la sección «Clara en este iPhone». Solo se
  sustituye con el paquete del mismo idioma; mismos parámetros que el texto sustituido (pruebas). Un texto nuevo que
  hable del navegador lleva su sustitución en `nativeApp.<idioma>.json`; nunca se ramifica el texto en el componente.

## Reglas financieras (ver `docs/FORMULAS.md`)

- Dinero = **enteros en unidades menores**. Prohibido usar flotantes para importes.
  Divisiones con `floorDiv`/`ceilDiv`/`mulDivFloor`/`mulDivCeil`; nunca `importe * k` antes de dividir. Un agregado
  que no cabe en un entero exacto (> 2⁵³ − 1) no se redondea ni se recorta: `checkedSumMinor`/`checkedMulDivFloor`
  devuelven `null` y la pantalla dice que no hay cifra (QA V2, FIN-01: `recurringCosts` → `ok: false`;
  `projectBalance` nunca lanza: se detiene en el último día exacto → `outOfRangeFrom`, y cada pantalla que proyecta dice
  hasta qué día hay cifra y no afirma nada del resto, auditoría 2026-11-02 P4). La cobertura es de CADA proyección
  (`lastExactDate`/`exactDays`; auditoría 2026-11-04, F2): en el comparador de escenarios cada fila dice la suya (el
  mínimo puede cubrir los 30 días y el esperado solo 22) y con cero días exactos (`lastExactDate: null`) nadie afirma
  «hasta hoy» ni «hasta ayer». Los totales BRUTOS (todos los ingresos o todos los pagos de los días exactos) pueden no
  caber aunque cada saldo diario sí (F1): `grossInflows`/`grossOutflows` devuelven `null` y `ScenarioComparison.incomeMinor`,
  el «porqué» de Análisis (`Because.kind: 'noFigure'`) y `contributorsTotalMinor`/`incomesUntilFirstMinor` del plan ante
  faltante lo dicen como «sin cifra exacta»; nunca se recorta, redondea ni pone a cero. Lo mismo el total de pagos
  vencidos de Análisis y el gasto diario × días del plan ante faltante (`dailySpendTotalMinor: number | null`); cada
  palanca dice la cobertura de SU simulación (`LeverEffect.lastExactDate`) y, si el saldo real de hoy ya es negativo,
  el faltante es el de hoy al empezar (`shortfallAt: 'startOfDay'`), nunca la cifra de un cierre no calculado.
  `computeBudget` también (decisión 191): si los pagos reservados, los apartados o el disponible no caben,
  `reservedTotalMinor`/`goalsReservedMinor`/`availableMinor` son `null` (sin por día ni por semana) e Inicio, «¿Me
  alcanza?», escenarios, «¿Qué cambió?» (`noFigure`), la revisión del asistente (`availableNoFigure`), Metas y
  Distribuir lo dicen (`common.noFigure`, `ui/noFigure.ts`); apartar para una meta del presupuesto sin cifra se rechaza
  (`freeMoneyNoFigure`) y sin comprometido exacto (`committedFor` → `null`) no hay «seguro para gastar». Igual el total de
  pagos de la revisión semanal (`upcomingPaymentsNoFigure`, solo el recuento) y
  los pagos pendientes de un plan (`PlanUpcoming.totalMinor: number | null`). Cota de exactitud (`domain/exactRange.ts`):
  Σ|saldos de referencia| + Σ|importes| (movimientos y papelera) ≤ 2⁵³ − 1; guardar, marcar pagado, importar, mover
  un saldo de referencia o crear una cuenta con saldo que la pasarían se rechazan (`amountsBeyondExactRange`) y una
  copia que la pasa no se acepta: así toda suma parcial de la app es exacta (revisiones QA27).
- Una moneda por presupuesto; cada registro guarda `currency` y se valida.
- Fechas de calendario (`'AAAA-MM-DD'`) separadas de marcas de tiempo (ISO UTC).
  "Hoy" = `todayInTimeZone(settings.timeZone)`.
- Saldo actual = saldo de referencia + movimientos realizados posteriores
  (`txAppliesToAccount`). Los previstos nunca cambian el saldo.
- Disponible = saldo del presupuesto − pagos pendientes/vencidos hasta el día del próximo
  ingreso (incluido) − apartados de metas del presupuesto − colchón de seguridad
  (`settings.safeToSpend.bufferMinor`, 0 por defecto; no es gasto ni mueve dinero). El día del ingreso NO cuenta
  en los días del periodo. Ingresos futuros nunca se suman. Sin ingreso → horizonte;
  nunca dividir entre cero.
- Una ocurrencia programada está pagada si hay un movimiento realizado con su
  `scheduleId` + `occurrenceDate`: cuenta como reserva **o** como movimiento, nunca ambos.
- Transferencias entre cuentas propias no son ingresos ni gastos.
- Tarjetas de crédito: cuenta `credit` con saldo negativo (deuda). Compra = gasto de la
  tarjeta; pago = **transferencia** banco → tarjeta, nunca un gasto.
- Mensuales en 29/30/31 → último día del mes corto. «Dos veces al mes» (`semimonthly`, v13): día de
  `startDate` + `secondDay` (1–31, a ≥ 7 días); el que no existe pasa al último día del mes.
- Cambiar un programado «desde una fecha» (`domain/scheduleFrom.ts`): el de siempre termina el día antes y
  uno nuevo empieza ese día; lo anterior no cambia. Nunca con un pago registrado (ni parcial) en esa fecha o
  después; los vínculos hacia delante pasan al nuevo solo si esa ocurrencia sigue existiendo. Sin cambiar la regla
  (frecuencia, intervalo, segundo día) y en una fecha de la serie, el tramo nuevo conserva la fecha que fija la serie
  (`anchorDate`, v14; `splitKeepsAnchor`): el 31 sigue siendo el 31 aunque empiece un 28-feb movido y «1 y 20»
  siguen siendo 1 y 20 (PR #15, QA-01). `startDate` es solo el límite desde el que cuenta; las fechas, la validación
  de «dos veces al mes» y la ayuda salen de `anchorOf`. Las particiones hechas ANTES de v14 (sin `anchorDate`) no se
  reescriben al migrar: `domain/splitRepair.ts` (`driftedSplits`) las detecta de forma conservadora (tramo activo sin
  `anchorDate` o con el heredado tal cual del anterior —partir en v14 un tramo aún movido lo hereda, F-R2—, antecesor
  del mismo nombre, tipo y regla que termina el día antes, partido en una fecha de la serie y con fechas distintas a
  las de siempre; la fecha de siempre es la del primer tramo que la fijó él mismo) y Ajustes › Datos las muestra con
  fechas actuales y propuestas; reparar
  (`repairSplit`) devuelve las fechas de siempre solo desde el día siguiente a la última ocurrencia pagada (también
  parcial), llevada a su fecha de siempre: lo pagado se queda en su fecha y nunca se cuenta dos veces (si hace falta, el
  tramo termina ahí y uno nuevo con `anchorDate` sigue, como al partir «desde una fecha»; omitidas y vínculos siguen a
  su periodo —también en el último periodo de la ventana de 400 días: la serie de siempre se recorre un mes más y se
  recorta a la par, revisión financiera QA27 F1—, y un aplazamiento sigue a su ocurrencia aunque la fecha coincida y solo cambie el id —QA27-02—; revisión
  financiera F-R1), con confirmación, copia local previa (sin copia local posible, solo con una copia descargada desde
  la tarjeta de los datos tal como están; QA27-04) y una sola entrada en el historial; «Dejar
  como está» (`dismissSplitRepair`) es un descarte de la bandeja con huella y nunca cambia fechas.
- Operaciones idempotentes: el id se genera al abrir el formulario; guardar dos veces
  actualiza el mismo registro.
- Importación CSV (`domain/bankImport.ts`): huella `importRef` (referencia del banco o descripción
  COMPLETA; las huellas antiguas de 80 caracteres se siguen reconociendo) evita reimportar; posibles
  duplicados desmarcados; filas con error visibles y nunca importadas; lo marcado se guarda todo o
  nada; más de 5000 filas → cuántas y cuáles quedan fuera, y confirmar exige reconocerlo (solo para ESA
  vista previa: archivo elegido + `omissionSignature`; otro archivo, otro contenido o leer la cabecera de
  otra forma lo piden de nuevo, RT-03); el archivo nunca sale del dispositivo.
- Capturas automáticas (`domain/captureImport.ts`, Fase 2 nativa): idempotentes por `captureId` (leídas, movimiento,
  papelera o propuesta); en la moneda del presupuesto y con «Guardar automáticamente», gasto realizado con
  `review` «Por revisar» y `realizedAt` = hora del pago; en otra moneda (o un «¥» que resuelve la moneda local) durante
  un viaje en curso con tasa escrita para ella, igual pero convertido con ESA tasa y la comisión del viaje (`original`,
  `review.reason: 'currency'`, asociado al viaje; Fase 3, decisión 177); sin tasa del viaje, con la del Banco de Canadá
  que `state/captureSync.ts` pidió antes (`bocRatesNeeded`, `options.boc`; la importación sigue pura y síncrona;
  `rateSource: 'boc'`, decisión 181); si no, propuesta que no cuenta en ninguna
  cifra: otra moneda sin tasa o «¥» sin resolver (`currency`, nunca se inventa una tasa), sin entender (`unparsed`),
  mismo importe y comercio a ≤ 2 min de un gasto
  realizado o captura (`duplicate`), apagado o más allá de la cota de exactitud (`auto_capture`). Cuenta: tarjeta →
  por defecto → primera activa del presupuesto (nunca archivada). Lo que no cabe (500 propuestas) o sin cuenta activa
  se queda en la cola sin confirmar. `saveTransaction` conserva `captureId` y `review` (solo `reviewed: true` la
  quita; el formulario lo manda al guardar) y retira la propuesta de esa captura. Revisar (`CaptureReview`, arriba de
  Pendientes; cuenta en «pendientes» de Inicio): «Está bien» (`confirmReviews`, con deshacer), «Fue rechazado» →
  papelera; una propuesta en otra moneda o sin entender se registra con el importe que la persona escribe en la
  moneda del presupuesto (`registerProposal(…, amountMinor)`, hora del pago como `realizedAt`; en otra moneda guarda
  `original` con la tasa exacta del cargo real) o, con tasa del viaje, con esa tasa (`{ rate, rateDate, feeBps }`). Un
  importe en otra moneda siempre se muestra con su código (`fmt.moneyIn`) y respeta el modo privado. La prueba de Ajustes
  (`test: true`) siempre es propuesta, nunca se registra y no cuenta como duplicado. Un movimiento «Por revisar» no sale
  además como «Sin categoría». Tarjeta nueva (`review.card`, se borra al confirmar): «Por revisar» pregunta su cuenta
  una vez; `assignCardAccount` la guarda y mueve solo lo que aún espera revisión.
- Papelera: eliminar saca el movimiento de `transactions` a `trash` (nunca participa en
  cálculos). Restaurar no deja vínculos rotos, ni liquida dos veces una ocurrencia, ni devuelve un pago a una fecha
  que su programado ya no tiene (`occurrenceMissing`; revisión de seguridad QA27, F-1); filas
  CSV en la papelera no se reimportan. Sin borrado automático.
- Ajuste de conciliación = `kind: 'adjustment'`: corrige el saldo, NO es ingreso ni gasto.
  Nunca se crea sin confirmación ni se toca el saldo de referencia al conciliar.
- Ingresos variables: el disponible jamás suma ingresos futuros; la proyección usa el
  escenario mínimo por defecto. Cobros parciales con `partialSettlement`; como mucho una
  liquidación final por ocurrencia.
- Favoritos solo rellenan el formulario; nunca registran movimientos.
- Corregir la categoría que proponía una regla (o la de un movimiento al editarlo, o una línea del asistente)
  solo OFRECE «Recordar» (`suggestRuleFromCorrection` / `suggestRulesFromCorrections`); nunca se crea sin pulsar,
  varias se guardan todo o nada (`saveCategoryRules`) y se puede deshacer.
- Parser del asistente (`domain/parser.ts`): las pruebas pasan por `parseText` (lo que usa el
  asistente), no solo por `parseEntry`; una coma entre dígitos es parte del importe. El asistente
  escribe en un `<textarea>` (una línea por movimiento). Una línea se parte (`splitLine`) cuando al menos dos trozos
  tienen importe; un trozo sin importe va con el siguiente (o con el anterior si es el último): «Café, 4,50 y Uber, 18»
  = dos. Un número en palabras solo cuenta para partir si la línea no trae cifras, y un conector entre dos números en
  palabras no parte. Precios en palabras (`readWordRun`): unidades seguidas de decenas, «con» o «coma/punto» son
  centavos («cuatro cincuenta» = 4,50; «cincuenta y cuatro» = 54); sin decimales en la moneda no se leen; un artículo
  suelto («un», «one») no es el importe si hay otro número. Moneda escrita (RT-01): un solo lector en
  `money.ts` (`currencyMarksAround`, `currencyMarksIn`, `stripCurrencyMark`) para códigos delante o
  detrás (también pegados), símbolos, nombres, signos locales con letras («kr», «Ft»), prefijos de región («US$»,
  «JP¥», «CN¥»; el «¥» suelto es yen o yuan y nunca se elige) e importes en palabras; si no es la del presupuesto o
  queda sin resolver, el campo la conserva (`withCurrencyMark`) y la línea no se registra. Nunca se convierte.
  Se leen TODAS las marcas (hasta dos a cada lado del importe y las del resto de la frase) y se unen con
  `reconcileMarks`: un código concreto acota a un símbolo genérico («USD $10» = USD, «$10 CAD» = CAD) y dos que se
  contradicen («USD 10 CAD», «€10 CAD») son `currencyConflict` en todos los consumidores (campos, asistente, CSV,
  atajos, recibos): el campo conserva las dos (`withCurrencyMarks`) y nada se registra (QA V2, CUR-01/02). En texto
  libre la segunda marca de un lado solo cuenta si una de las dos se escribió como código (`TextMark.kind`): «Cafe
  Euro $12» y «Peso $10» son 12 y 10 de la moneda del presupuesto (R4). En un
  recibo, junto al importe que una palabra de total/impuesto/pago ETIQUETA (el primero detrás de la palabra), un código
  cuenta aunque sea palabra («TOTAL PEN 10.00») o ISO no admitido; lo que va antes de la palabra en la misma línea es
  mercancía («PEN 2.99 TAX 0.10» es un bolígrafo) y en líneas de artículo no cuenta (CUR-03; auditoría 2026-10-19,
  P2). Un código pegado al importe también a través de la puntuación acotada de `CODE_BEFORE`/`CODE_AFTER`
  («(RUB) 10», «RUB: 10», «10, RUB», «(RUB) $10», «TOTAL RUB: 10.00») cuenta en todos los lectores (`markBefore`,
  `markAfter`, `prefixMark`, `suffixMark`); más lejos («AMD GPU 500», «(RUB) coffee 10») no, y un ISO no admitido
  nunca cuenta lejos del importe (auditoría 2026-10-19, P1). Reglas de categoría: un solo resolutor
  (`rankRuleMatches`: patrón más largo, a igualdad la más antigua) para asistente, revisión y Ajustes; coincide
  el texto tal cual o la clave de comercio (`domain/merchants.ts`: sin prefijo «SQ *», signos ni códigos de
  referencia), siempre un superconjunto de lo de antes.
  La revisión distingue saldo (solo realizado) de disponible (simulado sobre una copia, nunca deducido).
- Gastos planificados = metas `kind: 'expense'` (`domain/plannedExpenses.ts`): el plan es
  solo sugerencia; solo lo apartado descuenta. Vinculados a una ocurrencia, esa ocurrencia
  no se reserva dos veces (`reserves.ts`). Pagar = gasto real + liberar reserva en una
  operación; si se repite, el siguiente periodo no queda financiado. Si la ocurrencia se paga
  desde el calendario, lo pagado consume lo apartado en el cálculo aunque no se haya cerrado.
- Presupuestos por periodo: asignado ≠ disponible; solo guardan ids (`txIds`); solapados
  cuentan una vez en el total; la reserva opcional es una meta que lo gastado consume.
- Análisis (`domain/analysis.ts`): el porcentaje de gasto a fecha equivalente es `checkedPercentChange(actual,
  anterior)` (BigInt desde los operandos, truncado hacia cero; dos totales que caben pueden tener una diferencia que no
  cabe, QA27-03); si el cociente no cabe en un entero exacto la señal sale sin `percent` y la pantalla lo dice
  (`insights.*.titleNoFigure`), la fila «diferencia» solo sale si cabe (`checkedSubMinor`), nunca una cifra inexacta ni
  una pantalla rota (F-03). Estadísticas y Revisión semanal usan los mismos dos ayudantes (`diffMinor` `null` → se dice).
  El saldo futuro a 90 días se detiene en el último día exacto (`outOfRangeFrom`): si no cabe, no hay curva y se dice
  (revisión en navegador QA27).
- Límite sugerido (`domain/planSuggestion.ts`): mediana del gasto neto de los últimos 3 ciclos completos con
  datos (≥ 2), redondeada hacia arriba a una unidad; sin IA; «Usar» solo rellena el importe.
- Hitos de metas (`domain/goalMilestones.ts`): 25/50/75/100 % en enteros, solo el más alto y solo 7 días desde
  el apartado que lo cruzó; aviso local bajo «Alertas de planes»; no guarda nada.
- Revisión semanal: lunes–domingo en la zona horaria; comparación equivalente; sin
  porcentaje si la base es 0 o faltan datos; «lo mismo» solo con diferencia exactamente 0 (sin cifra no se afirma;
  QA27 F2); reglas fijas, sin IA ni notificaciones.
- Escenarios: se simulan sobre una copia; nunca modifican datos reales ni se aplican solos.
- Filtros de Estadísticas (`domain/statsFilter.ts`): cuenta, etiqueta y comercio filtran los movimientos y todo se
  calcula igual sobre esa copia; el saldo futuro no se filtra y se dice. Las fechas del periodo personalizado también
  van en la dirección (`desde`/`hasta`) y se conservan al filtrar (STAT-01); la dirección manda: chips, «Hoy» y
  atrás/adelante alinean las fechas escritas con ella y nunca se contradicen (R2).
- Búsqueda: local, sin acentos ni mayúsculas; categorías fijas en el idioma activo;
  papelera solo si se pide.
- Compras divididas (`splits`, `domain/splits.ts`): un solo movimiento; Σ líneas = total
  exacto; saldos usan el movimiento, reportes/límites/búsqueda las líneas. Las reglas de
  categoría nunca pisan una división. Devoluciones repartidas sin superar lo pendiente.
- Bandeja de pendientes (`domain/inbox.ts`): avisos CALCULADOS con ids estables; solo se
  guarda posponer/descartar (con huella). Nunca elimina ni combina duplicados; como mucho 50 parejas de posibles
  duplicados por grupo, en orden fijo (`DUPLICATE_PAIRS_PER_GROUP`; QA27-03b). Las sugerencias de pagos
  fijos (`domain/recurringDetect.ts`: mismo comercio, mismo importe exacto, cadencia regular y activa) solo
  abren el formulario relleno; nunca se programa nada solo y no cuentan como pendientes. El tope de duplicados cuenta
  solo parejas SIN revisar (`scanDuplicates` con el predicado de la vista): lo descartado o pospuesto se lista pero no
  ocupa sitio, y si quedan más de las que caben la bandeja lo dice (`moreDuplicates`); nunca se da por completa
  (auditoría 2026-11-02, P2). Los candidatos salen de un índice por nota (auditoría 2026-11-04, F4): solo se examinan
  parejas que coinciden, el trabajo queda acotado por lo revisado más el tope (`DuplicateScan.examined`, afirmado con
  cifras exactas en las pruebas: el número de parejas consideradas del recorrido de siempre) y las parejas, el orden y
  los ids son los de siempre; los tramos de cuotas del mismo programado se saltan de una vez. Una pareja descartada o pospuesta
  a la que el recorrido no llega se reconstruye desde la decisión guardada (`duplicatePairFromDecision`: existen los
  dos, siguen siendo pareja, misma huella o posposición vigente) para que siga en «Descartados»/«Pospuestos» sin
  revisar antes las ajenas (F5); una decisión que ya no apunta a nada se ignora y nunca se borra.
- Distribuir un ingreso (`domain/incomeDistribution.ts`): solo ingresos realizados; crea
  apartados virtuales (metas), nunca dinero ni movimientos; pagos ya reservados no se
  restan dos veces; todo o nada; deshacer solo si es coherente.
- Registro de copias (`backup`): no modifica `updatedAt`. Una exportación fallida no se
  registra; «exportada» ≠ «verificada». La copia sin fotos (`withoutReceipts`) tampoco se registra.
- Historial (`domain/history.ts`): `AppStore.commit` registra antes/después de cada registro
  financiero que cambió (máx. 1000 entradas; desde v14 también plantillas, escenarios y aplazamientos de la
  bandeja, para que revertir una partición no deje referencias colgadas: PR #15, QA-05; posponer o retirar un aviso
  por sí solo no crea entrada y un aplazamiento caducado que ya no está no bloquea revertir ni se resucita, R5). Revertir solo si nada cambió después y validando
  todo; importar/demo = corte `replace`. Es local, no una auditoría inviolable. El id de cada cambio sigue el contrato
  de SU colección (`isValidHistoryChangeId`: `inboxSnoozed` → id de la bandeja, hasta `INBOX_ID_MAX` = 300; el resto
  ≤ 64): lo que se guarda tiene que volver a leerse (F-01). Revertir nunca elimina un programado al que plantillas,
  escenarios, gastos planificados vinculados o aplazamientos seguirían apuntando (`revertDependents`, estado
  `dependents` en `canRevert`, código `revertDependents`): se explica qué registros son y nada cambia (F-02); una
  referencia que ya no resolvía antes no cuenta, ni un aplazamiento ya caducado (inerte, R5; revisión S-R1). Tampoco se
  revierte lo que dejaría un pago o cobro realizado (también parcial o automático) vinculado a una ocurrencia que ya no
  existiría —tramo eliminado o mismo id con otra fecha de siempre, regla, inicio o fin—: el pago no liquidaría nada y
  la ocurrencia volvería a reservarse (QA27-01, `kind: 'payment'`). Lo mismo para el vínculo de un gasto planificado y
  un aplazamiento vigente a una ocurrencia que dejaría de existir bajo el mismo id (`kind: 'goal'`/`'snooze'` con
  `occurrenceDate`; auditoría 2026-11-02, P1: 980 → 560 con la misma factura reservada dos veces); cada referencia se
  compara tal como es hoy contra hoy y tal como quedaría contra después, y una referencia solo por id sigue válida
  mientras el programado exista.
- Deshacer importar/restaurar (`state/replaceUndo.ts`): ligado a la revisión que fija el propio reemplazo
  (`AppStore.commitTracked`, antes de esperar al almacenamiento), nunca a lo último guardado. Cualquier
  cambio posterior —de la persona o automático, aunque su escritura siga pendiente— lo invalida (RT-02).
- «¿Qué cambió?» (`domain/whatChanged.ts`): Σ pasos + tiempo + sin explicar = diferencia, al
  céntimo. Nunca inventa causas ni compara antes del historial o de un corte.
- Plantillas (`domain/templates.ts`): solo rellenan formularios; regla de redondeo explícita;
  nunca superan el total; líneas no disponibles no se aplican. Borradores: texto del formulario,
  fuera de cálculos y copias.
- Plan ante faltante (`domain/shortfall.ts`): palancas simuladas sobre copia; pagos programados
  nunca son palanca; aplicar solo planificación, con confirmación, todo o nada, como `plan` en el
  historial.
- Filtros del historial (`domain/txFilters.ts`): categorías y etiquetas «cualquiera», importe inclusivo en
  unidades menores, origen por marcas del registro. Lote (`domain/bulk.ts`): una operación, todo o nada;
  transferencias, ajustes y divididas no se recategorizan; deshacer restaura por id lo exacto.
- Preferencias de presentación y modo privado (`ui/preferences.ts`): del dispositivo; nunca
  cambian cifras, datos ni exportaciones; el modo privado no es autenticación ni cifrado.
- Auditoría 2026-10 (`docs/AUDIT-2026-10-10.md`, decisiones 129–138): cambiar la moneda solo sin
  ningún importe guardado (`domain/currencyChange.ts`; un saldo ≠ 0 ya es un importe) y nunca se
  convierte. La confirmación automática registra solo el remanente (`PlanItem.amountMinor`). Sin
  arrastre, base = mín(asignación del periodo, saldo real) (`spendableBaseMinor`). La instantánea de
  otro periodo filtra apartados por fecha; programados y ajustes son los actuales y se dice. Importar:
  una moneda escrita distinta de la del presupuesto es error `currency`, nunca se asume
  (`stripCurrencyMark`). Los vencidos se recorren aparte de la ventana (`planItemsDetailed`); un
  recorrido truncado se declara (`incompleteScheduleIds`) y no se sugiere importe por día.

## Interfaz y accesibilidad

- Móvil primero; sin desplazamiento horizontal de 320 px a escritorio; texto ampliable (rem). Con texto al 200 %
  en 320 px tampoco (es/en/pt/fr): la barra inferior pasa a dos filas (`useNavHeightVar` ajusta `--nav-h`),
  pestañas y filas se ajustan, y una palabra que no cabe se parte en vez de salirse.
- Estados siempre con icono + texto, nunca solo color. Contraste AA (claro y oscuro), también en texto SVG
  (axe no lo mide: prueba de contraste calculado). Solo tokens definidos: `themeTokens.test.ts` falla con un `var(--x)` inexistente.
- Cada campo con etiqueta, ayuda y error asociados (`FieldShell`). Botones ≥ 40–44 px.
- Cada cifra principal tiene su explicación ("¿Cómo se calculó?").
- Porcentajes de comparación (Estadísticas, Análisis, Revisión semanal): puntos enteros con espacio, «200 %», «-9 %»,
  siempre por `fmt.percentPoints` (revisión en navegador QA27, O-2); las fracciones de progreso (metas, tarjetas,
  confianza del asistente) siguen con `fmt.percent` (Intl del idioma).
- No mostrar botones de funciones que no existen. No simular notificaciones,
  sincronización, autenticación ni integraciones.
- Registrar tiene una sola entrada: la pestaña «+» (celular) o «Agregar» (escritorio) abren la hoja
  `AddSheet`; nada de botones flotantes ni «Agregar» en las pantallas.
- Inicio: la cifra principal es la primera tarjeta; vista «esencial» por defecto para quien empieza;
  lo secundario se pliega en «Más en tu Inicio». Ajustes: cada sección es `/ajustes/<id>` y sale de
  `SETTINGS_SECTIONS` (índice, búsqueda, enlaces antiguos `?seccion=`).
- Guardas de maquetación (`tests/e2e/layout-guards.spec.ts`): palabras partidas, controles recortados,
  solapamientos y lo que cabe en la primera pantalla; corren en los tres tamaños.
- Gráficos: seguir la paleta validada (`--series-*`), etiquetas selectivas, tabla alternativa. Valores con signo
  (`signedScale`): el cero dentro del eje, nunca alturas negativas; gráfico y tabla dicen la misma cifra. Eje X de las
  barras (`ui/components/axisLabels.ts`, `pickAxisLabels`): cada punto ofrece sus formas de etiqueta de la más larga a
  la más corta y se dibuja la más larga que cabe en el hueco (si ninguna cabe, una de cada k y siempre la última); la
  fecha completa sigue en el tooltip, el nombre accesible y la tabla (F-05). «Sin comparación» y cualquier texto
  pequeño sobre tarjeta usan tokens con AA calculado en claro y oscuro (`themeTokens.test.ts`; `--text-muted` no
  llega sobre `--card` en oscuro, F-04).
- Calendario: proyecta hasta `CALENDAR_PROJECTION_MAX_DAYS` (400); más allá no hay cifra (`dayBalance` → `beyond`; fuera del
  rango exacto → `outOfRange`; la simulación usa la misma regla, R3),
  nunca el saldo del último día calculado.
- Categorías: un solo dibujo (`CategoryIcon`) y un solo selector (`CategoryPicker`); nada de `<select>` de
  categoría salvo la tabla de la importación CSV. Listas vacías con `EmptyState` (icono, título y una
  línea de texto, ≤ 1 acción). Explicaciones largas: una frase + «¿Por qué?» (`Why`).
- Movimiento: hojas, avisos y la cifra principal respetan `prefers-reduced-motion`; las hojas se cierran con
  Esc, ✕, fondo o deslizando hacia abajo, y devuelven el foco a quien las abrió.

## Seguridad y datos

- Ningún secreto, clave o credencial en el código, el navegador o los registros.
  No hace falta `.env` en esta fase.
- Antes de reemplazar o reparar se guarda una copia local si este navegador puede (`probeLocalCopies`, comprobado
  abriendo la base); si puede y falla, no se sigue; si no puede, el diálogo lo dice y ofrece descargar antes: importar
  sigue con deshacer inmediato, reparar exige la descarga (QA27-04; ver `docs/STORAGE.md`).
- Restaurar una copia valida TODO el archivo y no aplica nada si hay un error. CSV del banco: cada fila
  con error se muestra con su motivo y no se importa; las filas marcadas se guardan todo o nada.
- Cambios de formato de datos: subir `SCHEMA_VERSION` (hoy 16) y añadir migración con prueba.
  Las migraciones solo rellenan campos ausentes; nunca borran datos mal formados.
- Guardado (`indexedDbRepository.ts`, `localStorageRepository.ts`; ver `docs/STORAGE.md`): nunca sobrescribe lo que otra pestaña u otra
  versión guardó después de leer (error `conflict`); si guardar falla, se avisa de forma
  persistente, se conserva lo último guardado y se ofrece descargar una copia. Nunca se
  muestra «Guardado» si no se guardó ni se reemplazan datos por una demo o un estado vacío.
- Datos de demostración siempre marcados con `isDemo: true`.
- CSV exportado: todo texto libre pasa por `safeText` (apóstrofo ante `=`, `+`, `-`, `@`, tabulador);
  fechas, importes e ids no. Copias cifradas: `validateEnvelope` antes de WebCrypto (versión 1,
  iteraciones 1–2 000 000, tamaños de sal/IV/datos); «no válida» ≠ «frase incorrecta».
- Todo lo que empieza por `VITE_` es público. `VITE_AI_KEY` solo puede ser un token de alcance limitado
  para un servicio propio: `checkRemoteAiConfig` (`domain/aiConfig.ts`) hace fallar la compilación con
  una clave con forma de secreto, un endpoint directo a un proveedor de IA (host sin puntos finales),
  credenciales en la URL o un origen que no esté en `VITE_AI_ALLOWED_ORIGINS` (obligatoria).
- El *service worker* (`pwa/sw.template.js`, generado por `vite.config.ts`) solo cachea
  archivos de la app, nunca datos. Solo se registra en producción y contexto seguro.
  Actualizar solo recarga la pestaña que lo pidió y no se ofrece con un formulario abierto. La versión compilada lleva una CSP
  (`vite.config.ts`): sin scripts ni conexiones a otros sitios.
