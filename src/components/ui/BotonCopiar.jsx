import { useState, useRef, useEffect } from 'react'
import { Copy, Check } from 'lucide-react'

async function copiarTexto(texto, contenedor) {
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

export default function BotonCopiar({ etiqueta, valor, className = 'p-1', tamano = 13 }) {
  const [copiado, setCopiado] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  if (!valor) return null

  async function copiar(e) {
    e.stopPropagation()
    // Dentro de un modal el foco queda atrapado: el textarea del fallback debe ir en el diálogo
    const contenedor = e.currentTarget.closest('[role="dialog"]') || document.body
    if (await copiarTexto(String(valor), contenedor)) {
      setCopiado(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopiado(false), 1500)
    }
  }

  return (
    <button
      type="button"
      onClick={copiar}
      aria-label={copiado ? `${etiqueta} copiado` : `Copiar ${etiqueta}`}
      className={`shrink-0 cursor-pointer rounded-full text-default-400 hover:bg-black/5 active:bg-black/10 dark:hover:bg-white/10 ${className}`}
    >
      {copiado ? <Check size={tamano} className="text-green-600" /> : <Copy size={tamano} />}
    </button>
  )
}
