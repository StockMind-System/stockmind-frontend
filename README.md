# StockMind Frontend

## Recorrido y explicación de recomendaciones

El alta de producto avanza por identificación, venta/existencias, parámetros de
reposición y revisión final. Cada paso valida sus campos antes de continuar;
volver atrás conserva los valores. Solo la confirmación final envía el alta.
Los gastos de reposición siguen siendo requeridos por el contrato actual y
deben consultarse con compras o administración.

Ventas permite revisar unidades e importe antes de registrar; la primera
pantalla no envía la operación. El precio y el stock definitivos los confirma
C#. Compras solicita explícitamente el costo por unidad (sin precargar cero),
y distingue mercadería, precio de venta y gastos por pedido. Control de stock
explica el ajuste como saldo absoluto y muestra una vista previa del cambio.
Las vistas previas usan el catálogo consultado; las respuestas del servidor
siguen siendo autoritativas. Se conservan las claves de reintento de ventas
y movimientos.

La guía `/guia`, disponible desde cualquier pantalla autenticada, explica el
recorrido de productos, ventas, reposición y recepción de compras. El catálogo
abre primero la consulta y permite desplegar el alta con **Nuevo producto**;
cerrar el formulario conserva los datos mientras se permanece en esa pantalla.

Demanda futura presenta cada producto con sus semanas, método y aviso destacado
cuando el periodo terminó. Enlaza con Calidad del pronóstico filtrada por SKU.
Las explicaciones distinguen unidades estimadas, error pasado y cantidad de
compra. WAPE no se presenta como probabilidad de acierto.

Reposición presenta fichas con existencias, demanda durante el plazo, reserva,
cantidad sugerida y motivo de aparición. Muestra cálculos parciales e insumos
faltantes, permite buscar el producto para revisar sus parámetros y recuerda
comprobar compras por recibir antes de preparar otra solicitud. Los valores se
consultan desde C#. Las compras aprobadas por recibir se descuentan de la
necesidad, sin contarlas como stock disponible para vender. Una solicitud sin
aprobar bloquea otra sugerencia hasta su revisión. Con menos de cuatro semanas
completas se muestra historial insuficiente y no se propone una cantidad.
EOQ es una referencia limitada por cobertura, no una compra obligatoria. La
ficha muestra las entradas, el límite de cobertura y el motivo del cálculo.
Con permiso `action-forecast-create` y al menos cuatro semanas, permite calcular
un pronóstico desde ventas registradas y vuelve a consultar la reposición.
Los reportes antiguos siguen legibles; el respaldo de selección se muestra
cuando existe y no representa una garantía sobre el futuro.

## Lectura y tareas para el usuario

- Inicio consulta únicamente los recursos permitidos y ordena las tareas según
  el acceso operativo o de análisis. Un fallo de consulta no se muestra como cero.
- Ventas confirma el importe y las unidades descontadas; el precio proviene
  del catálogo. Control de stock explica el efecto de cada movimiento y confirma
  expresamente los ajustes de saldo absoluto.
- Compras distingue registro, aprobación y recepción. Las acciones en curso se
  bloquean para evitar doble envío; cancelar una revisión no envía la operación.
- Reposición permite preparar una solicitud con producto/cantidad sugeridos.
  El usuario revisa y completa proveedor y costo antes de registrarla.
- Los historiales de ventas, compras e inventario comparten filtros de producto,
  texto y fechas; compras incluye estado e inventario tipo de movimiento. Se
  consultan en el servidor antes de paginar. Las fechas abarcan días de Perú.
- La UI comprueba la confirmación `appliedFilters` y no presenta como filtrada
  una respuesta de un servidor que ignoró los filtros. Se requiere reiniciar el
  backend actualizado para usar estas consultas.
- Los reportes conservan su actualización automática, explicaciones y detalle
  técnico desplegable. La navegación móvil muestra las secciones autorizadas.

