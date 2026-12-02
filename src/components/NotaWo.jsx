import { useState } from 'react'
import { Textarea, Button } from '@heroui/react'
import { StickyNote } from 'lucide-react'
import { MAX_NOTA } from '../hooks/useNotasWo'

// Comentario personal y opcional de una WO (estado del ATM / pendientes para la próxima visita)
export default function NotaWo({ wo, nota, onGuardar }) {
  const guardada = nota?.texto || ''
  const [texto, setTexto] = useState(guardada)
  const [guardando, setGuardando] = useState(false)
  const [guardadoOk, setGuardadoOk] = useState(false)
  const cambiado = texto.trim() !== guardada

  const guardar = async () => {
    setGuardando(true)
    try {
      await onGuardar(wo, texto)
      setGuardadoOk(true)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="mt-4 border-t border-default-200 pt-3">
      <div className="mb-1.5 flex items-center gap-1.5">
        <StickyNote size={16} className="text-default-500" aria-hidden="true" />
        <h3 className="text-base font-semibold">Mi nota</h3>
        <span className="text-xs text-default-500">(opcional · solo tú la ves)</span>
      </div>
      <Textarea
        aria-label={`Nota personal de la WO ${wo}`}
        placeholder="Cómo quedó el ATM o qué falta revisar en la próxima visita…"
        value={texto}
        onValueChange={v => { setTexto(v.slice(0, MAX_NOTA)); setGuardadoOk(false) }}
        minRows={3}
        maxRows={8}
        variant="bordered"
        radius="lg"
        description={`${texto.length}/${MAX_NOTA}`}
      />
      <div className="mt-2 flex items-center justify-end gap-2">
        {guardadoOk && !cambiado && <span className="text-xs text-success-700" role="status">Nota guardada</span>}
        <Button
          size="sm"
          color="primary"
          className="min-h-11 sm:min-h-8"
          isDisabled={!cambiado}
          isLoading={guardando}
          onPress={guardar}
        >
          {texto.trim() ? 'Guardar nota' : 'Borrar nota'}
        </Button>
      </div>
    </div>
  )
}
