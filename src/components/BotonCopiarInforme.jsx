import { useState, useRef, useEffect } from 'react'
import { FileText, Check, TriangleAlert } from 'lucide-react'
import { copiarTexto } from '../lib/portapapeles'

// Copia completa la nota («Mi nota») de la WO. Sin nota no se muestra
export default function BotonCopiarInforme({ nota, className = '' }) {
  const [estado, setEstado] = useState(null) // 'ok' | 'error'
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  if (!nota) return null

  async function copiar(e) {
    e.stopPropagation()
    clearTimeout(timer.current)
    setEstado(await copiarTexto(nota) ? 'ok' : 'error')
    timer.current = setTimeout(() => setEstado(null), 2500)
  }

  const Icono = { ok: Check, error: TriangleAlert }[estado] || FileText

  return (
    <button
      type="button"
      onClick={copiar}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-default-300 px-3 text-xs font-medium text-primary-700 hover:bg-black/5 active:bg-black/10 dark:hover:bg-white/10 ${className}`}
    >
      <Icono size={14} className="shrink-0" aria-hidden="true" />
      <span aria-live="polite">{{ ok: 'Informe copiado', error: 'No se pudo copiar' }[estado] || 'Copiar informe'}</span>
    </button>
  )
}
