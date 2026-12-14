import { useState } from 'react'
import { Textarea, Button } from '@heroui/react'
import { MessageCircle, Send, Pencil, Trash2, Check, X } from 'lucide-react'
import { MAX_COMENTARIO } from '../hooks/useComentariosWo'

function fechaHora(iso) {
  const f = new Date(iso)
  if (Number.isNaN(f.getTime())) return ''
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(f).replace(',', '')
}

function iniciales(nombre) {
  const letras = String(nombre || '').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('')
  return (letras || 'Tú').toUpperCase()
}

function Comentario({ wo, c, onEditar, onEliminar }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(c.texto)
  const [confirmando, setConfirmando] = useState(false)

  const guardar = async () => {
    await onEditar(wo, c.id, texto)
    setEditando(false)
  }

  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700"
      >
        {iniciales(c.autor)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-default-100 px-3 py-2">
          <div className="mb-0.5 flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="text-sm font-semibold text-foreground">{c.autor || 'Tú'}</span>
            {c.legajo && <span className="font-medium text-default-600">{c.legajo}</span>}
            <time dateTime={c.creado} className="text-default-500">{fechaHora(c.creado)}</time>
            {c.editado && <span className="text-default-500">· editado</span>}
          </div>
          {editando ? (
            <Textarea
              aria-label="Editar comentario"
              value={texto}
              onValueChange={v => setTexto(v.slice(0, MAX_COMENTARIO))}
              minRows={2}
              maxRows={6}
              variant="bordered"
              radius="lg"
              autoFocus
            />
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm text-foreground">{c.texto}</p>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 px-1 text-xs text-default-500">
          {editando ? (
            <>
              <button type="button" onClick={guardar} disabled={!texto.trim()} className="inline-flex min-h-8 items-center gap-1 font-medium text-primary-700 disabled:opacity-50">
                <Check size={12} aria-hidden="true" /> Guardar
              </button>
              <button type="button" onClick={() => { setTexto(c.texto); setEditando(false) }} className="inline-flex min-h-8 items-center gap-1 font-medium">
                <X size={12} aria-hidden="true" /> Cancelar
              </button>
            </>
          ) : confirmando ? (
            <>
              <span>¿Eliminar?</span>
              <button type="button" onClick={() => onEliminar(wo, c.id)} className="min-h-8 font-medium text-danger-700">Sí, eliminar</button>
              <button type="button" onClick={() => setConfirmando(false)} className="min-h-8 font-medium">No</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setEditando(true)} aria-label="Editar comentario" className="inline-flex min-h-8 items-center gap-1 font-medium">
                <Pencil size={12} aria-hidden="true" /> Editar
              </button>
              <button type="button" onClick={() => setConfirmando(true)} aria-label="Eliminar comentario" className="inline-flex min-h-8 items-center gap-1 font-medium">
                <Trash2 size={12} aria-hidden="true" /> Eliminar
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  )
}

// Comentarios adicionales de una WO, en cadena (más antiguo arriba). Son independientes de «Mi nota»:
// no forman parte de «Copiar informe» ni de los datos de informe.
export default function ComentariosWo({ wo, lista = [], onAgregar, onEditar, onEliminar }) {
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async () => {
    if (!texto.trim() || enviando) return
    setEnviando(true)
    try {
      await onAgregar(wo, texto)
      setTexto('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className="mt-4 border-t border-default-200 pt-3" aria-label={`Comentarios de la WO ${wo}`}>
      <div className="mb-2 flex items-center gap-1.5">
        <MessageCircle size={16} className="text-default-500" aria-hidden="true" />
        <h3 className="text-base font-semibold">Comentarios</h3>
        <span className="text-xs text-default-500">(solo tú los ves)</span>
      </div>

      {lista.length > 0 ? (
        <ul className="mb-3 space-y-3">
          {lista.map(c => (
            <Comentario key={c.id} wo={wo} c={c} onEditar={onEditar} onEliminar={onEliminar} />
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-default-500">Aún no hay comentarios. Agrega seguimientos de esta WO.</p>
      )}

      <div className="flex items-end gap-2">
        <Textarea
          aria-label={`Nuevo comentario de la WO ${wo}`}
          placeholder="Escribe un comentario…"
          value={texto}
          onValueChange={v => setTexto(v.slice(0, MAX_COMENTARIO))}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enviar() } }}
          minRows={1}
          maxRows={5}
          variant="bordered"
          radius="lg"
          description={texto ? `${texto.length}/${MAX_COMENTARIO}` : undefined}
        />
        <Button
          isIconOnly
          color="primary"
          aria-label="Publicar comentario"
          className="min-h-11 min-w-11"
          isDisabled={!texto.trim()}
          isLoading={enviando}
          onPress={enviar}
        >
          <Send size={18} aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}
