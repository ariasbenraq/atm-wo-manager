import { useState, useEffect, useCallback } from 'react'

// Filtros y paginación de la página Wo's, recordados por usuario en este navegador
// (sobreviven a cambiar de página o recargar). El prefijo `pref:<usuario>:` hace que
// salir del modo demo también los borre.
const VISTA_INICIAL = {
  soloMios: false,
  filtroHoy: false,
  filtrosBusqueda: null, // { texto, desde, hasta, legajo }
  seleccion: null, // { id, wo } de la WO elegida en el buscador
  pagina: 1,
  tamanoPagina: 10,
}

function leerVista(clave) {
  if (!clave) return VISTA_INICIAL
  try {
    return { ...VISTA_INICIAL, ...JSON.parse(localStorage.getItem(clave) || '{}') }
  } catch {
    return VISTA_INICIAL
  }
}

// `abrirHoy`: se llegó con /wos?filtro=hoy; muestra las WOs de hoy sin la búsqueda guardada
export function useVistaWos(userId, abrirHoy) {
  const clave = userId ? `pref:${userId}:wos_vista` : null
  const [estado, setEstado] = useState(() => {
    const vista = leerVista(clave)
    return {
      clave,
      vista: abrirHoy
        ? { ...vista, filtroHoy: true, filtrosBusqueda: null, seleccion: null, pagina: 1 }
        : vista,
    }
  })

  // Si el usuario aparece o cambia después del montaje, se carga su vista. Sin sesión
  // (expirada) se conserva la que está en pantalla.
  if (clave && estado.clave !== clave) setEstado({ clave, vista: leerVista(clave) })

  useEffect(() => {
    if (!estado.clave) return
    try {
      localStorage.setItem(estado.clave, JSON.stringify(estado.vista))
    } catch { /* sin almacenamiento disponible */ }
  }, [estado])

  // Cualquier cambio vuelve a la primera página, salvo que indique otra
  const cambiarVista = useCallback(cambios => {
    setEstado(prev => ({ ...prev, vista: { ...prev.vista, pagina: 1, ...cambios } }))
  }, [])

  return [estado.vista, cambiarVista]
}
