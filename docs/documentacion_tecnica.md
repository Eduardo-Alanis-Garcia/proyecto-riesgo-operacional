# Documentación técnica del monitor de abonos SPEI

## Alcance y trazabilidad

La unidad analítica es una incidencia de demora en un lote de abonos. La unidad expuesta es cada abono recibido. El campo `canal` agrupa por identificador de destino. El ejercicio supone que el lote pertenece a un solo grupo y se regulariza íntegramente. Un banco con incidencias que atraviesen varios grupos necesitaría una tabla de relación y reglas para asignar costos sin duplicarlos.

Hay dos recorridos independientes.

| Recorrido | Origen y transformación | Destino |
|---|---|---|
| Contexto público | Informe de BanCoppel y series SF406493 y SF406492 del Banco de México. El script `analysis/consultar_banxico.R` permite cotejar la copia de `data/reference`. | Sección contextual de Quarto y [fuentes](fuentes.md). El archivo fuente del banco se identifica por enlace y huella. |
| Ejercicio sintético | El script `analysis/analisis_riesgo_operacional.R` genera y relee las dos tablas de `data/raw`, valida las llaves y los importes, calcula indicadores y simula costos anuales. | CSV en `data/processed`, JSON y copia JS en `web/data`, informe Quarto y tablero. |

El informe original documenta un episodio con múltiples abonos. El volumen oficial del SIE describe a un participante y carece de vínculos a las incidencias individuales y sus costos. Usarlo como denominador de incidentes ficticios produciría tasas inconsistentes. El script de análisis opera sin red y sin leer las series oficiales.

## Motor estadístico

La función pública `ejecutar(raiz = ".", regenerar = TRUE, semilla = 25042025L)` devuelve una lista con todos los resultados. La semilla de Monte Carlo es la de la muestra más uno. Cada renderizado del [informe](../analysis/informe_riesgo_operacional.qmd) importa el [script](../analysis/analisis_riesgo_operacional.R) mediante `source` y llama a esta misma función. Quarto lee el diccionario y la copia del SIE al presentar el contexto. El informe final integra gráficos, estilos, tipografía y código.

| Función | Responsabilidad |
|---|---|
| `generar_bases` | Volumen de abonos y conteos por mes y destino, causa, días, control, tiempos, operaciones y costos de atención subyacentes |
| `preparar` | Normalizar, depurar, validar, derivar costo, detección oportuna y marca de costo atípico |
| `indicadores` y `segmentar` | Recalcular proporciones a partir de sus componentes para cada periodo o destino |
| `pareto_costos` y `medir_controles` | Concentración por causa y comparación descriptiva según monitoreo |
| `tendencia_ajustada` | Estimar la razón anual de tasas mediante cuasi-Poisson con exposición, destino y mes calendario |
| `escenarios_anuales` y `simular_anios` | Simular por bloques el costo agregado de doce meses en tres conjuntos de supuestos |
| `validar_informe` y `exportar` | Conciliar los totales y volver a leer la serialización antes de escribir las salidas |

La especificación de distribuciones, parámetros, estimadores, límites y umbrales se conserva en [supuestos](../data/dictionary/supuestos.md). El [diccionario](../data/dictionary/diccionario.csv) fija el significado de cada campo. Las fechas son locales de inicio del lote, en formato ISO. Los importes de la muestra usan pesos mexicanos con centavos. El campo `mdp` de la serie oficial es la única columna de importes en millones.

### Reglas para conciliar los indicadores

| Indicador | Cálculo | Lectura |
|---|---|---|
| Incidentes | Folios válidos en el filtro | Lotes distintos |
| Abonos demorados | Suma de `operaciones` | Transferencias, sin inferir cuántos clientes hay |
| Frecuencia | Incidentes × 1,000,000 / suma de `total` | Permite comparar segmentos con distinto volumen |
| Afectación | Abonos demorados × 10,000 / suma de `total` | Distingue pocos lotes grandes de muchos pequeños |
| Costo operativo | Suma de `costo` | Movilización, trabajo y atención según los precios supuestos |
| Severidad | Costo / incidentes | Costo medio por lote |
| Resolución media | Suma de minutos / incidentes | Incluye detección y reparación |
| Detección oportuna | 100 × proporción de incidentes con `oportuno` verdadero | Meta interna de 15 minutos |
| Cobertura | 100 × proporción con `control` verdadero | Disponibilidad del monitoreo cuando empezó cada incidente |
| Pareto | Costo por causa / costo total, de mayor a menor y acumulado | Permite elegir cuántas causas investigar para cubrir el 80% |
| Variación interanual | 100 × (valor actual / anterior − 1) | Compara años completos del mismo destino donde hay base positiva |

