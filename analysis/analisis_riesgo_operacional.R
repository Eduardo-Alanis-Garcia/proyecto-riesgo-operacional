# Incidencias en la aplicación de abonos SPEI · ejercicio sintético
# Desde la raíz: Rscript analysis/analisis_riesgo_operacional.R
# En Quarto: source("analisis_riesgo_operacional.R", encoding = "UTF-8")
#           r <- ejecutar(raiz = "..")
# Dependencia externa: jsonlite. No se requieren conexiones de red.
if (.Platform$OS.type == "windows" && !l10n_info()[["UTF-8"]]) {
  invisible(Sys.setlocale("LC_CTYPE", ".UTF-8"))
}

# Configuración y supuestos numéricos del banco de ejemplo -----------------
canales_spei <- c("CLABE", "Tarjeta", "Celular")
causas_spei <- data.frame(
  causa = c("Réplica rezagada", "Saturación de cola", "Error de conciliación",
            "Intermitencia de enlace", "Cambio de versión", "Validación de cuenta"),
  probabilidad = c(.18, .26, .20, .15, .08, .13),
  reparacion = c(86, 28, 38, 20, 64, 14),  # mediana en minutos, tras detectar
  flujo = c(3.8, 1.9, .70, 1.4, 2.6, .25), # intensidad de abonos afectados
  dificultad = c(.95, 1.20, 1.10, .90, .65, .95) # peso del control en las odds
)
meses_spei <- format(seq(as.Date("2023-01-01"), as.Date("2025-12-01"),
                         by = "month"), "%Y-%m")
umbrales_spei <- list(
  tasa = list(amarillo = 2, rojo = 3, sentido = "alto"),
  afectados = list(amarillo = 4, rojo = 7, sentido = "alto"),
  oportunos = list(amarillo = 85, rojo = 70, sentido = "bajo"),
  cobertura = list(amarillo = 90, rojo = 75, sentido = "bajo")
)

# 1. Simulación de la fuente. Se separan el volumen de abonos y los incidentes.
generar_bases <- function(semilla) {
  set.seed(semilla, kind = "Mersenne-Twister", normal.kind = "Inversion",
           sample.kind = "Rejection")
  cal <- expand.grid(canal = canales_spei, mes = meses_spei,
                     stringsAsFactors = FALSE)
  i <- match(cal$mes, meses_spei)
  j <- match(cal$canal, canales_spei)
  mes_num <- as.integer(substr(cal$mes, 6, 7))
  inicio <- as.Date(paste0(cal$mes, "-01"))
  dias <- as.integer(as.Date(format(inicio + 32, "%Y-%m-01")) - inicio)
  temporada <- ifelse(mes_num == 12, 1.24, ifelse(mes_num == 11, 1.12, 1))
  cal$total <- round(1e7 * c(.60, .32, .08)[j] * 1.008^(i - 1) *
                       dias / 30 * temporada * rlnorm(nrow(cal), 0, .04))
  # Choque mensual compartido: admite meses con más dispersión que Poisson.
  choque <- rgamma(length(meses_spei), shape = 25, rate = 25)
  lambda <- cal$total / 1e6 * c(2.4, 3.1, 4.3)[j] * .85^((i - 1) / 12) *
    ifelse(mes_num >= 11, 1.1, 1) * choque[i]
  fila <- rep(seq_len(nrow(cal)), rpois(nrow(cal), lambda))
  n <- length(fila)
  ruta <- j[fila]
  dia <- floor(runif(n) * dias[fila])
  fecha <- inicio[fila] + dia
  k <- sample.int(nrow(causas_spei), n, replace = TRUE,
                  prob = causas_spei$probabilidad)
  tipo <- causas_spei[k, ]
  # Los canales y las causas difieren en monitoreo. La comparación de grupos
  # será descriptiva, incluso al desglosar por causa.
  prob_auto <- plogis(qlogis(.57 + .009 * (i[fila] - 1)) +
                        log(tipo$dificultad) + c(.15, 0, -.30)[ruta])
  control <- runif(n) < prob_auto
  t_deteccion <- pmax(1, round(rlnorm(n, log(ifelse(control, 6, 26)), .60)))
  reparacion <- pmax(1, round(rlnorm(n, log(tipo$reparacion), .65)))
  minutos <- t_deteccion + reparacion
  media_lote <- minutos * tipo$flujo * c(1, .62, .20)[ruta] * temporada[fila]
  operaciones <- 1L + rnbinom(n, mu = media_lote, size = 1.4)
  ticket <- rlnorm(n, log(c(1850, 1050, 700)[ruta]), .55)
  monto <- round(operaciones * ticket, 2)

  # Costo económico directo: movilización, trabajo de recuperación y atención.
  # El principal abonado con demora nunca se suma al costo.
  horas_persona <- round(minutos / 60 * (2 + (operaciones > 300) +
                                          (minutos > 120)), 2)
  contactos <- rbinom(n, operaciones, prob = pmin(.35, .012 + .0008 * minutos))
  eventos <- data.frame(
    id = sprintf("INC-%05d", seq_len(n)), fecha = as.character(fecha),
    canal = cal$canal[fila], causa = tipo$causa, operaciones, monto, minutos,
    control, t_deteccion, horas_persona, contactos
  )
  # Defectos conocidos de una extracción multifuente para ejercitar la limpieza.
  eventos$canal[seq(1, n, 47)] <- paste0(eventos$canal[seq(1, n, 47)], " ")
  cruda <- rbind(eventos, eventos[seq_len(4), ])
  list(incidentes = cruda, exposicion = cal[c("mes", "canal", "total")])
}

