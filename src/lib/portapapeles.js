// Copia texto al portapapeles. `contenedor` es donde va el textarea del fallback (dentro de un modal, el diálogo)
export async function copiarTexto(texto, contenedor = document.body) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // Fallback para contextos sin Clipboard API (http, webviews antiguos)
    try {
      const area = document.createElement('textarea')
      area.value = texto
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      contenedor.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      contenedor.removeChild(area)
      return ok
    } catch {
      return false
    }
  }
}
