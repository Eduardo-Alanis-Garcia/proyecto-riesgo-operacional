# Ejecutar desde la raíz. Los datos del proyecto se leen y las pruebas escriben en tempdir().
if (.Platform$OS.type == "windows" && !l10n_info()[["UTF-8"]]) {
  invisible(Sys.setlocale("LC_CTYPE", ".UTF-8"))
}
script <- "analysis/analisis_riesgo_operacional.R"
source(script, encoding = "UTF-8")
a <- leer_csv("data/raw/incidentes.csv")
x <- leer_csv("data/raw/exposicion.csv")
limpia <- preparar(a, x)
e <- limpia$eventos
stopifnot(nrow(x) == 108, nrow(e) == nrow(a) - 4, !anyDuplicated(e$id),
          identical(e, leer_csv("data/processed/eventos.csv")) ||
          isTRUE(all.equal(e, leer_csv("data/processed/eventos.csv"))))
fallo <- function(a, x) inherits(try(preparar(a, x), silent = TRUE), "try-error")
stopifnot(
  fallo(within(a, monto[1] <- NA), x),
  fallo(within(a, t_deteccion[1] <- minutos[1] + 1), x),
  fallo(within(a, fecha[1] <- "2025-02-30"), x),
  fallo(within(a, id[2] <- id[1]), x),
  fallo(within(a, canal[1] <- "Otro"), x),
  fallo(within(a, contactos[1] <- operaciones[1] + 1), x),
  fallo(a, x[-1, ]),
  fallo(a, within(x, total[] <- 1)),
  fallo(a, within(x, total[1] <- 0))
)
destino <- tempfile("riesgo-")
dir.create(file.path(destino, "analysis"), recursive = TRUE)
stopifnot(file.copy(script, file.path(destino, script)))
r <- ejecutar(destino)
archivos <- c(list.files("data/raw", full.names = TRUE),
              list.files("data/processed", full.names = TRUE),
              "web/data/resultados.json", "web/data/resultados.js")
huellas <- function() unname(tools::md5sum(file.path(destino, archivos)))
primera <- huellas()
invisible(ejecutar(destino, regenerar = FALSE))
stopifnot(!anyNA(primera), identical(primera, huellas()))
# Tolerancia entre arquitecturas distintas para el ajuste y los importes serializados.
web <- jsonlite::fromJSON("web/data/resultados.json")
stopifnot(isTRUE(all.equal(web$resumen, r$resumen, tolerance = 1e-7)),
          isTRUE(all.equal(web$escenarios, r$escenarios, tolerance = 1e-7)),
          all(abs(r$escenarios$p99 - r$escenarios$esperada - r$escenarios$inesperada) < .01),
          all(abs(r$escenarios$media_simulada - r$escenarios$esperada) <= 6 * r$escenarios$error_mc))
cat("Correcto. Nueve defectos rechazados y dos reproducciones consistentes en carpeta temporal.\n")