# 2. Importar, reconciliar y validar antes de calcular indicadores --------
escribir_csv <- function(x, archivo) {
  write.csv(x, archivo, row.names = FALSE, na = "", fileEncoding = "UTF-8")
}

leer_csv <- function(archivo) {
  read.csv(archivo, stringsAsFactors = FALSE, fileEncoding = "UTF-8",
           check.names = FALSE, na.strings = c("", "NA"))
}

exigir <- function(condicion, detalle) {
  if (!isTRUE(all(condicion))) stop(detalle, call. = FALSE)
}

es_entero <- function(x) is.numeric(x) && all(is.finite(x) & x == floor(x))

preparar <- function(bruta, exp) {
  esquema <- c("id", "fecha", "canal", "causa", "operaciones", "monto",
               "minutos", "control", "t_deteccion", "horas_persona", "contactos")
  exigir(identical(names(bruta), esquema) && nrow(bruta) > 0,
         "Esquema de incidentes inválido o vacío.")
  exigir(identical(names(exp), c("mes", "canal", "total")),
         "Esquema de exposición inválido.")
  bruta$canal <- trimws(bruta$canal)
  faltantes <- sum(is.na(bruta)) + sum(is.na(exp))
  exigir(faltantes == 0, "Campo esencial faltante. Corregir en origen, sin imputar.")
  e <- unique(bruta)
  exigir(!anyDuplicated(e$id), "Un mismo ID tiene datos distintos.")
  exigir(grepl("^INC-[0-9]{5}$", e$id), "ID inválido.")
  fechas <- as.Date(e$fecha, format = "%Y-%m-%d")
  e$mes <- substr(e$fecha, 1, 7)
  exigir(!is.na(fechas) & as.character(fechas) == e$fecha &
           e$mes %in% meses_spei, "Fecha inválida o fuera del horizonte.")
  exigir(e$canal %in% canales_spei & e$causa %in% causas_spei$causa,
         "Canal o causa desconocidos.")
  exigir(is.logical(e$control), "El control debe ser lógico.")
  enteras <- c("operaciones", "minutos", "t_deteccion", "contactos")
  exigir(vapply(e[enteras], es_entero, logical(1)), "Conteos o tiempos inválidos.")
  exigir(e$operaciones > 0 & e$contactos >= 0 & e$contactos <= e$operaciones &
           e$t_deteccion > 0 & e$t_deteccion < e$minutos, "Lote inconsistente.")
  exigir(is.finite(e$monto) & e$monto > 0 & is.finite(e$horas_persona) &
           e$horas_persona > 0, "Monto u horas inválidos.")
  exigir(nrow(exp) == length(meses_spei) * length(canales_spei) &&
           !anyDuplicated(exp[c("mes", "canal")]) && es_entero(exp$total),
         "Llaves de exposición incompletas, repetidas o conteo no entero.")
  exigir(exp$mes %in% meses_spei & exp$canal %in% canales_spei &
           exp$total > 0, "Exposición fuera de catálogo o no positiva.")
  llave <- function(x) paste(x$mes, x$canal)
  totales <- tapply(e$operaciones, llave(e), sum)
  exigir(totales <= exp$total[match(names(totales), llave(exp))],
         "Hay más abonos demorados que abonos recibidos.")
  e$costo <- round(480 + 365 * e$horas_persona + 56 * e$contactos, 2)
  e$oportuno <- e$t_deteccion <= 15
  e$atipico <- e$costo > quantile(e$costo, .75) + 1.5 * IQR(e$costo)
  e <- e[order(e$fecha, e$id, method = "radix"), ]
  rownames(e) <- NULL
  calidad <- list(filas = nrow(bruta), duplicados = nrow(bruta) - nrow(e),
                  faltantes = faltantes, validos = nrow(e), atipicos = sum(e$atipico))
  list(eventos = e, exposicion = exp, calidad = calidad)
}

