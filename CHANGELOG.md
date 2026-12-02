# Registro de cambios

Todos los cambios importantes de Clara se anotan aquí. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones siguen
[SemVer](https://semver.org/lang/es/). Los detalles y los porqués están en `docs/DECISIONS.md`.

## [Sin publicar]

### Novedades

- **Voz, recibos e IA en el iPhone** (Fase 5 nativa; decisiones 187–190, `docs/IOS-NATIVE.md` › «Fase 5»): en la app,
  «Dictar» usa el reconocimiento de voz del iPhone en el teléfono (el audio no sale de él) y, al parar, el asistente
  propone; nada se registra sin «Registrar». La foto de un recibo se lee con Vision y «Escanear recibos» abre la
  cámara de documentos para hasta 5 recibos seguidos, una línea por recibo. Con Apple Intelligence (iOS 26), Ajustes ›
  Asistente ofrece «Usar la IA de este iPhone», apagada al empezar: propone con la etiqueta «Sugerido por IA en tu
  iPhone», cada línea cita tu texto, el importe lo lee el analizador de siempre y, si la IA falla o propone menos, se
  usa este. Ajustes › Asistente dice lo que hay de verdad en ese iPhone. **Probado en navegador con un iPhone simulado;
  el Swift, sin compilar ni probar en un iPhone.**

- **Avisos del banco por SMS y «Nuevo gasto» en un toque** (Fase 4 nativa; decisiones 183–186, `docs/IOS-NATIVE.md` ›
  «Fase 4»): la acción «Registrar desde texto en Clara» recibe el SMS de aviso del banco desde una automatización de
  Atajos. Mientras Clara no conozca el formato de un banco (hacen falta ejemplos reales), cada aviso queda en «Por
  revisar» como propuesta que no cuenta, con su texto y, si trae un único importe con su moneda, ese importe sugerido.
  El texto del aviso se borra al registrarlo, confirmarlo o descartarlo: el historial y la papelera ya no lo guardan.
  Ajustes › Captura automática explica la automatización y ofrece «Probar un aviso» (no guarda nada). «Nuevo gasto en
  Clara» abre el formulario desde el botón de Acción, Tocar atrás o Siri; el control para el Centro de control queda
  listo para añadirlo en Xcode. iOS 27 no tiene una API pública para leer las notificaciones de otras apps.
  **Probado en navegador con un iPhone simulado; el Swift, sin compilar ni probar en un iPhone.**

- **Varias monedas y modo viaje** (Fase 3 nativa; decisiones 175–180, `docs/IOS-NATIVE.md` › «Fase 3»): un movimiento
  puede guardar el importe en la moneda en que se pagó, con la tasa exacta, su fecha y la comisión de la tarjeta; la
  cifra en la moneda del presupuesto sale de un solo redondeo al céntimo y se valida. «Pagado en otra moneda» en el
  formulario, con una tasa o con lo que cobró el banco. Un periodo «Viaje» tiene monedas, moneda local actual (resuelve
  el «¥») y tasas escritas a mano; mientras dura, el formulario, el asistente y los pagos de Apple Pay usan esas tasas, y
  la vista del viaje dice lo gastado por moneda, el total, el gasto por día y lo que queda. Estadísticas y el CSV dicen
  el original y el convertido. Nunca se inventa una tasa: sin ella, no hay importe. Esquema 16. **Probado en navegador con un iPhone simulado; sin probar en un iPhone.**
- **Tasas del Banco de Canadá** (Fase 3 nativa; decisión 181, `docs/BOC-VALET.md`): opcional y apagado por defecto
  (Ajustes › Formato), solo con presupuesto en CAD. «Usar la tasa del Banco de Canadá» en «Pagado en otra
  moneda» pide la tasa indicativa del último día hábil publicado hasta la fecha del gasto y la pone con su aviso; en la
  app, un pago capturado en otra moneda sin tasa del viaje entra «Por revisar» convertido con ella, y una propuesta
  puede pedirla. Solo se envía la moneda y dos fechas; la CSP abre solo `https://www.bankofcanada.ca`; caché local
  fuera de las copias. Sin conexión o sin tasa, no hay importe: nada se inventa. **Probado en navegador con el banco
  simulado; sin probar en un iPhone.**
- Los textos de la revisión semanal y de Presupuestos por periodo se cargan aparte (JS inicial 844,5 → 837,9 KB).

- **App de iPhone: copias locales, PIN y preferencias fuera del WebView** (decisión 173): las copias locales
  automáticas van a archivos de la app, y el bloqueo con PIN y las preferencias tienen una copia que vuelve sola si iOS
  vacía el almacenamiento interno de la vista web. Ajustes › Datos y recuperación ve la copia previa a una migración
  también cuando está en IndexedDB (navegador) o en la app; antes solo miraba `localStorage`. **Probado en navegador con
  un iPhone simulado; sin probar en un iPhone.**
- **App de iPhone: los pagos con Apple Pay se anotan solos** (Fase 2 nativa; decisiones 169–172,
  `docs/IOS-NATIVE.md` › «Fase 2»): una automatización de Atajos ejecuta la acción «Registrar pago en Clara» después de
  cada pago y Clara lo lee al abrirse. Un pago en la moneda del presupuesto entra como gasto «Por revisar» (con
  «Guardar automáticamente», encendido por defecto); otra moneda, un posible duplicado de menos de 2 minutos o un
  importe sin entender quedan como propuesta que no cuenta hasta registrarla. Se revisa arriba de Pendientes («Está
  bien», «Editar», «Fue rechazado» a la papelera, «Registrar», «Descartar») y se configura en Ajustes › Captura
  automática (tarjeta → cuenta, guía y «Probar»), que solo existe en la app. Nada sale del iPhone y Clara no se conecta
  al banco. **Lo web, probado en navegador con un iPhone simulado; lo nativo, escrito y sin compilar.**
- **Esquema 15: base de las capturas automáticas** (Fase 2 nativa; decisión 168): los movimientos pueden venir de
  Apple Pay, de un SMS del banco o de Siri y quedar «por revisar»; las capturas que no se registran solas (otra
  moneda, «¥» sin saber si es yen o yuan, posible duplicado, importe sin entender o «Guardar automáticamente»
  apagado) se guardan como propuestas que no cuentan en ninguna cifra. Todo es opcional: los datos actuales no
  cambian. Una versión anterior verá los datos como «de una versión más nueva» (`docs/ROLLBACK.md`).
- **Clara como app de iPhone, primer paso** (`docs/IOS-NATIVE.md`, plan en `docs/NATIVE-PLAN.md`): una cáscara nativa (Capacitor 8, carpeta `ios/`) abre
  las mismas pantallas dentro de una app, con su icono y su pantalla de arranque en claro y oscuro. Sin servidor ni
  cuenta; los datos de la app están separados de los de Safari. Dentro de la app no se ofrece «instalar Clara» y el uso
  sin conexión figura como activo. **Aún sin compilar ni probar en un iPhone**: la guía dice cómo hacerlo y qué mirar.
  Es la base para la acción «Registrar gasto» de Atajos (Apple Pay), Siri y un widget, que llegan después.
- **App de iPhone: datos en un archivo propio** (Fase 1 nativa, bloque 2; `docs/STORAGE.md`): dentro de la app Clara
  guarda en `Application Support`, fuera del navegador interno que iOS puede vaciar, con escritura atómica, versión
  anterior y detección de conflicto. Lo que hubiera en el WebView se trae una sola vez, verificando. Si la app no
  pudiera usar su archivo, Ajustes › Datos y recuperación lo avisa. **Escrito, sin compilar ni probar en un iPhone.**
- **App de iPhone: habla de la app, no del navegador** (Fase 1 nativa, bloque 3; decisión 164): dentro de la app,
  «Instalar Clara» pasa a ser «Clara en este iPhone» (dónde están los datos, cómo traer los de la versión web, cómo se
  actualiza y que con una cuenta gratuita de Apple deja de abrirse a los 7 días); no se ofrece pedir al navegador que
  conserve los datos; los enlaces de «Atajos de iPhone» no se muestran; y los textos que hablaban del navegador, de
  Safari o de pestañas se sustituyen por los de la app, en los cuatro idiomas. Todo va en un paquete de texto que la
  versión web nunca pide. **Probado en navegador con el puente nativo simulado; sin probar en un iPhone.**
- **App de iPhone: Face ID o Touch ID en el bloqueo** (Fase 1 nativa, bloque 4; decisión 165): dentro de la app,
  Ajustes › Bloqueo ofrece «Usar Face ID o Touch ID» y la pantalla de bloqueo lo pide al abrir; el PIN sigue siendo la
  alternativa. Solo un «sí» del sistema desbloquea. En el navegador nada cambia (WebAuthn). **Escrito, sin compilar
  ni probar en un iPhone.**
- **App de iPhone: tacto del sistema** (Fase 1 nativa, bloque 5; decisión 166): vibración del iPhone al guardar,
  deshacer y en errores (nunca con «reducir movimiento»), barra de estado que sigue el tema de Clara y teclado que no
  tapa los campos. Plugins oficiales de Capacitor, cargados solo dentro de la app. **Sin compilar ni probar en un iPhone.**
- **App de iPhone: copias por la hoja Compartir** (Fase 1 nativa, bloque 6; decisión 167): dentro de la app no hay
  descargas, así que «Exportar copia», el CSV y el resto de archivos abren la hoja Compartir de iOS (guardar en
  Archivos o iCloud Drive, enviar). La copia solo cuenta como exportada si se eligió un destino. «Importar copia» abre
  Archivos. **Sin compilar ni probar en un iPhone.**
- **Análisis** (etapa 4 del programa): nuevo destino en la barra (Inicio · Movimientos · + · Plan · Análisis · Ajustes) con
  señales calculadas con reglas fijas (pagos vencidos, saldo proyectado en negativo o bajo los apartados, límites, metas por
  detrás, gasto a fecha equivalente, categoría dominante, copia pendiente), cada una con «¿Cómo se calculó?» (regla y cifras), y
  pestañas a Estadísticas, Revisión semanal y ¿Qué cambió?. Cada gráfico de Estadísticas explica su cálculo. Sin IA ni
  notificaciones; nada se guarda.
- **Datos y recuperación** (Ajustes): un solo sitio con el estado de lo que protege tus datos (guardado, copia exportada y
  verificada, copias locales, copia previa a migración, esquema, registros, papelera, historial, errores, sin conexión), el
  orden en que recuperar algo si falla, exportar desde ahí y descargar la copia previa a la migración. «Almacenamiento y
  privacidad» vive ahora dentro de esta sección (el enlace antiguo sigue funcionando). Dice claramente que no hay sincronización
  ni cuenta. El índice de Ajustes avisa en esa fila solo cuando hay algo que revisar.
- **Calendario de flujo de caja** (etapa 3 del programa; esquema 12): cada día muestra el saldo proyectado al cerrarlo
  (misma proyección que Plan › Proyección, al menos 60 días) y el primer día en negativo, con «¿Cómo se calculó?».
  «Simular un pago» calcula sobre una copia y solo ofrece abrir el formulario como gasto previsto; nada se guarda solo.
  «Parece que ya pagaste» propone vincular movimientos registrados que coinciden con un pago o ingreso programado
  abierto; vincular es explícito y nunca liquida dos veces una ocurrencia.
- **Límites con arrastre**: al crear o editar un límite recurrente se elige si lo no gastado pasa al siguiente ciclo (lo
  excedido se resta, nunca por debajo de 0); el detalle desglosa «límite base · arrastre», lista lo programado y pendiente
  del ciclo como compromiso (no como gasto), compara con el ciclo anterior en el mismo punto cuando hay datos y recuerda
  que un límite no es dinero apartado.
- **Metas**: cada meta con fecha dice si vas por detrás, al ritmo o por delante y por cuánto, su efecto en lo disponible
  (apartado del presupuesto o en otra cuenta) y un historial de aportes con motivo.
- **Revisión antes de registrar** (etapa 2 del programa): el asistente y la importación de CSV muestran lo mismo por cada
  propuesta: posible duplicado (con enlace al existente), «¿Es el pago programado «X»?» con casilla para vincular, efecto en lo
  disponible, la regla que dio la categoría y «ya registrado» si se reintenta. Nada se vincula ni se guarda solo.
- **Reglas de categoría explicadas**: Ajustes › Reglas avisa de reglas que se solapan y dice cuál gana; al crear una regla se
  ve con cuántos movimientos ya registrados coincide (no los cambia); cada regla muestra su recuento; el formulario explica
  cuando otras reglas coincidían.
- **Programados**: «Detalles» en el calendario abre la ficha (importe, cuenta, frecuencia, aviso, próximas fechas, historial
  de pagos y vencidas) con marcar, pausar/reanudar, terminar (conserva lo pagado; las vencidas siguen pendientes) y editar.
- **Historial**: orden por fecha o importe, neto de cada día en el encabezado y, en el detalle de un movimiento, su historial
  de cambios local (creado, qué campos cambiaron, papelera) con su alcance dicho.
- **Cuentas** (etapa 1 del programa; esquema 11): archivar una cuenta conserva su saldo y su historial, la saca de los
  selectores y del disponible y se puede restaurar; no se archiva la última del presupuesto ni una con pagos programados
  activos. Las cuentas se ordenan (Subir/Bajar) y ese orden vale en todas las listas. Ajustes › Cuentas muestra el
  patrimonio neto (lo que tienes − lo que debes, con el subtotal del presupuesto) explicado, y cada cuenta con su tipo,
  saldo con moneda, última actividad, si cuenta para el presupuesto y un enlace a sus movimientos. «En cuentas» en
  Inicio lleva allí. La migración solo rellena los campos nuevos; ninguna cifra cambia.
- **Inicio** (ronda «Lukas como referencia», `docs/BENCHMARK-LUKAS.md`): bajo la cifra principal, «En cuentas», «Reservado»
  y, si difiere, «Base del periodo»; en la vista esencial, una franja con los dos próximos pagos o ingresos; las metas
  muestran un arco de progreso en Inicio y en Plan › Metas.
- **Registro**: aviso de posible duplicado antes de guardar (con el existente a la vista; no bloquea) y, si el importe
  coincide con un pago programado abierto, «¿Es el pago programado «X»?» con «Sí, vincularlo» / «No, es otro».
- **Detalle del movimiento**: al editar, un resumen con importe y moneda, fecha, categoría, cuenta, origen, recurrencia y
  el alcance de la edición cuando viene del calendario (solo este movimiento; enlace al programado).
- **Historial**: al volver de un detalle («Volver» o atrás) se conservan los filtros, la búsqueda, las filas mostradas y la
  posición; tras guardar o eliminar, o al entrar desde la barra, la lista abre limpia como siempre.
- **Copia de seguridad por la hoja Compartir**: en el iPhone (y donde el navegador lo permita),
  «Exportar copia» abre Compartir para **Guardar en Archivos**; cancelar no es un error.
- **Ajustes › Instalar Clara**: explica solo lo que ese navegador permite (botón de instalar, los pasos
  de Safari o «ya está instalada») y avisa de que la app instalada del iPhone empieza vacía.
- **«Protege tus datos»** en Inicio: pide al navegador que no borre los datos y propone la primera
  copia.
- **Restaurar una copia desde la bienvenida**, también cifrada: para estrenar otro dispositivo o la
  app instalada sin inventar una configuración.
- **Enlaces de Atajos de iPhone**: `#/movimientos/nuevo?importe=12,50&comercio=Starbucks&source=shortcut`
  rellena el formulario y sugiere la categoría; nunca guarda solo. Origen «Atajo» en los filtros.
- **«Pegar del atajo»** en la hoja «+»: lee lo que copió un atajo (tras un toque) y abre la vista
  previa del asistente. Ajustes › **Atajos** explica los dos caminos (portapapeles y enlace) y copia las plantillas.
- **Ajustes › Enviar comentarios**: un correo con datos técnicos (versión, navegador, pantalla) que
  ves entero antes de enviarlo.
- **Ajustes › Acerca de › Informe de errores**: los últimos 20 fallos en este dispositivo, sin
  importes, notas, comercios ni nombres, con «Copiar informe» y «Borrar informe».

### Cambios

- **Pulido visual** (auditoría 2026-10-12): una sola escala de radios (botones y campos a 12 px, tarjetas a 16,
  píldoras solo en chips e insignias), tres niveles de sombra con valores propios del tema oscuro, movimiento
  entre 120 y 220 ms, bordes de campo con contraste 3:1 en ambos temas, extremos redondeados y trazo
  discontinuo para «periodo anterior» en los gráficos. La cifra principal muestra el importe final de inmediato
  (antes contaba durante medio segundo). Sin cambios de maquetación ni de cálculo.
- **Importar CSV**: una fila que parece el pago de una tarjeta («PAGO TARJETA VISA» en el banco, «PAYMENT -
  THANK YOU» en la tarjeta) se señala y queda desmarcada, con la explicación de que se registra como
  transferencia para no contar la compra y el pago como dos gastos.
- **Periodo «quincenal»** se llama ahora «Quincena del calendario (1–15 y 16–fin)» y un aviso explica que no
  es lo mismo que cobrar «cada 2 semanas»; las frecuencias de programados y metas dicen «Cada 2 semanas».
- Ejemplos breves en «Ya incluido en el saldo» y en «Los apartados son virtuales»; la copia exportada se
  distingue de las copias locales y «Borrar todos los datos» dice qué se conserva.
- El CSV del historial tiene una columna final **«Origen»** (Manual, Asistente, Importado, Programado, Favorito o Atajo).
- La versión se publica en Cloudflare Pages desde GitHub Actions: cada PR pasa comprobaciones,
  pruebas en tres tamaños y un presupuesto de tamaño, y obtiene un despliegue de prueba con pruebas
  rápidas (`docs/RELEASE.md`). Volver atrás solo si el esquema de datos es el mismo (`docs/ROLLBACK.md`).

### Correcciones

- **Dependencias de la herramienta de iPhone** (1 y 2-dic): `cross-spawn` 7.1.2, `glob` 14.0.7 y `tar` 8 forzado bajo
  `@capacitor/cli` por avisos de seguridad nuevos que bloqueaban la publicación (decisión 192). Nada de esto llega a la app.
- **«Puedes gastar» sin cifra exacta** (30-nov, decisión 191): con pagos programados tan grandes que su suma no cabe en
  un entero exacto, Inicio caía en «No se pudo abrir esta pantalla». Ahora dice «Sin cifra exacta» y un aviso lleva a
  los pagos programados; «¿Me alcanza?», escenarios, «¿Qué cambió?», el asistente, Metas y Distribuir un ingreso lo
  dicen en vez de calcular, y no se aparta dinero a una meta del presupuesto que no se puede comprobar. La revisión
  semanal y los pagos pendientes de un plan dan el recuento sin total. La explicación lista 50 pagos reservados y
  cuenta el resto. Con datos normales, todas las cifras son las de antes.
- **El asistente entiende lo que escribe un dictado** (30-nov): «Café, 4,50 y Uber, 18 ayer» son dos movimientos (cada
  palabra suelta va con el importe que la sigue; antes era uno solo) y los precios dichos con palabras llevan sus
  centavos: «cuatro cincuenta», «cuatro con cincuenta», «quatro e cinquenta», «four fifty» = 4,50 (antes 54,00 o 4,00);
  «cincuenta y cuatro» sigue siendo 54. Un artículo suelto («un café», «one coffee») ya no es el importe si hay otro
  número. Con cifras en la línea, un número en palabras sigue sin partirla («dos cafés y pan 8» = 8).
- **Inicio con muchos ingresos por marcar** (30-nov): enseña los 3 primeros con sus botones y un aviso «N ingresos más…»
  que lleva al calendario; «¿Cómo se calculó?» lista 10 y dice cuántos más. Antes dibujaba un aviso por ingreso: con
  9 008 de hoy, 81 000 elementos, y una prueba de navegador se quedaba sin tiempo con la máquina cargada.

Auditoría independiente del 4 de noviembre de 2026 sobre `f8d6da0`
(`docs/qa/audit-nov04-implementation-2026-11-06/REPORT.md`):
- **Proyección y Análisis con totales brutos fuera del rango exacto** (F1): cuando la suma de todos los ingresos (o de
  todos los pagos) de los días exactos no cabe en un entero exacto aunque cada saldo diario sí, el comparador de
  escenarios dice «Sin cifra exacta» en esa columna, el «¿Cómo se calculó?» de Análisis dice «sin cifra» en esas filas y
  el plan ante faltante igual; los saldos, el mínimo, el saldo final y la fecha del faltante siguen siendo exactos. Antes
  las dos pantallas caían en «No se pudo abrir esta pantalla».
- **Cobertura por escenario** (F2): cada fila del comparador dice hasta qué día tiene cifra SU proyección (el mínimo puede
  cubrir los 30 días y el esperado solo 22), elija el escenario que se elija, con una nota que resume los días exactos por
  escenario; con cero días exactos ninguna pantalla afirma «hasta hoy» ni «hasta ayer».
- **Texto de Legal y Galería que no termina de descargarse** (F3): al vencer el plazo, «Reintentar» pide el archivo de
  nuevo y el texto llega sin recargar la app (antes la descarga pendiente se reutilizaba y nunca llegaba). Los paquetes
  son ahora archivos JSON pedidos con `fetch`; el español de respaldo se marca con `lang="es"`.
- **Pendientes con muchos movimientos iguales** (F4): los posibles duplicados se buscan por un índice de notas; 5 000
  movimientos iguales el mismo día se revisan en milisegundos (antes ≈ 4 s) con las mismas parejas en el mismo orden.
- **Duplicados ya revisados** (F5): una pareja descartada o pospuesta sigue en «Descartados»/«Pospuestos» aunque el
  grupo tenga más parejas de las que caben, y se puede volver a mostrar sin revisar antes las ajenas.
- **Revisión independiente de la pasada**: Análisis abre con miles de pagos vencidos grandes (total sin cifra); el plan
  ante faltante no redondea el gasto diario acumulado, cada palanca dice hasta qué día tiene cifra su simulación y, con
  el saldo de hoy ya negativo, dice ese saldo; el calendario no afirma «sin saldo negativo» sin ningún día calculado;
  «Sin cifra exacta» ya no se sale de la pantalla en celulares; Importar CSV y Galería con el español de respaldo
  muestran todo su contenido en español (marcado) y la cabecera y el aviso en tu idioma; reintentar ya no vacía la
  pantalla; cuotas parciales de un mismo pago ya no ralentizan Pendientes. Estadísticas con importes enormes ya no se
  sale de la pantalla en celulares (el importe se parte) y el total del centro del donut ya no se recorta: si no cabe,
  se reduce.

Auditoría independiente del 2 de noviembre de 2026 sobre `420c700`
(`docs/qa/audit-nov02-implementation-2026-11-03/REPORT.md`):

- **Deshacer con un gasto planificado vinculado** (auditoría independiente del 2026-11-02, P1): revertir una reparación
  en el sitio (28-mar → 31-mar) con un gasto planificado creado después y vinculado al 31-mar dejaba el vínculo sin fecha
  y la misma factura se reservaba dos veces (980 → 560), un estado que pasaba la validación y la copia. Ahora el
  historial rechaza revertir cualquier cambio que dejaría un vínculo de gasto planificado o un aplazamiento vigente
  apuntando a una ocurrencia que ya no existiría bajo el mismo programado, dice qué registro es y nada cambia.
- **Posibles duplicados** (P2): las parejas ya descartadas o pospuestas ya no ocupan sitio en el tope de 50 por grupo,
  así que una pareja nueva se ofrece aunque haya 50 antiguas revisadas; cuando quedan más de las que caben, Pendientes
  lo dice en vez de dar la revisión por completa.
- **Textos de Legal y Galería** (P3): si el archivo de texto no se puede cargar, la pantalla lo dice con «Reintentar» y
  «Recargar la app» en vez de enseñar claves internas; el fallo nunca se guarda, y al volver la conexión basta con
  reintentar o volver a abrir la pantalla. Si el idioma pedido no carga y el español sí, se muestra en español y se avisa.
- **Proyección fuera del rango exacto** (P4): con importes programados extremos (400 pagos diarios de 10¹²) Proyección,
  Análisis, Plan ante faltante, Escenarios y «¿Me alcanza?» ya no caen en «No se pudo abrir esta pantalla»: la
  proyección se detiene en el último día exacto, cada pantalla dice desde qué día no hay cifra y no afirma nada del
  resto (ni «sin faltante», ni «lo evita», ni saldo al final). Los presupuestos normales no cambian.

Auditoría externa del 9–10 de octubre de 2026 (`docs/AUDIT-2026-10-10.md`; sus pruebas viven en `qa/` y
forman parte de `npm run check`):

- **Moneda (QA-01):** ya no se puede cambiar la moneda con importes guardados, tampoco con solo un saldo de
  referencia: CAD 2 000 no se convertía en JPY 200 000 sin que nadie lo decidiera. Con saldo en cero sí.
- **Registro automático (QA-02):** tras un cobro parcial, el programado con «registrar solo cuando venza»
  registra únicamente lo que falta (400 recibidos de 1 000 → 600, no 1 000 más). Si ya hubiera datos con
  ese exceso, la Bandeja de pendientes lo señala; no se corrige nada solo.
- **Sin arrastre (QA-03):** «Puedes gastar» nunca supera el saldo real: con deuda previa de −500 e ingreso de
  1 000, la base es 500, no 1 000. «¿Cómo se calculó?» muestra el saldo real y cuándo limitó la base.
- **Inicio en otro periodo (QA-04):** un apartado hecho en septiembre ya no reduce el disponible de agosto;
  la pancarta dice qué parte de la reconstrucción usa los ajustes actuales.
- **Importar CSV (QA-05):** una fila en otra moneda («USD 100.00», «12,50 €») es un error y no se importa
  como si fuera la del presupuesto; moneda del archivo y columna de moneda; aviso de cuánto cambiará el saldo.
- **Programados antiguos (QA-06):** un pago diario desde 2020 con 2 000 ocurrencias pagadas ya no pierde
  los vencidos ni el pago de hoy; si algún recorrido no se puede completar, Inicio lo dice.
- **Exportar CSV (QA-07):** una nota que empiece por `=`, `+`, `-`, `@` o tabulador sale como texto
  (con apóstrofo) y la hoja de cálculo no la ejecuta; los importes siguen siendo números.
- **Copias cifradas (QA-08):** un archivo con parámetros imposibles (iteraciones desmesuradas, sal o IV
  mal formados, versión desconocida) se rechaza al instante, antes de derivar la clave, con un mensaje
  propio distinto de «frase incorrecta».
- **Textos (UX-01):** la sección «Puedes gastar» se llama como la cifra de Inicio en cada idioma (ya no
  «Safe to spend» en español, portugués y francés) y el nombre de la moneda sigue al idioma, no al formato
  numérico.
- **Compilación (R-01):** `npm run build` falla si `VITE_AI_KEY` tiene forma de clave secreta de un
  proveedor de IA o `VITE_AI_ENDPOINT` apunta directo a uno: nada que empiece por `VITE_` es secreto
  (`docs/RELEASE.md`). La beta no configura ningún proveedor.
- Sin conexión: la app abre aunque el servidor añada `Vary: Origin` a sus archivos.
- Fichas de categoría de la configuración repartidas según el ancho real: ninguna palabra se parte ni se
  sale; sin guiones automáticos en las pestañas. En francés, «Aides publiques».
- Contraste suficiente en el botón secundario de la guía al pasar el puntero.

Auditoría del 11–12 de octubre de 2026 (`docs/AUDIT-2026-10-12.md`):

- **Resumen de la configuración (UX-02):** con periodo mensual y sin fecha de ingreso, el resumen decía
  «se usa un periodo de 14 días» mientras calculaba con los 21 días que quedaban del mes. Ahora explica el
  horizonte que de verdad usó (el periodo y su último día, o los días elegidos y su fecha final), el paso
  «Tu próximo ingreso» solo pide un número de días con «hasta mi próximo ingreso» y ese valor no se guarda
  si no se pidió. Las cifras no cambian.

## [1.0.0-beta.1] — primera beta pública

Clara es un prototipo local de finanzas personales: tus datos viven solo en este navegador, sin
cuentas, sin servidor, sin conexión con el banco y sin IA. Esta beta reúne tres rondas de trabajo.

### Novedades

- **«Puedes gastar»**: lo que queda hasta tu próximo ingreso después de reservar pagos y apartados,
  con «¿Cómo se calculó?», ingresos y gastos del periodo y un resumen por día.
- **Navegar periodos** en Inicio con ‹ ›: los periodos pasados se ven al cierre y en solo lectura.
- **Registrar** desde una sola entrada (la pestaña «+»): gasto, ingreso, transferencia, devolución,
  favoritos, plantillas y el asistente que entiende «café 4.50» o varias líneas pegadas.
- **Repetir** un movimiento al guardarlo crea su programado sin contarlo dos veces.
- **Selector de categoría** con búsqueda, recientes, grupos y alta rápida, el mismo en toda la app.
- **Historial** con búsqueda, filtros combinables (categorías, etiquetas, importe y origen), acciones
  en lote con «Deshacer», deslizar para eliminar o editar, papelera y exportación CSV.
- **Plan**: límites por categoría con alertas, metas con gráfico y fecha estimada, gastos
  planificados, calendario de pagos, presupuestos por periodo, proyección a 30 días y escenarios.
- **Estadísticas** por periodo con comparación, gráficos accesibles con tabla y exportación a PDF.
- **Ajustes** por secciones con búsqueda: cuentas y tarjetas de crédito, categorías, reglas,
  etiquetas, copias locales automáticas, copia cifrada con contraseña, bloqueo con PIN, idioma
  (español, inglés, portugués y francés), moneda y formato, modo privado y tema claro u oscuro.
- **Sin conexión**: la app funciona sin internet una vez abierta y avisa cuando hay una versión nueva.
- **Datos guardados en IndexedDB**, con migración probada desde las versiones anteriores y una copia
  de los datos originales antes de migrar.

### Correcciones

- Pegar varias líneas en el asistente ya no pierde movimientos; una coma entre dígitos
  («rent 1,450») nunca parte un importe.
- Plan sin desplazamiento horizontal a 320 px en los cuatro idiomas; avisos en el idioma elegido.
- «Transferencia a ahorros» se sugiere como transferencia y nunca como gasto; un importe
  desproporcionado pide confirmación una vez.
- Agrupar los miles al escribir nunca cambia el importe; un texto inválido muestra su error.
- Las hojas se cierran con Esc o deslizando y devuelven el foco; con «reducir movimiento» no hay
  animaciones.
- Dos pestañas (o dos versiones) ya no se sobrescriben en silencio, y un fallo al guardar se avisa
  sin perder lo último guardado.

### Conocido

- Los datos están solo en este navegador: si se borran los datos del sitio, se pierden. Exporta una
  copia con frecuencia. En iPhone, la app instalada en la pantalla de inicio tiene datos separados de
  Safari.
- No hay sincronización, cuentas, notificaciones del teléfono ni conexión con el banco.
- El dictado y la foto del recibo dependen de lo que ofrezca el navegador; si no hay soporte, se
  escribe a mano.
- Volver a una versión anterior después de una migración de datos no es posible: la versión vieja no
  sabe leer los datos nuevos (ver `docs/ROLLBACK.md`).
