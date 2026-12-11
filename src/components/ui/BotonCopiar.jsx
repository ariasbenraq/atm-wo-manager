import { useState, useRef, useEffect } from 'react'
import { Copy, Check } from 'lucide-react'
import { copiarTexto } from '../../lib/portapapeles'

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