El tablero inicia en el último año disponible. El informe ejecutivo abarca los 36 meses. En «Todo el periodo» ambas vistas se concilian con `resumen`. Las tasas se obtienen después de agregar los numeradores y las exposiciones. En meses sin incidencias se conserva el volumen y se muestra cero en los conteos. Las medias sin observaciones se representan con una raya. Los porcentajes visibles pueden sumar una décima más o menos por redondeo.

Se aplica primero el límite rojo y después el amarillo, con igualdad incluida y antes de redondear. La pantalla usa **Normal**, **Atención** y **Alerta** como equivalentes de verde, amarillo y rojo. Los dos KRI empeoran cuando suben y los dos KPI cuando bajan. La priorización se basa en costo agregado, mientras que el mapa de calor muestra conteos. Un segmento pequeño puede cambiar de estado con pocos eventos.

El escenario actual conserva la mezcla de controles de 2025. No se identifica un nivel inherente sin controles. El cálculo de saldo neto resta al ahorro esperado del escenario de refuerzo el gasto anual introducido por el usuario. Las cifras de simulación se leen de R y se mantienen constantes al cambiar ese presupuesto. El gasto introducido es local a la sesión y no se añade al CSV de escenarios.

## Interfaz y contrato de datos

`web/index.html` carga tres módulos clásicos sin empaquetador. Esta decisión permite distribuir los archivos sin dependencias de npm ni recursos externos.

- **`js/modelo.js`** carga y valida los datos, aplica los filtros, calcula las variaciones de alcance de las métricas y ordena el Pareto. La misma lógica se importa en las pruebas de Node.
- **`js/graficas.js`** dibuja SVG y una tabla de calor. Para 36 puntos por serie y seis causas, SVG permite etiquetar cada mes, ofrecer navegación por teclado y evitar una biblioteca adicional. Las curvas unen observaciones reales de la simulación, sin estimar valores diarios.
- **`js/app.js`** mantiene la selección en memoria y la sección en el fragmento de la URL. Controla menús, diálogos, búsqueda, ordenación, filtros, paginación, exportación CSV y cálculo del saldo presupuestal.
- **`css/styles.css`** define paleta, componentes, adaptación a pantalla y ajustes de movimiento reducido. Las tablas anchas permiten desplazamiento horizontal dentro del componente.

