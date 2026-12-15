# Cómo se construyó la muestra

**Todos los registros, importes, costos y parámetros son ficticios.** Se usa la experiencia de abonos pendientes del informe trimestral como motivación. Ninguna fila reproduce ese incidente y el generador no emplea el volumen o importe divulgado para calibrar parámetros. Las cifras describen un banco de ejemplo y carecen de validez para inferir el desempeño de BanCoppel, la infraestructura SPEI o el sistema bancario.

## Alcance y lectura de los archivos

La unidad primaria es una **incidencia**, un lote de abonos recibidos que el banco no aplicó en el momento esperado por una misma causa. El incidente se atribuye íntegramente a su fecha local de inicio, incluso si terminó al día siguiente. Cada abono entra en un solo lote, se cuenta una vez y finalmente se aplica. La muestra no permite identificar personas, estimar cuentas únicas ni reconstruir el retraso exacto de cada transferencia.

El campo `canal` distingue el tipo de identificador de la cuenta receptora en las rutas hipotéticas que procesa el banco. Se suponen cuentas habilitadas y asociadas a CLABE, número de tarjeta de débito o número celular. Una sola clave identifica cada abono a efectos del ejercicio. La mezcla de rutas es un supuesto. No se observa el medio digital o presencial de origen de la orden.

| Archivo, en relación con la carpeta data | Granularidad y uso |
|---|---|
| `raw/incidentes.csv` | Extracción sintética con espacios residuales y repeticiones de prueba. |
| `processed/eventos.csv` | Una fila por ID de incidencia, con canal depurado y métricas derivadas. |
| `raw/exposicion.csv` y `processed/exposicion.csv` | Una fila por mes y canal. Se conserva la exposición original tras la validación. |
| `processed/mensual.csv`, `anual.csv` y `canales.csv` | Indicadores del campo `resumen` del diccionario, desglosados por la llave de cada archivo. |
| `processed/pareto.csv` y `controles.csv` | Causas por costo y grupos de monitoreo. |
| `processed/calidad.csv` y `tendencia.csv` | Una fila de auditoría de la extracción y una de estimación de la tendencia. |
| `processed/escenarios.csv` | Una fila por hipótesis anual. |

El [diccionario](diccionario.csv) también describe los objetos del JSON. Las tablas separadas por una diagonal comparten la definición de la variable. Las bases usan UTF-8, coma de separación y punto decimal. En R, la configuración predeterminada regenera los dos insumos sintéticos cada vez que se llama a `ejecutar()`. Para verificar los CSV ya guardados sin volver a generarlos, usar `ejecutar(raiz = ".", regenerar = FALSE)` desde la raíz tras cargar el script. Esta alternativa presupone el mismo diseño, horizonte, esquema y semilla del ejercicio.

## Generación en R

Se usa una semilla para los datos (25042025) y otra para las pérdidas anuales (25042026), con Mersenne-Twister, normales por inversión y muestreo por rechazo. La función `generar_bases()` implementa las siguientes hipótesis.

### Volumen y frecuencia

Se generan los 36 meses de enero de 2023 a diciembre de 2025. Sean *t* el mes transcurrido desde el inicio (0 a 35), *d* sus días naturales y *s* el factor de temporada, de 1.12 en noviembre, 1.24 en diciembre y 1 el resto del año.

| Tipo de destino | Peso de abonos | Tasa inicial por millón | Multiplicador de monitoreo¹ | Factor de tamaño de lote | Mediana del importe promedio del lote (MXN) |
|---|---:|---:|---:|---:|---:|
| CLABE | 60 % | 2.4 | exp(0.15) | 1.00 | 1,850 |
| Tarjeta | 32 % | 3.1 | 1 | 0.62 | 1,050 |
| Celular | 8 % | 4.3 | exp(−0.30) | 0.20 | 700 |

¹ El multiplicador se aplica a las probabilidades relativas de presencia frente a ausencia del control.