# 3. Métricas de riesgo, concentración y monitoreo ------------------------
# Los denominadores proceden de la exposición, incluso si no hubo incidentes.
cuantil <- function(x, p) unname(quantile(x, p, type = 7L))
indicadores <- function(e, exp) {
  n <- nrow(e)
  total <- sum(exp$total)
  list(incidentes = n, operaciones = sum(e$operaciones), monto = round(sum(e$monto), 2),
       costo = round(sum(e$costo), 2), exposicion = total,
       tasa = 1e6 * n / total, afectados = 1e4 * sum(e$operaciones) / total,
       oportunos = if (n) 100 * mean(e$oportuno) else NA_real_,
       cobertura = if (n) 100 * mean(e$control) else NA_real_,
       severidad = if (n) mean(e$costo) else NA_real_,
       duracion = if (n) mean(e$minutos) else NA_real_,
       p95 = cuantil(e$costo, .95))
}

segmentar <- function(e, exp, campo) {
  grupo <- function(x) if (campo == "anio") substr(x$mes, 1, 4) else x[[campo]]
  llaves <- unique(grupo(exp))
  filas <- lapply(llaves, function(k) {
    as.data.frame(indicadores(e[grupo(e) == k, ], exp[grupo(exp) == k, ]))
  })
  res <- data.frame(llaves, do.call(rbind, filas))
  names(res)[1] <- campo
  res
}

pareto_costos <- function(e) {
  p <- aggregate(cbind(incidentes = rep(1L, nrow(e)), operaciones, monto, costo) ~
                   causa, data = e, FUN = sum)
  p <- p[order(-p$costo, p$causa, method = "radix"), ]
  p$severidad <- p$costo / p$incidentes
  p$porcentaje <- 100 * p$costo / sum(p$costo)
  p$acumulado <- cumsum(p$porcentaje)
  rownames(p) <- NULL
  p
}

medir_controles <- function(e) {
  do.call(rbind, lapply(split(e, e$control), function(g) {
    data.frame(control = g$control[1], incidentes = nrow(g),
               deteccion = mean(g$t_deteccion), oportunos = 100 * mean(g$oportuno),
               duracion = mean(g$minutos), severidad = mean(g$costo))
  }))
}

# Serie de conteos por canal-mes con exposición, incluidos los ceros.
# Una razón anual < 1 implica menor incidencia por operación, a canal y mes fijos.
tendencia_ajustada <- function(e, exp) {
  d <- exp
  grupo <- match(paste(e$mes, e$canal), paste(d$mes, d$canal))
  d$n <- tabulate(grupo, nbins = nrow(d))
  d$tiempo <- (match(d$mes, meses_spei) - 1) / 12
  d$mes_cal <- factor(substr(d$mes, 6, 7))
  d$canal <- factor(d$canal, levels = canales_spei)
  mod <- glm(n ~ tiempo + canal + mes_cal + offset(log(total)),
             family = quasipoisson(link = "log"), data = d)
  exigir(mod$converged && !anyNA(coef(mod)), "El modelo no convergió.")
  # Los canales del mismo mes comparten un factor de carga en la simulación.
  # Varianza sándwich CR1: sumar los puntajes por mes antes del producto.
  diseno <- model.matrix(mod)
  mu <- fitted(mod)
  pan <- solve(crossprod(diseno, diseno * mu))
  puntajes <- rowsum(diseno * (d$n - mu), group = d$mes)
  g <- nrow(puntajes)
  factor_cr1 <- (g / (g - 1)) * ((nrow(d) - 1) / df.residual(mod))
  var_beta <- factor_cr1 * pan %*% crossprod(puntajes) %*% pan
  beta <- unname(coef(mod)["tiempo"])
  margen <- qt(.975, g - 1) * sqrt(var_beta["tiempo", "tiempo"])
  list(razon = exp(beta), inferior = exp(beta - margen), superior = exp(beta + margen),
       dispersion = summary(mod)$dispersion)
}