La referencia gráfica fue el [sitio de BanCoppel](https://www.bancoppel.com/main/), consultado el 15 de diciembre de 2026. Se retomaron el encabezado azul profundo, acentos amarillos, fondos blancos y Poppins. Se adaptó la jerarquía a cifras y controles de análisis. El sello de pulso es propio. Los archivos locales de [Poppins](https://fonts.google.com/specimen/Poppins) se distribuyen bajo [SIL Open Font License](../web/assets/OFL.txt). El tablero se identifica como ejercicio independiente.

### Exportación versión 1.0

| Claves principales del JSON | Uso |
|---|---|
| `meta`, `umbrales` | Alcance, semillas, año de referencia, moneda, versión y reglas de decisión |
| `eventos`, `exposicion` | Filas válidas y denominadores. La llave de exposición es `mes` más `canal` |
| `resumen`, `mensual`, `anual`, `canales` | Cifras de referencia calculadas en R y conciliación del tablero |
| `calidad`, `tendencia`, `pareto`, `controles` | Auditoría, razón de tasas, concentración y comparación |
| `escenarios` | Supuestos, esperanza, P95, P99, inesperada y control de precisión numérica |

JSON conserva booleanos, matrices de registros y metadatos en una petición. Con HTTP se usa `fetch` sin caché. Para apertura desde disco, la misma serialización se publica dentro de `window.DATOS_RIESGO`. La prueba de Node compara ambos contenidos. No se editan las salidas a mano. Los CSV de navegador se generan al solicitar la descarga, incluyen encabezado, codificación UTF-8 con marca inicial y protección de celdas de texto con prefijos de fórmula.

La aplicación valida el origen sintético declarado, periodo, moneda, estructura de la exposición, folios, dominios de tiempos, operaciones, controles, umbrales y totales. Si detecta inconsistencias, ofrece reintentar. Los cambios de año o destino restablecen la búsqueda de incidentes. El filtro por causa y el buscador acotan solo los registros para evitar asignar un denominador inexistente a una causa.

## Revisión de calidad

Se probaron R 4.5.2, Quarto 1.10.18, Node 24.22.3 y Python 3.13.15 en Windows. El [README](../README.md) contiene los comandos.

| Comprobación | Evidencia y resultado |
|---|---|
| Insumos y aritmética | 975 filas de entrada, cuatro duplicados exactos y 971 folios válidos. Sin faltantes esenciales. Se conservaron los 135 costos atípicos. El costo total asciende a $2,197,836.10 y el monto demorado a $233,700,653.52. |
| Pruebas en R | [validar.R](../tests/validar.R) genera una copia temporal, relee los CSV y compara archivos y resultados. Se rechazaron nueve alteraciones de prueba, entre ellas fecha inválida, ID contradictorio, datos faltantes y exposición insuficiente. |
| R frente a JavaScript | [validar_web.cjs](../tests/validar_web.cjs) compara la copia JS con JSON y los indicadores por mes, año, destino, monitoreo y causa. Comprueba límites inclusivos, referencias locales y seis entradas corruptas. |
| Fuentes públicas | El script de Banxico recuperó ambas series y cotejó los 36 meses de referencia. Las ligas externas requieren internet y pueden cambiar. La ficha ISO admitió consulta web y rechazó una petición automatizada. |
| Quarto | Se verificaron el renderizado, la navegación interna, diez tablas y cuatro gráficas. Se compararon ejecuciones repetidas. El HTML contiene los recursos de presentación. |
| Navegador | Se recorrieron las cuatro vistas por HTTP. Se comprobaron cambios de año, destino e indicador, navegación desde el gráfico de líneas, causa y mapa de calor, diálogos, búsqueda vacía, paginación, ordenación y limpieza. Se revisó el resumen en anchos de 320, 390, 1,024 y 1,280 píxeles y las otras vistas a 390 píxeles. |
| Descarga | Abril de 2024, celular. La gráfica, la tabla y el CSV coincidieron en tres folios y $9,050.95 de costo. |
| Simulador | Rechazó un presupuesto negativo. A $187,089.81 mostró equilibrio y a $200,000 mostró $12,910.19 de costo adicional esperado. |
| Dependencias | Las 27 entradas de `renv.lock` se cotejaron con versiones disponibles en las bibliotecas usadas. Se comprobó la lectura del archivo con renv. |

### Aspectos pendientes para otros entornos

- El navegador de pruebas solo permite HTTP y HTTPS. No se comprobó el doble clic con `file://`. Se verificó por separado la igualdad de las dos exportaciones. No se certificaron navegadores de otros motores, dispositivos físicos o lectores de pantalla.
- No se reinstalaron desde cero todas las versiones de CRAN en una máquina limpia. En Windows, el entorno heredado `C.UTF-8` puede advertir sobre la configuración regional. Se verificó también con `.UTF-8`.
- Los datos se mantienen íntegros en memoria para permitir filtros instantáneos. La distribución incluye datos ficticios y un servidor de demostración sin autenticación. No debe colocarse información de clientes en la carpeta. Para uso institucional se requerirían autorización por rol, controles de acceso, registro de consultas, seudonimización y revisión del tratamiento de datos.
- Para ampliar el horizonte hay que actualizar el generador, las validaciones de 36 meses, el año de simulación, la selección del SIE, los gráficos y el texto del informe. Para millones de filas convendría trasladar la agregación y la paginación a un servicio con consultas acotadas.
- Los resultados dependen de distribuciones y precios hipotéticos. Los umbrales no son límites normativos. El modelo no mide pérdidas contables, capital regulatorio ni eficacia causal. La aplicación a una entidad real exigiría recalibrar con exposición y costos verificados, evaluar el piloto y contrastar los límites con su apetito de riesgo.