1. El volumen mensual por ruta parte de diez millones de abonos distribuidos según su peso. Se multiplica por `1.008^t × d/30 × s` y por ruido lognormal independiente por ruta y mes, de mediana 1 y desviación logarítmica 0.04. Se redondea al entero más próximo.
2. Los incidentes de la celda mes-ruta siguen una Poisson condicional. Su media es el volumen en millones multiplicado por la tasa inicial, `0.85^(t/12)`, un refuerzo de 1.1 en noviembre y diciembre y un factor mensual común a las tres rutas, Gamma con forma y tasa 25 (media 1, coeficiente de variación 20 %).
3. El día de inicio es uniforme dentro del mes. Se omiten patrones intradía y feriados para que el análisis temporal se realice en meses completos.

El banco ficticio crece y reduce la frecuencia de incidentes por unidad de volumen. Este último supuesto constituye una tendencia impuesta, distinta de la mejora en detección. El ajuste estadístico muestra en qué medida se recupera esa tendencia a partir de conteos ruidosos.

### Causa, detección y recuperación

Cada incidente recibe una sola causa. Los parámetros diferencian causas frecuentes de solución rápida y causas menos frecuentes con lotes potencialmente grandes.

| Causa | Probabilidad | Mediana de reparación (min) | Intensidad de abonos por minuto | Multiplicador de monitoreo¹ |
|---|---:|---:|---:|---:|
| Réplica rezagada | 18 % | 86 | 3.80 | 0.95 |
| Saturación de cola | 26 % | 28 | 1.90 | 1.20 |
| Error de conciliación | 20 % | 38 | 0.70 | 1.10 |
| Intermitencia de enlace | 15 % | 20 | 1.40 | 0.90 |
| Cambio de versión | 8 % | 64 | 2.60 | 0.65 |
| Validación de cuenta | 13 % | 14 | 0.25 | 0.95 |

La probabilidad inicial de monitoreo automático activo es `p = 0.57 + 0.009 × t`. Se multiplican las probabilidades relativas `p/(1−p)` por los dos factores de las tablas y se convierten de nuevo en una probabilidad para simular un indicador binario. Un incidente sin monitoreo automático se detecta por revisión manual.

El tiempo de detección es lognormal con mediana 6 minutos si hay control y 26 de otro modo, con desviación logarítmica 0.60. La reparación posterior es lognormal con la mediana de la causa y desviación logarítmica 0.65. Cada tiempo se redondea al minuto más próximo con mínimo de uno. La duración del incidente es su suma. El ahorro aparente de tiempo es parte del diseño. La comparación de grupos también depende de su composición. No permite afirmar causalidad ni estimar el riesgo inherente por ausencia de todos los controles.

### Abonos e impacto

- El número de abonos afectados es uno más una variable binomial negativa con parámetro de tamaño 1.4 y media igual a minutos totales × intensidad de causa × factor de tamaño de ruta × temporada. La dispersión admite lotes muy desiguales.
- El importe medio de un abono en el lote sigue una lognormal de mediana según la ruta y desviación logarítmica 0.55. El principal demorado resulta de multiplicarlo por el tamaño del lote y redondear a centavos.
- Las horas-persona se obtienen de la duración en horas por dos personas, más una si el lote supera 300 abonos y una más si la duración supera 120 minutos. Se redondean a centésimas.
- Los contactos se generan por binomial con tantos ensayos como abonos demorados y probabilidad `min(0.35, 0.012 + 0.0008 × minutos)`. Se supone como máximo una atención por abono.
- El costo directo se calcula como **480 MXN de movilización por incidente + 365 MXN por hora-persona de recuperación + 56 MXN por contacto**, redondeado a centavos. Se simulan costos unitarios constantes en pesos comparables. Los contactos corresponden a otro equipo y no se duplican en las horas-persona. Se excluyen sanciones, compensaciones, costo del dinero, daño reputacional y pérdida definitiva de principal. El costo de oportunidad del trabajo interno puede diferir del gasto contable incremental.

## Calidad y reglas de decisión

Se añade un espacio al final del canal de la primera fila y cada 47 filas, y se repiten al final las cuatro primeras filas completas. La importación normaliza el campo antes de excluir duplicados idénticos. Un ID repetido con datos distintos detiene la ejecución. Todas las columnas de origen son obligatorias. No se imputan montos, conteos ni tiempos faltantes. Se comprueban categorías, fechas, jerarquía de tiempos, dominios, 108 llaves de exposición y abonos afectados por celda frente a su total.