# 4. Costo anual agregado. Poisson compuesto con severidad empírica -------
# Agrupar por lotes computacionales limita memoria sin redondear las pérdidas
# en cada iteración. Al acumular en centavos se evitan restas imprecisas.
simular_anios <- function(costos, lambda, factor_costo, simulaciones) {
  resultado <- numeric(simulaciones)
  for (inicio in seq(1L, simulaciones, by = 500L)) {
    bloque <- inicio:min(simulaciones, inicio + 499L)
    n <- rpois(length(bloque), lambda)
    indices <- sample.int(length(costos), sum(n), replace = TRUE)
    acumulado <- c(0, cumsum(round(100 * costos[indices])))
    cortes <- c(0, cumsum(n)) + 1
    resultado[bloque] <- diff(acumulado[cortes]) * factor_costo / 100
  }
  resultado
}

escenarios_anuales <- function(e, simulaciones, semilla) {
  set.seed(semilla, kind = "Mersenne-Twister", normal.kind = "Inversion",
           sample.kind = "Rejection")
  costos <- e$costo[substr(e$mes, 1, 4) == "2025"]
  exigir(length(costos) > 0, "Sin historia de costos para el año de referencia.")
  esc <- data.frame(
    nombre = c("Actual", "Refuerzo", "Estrés"),
    frecuencia = c(1, .90, 1.30),
    severidad = c(1, .80, 1.25),
    supuestos = c("Frecuencia y costos por incidente de 2025.",
                  "10% menos incidentes y 20% menos costo por incidente.",
                  "30% más incidentes y 25% más costo por incidente.")
  )
  do.call(rbind, lapply(seq_len(nrow(esc)), function(i) {
    fila <- esc[i, ]
    lambda <- length(costos) * fila$frecuencia
    perdida <- simular_anios(costos, lambda, fila$severidad, simulaciones)
    media <- lambda * mean(costos) * fila$severidad
    # Var(S) = lambda * E[X^2] para severidad X y frecuencia Poisson.
    se <- sqrt(lambda * mean(costos^2) / simulaciones) * fila$severidad
    exigir(abs(mean(perdida) - media) <= 6 * se,
           "La simulación discrepa de la esperanza teórica. Revisar el muestreo.")
    fila$esperada <- round(media, 2)
    fila$p95 <- round(cuantil(perdida, .95), 2)
    fila$p99 <- round(cuantil(perdida, .99), 2)
    fila$inesperada <- round(fila$p99 - fila$esperada, 2)
    fila$media_simulada <- round(mean(perdida), 2)
    fila$error_mc <- round(se, 2)
    fila
  }))
}

# 5. Reconciliaciones y contrato web ------------------------------------
validar_informe <- function(r) {
  totales <- c("incidentes", "operaciones", "monto", "costo", "exposicion")
  for (grupo in c("mensual", "anual", "canales", "pareto")) {
    for (variable in intersect(totales, names(r[[grupo]]))) {
      dif <- sum(r[[grupo]][[variable]]) - r$resumen[[variable]]
      exigir(abs(dif) < .005, paste("No reconcilia", variable, "por", grupo))
    }
  }
  exigir(abs(tail(r$pareto$acumulado, 1) - 100) < 1e-8, "Pareto incompleto.")
  exigir(r$escenarios$p95 <= r$escenarios$p99, "Cuantiles inconsistentes.")
  exigir(abs(r$escenarios$esperada[1] - r$anual$costo[r$anual$anio == "2025"]) < .005,
         "El escenario actual no reconcilia con el costo del año base.")
  invisible(TRUE)
}

