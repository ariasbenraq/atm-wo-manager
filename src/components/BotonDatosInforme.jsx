import { useState, useRef, useEffect } from 'react'
import { ClipboardList, Check, TriangleAlert, Loader2 } from 'lucide-react'
import { copiarTexto } from '../lib/portapapeles'
import { datosInforme, PAUSA_COPIA_MS } from '../lib/datosInforme'

const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))

// Copia uno tras otro Serie, ID, WO y AQR para pegarlos desde el historial del portapapeles
export default function BotonDatosInforme({ wo, nota, className = '' }) {
  const [estado, setEstado] = useState(null) // { tipo: 'copiando' | 'ok' | 'aviso', texto }
  const timer = useRef(null)
  const ocupado = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copiar(e) {
    e.stopPropagation()
    if (ocupado.current) return
    ocupado.current = true
    clearTimeout(timer.current)

    const datos = datosInforme(wo, nota)
    const presentes = datos.filter(d => d.valor)
    const faltan = datos.filter(d => !d.valor).map(d => d.etiqueta)
    let fallo = false
    for (const [i, dato] of presentes.entries()) {
      setEstado({ tipo: 'copiando', texto: `Copiando ${i + 1}/${presentes.length}…` })
      if (i > 0) await esperar(PAUSA_COPIA_MS)
      if (!(await copiarTexto(dato.valor))) { fallo = true; break }
    }

    if (fallo) setEstado({ tipo: 'aviso', texto: 'No se pudo copiar' })
    else if (faltan.length) setEstado({ tipo: 'aviso', texto: `Copiado sin ${faltan.join(', ')}` })
    else setEstado({ tipo: 'ok', texto: 'Datos copiados' })
    ocupado.current = false
    timer.current = setTimeout(() => setEstado(null), 4000)
  }

  const Icono = { copiando: Loader2, ok: Check, aviso: TriangleAlert }[estado?.tipo] || ClipboardList

  return (
    <button
      type="button"
      onClick={copiar}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-default-300 px-3 text-xs font-medium text-primary-700 hover:bg-black/5 active:bg-black/10 dark:hover:bg-white/10 ${className}`}
    >
      <Icono size={14} className={`shrink-0 ${estado?.tipo === 'copiando' ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span aria-live="polite">{estado?.texto || 'Datos de informe'}</span>
    </button>
  )
}
