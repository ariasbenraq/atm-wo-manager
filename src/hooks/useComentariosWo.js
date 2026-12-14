import { useState, useEffect, useCallback, useRef } from 'react'
import { useApp } from '../context/AppContext'
import { cargarPreferencia, guardarPreferencia } from '../lib/preferencias'

export function nombreDePerfil(profile) {
  const completo = [profile?.nombre, profile?.apellido].filter(Boolean).join(' ').trim()
  return completo || String(profile?.full_name || '').trim() || String(profile?.username || '').trim()
}

const CLAVE = 'wo_comentarios'
export const MAX_COMENTARIO = 500
export const MAX_COMENTARIOS_POR_WO = 100

// Cadena de comentarios personales por WO (además de «Mi nota», que no se toca: de ella salen
// «Copiar informe» y los datos de informe). Se guarda en `preferencias_usuario` (solo la ve su dueño)
// y en este dispositivo para uso sin conexión. Va por número de WO, como las notas.
// Forma: { [wo]: [{ id, texto, creado, autor, legajo, editado? }] } en orden cronológico;
// autor y legajo se guardan al comentar (los comentarios antiguos no los tienen).
export function useComentariosWo() {
  const { session, profile } = useApp()
  const userId = session?.user?.id
  const [comentarios, setComentarios] = useState({})
  const actual = useRef({})

  useEffect(() => {
    if (!userId) return
    let activo = true
    cargarPreferencia(userId, CLAVE).then(guardados => {
      if (!activo) return
      const base = guardados && typeof guardados === 'object' ? guardados : {}
      // Lo guardado mientras cargaba tiene prioridad
      actual.current = { ...base, ...actual.current }
      setComentarios(actual.current)
    })
    return () => { activo = false }
  }, [userId])

  const aplicar = useCallback(async (wo, transformar) => {
    if (!userId || !wo) return
    const lista = transformar(actual.current[wo] || [])
    const nuevo = { ...actual.current }
    if (lista.length) nuevo[wo] = lista
    else delete nuevo[wo]
    actual.current = nuevo
    setComentarios(nuevo)
    await guardarPreferencia(userId, CLAVE, nuevo)
  }, [userId])

  const agregarComentario = useCallback((wo, texto) => {
    const limpio = (texto || '').trim().slice(0, MAX_COMENTARIO)
    if (!limpio) return Promise.resolve()
    const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
    return aplicar(wo, lista => [...lista, {
      id,
      texto: limpio,
      creado: new Date().toISOString(),
      autor: nombreDePerfil(profile),
      legajo: String(profile?.legajo || '').replace(/\s+/g, '').toUpperCase(),
    }]
      .slice(-MAX_COMENTARIOS_POR_WO))
  }, [aplicar, profile])

  const editarComentario = useCallback((wo, id, texto) => {
    const limpio = (texto || '').trim().slice(0, MAX_COMENTARIO)
    if (!limpio) return Promise.resolve()
    return aplicar(wo, lista => lista.map(c => (
      c.id === id && c.texto !== limpio
        ? { ...c, texto: limpio, editado: new Date().toISOString() }
        : c
    )))
  }, [aplicar])

  const eliminarComentario = useCallback((wo, id) => aplicar(wo, lista => lista.filter(c => c.id !== id)), [aplicar])

  return { comentarios, agregarComentario, editarComentario, eliminarComentario }
}