exportar <- function(r, raiz) {
  guardar <- function(df, nombre) {
    escribir_csv(df, file.path(raiz, "data", "processed", paste0(nombre, ".csv")))
  }
  for (nombre in c("eventos", "exposicion", "mensual", "anual", "canales",
                   "pareto", "controles", "escenarios", "calidad", "tendencia")) {
    guardar(as.data.frame(r[[nombre]]), nombre)
  }
  # Un único objeto serializado. La copia JS evita restricciones de fetch
  # al abrir desde disco. Con HTTP se consume directamente el JSON.
  json <- jsonlite::toJSON(r, auto_unbox = TRUE, digits = 9, na = "null",
                           dataframe = "rows", pretty = FALSE)
  exigir(jsonlite::validate(json), "JSON no válido.")
  lector <- jsonlite::fromJSON(json)
  exigir(nrow(lector$eventos) == r$resumen$incidentes &&
           abs(sum(lector$eventos$costo) - r$resumen$costo) < .005 &&
           abs(sum(lector$eventos$monto) - r$resumen$monto) < .005 &&
           identical(lector$eventos$causa, r$eventos$causa),
         "La serialización de los datos no reconcilia.")
  destino <- file.path(raiz, "web", "data")
  writeLines(enc2utf8(json), file.path(destino, "resultados.json"), useBytes = TRUE)
  writeLines(enc2utf8(paste0("window.DATOS_RIESGO = ", json, ";")),
             file.path(destino, "resultados.js"), useBytes = TRUE)
}

# 6. Orquestación común para Rscript, consola y Quarto --------------------
# Por defecto regenera exclusivamente la extracción sintética del ejercicio.
# Con regenerar = FALSE se releen ambos CSV sin sobrescribir los insumos.
ejecutar <- function(raiz = ".", regenerar = TRUE, semilla = 25042025L) {
  if (!requireNamespace("jsonlite", quietly = TRUE)) {
    stop("Instale jsonlite o restaure las dependencias antes de ejecutar.")
  }
  raiz <- normalizePath(raiz, mustWork = TRUE)
  exigir(file.exists(file.path(raiz, "analysis", "analisis_riesgo_operacional.R")),
         "La raíz indicada no contiene el proyecto.")
  opciones <- options(digits = 15, scipen = 999, OutDec = ".")
  on.exit(options(opciones), add = TRUE)
  for (ruta in c("data/raw", "data/processed", "web/data")) {
    if (!dir.exists(file.path(raiz, ruta))) dir.create(file.path(raiz, ruta), recursive = TRUE)
  }
  bruto <- file.path(raiz, "data", "raw")
  if (regenerar) {
    bases <- generar_bases(semilla)
    escribir_csv(bases$incidentes, file.path(bruto, "incidentes.csv"))
    escribir_csv(bases$exposicion, file.path(bruto, "exposicion.csv"))
  }
  datos <- preparar(leer_csv(file.path(bruto, "incidentes.csv")),
                    leer_csv(file.path(bruto, "exposicion.csv")))
  e <- datos$eventos
  x <- datos$exposicion
  meta <- list(
    version = "1.0", sintetico = TRUE, moneda = "MXN", periodo = "2023-01 / 2025-12",
    semilla = semilla, semilla_mc = semilla + 1L, simulaciones = 20000L,
    base_mc = 2025L, minutos_objetivo = 15L,
    alcance = "Banco ficticio. La información simulada es independiente de BanCoppel."
  )
  r <- list(
    meta = meta, umbrales = umbrales_spei, resumen = indicadores(e, x),
    calidad = datos$calidad, tendencia = tendencia_ajustada(e, x),
    mensual = segmentar(e, x, "mes"), anual = segmentar(e, x, "anio"),
    canales = segmentar(e, x, "canal"), pareto = pareto_costos(e),
    controles = medir_controles(e),
    escenarios = escenarios_anuales(e, meta$simulaciones, meta$semilla_mc),
    eventos = e, exposicion = x
  )
  validar_informe(r)
  exportar(r, raiz)
  invisible(r)
}

if (sys.nframe() == 0L) {
  argumento <- grep("^--file=", commandArgs(FALSE), value = TRUE)
  archivo <- normalizePath(sub("^--file=", "", argumento[1L]), mustWork = TRUE)
  resultado <- ejecutar(dirname(dirname(archivo)))
  cat("Datos sintéticos exportados y validados.\n")
  print(resultado$anual, row.names = FALSE)
  print(resultado$escenarios[c("nombre", "esperada", "p95", "p99", "inesperada")],
        row.names = FALSE)
}
