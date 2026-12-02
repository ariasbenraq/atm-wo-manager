import { useState, useEffect, useCallback, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { cargarPreferencia, guardarPreferencia } from '../lib/preferencias'

const CLAVE = 'wo_notas'
export const MAX_NOTA = 1000

// Nota personal (opcional) por WO: cómo quedó el ATM o qué quedó pendiente para la próxima visita.
// Se guarda en `preferencias_usuario` (solo la ve su dueño) y en este dispositivo para uso sin conexión.
// Va por número de WO, así se conserva si la WO se reprograma a otra fecha.
export function useNotasWo() {
  const { session } = useApp()
  const userId = session?.user?.id
  const [notas, setNotas] = useState({})
  const actual = useRef({})

  useEffect(() => {
    if (!userId) return
    let activo = true
    cargarPreferencia(userId, CLAVE).then(guardadas => {
      if (!activo) return
      const base = guardadas && typeof guardadas === 'object' ? guardadas : {}
      // Lo guardado mientras cargaba tiene prioridad
      actual.current = { ...base, ...actual.current }
      setNotas(actual.current)
    })
    return () => { activo = false }
  }, [userId])

  // Texto vacío elimina la nota
  const guardarNota = useCallback(async (wo, texto) => {
    if (!userId || !wo) return
    const limpio = (texto || '').trim().slice(0, MAX_NOTA)
    const nuevo = { ...actual.current }
    if (limpio) nuevo[wo] = { texto: limpio, actualizado: new Date().toISOString() }
    else delete nuevo[wo]
    actual.current = nuevo
    setNotas(nuevo)
    await guardarPreferencia(userId, CLAVE, nuevo)
  }, [userId])

  return { notas, guardarNota }
}
