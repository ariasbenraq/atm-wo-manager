import { supabase } from './supabase'
import { normalizarTexto } from './busqueda'
import { normalizarLegajo } from './wosTecnicos'

// Nombre -> clave comparable: sin tildes, minúsculas, solo letras/dígitos separados por espacio.
export function claveNombre(nombre) {
  return normalizarTexto(nombre).replace(/[^a-z0-9]+/g, ' ').trim()
}

// Lee la tabla `legajo` (nombre del CE -> legajo). Lanza error si no se puede leer
// (p. ej. la migración 20261201 aún no se aplicó).
export async function cargarTablaLegajos() {
  const { data, error } = await supabase.from('legajo').select('nombre, nombre_clave, legajo')
  if (error) throw error
  const exactos = new Map()
  for (const f of data || []) {
    const clave = f.nombre_clave || claveNombre(f.nombre)
    const leg = normalizarLegajo(f.legajo)
    if (clave && leg) exactos.set(clave, leg)
  }
  return exactos
}

// Resuelve el legajo de un CE. 1) coincidencia exacta del nombre; 2) si no, coincidencia por
// palabras (el nombre más corto, de 2+ palabras, contenido en el más largo: «Jover Huaman»
// vs «Jover Huaman Quispe»), solo si apunta a un único legajo. Devuelve '' si no hay.
export function resolverLegajo(ce, exactos) {
  const clave = claveNombre(ce)
  if (!clave || !exactos?.size) return ''
  if (exactos.has(clave)) return exactos.get(clave)

  const tokens = new Set(clave.split(' '))
  const candidatos = new Set()
  for (const [otraClave, leg] of exactos) {
    const otros = new Set(otraClave.split(' '))
    const [menor, mayor] = tokens.size <= otros.size ? [tokens, otros] : [otros, tokens]
    if (menor.size >= 2 && [...menor].every(t => mayor.has(t))) candidatos.add(leg)
  }
  return candidatos.size === 1 ? [...candidatos][0] : ''
}