`npm run check` valida tipos y compilación. `npm test` incluye las cinco
regresiones de identidad y tres de confirmación de filtros. No equivalen a una
prueba visual o a la ejecución de integración MongoDB.

## Calidad del pronóstico con evaluación automática

El reporte de calidad consulta el estado del proceso automático del backend y
la última evaluación, con filtro por SKU. Muestra producto, prueba histórica o
seguimiento de un pronóstico, origen, método/versiones y comparación semanal de
ventas registradas frente a estimación. El historial muestra los mismos datos
de trazabilidad y permite filtrar por SKU. Los registros anteriores sin periodo
ni origen se identifican como antecedentes.

El backend actualizado genera las evaluaciones al iniciar y periódicamente
(cinco minutos por defecto). La pantalla consulta resultados cada 30 segundos;
su actualización no vuelve a entrenar. Se necesita reiniciar el backend para
activar este procesamiento. Se informa historial insuficiente o fallo de
procesamiento sin fabricar métricas. Los datos de demostración se identifican.

Esta implementación sustituye la limitación de evaluaciones automáticas descrita
en las notas anteriores. La publicación automática de nuevos pronósticos futuros
es un flujo diferente y no se activa al consultar el reporte de calidad.

## Planificación como reportes de consulta

Las pantallas de Planificación permiten consultar reposición, ventas y stock,
demanda futura y calidad del pronóstico. La reposición muestra primero
existencias, nivel para reponer, reserva y cantidad sugerida; ABC, demanda anual,
EOQ y trazabilidad quedan en detalles desplegables con explicaciones.

Demanda futura permite filtrar por código del producto. El historial de calidad
explica MAE, RMSE, WAPE y R². Estas pantallas consultan automáticamente cada
30 segundos, conservan resultados previos con un aviso si falla una actualización
y cancelan las consultas al salir. No piden escribir valores observados/predichos
ni registrar mediciones. El cálculo contextual de Reposición usa ventas del
servidor y requiere permiso de generación.
Los servicios HTTP de generación/evaluación se conservan para procesamiento
analítico: este cambio de presentación no crea un proceso de generación en
segundo plano ni produce evaluaciones nuevas al consultar los reportes.

El acceso a validación se retiró del recorrido de Planificación. Los registros
y la ruta de validación existentes se conservan para evidencia y compatibilidad.

## Indicadores automáticos y validación

`/reportes` muestra el resumen de ventas, existencias y movimientos calculado
por C#. Se consulta al entrar y cada 30 segundos mientras la pantalla permanece
abierta. No exige rellenar estudios ni registrar otra vez ventas, entradas o
salidas. Una consulta fallida conserva los últimos resultados con su fecha y un
aviso; los siguientes intentos continúan. Al salir se cancela la actualización.

El formulario de observaciones antes/después está separado en
`/reportes/validacion`, accesible desde la sección desplegable de validación.
Conserva evidencias, observaciones físicas e idempotencia. El bloque `activity`
requiere reiniciar el backend actualizado. Las métricas de evaluaciones se
consultan en Analítica y no se presentan como indicadores automáticos de stock.

Esta separación sustituye la presentación conjunta de indicadores y mediciones
descrita en las notas anteriores. La consulta automática no implica entrenar
el modelo después de cada movimiento ni crear compras automáticas.

## Configuración de reposición

En Productos, la acción **Configurar reposición** permite corregir los costos,
el plazo y el nivel de servicio de un producto existente. Requiere el mismo
permiso de gestión que crear productos. El formulario conserva los importes
tras un fallo y no permite guardar campos vacíos ni costos no positivos.
La operación consume `PATCH /api/productos/{id}/replenishment`; requiere el
backend actualizado. No modifica stock ni crea compras. Las alertas consultadas
después de guardar usan los parámetros persistidos y muestran los nombres de
los campos en español si falta información.

## Mediciones y reposición

