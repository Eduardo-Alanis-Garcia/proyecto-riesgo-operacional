# Abonos SPEI demorados

Proyecto independiente de riesgo operacional con R, Quarto y JavaScript. El caso parte del [informe financiero de BanCoppel del segundo trimestre de 2025, página impresa 48](https://www.bancoppel.com/pdf/2T2025_15082025_version_definitiva_compressed.pdf#page=49). **Todos los registros y resultados del tablero corresponden a un banco ficticio.** El importe que esperan recibir los clientes y el costo de atender el incidente se contabilizan por separado.

## Abrir los resultados

Extrae el ZIP completo y abre la carpeta `proyecto-riesgo-operacional`. Los resultados ya están generados. Para leer el [informe HTML](analysis/informe_riesgo_operacional.html) basta un navegador moderno. Para explorar el [tablero](web/index.html) se recomienda iniciar el servidor desde una terminal situada en esta carpeta.

```sh
python iniciar.py
```

Abre [http://127.0.0.1:8725/web/](http://127.0.0.1:8725/web/). Mantén la terminal abierta durante la consulta y pulsa Ctrl+C para cerrar. Si Python tiene otro nombre en tu equipo, usa `py iniciar.py` o `python3 iniciar.py`. Si el puerto está ocupado, ejecuta `python iniciar.py --puerto 8726` y abre la dirección que imprima. Python 3.9 o posterior es suficiente y no requiere instalar paquetes.

El servidor solo escucha en este equipo y sirve toda la carpeta del proyecto. Así funcionan tanto el informe como la lectura de `web/data/resultados.json`. Se puede probar también la apertura de `web/index.html` con doble clic. Para ese modo, R genera automáticamente una copia local del conjunto en `resultados.js`. Algunas políticas del navegador restringen el acceso a archivos locales. El servidor es la vía comprobada.

## Recorrido de cinco minutos

1. En **Resumen**, compara 2025 con 2024. Subió el número de incidentes y bajó levemente la tasa por millón porque se recibieron más abonos. Elige «Todo el periodo» para conciliar los 36 meses con el resumen del informe.
2. Elige «Costo operativo» en la gráfica mensual. Selecciona un mes o la causa «Réplica rezagada» y abre un folio en **Incidentes**. Compara el monto de las operaciones con el costo de atenderlas.
3. En **Controles**, revisa el semáforo, compara la detección con y sin monitoreo y localiza las causas que acumulan el 80% del costo.
4. En **Escenarios**, introduce el costo anual que tendría un refuerzo. Los tres escenarios usan la base completa de 2025. El beneficio hipotético anterior a gastos de implantación es de $187,089.81 MXN anuales.
5. **Exportar CSV** descarga todos los incidentes de la selección, incluidas las páginas no visibles. En la tabla también aplica los filtros de mes, causa y texto. En escenarios descarga las tres hipótesis de R.

## Reproducir el análisis

Se probaron **R 4.5.2**, **Quarto 1.10.18**, jsonlite 2.0.0, knitr 1.50 y rmarkdown 2.30. El script independiente solo requiere R y jsonlite. Para regenerar el informe instala también [Quarto CLI](https://quarto.org/docs/get-started/) y los paquetes de renderizado. Abre R en la raíz del proyecto. Elige una de estas opciones.

**Instalación sencilla** para obtener las versiones disponibles en CRAN.

```r
install.packages(c("jsonlite", "knitr", "rmarkdown"), repos = "https://cloud.r-project.org")
```

**Entorno fijado** para recrear las versiones del [archivo de dependencias](renv.lock) en una biblioteca aislada. Usa una copia extraída del proyecto, sin otra sesión de R ejecutándolo. Con la instalación normal de R y sus paquetes recomendados, ejecuta desde la raíz en la consola de R.

```r
install.packages("renv", repos = "https://cloud.r-project.org")
renv::activate(project = ".")
```

Si se reinicia R, vuelve a abrirlo en la misma carpeta. Después ejecuta en la consola de R lo siguiente.

```r
renv::restore(project = ".", lockfile = "renv.lock", prompt = FALSE)
```

La restauración requiere internet, acceso a las versiones archivadas y herramientas de compilación si no hay binarios para tu sistema. El archivo fija paquetes de R. Quarto, R y Python se instalan por separado. Evita volver a crear el archivo con `snapshot` hasta terminar la reproducción.

### Ejecutar desde la terminal

Usa la raíz del proyecto como directorio de trabajo. Si en Windows no se reconoce `Rscript`, agrega el directorio `bin` de tu instalación al PATH de la sesión. Ejemplo en PowerShell con la versión probada.

```powershell
$env:Path = "C:\Program Files\R\R-4.5.2\bin;$env:Path"
$env:LANG = ".UTF-8"
$env:LC_ALL = ".UTF-8"
```

Los dos últimos ajustes son opcionales y evitan avisos regionales de Windows en entornos que heredan `C.UTF-8`. Para generar los datos y después el informe, ejecuta los siguientes comandos en orden.

```sh
Rscript analysis/analisis_riesgo_operacional.R
quarto render analysis/informe_riesgo_operacional.qmd
```

El primer comando funciona de manera autónoma. El segundo vuelve a ejecutar el mismo análisis y produce `analysis/informe_riesgo_operacional.html` con recursos integrados. Al terminar, recarga el tablero. **Ambos comandos regeneran los dos CSV sintéticos de entrada y sobrescriben las salidas del ejercicio.** Mantén los datos originales de otros estudios fuera de estas rutas. Para releer los CSV sintéticos existentes sin regenerarlos, ejecuta desde R lo siguiente.

```r
source("analysis/analisis_riesgo_operacional.R", encoding = "UTF-8")
resultado <- ejecutar(raiz = ".", regenerar = FALSE)
resultado$resumen
```

### Comprobaciones

```sh
Rscript tests/validar.R
node tests/validar_web.cjs
```

La segunda prueba es opcional y requiere Node.js 18 o posterior. No se necesita Node para usar el tablero. La [documentación técnica](docs/documentacion_tecnica.md) explica las verificaciones, las limitaciones y las reglas de cálculo.

## Guía de archivos

| Ruta | Contenido |
|---|---|
| [analysis/analisis_riesgo_operacional.R](analysis/analisis_riesgo_operacional.R) | Generación, depuración, indicadores, modelos y exportación |
| [analysis/informe_riesgo_operacional.qmd](analysis/informe_riesgo_operacional.qmd) | Informe reproducible con código, tablas y gráficos |
| [data/raw](data/raw/) y [data/processed](data/processed/) | Extracciones sintéticas, registros válidos y resúmenes |
| [data/reference](data/reference/) | Agregados oficiales SPEI del SIE separados del modelo sintético. El [script de consulta](analysis/consultar_banxico.R) permite verificarlos en línea |
| [Diccionario](data/dictionary/diccionario.csv) y [supuestos](data/dictionary/supuestos.md) | Definiciones, unidades, fórmulas y distribución de las variables |
| [web](web/) | Interfaz, fuentes locales, JavaScript y [resultados de R](web/data/resultados.json) |
| [docs/fuentes.md](docs/fuentes.md) | Evidencia pública, consulta opcional al Banco de México y alcance regulatorio |
| [docs/documentacion_tecnica.md](docs/documentacion_tecnica.md) | Diseño, pruebas y mantenimiento |
| [tests](tests/) | Pruebas independientes del análisis y del modelo de datos del tablero |

Las fuentes públicas sirven para documentar el episodio y contextualizar los volúmenes. Ninguna consulta externa es necesaria para recalcular la muestra. Las cifras sintéticas no estiman pérdidas reales de BanCoppel ni constituyen una evaluación regulatoria.