El umbral de revisión de costos es Q3 + 1.5 × (Q3 − Q1) sobre todos los incidentes. La marca se conserva al filtrar. Las observaciones extremas permanecen en el cálculo porque forman parte del riesgo. Todos los percentiles se interpolan con el tipo 7 de R.

Los umbrales son hipótesis de gestión para la demostración. El objetivo de 15 minutos se refiere a detectar internamente un problema. No es una regla de acreditación del SPEI ni una interpretación de obligaciones legales.

| Indicador | Vigilancia | Escalamiento | Acción sugerida |
|---|---:|---:|---|
| Incidentes por millón de abonos | ≥ 2 | ≥ 3 | Revisar recurrencias por causa y versión. |
| Abonos demorados por 10,000 | ≥ 4 | ≥ 7 | Revisar tamaño de lotes y capacidad de conciliación. |
| Detección en 15 minutos o menos | ≤ 85 % | ≤ 70 % | Verificar atención de alertas y guardias. |
| Incidentes con monitoreo automático | ≤ 90 % | ≤ 75 % | Revisar ventanas de monitoreo sin cobertura. |

Se evalúa primero el escalamiento. Para una exposición de diez millones de abonos, los límites de frecuencia representan 20 y 30 incidentes y los de afectación representan 4,000 y 7,000 abonos demorados. Las referencias de desempeño equivalen a revisar cuando al menos el 15 % se detecta tarde o al menos el 10 % carece de monitoreo. Se pretende separar una revisión de causas del escalamiento a responsables. Antes de implantar estos límites habría que validar el apetito institucional y la capacidad de atención. Los segmentos con pocos eventos son particularmente volátiles.

## Estimación de tendencia y escenarios

El modelo de cuasi-Poisson usa los conteos por ruta y mes, con logaritmo del volumen como término de exposición de coeficiente fijo uno, indicadores de ruta y mes calendario, y meses transcurridos divididos entre doce. La exponencial de la pendiente representa la razón de tasas anual. La varianza sándwich agrupa los residuos de las rutas del mismo mes para recoger su dependencia. Para G meses, N filas y k coeficientes se aplica el factor CR1 `G/(G−1) × (N−1)/(N−k)` y el intervalo aproximado utiliza t con G−1 grados de libertad. Se supone independencia entre meses. Con solo tres ciclos, los intervalos son ilustrativos y no se extrapolan a otra entidad.

La simulación responde cuánto podría costar otro año con condiciones semejantes a 2025. Se congela el volumen, la mezcla de rutas y el perfil de costos de ese año para definir la referencia, sin proyectar el descenso histórico. En cada una de 20,000 réplicas por escenario se obtiene un conteo Poisson de media igual al total de incidentes de 2025 por el multiplicador de frecuencia. Se sortean entonces tantos costos individuales de 2025 con reemplazo como incidentes, se aplica el multiplicador de severidad y se suman.

| Escenario | Frecuencia | Severidad | Propósito |
|---|---:|---:|---|
| Actual | 1.00 | 1.00 | Referencia con la combinación existente de controles. |
| Refuerzo | 0.90 | 0.80 | Dimensionar la reducción hipotética por prevención y respuesta más rápida. |
| Estrés | 1.30 | 1.25 | Explorar presión simultánea en número e impacto de incidentes. |

La esperanza analítica es la frecuencia media por el costo medio ajustado. El costo inesperado se define como P99 anual menos la esperanza. La simulación verifica la concordancia de su promedio con la esperanza dentro de seis errores estándar teóricos, calculados para el modelo Poisson compuesto como `sqrt(λ × promedio(X²) / 20000)`, con X el costo individual ajustado. Este control detecta errores gruesos en el algoritmo. No mide incertidumbre de parámetros o percentiles.

La frecuencia Poisson anual se usa por parsimonia con solo tres años y como referencia de riesgo condicional. No incorpora por separado los choques compartidos del generador ni dependencia entre frecuencia y severidad. El remuestreo no inventa costos individuales superiores al máximo observado ajustado. Ambos supuestos pueden subestimar episodios sistémicos o muy extremos. Los multiplicadores exploran sensibilidad y no constituyen una estimación de efecto, una propuesta de reserva, capital regulatorio o ahorro neto de implementación.
