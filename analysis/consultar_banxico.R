# Referencia pública aislada del modelo sintético. Desde la raíz del proyecto:
# Rscript analysis/consultar_banxico.R
# Solo con --guardar se sustituye la copia de referencia incluida en el proyecto.

# Las series verifican la escala del volumen y el importe, no la frecuencia de incidentes.
consulta_sie <- function(serie, nodo) {
  url <- sprintf(paste0(
    "https://www.banxico.org.mx/SieInternet/consultaSerieGrafica.do?",
    "s=%s,CF949,%s&versionSerie=LA-MAS-RECIENTE&l=es"), serie, nodo)
  datos <- jsonlite::fromJSON(url, simplifyVector = FALSE)
  stopifnot(identical(datos$serie, serie))
  mes <- vapply(datos$valores, function(f) substr(f[[1]], 1, 7), character(1))
  busqueda <- format(seq(as.Date("2023-01-01"), as.Date("2025-12-01"), by = "month"), "%Y-%m")
  i <- match(busqueda, mes)
  stopifnot(!anyNA(i), !anyDuplicated(mes))
  x <- vapply(datos$valores[i], function(f) as.numeric(f[[2]]), numeric(1))
  stopifnot(all(is.finite(x) & x > 0))
  setNames(x, busqueda)
}
recibidos <- cbind(operaciones = consulta_sie("SF406493", 397),
                   mdp = consulta_sie("SF406492", 396))
print(round(rowsum(recibidos, substr(rownames(recibidos), 1, 4)), 2), digits = 12)
print(round(recibidos["2025-04", ], 2), digits = 12)
referencia <- data.frame(mes = rownames(recibidos),
                         operaciones = recibidos[, "operaciones"],
                         mdp = recibidos[, "mdp"])
archivo <- "data/reference/banxico_cf949_bancoppel.csv"
if ("--guardar" %in% commandArgs(trailingOnly = TRUE)) {
  dir.create(dirname(archivo), recursive = TRUE, showWarnings = FALSE)
  write.csv(referencia, archivo, row.names = FALSE, fileEncoding = "UTF-8")
} else {
  local <- read.csv(archivo, fileEncoding = "UTF-8", row.names = 1)
  stopifnot(isTRUE(all.equal(as.matrix(local), recibidos, tolerance = 1e-10)))
  cat("La serie local coincide con la consulta del SIE.\n")
}