La pantalla Indicadores distingue el estado de existencias de las mediciones
operativas. Permite registrar observaciones antes/después con el mismo estudio,
SKU/protocolo, periodo UTC y evidencia; muestra el origen de cada fila, su
responsable, denominadores y resultados. Los datos sin observación quedan vacíos.
La escritura requiere permisos de reportes e inventario. Los reintentos conservan
clave y cuerpo por usuario; una medición registrada no aplica un ajuste de stock.

La reposición muestra si usa un pronóstico o el histórico, demanda durante el
plazo, método, corte, versiones y motivo de contingencia. Las cantidades siguen
requiriendo revisión humana.

`npm test` incluye cinco regresiones del servicio real de identidad de operaciones
con el ejecutor de Node y el bundler ya instalado. Cubren reintentos, cambios de
cuerpo, finalización y separación por usuario/módulo. No equivalen a una revisión
visual de componentes o a aceptación empresarial. `npm run check` verifica
tipado y compilación de producción.

Aplicacion Angular standalone organizada por capacidades de negocio. El
frontend consume solamente la API C#; nunca llama directamente al servicio
Python ni contiene reglas de entrenamiento o inventario.

## Arquitectura

- `core`: sesion, guards, interceptores y layouts de alcance global.
- `shared`: componentes presentacionales reutilizables, sin reglas de negocio.
- `features`: rutas, paginas, modelos y servicios separados por modulo:
  autenticacion, productos, inventario, ventas, predicciones y analitica.
- `environments`: URL de la API por ambiente.

Las rutas de cada feature se cargan de forma diferida. Los contratos publicos
usan camelCase y reflejan los DTO del backend; la traduccion al contrato
snake_case de analytics pertenece al adaptador C#.

## Ejecucion

Requiere una version de Node compatible con Angular 22: `^22.22.3`,
`^24.15.0` o `>=26.0.0`.

```powershell
npm install
npm start
```

La configuracion de desarrollo apunta a `http://localhost:8080/api`.

## Alcance del MVP operativo

Con la API C# y MongoDB iniciados, el frontend permite:

- iniciar sesion con las cuentas sinteticas del backend;
- usar JWT rotativos de 30 minutos, avisar dos minutos antes del cierre por
  inactividad y renovar el token cuando se detecta interaccion, respetando un
  maximo absoluto de 12 horas;
- consultar, crear y desactivar productos;
- consultar y registrar ventas de un producto;
- consultar y registrar movimientos de inventario;
- registrar compras, aprobarlas o rechazarlas y confirmar su recepcion;
- revisar alertas de reposicion y el resumen de indicadores;
- calcular ABC, stock de seguridad, ROP y EOQ cuando existen insumos;
- generar pronosticos semanales y evaluar MAE, RMSE, WAPE y R2;
- ver en el inicio un resumen actualizado desde la API.

El flujo operativo no necesita que FastAPI este iniciado. Las pantallas de
pronosticos y analitica dependen del servicio Python en el puerto `8000`; los
demas flujos siguen disponibles si analytics esta temporalmente fuera de
servicio.

Para una demostracion local, inicia primero el backend y MongoDB en el puerto
`8080`, despues ejecuta `npm start` y abre `http://localhost:4200`. Una cuenta
de desarrollo es `dayana@stockmind.demo` con la contrasena `StockMind-123`.

## Verificacion

Los formularios de ventas e inventario conservan una clave de operacion y su
cuerpo en el almacenamiento local, separados por usuario y modulo. Los
reintentos envian `Idempotency-Key` con la misma clave. Ante una respuesta
desconocida se exige conservar los datos y resolver la operacion pendiente
antes de registrar otra. Una respuesta 409 que solicita conciliacion requiere
revision del backend; no debe resolverse borrando el almacenamiento. La lista
de inventario muestra responsable, saldo anterior, saldo nuevo y estado del
movimiento. Los campos historicos ausentes aparecen como no registrados.

```powershell
npm run build
```
