// Datos para llenar a mano el formulario del informe, desde una WO y su nota personal.

// Pausa entre copias: el teclado de Android puede perder entradas del historial si llegan seguidas
export const PAUSA_COPIA_MS = 700

// Desde el último «AQR=» de la nota (puede estar a mitad de línea) hasta el punto final, incluido.
// El punto de un número (00.30) no corta; sin punto, llega hasta el fin de la línea
export function extraerAqr(nota) {
  const aqr = [...String(nota || '').matchAll(/\bAQR[ \t]*=.*?(?:\.(?=\s|$)|$)/gim)].at(-1)?.[0].trim() || ''
  return aqr.replace(/^AQR[ \t]*=/i, '').replace(/\.$/, '').trim() ? aqr : ''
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
