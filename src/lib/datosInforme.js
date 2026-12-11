// Datos para llenar a mano el formulario del informe, desde una WO y su nota personal.

// Pausa entre copias: el teclado de Android puede perder entradas del historial si llegan seguidas
export const PAUSA_COPIA_MS = 700

// Línea de la nota que comienza con «AQR=», hasta el primer punto (o el fin de la línea)
export function extraerAqr(nota) {
  const linea = String(nota || '').match(/^[ \t]*(AQR[ \t]*=[^.\r\n]*)/im)?.[1].trim() || ''
  return linea.split('=')[1]?.trim() ? linea : ''
}

// En el orden en que se copian: el historial del portapapeles los muestra al revés (AQR arriba)
export function datosInforme(wo, nota) {
  return [
    ['Serie', wo.serie],
    ['ID', wo.codigo_equipo],
    ['WO', wo.wo],
    ['AQR', extraerAqr(nota)],
  ].map(([etiqueta, valor]) => ({ etiqueta, valor: String(valor || '').trim() }))
}
