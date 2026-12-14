import { useState } from 'react'
import { Input, Alert } from '@heroui/react'
import { Check } from 'lucide-react'
import AppModal from './ui/AppModal'
import { supabase } from '../lib/supabase'
import { horaAMinutos } from '../lib/date'
import { mesAISO } from '../lib/excel'
import { CAMPOS_DETALLE } from '../lib/wosCampos'

// Los campos principales van primero; el resto sigue el orden del detalle
const PRIMEROS = ['wo', 'fecha', 'hora', 'direccion']
const CAMPOS_FORMULARIO = [
  ...PRIMEROS.map(clave => CAMPOS_DETALLE.find(([, campo]) => campo === clave)),
  ...CAMPOS_DETALLE.filter(([, campo]) => !PRIMEROS.includes(campo)),
]

// Valor inicial y tipo de cada input. Si el texto guardado (libre, viene del Excel) no se
// puede representar en un selector de fecha/hora/mes, se edita como texto para no perderlo.
function prepararCampo(campo, valor) {
  const texto = String(valor ?? '')
  if (campo === 'fecha') {
    return { valor: texto, tipo: !texto || /^\d{4}-\d{2}-\d{2}$/.test(texto) ? 'date' : 'text' }
  }
  if (campo === 'hora' || campo === 'hora_pv') {
    if (!texto) return { valor: '', tipo: 'time' }
    const minutos = horaAMinutos(texto)
    // Solo horas sin texto adicional (ej. "9:00 - 11:00" se queda como texto)
    if (minutos === null || !/^\s*\d{1,2}:\d{2}(:\d{2})?\s*([ap]\.?\s*m?\.?)?\s*$/i.test(texto)) {
      return { valor: texto, tipo: 'text' }
    }
    const dos = n => String(n).padStart(2, '0')
    return { valor: `${dos(Math.floor(minutos / 60))}:${dos(minutos % 60)}`, tipo: 'time' }
  }
  if (campo === 'mes') {
    if (!texto) return { valor: '', tipo: 'month' }
    const iso = mesAISO(texto)
    return iso ? { valor: iso.slice(0, 7), tipo: 'month' } : { valor: texto, tipo: 'text' }
  }
  return { valor: texto, tipo: 'text' }
}

export default function EditarWoModal({ wo, onClose, onGuardada }) {
  const [iniciales] = useState(() => Object.fromEntries(
    CAMPOS_FORMULARIO.map(([, campo]) => [campo, prepararCampo(campo, wo[campo])])
  ))
  const [valores, setValores] = useState(() => Object.fromEntries(
    Object.entries(iniciales).map(([campo, { valor }]) => [campo, valor])
  ))
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar() {
    if (!valores.wo.trim()) {
      setError('La WO es obligatoria.')
      return
    }
    if (!valores.fecha) {
      setError('La fecha es obligatoria (distingue repeticiones de la misma WO).')
      return
    }

    // Solo se envían los campos modificados
    const cambios = {}
    for (const [campo, { valor, tipo }] of Object.entries(iniciales)) {
      if (valores[campo] === valor) continue
      const nuevo = valores[campo].trim()
      cambios[campo] = tipo === 'month' && nuevo ? `${nuevo}-01` : nuevo
    }
    if (!Object.keys(cambios).length) {
      onClose()
      return
    }

    setGuardando(true)
    setError(null)
    try {
      const { data, error: errorRemoto } = await supabase
        .from('workorders')
        .update({ ...cambios, updated_at: new Date().toISOString() })
        .eq('id', wo.id)
        .select('*')
        .single()
      if (errorRemoto) throw errorRemoto
      await onGuardada(data)
    } catch (e) {
      setError(e.code === '23505'
        ? 'Ya existe esta WO con la misma fecha.'
        : (e.message || 'No se pudo guardar.'))
      setGuardando(false)
    }
  }

  return (
    <AppModal
      isOpen
      onClose={guardando ? () => {} : onClose}
      isDismissable={false}
      titulo={`Editar WO ${wo.wo}`}
      size="2xl"
      accion={{ label: 'Guardar cambios', onPress: guardar, isLoading: guardando, icon: <Check size={16} /> }}
    >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CAMPOS_FORMULARIO.map(([etiqueta, campo]) => (
              <Input
                key={campo}
                label={etiqueta}
                type={iniciales[campo].tipo}
                value={valores[campo]}
                onValueChange={v => setValores(prev => ({ ...prev, [campo]: v }))}
                isRequired={campo === 'wo' || campo === 'fecha'}
              />
            ))}
          </div>
        
      {error && <Alert color="danger" title="No se pudo guardar" description={error} />}
    </AppModal>
  )
}
