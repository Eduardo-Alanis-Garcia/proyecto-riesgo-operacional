# Abonos SPEI demorados · Evidencia pública y alcance

**Consulta del 15 de diciembre de 2026.** La investigación buscó una serie de incidencias en la recepción de transferencias que permitiera vincular cada episodio con el número de abonos demorados, el importe, los tiempos de atención, los controles y el costo para el banco. Las fuentes revisadas permiten documentar un episodio y la escala de la operación. Ninguna de ellas ofrece ese historial completo. Por ello se reservan para contexto y se modela por separado un banco ficticio.

## El episodio documentado

[BanCoppel, *Informe financiero del segundo trimestre de 2025*, p. impresa 48, caso tecnológico A](https://www.bancoppel.com/pdf/2T2025_15082025_version_definitiva_compressed.pdf#page=49). Control Operativo detectó inconsistencias el 25 de abril a las 23:00 y las reportó a Sistemas el 28 a las 14:00. El informe atribuye la demora al proceso de recuperación de una réplica de la base de datos durante una actualización. El equipo esperó para conciliar las operaciones antes del abono y planteó reforzar la gestión de cambios.

| Dato | Lectura para el análisis |
|---|---|
| 4,147 operaciones pendientes | Un episodio afectó múltiples órdenes. Se desconoce cuántos clientes distintos hubo. |
| 5.08 millones de MXN | Importe agregado pendiente. El informe no cuantifica el quebranto atribuible al episodio. |
| Cerca de 1,225 MXN por orden | Cálculo propio al dividir 5,080,000 entre 4,147. El total publicado está redondeado. |
| 63 horas | Diferencia calculada entre la detección y el reporte a Sistemas. Faltan las horas de inicio, restablecimiento y abono de cada orden. |

La interrupción del servicio en canales digitales del caso C de la misma página es otro episodio. Tampoco se asignan al caso A las pérdidas agregadas de la banca minorista que aparecen en la p. 46.

El archivo de referencia aportado es `2T2025_15082025_version_definitiva_compressed.pdf`, de 88 páginas. Su huella SHA-256 coincide con la de la publicación enlazada y es `1D625BAA6D318AC1535B085B1319A64431E40D5FCB478F56637C117C64397C8F`.

## Volumen real de referencia

El [Sistema de Información Económica de Banco de México, cuadro CF949](https://www.banxico.org.mx/SieInternet/consultarDirectorioInternetAction.do?accion=consultarCuadro&idCuadro=CF949&locale=es) publica totales mensuales por participante desde julio de 2020. Se seleccionó **SPEI recibidos por participante → BANCOPPEL** y se consultaron las series de [número de operaciones SF406493](https://www.banxico.org.mx/SieInternet/consultaSerieGrafica.do?s=SF406493,CF949,397&versionSerie=LA-MAS-RECIENTE&l=es) y [monto en millones de pesos SF406492](https://www.banxico.org.mx/SieInternet/consultaSerieGrafica.do?s=SF406492,CF949,396&versionSerie=LA-MAS-RECIENTE&l=es). Cada fila anual suma doce meses antes de redondear. Abril se muestra por separado porque es el mes de la detección y ya está incluido en 2025.

| Periodo | Transferencias recibidas | Millones de MXN |
|---|---:|---:|
| 2023 | 306,144,046 | 1,678,393.45 |
| 2024 | 423,959,865 | 1,919,688.12 |
| 2025 | 556,323,606 | 2,285,266.54 |
| Abril de 2025 | 42,305,386 | 186,492.31 |

El crecimiento del volumen ilustra por qué conviene medir también tasas por operación recibida. El número de órdenes pendientes de un único episodio no identifica la totalidad de los retrasos del mes. Dividirlo entre las transferencias de abril produciría una cifra que podría confundirse con una tasa mensual de afectación. El tablero utiliza exclusivamente la exposición sintética del mismo periodo y segmento que su numerador.

### Verificación opcional en R

El [archivo de referencia](../data/reference/banxico_cf949_bancoppel.csv) contiene 36 meses de los dos agregados oficiales. El [script de consulta](../analysis/consultar_banxico.R) verifica que la copia local coincide con las series disponibles en línea. Desde la raíz usa `Rscript analysis/consultar_banxico.R` con internet y `jsonlite`. Solo si deseas sustituir la copia por una revisión del SIE añade `--guardar`. Tras una revisión se deben actualizar las cifras de este documento y volver a renderizar Quarto. La ejecución habitual del análisis sintético funciona sin la consulta.

## Otras fuentes evaluadas

| Fuente | Qué permite observar | Limitación para este caso |
|---|---|---|
| Banco de México, [Informe anual de infraestructuras 2025, recuadro 1, pp. 14–15](https://www.banxico.org.mx/publicaciones-y-prensa/informe-anual-sobre-las-infraestructuras-de-los-me/%7BDF8FE964-F97C-1B2D-777B-B026EF74C9CF%7D.pdf#page=23) | Aproximadamente 7,302.4 millones de transferencias entre usuarios finales del SPEI en 2025. | Cobertura nacional y población de usuarios finales. Su universo difiere del total recibido por participante. |
| Banco de México, [SIE CF946](https://www.banxico.org.mx/SieInternet/consultarDirectorioInternetAction.do?accion=consultarCuadro&idCuadro=CF946&locale=es&sector=27) y [CF620](https://www.banxico.org.mx/SieInternet/consultarDirectorioInternetAction.do?accion=consultarCuadro&idCuadro=CF620&locale=es) | Promedios diarios por hora y distribución mensual de pagos por monto. | Describen la demanda agregada. Faltan los tiempos internos y la causa de la demora. |
| Banco de México, [Monitor de conexiones](https://www.banxico.org.mx/monspei/) | Estado de conexión por institución y fecha de operación disponible. | Un participante conectado puede tener abonos pendientes dentro de su sistema. |
| Banco de México, [MI SPEI y Comprobante Electrónico de Pago](https://www.banxico.org.mx/servicios/mi-spei_-transferencias-ban.html) | Consulta de un pago a partir de datos concretos. El CEP se genera con la información de confirmación de abono. | La falta de CEP por sí sola no identifica la causa. No se consultaron operaciones personales. |
| CONDUSEF, [Reclamaciones de la banca múltiple, diciembre de 2024](https://www.condusef.gob.mx/documentos/rcd/cuentas_claras/cc-BANCOS-dic-2024.pdf#page=2) | Reclamaciones por institución e índice por millón de contratos. | Una reclamación requiere que el usuario la presente. Puede haber varias por incidente o ninguna. |
| Alexandrova-Kabadjova y Solís-Robleda, [documento de investigación 2012-17 de Banco de México](https://www.banxico.org.mx/publications-and-press/banco-de-mexico-working-papers/%7BC9AA5134-273B-35A0-4668-4CE57EAADBF0%7D.pdf) | Estudia la liquidación de pagos y la liquidez intradía en México. | El momento de liquidación entre participantes y el abono en la cuenta del cliente son etapas diferentes. |

## Marco mexicano y criterios de interpretación

- **Acreditación y confirmación.** Las [reglas 19.ª y 20.ª de la Circular 14/2017 de Banco de México](https://www.banxico.org.mx/marco-normativo/normativa-emitida-por-el-banco-de-mexico/circular-14-2017/%7BA06FBFEE-06BB-F249-32FC-25B334B2A744%7D.pdf#page=111) distinguen el abono de la notificación al administrador. Para revisar cada orden harían falta, entre otros datos, el tipo de pago, su monto, el horario, la hora del aviso de liquidación, la del abono y la de su confirmación, además de posibles devoluciones. Los minutos de un incidente y las alertas de la demo no acreditan cumplimiento o infracción.
- **Continuidad y conciliación.** La [regla 58.ª, fracción II](https://www.banxico.org.mx/marco-normativo/normativa-emitida-por-el-banco-de-mexico/circular-14-2017/%7BA06FBFEE-06BB-F249-32FC-25B334B2A744%7D.pdf#page=181) orienta la identificación de procesos críticos, la evaluación de impactos y la recuperación consistente mediante conciliación. La aplicación práctica propuesta es documentar responsables y ensayar la recuperación tras un cambio.
- **Vigencia.** El [historial oficial de modificaciones](https://www.banxico.org.mx/marco-normativo/normativa-emitida-por-el-banco-de-mexico/circular-14-2017/sistema-pagos-spei-disposicio.html) permite identificar el texto aplicable en cada fecha. La [Circular 2/2025](https://www.banxico.org.mx/marco-normativo/normativa-emitida-por-el-banco-de-mexico/circular-14-2017/%7B38120077-A53D-064E-53C4-EFB02566B7F7%7D.pdf) estableció vigencias escalonadas. Por ejemplo, su segunda transitoria fijó el 23 de mayo de 2025 para sus cambios a la regla 58.ª, después del episodio. Las reformas posteriores no se usan para valorar abril.
- **Registro de pérdidas.** El [Anexo 12-A de la Circular Única de Bancos, secciones I y II, DOF del 19 de noviembre de 2020](https://sidof.segob.gob.mx/notas/docFuente/5605312) distingue fechas, procesos, causas, gastos y recuperaciones. Agrupar los efectos de un suceso común evita contar cada operación como una incidencia. La categoría 6, *Incidencias en el negocio y fallos en los sistemas*, orienta la clasificación tecnológica del episodio. La [resolución sobre el Anexo 1-D Bis, apartados B y C](https://sidof.segob.gob.mx/notas/docFuente/5736161) distingue pérdidas brutas y netas, y recuperaciones. Un costo modelado carece de la evidencia contable necesaria para reportarlo como pérdida real.

## Aplicación de marcos internacionales

| Referencia | Uso en la gestión del caso |
|---|---|
| Comité de Basilea, [OPE25, cuadro 2](https://www.bis.org/committees/bcbs/basel-framework/standard/ope/25/inforce/2023-01-01/published/2020-06-05) | La afectación de sistemas es la categoría principal sugerida por la causa publicada. Si una investigación identifica un error exclusivamente de ejecución, corresponde revisar la categoría de gestión de procesos. |
| Comité de Basilea, [gestión del riesgo operacional, principios 7 y 10](https://www.bis.org/publications/fsi-summary-principles-sound-management-operational-risk-psmor-executive-summary) y [resiliencia operacional](https://www.bis.org/committees/bcbs/basel-consolidated-guidelines/module/orr/20) | Evaluar cambios de tecnología y probar con operaciones críticas las dependencias entre réplica, conciliación y abono. |
| [ISO 31000, edición 2018](https://committee.iso.org/sites/tc262/home/projects/published/iso-31000-2018-risk-management.html) | Adaptar la evaluación del riesgo a la decisión que debe tomar el responsable de pagos y revisar periódicamente las medidas. |
| [COSO, marco de control interno de 2013 y guías de monitoreo](https://www.coso.org/guidance-on-ic) | Asignar a cada control un responsable, una evidencia verificable y un procedimiento de revisión independiente. |

**Para sustituir la simulación** se requeriría vincular las órdenes seudonimizadas con los incidentes, las bitácoras de despliegue y recuperación, la evidencia de controles y los registros contables, además de obtener el total de órdenes por segmento. Riesgos y Finanzas tendrían que conciliar costos, pérdidas y recuperaciones antes de estimar pérdidas institucionales. Este ejercicio es educativo y carece de alcance jurídico, de auditoría y de cálculo de capital regulatorio.
