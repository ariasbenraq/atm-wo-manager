import { useState, useEffect, useCallback, useMemo } from 'react'
import AppModal from '../components/ui/AppModal'
import { useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import { refrescarCacheWos, leerCacheWos, guardarWoEnCache, siteDeWo } from '../lib/wosCache'
import { CAMPOS_DETALLE, CAMPOS_COPIABLES } from '../lib/wosCampos'
import { db } from '../lib/db'
import { formatearFecha, horaAMinutos } from '../lib/date'
import { formatMes } from '../lib/excel'
import { useLegajo } from '../hooks/useLegajo'
import { usePuedeGestionarWos } from '../hooks/usePermissions'
import {
  hoyLima, normalizarLegajo, cargarNombresTecnicos, coincideFiltros, hayFiltros, nombreDeWo,
} from '../lib/wosTecnicos'
import ImportarWosExcel from '../components/ImportarWosExcel'
import WosSkeleton from '../components/WosSkeleton'
import WoCard from '../components/WoCard'
import WosTabla from '../components/WosTabla'
import EditarWoModal from '../components/EditarWoModal'
import BotonCopiar from '../components/ui/BotonCopiar'
import BuscarWoModal from '../components/BuscarWoModal'
import PageHeader from '../components/ui/PageHeader'
import PaletaColores from '../components/PaletaColores'
import { useColoresLegajo } from '../hooks/useColoresLegajo'
import { useVistaWos } from '../hooks/useVistaWos'
import { useNotasWo } from '../hooks/useNotasWo'
import NotaWo from '../components/NotaWo'
import ComentariosWo from '../components/ComentariosWo'
import { useComentariosWo } from '../hooks/useComentariosWo'
import { clasesDeColor, grupoDeLegajo, GRUPOS } from '../lib/coloresTarjeta'
import EmptyState from '../components/ui/EmptyState'
import useMediaQuery from '@mui/material/useMediaQuery'
import {
  Input, Button, Chip, Switch, Select, SelectItem, Pagination,
  Modal, ModalContent, ModalHeader, ModalBody, ModalFooter,
  Alert as HeroAlert,
} from '@heroui/react'
import { Plus, X, Check, FileSpreadsheet, FilePlus2, Search, Headset, Pencil } from 'lucide-react'

const MESES_RETENCION = 6
const ERROR_WO_REPETIDA = 'Ya existe esta WO con la misma fecha. Puedes editarla desde su detalle.'
const DIAS_POSPONER = 7
const CLAVE_LIMPIEZA = 'wos_limpieza_pospuesta'

const CLIENTES_MANUALES = ['Banco de Crédito', 'Interbank', 'BBVA', 'Banco Nación']

const MODELOS_MANUALES = [
  '6623-2000-8200',
  '6627-3000-8200',
  '2062-2050-8608',
  '2004-2000-8600',
  '6623-2051-8200',
  '6627-4000-8200',
  '6626-3000-8600',
  '6627-3050-8200',
  '6683-2000-8607',
]

function compararHora(a, b) {
  const ma = horaAMinutos(a)
  const mb = horaAMinutos(b)
  if (ma === null && mb === null) return 0
  if (ma === null) return 1
  if (mb === null) return -1
  return ma - mb
}

function resumenFiltros(f, nombres, wos) {
  const partes = []
  if (f.texto?.trim()) partes.push(`«${f.texto.trim()}»`)
  if (f.desde || f.hasta) {
    partes.push(f.desde === f.hasta ? formatearFecha(f.desde) : `${f.desde ? formatearFecha(f.desde) : '…'} – ${f.hasta ? formatearFecha(f.hasta) : '…'}`)
  }
  if (f.legajo) {
    const w = wos.find(x => normalizarLegajo(x.legajo) === f.legajo)
    partes.push([w?.legajo, w && nombres[w.user_id]].filter(Boolean).join(' · ') || f.legajo)
  }
  return partes.join(' · ')
}

function fechaEstado(fecha) {
  if (!fecha) return null
  const hoy = hoyLima()
  if (fecha === hoy) return 'hoy'
  return fecha < hoy ? 'pasado' : 'futuro'
}

export default function WosPage() {
  const { session } = useApp()
  const userId = session?.user?.id
  const legajoUsuario = useLegajo()
  // Solo los administradores importan, crean, modifican o eliminan WOs; el resto solo lee
  // Admin o cuenta demo (en memoria): pueden importar, crear y eliminar WOs
  const esAdmin = usePuedeGestionarWos()
  const { colores, cambiar: cambiarColor, restablecer: restablecerColores } = useColoresLegajo()
  const { notas, guardarNota } = useNotasWo()
  const { comentarios, agregarComentario, editarComentario, eliminarComentario } = useComentariosWo()

  const [wos, setWos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState(null)

  const [buscarAbierto, setBuscarAbierto] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const [vista, cambiarVista] = useVistaWos(userId, searchParams.get('filtro') === 'hoy')
  const { seleccion, pagina, tamanoPagina, soloMios, filtroHoy, filtrosBusqueda } = vista
  const [nombres, setNombres] = useState({})

  const movil = useMediaQuery('(max-width:639px)')
  // Desde `lg` (con barra lateral) la lista se muestra como tabla; en pantallas menores, tarjetas
  const escritorio = useMediaQuery('(min-width:1024px)', { noSsr: true })
  const [fabAbierto, setFabAbierto] = useState(false)
  const [importarAbierto, setImportarAbierto] = useState(false)
  const [nuevoAbierto, setNuevoAbierto] = useState(false)
  const [formWo, setFormWo] = useState('')
  const [formCliente, setFormCliente] = useState('')
  const [formId, setFormId] = useState('')
  const [formSerie, setFormSerie] = useState('')
  const [formModelo, setFormModelo] = useState('')
  const [formNombreEquipo, setFormNombreEquipo] = useState('')
  const [formFecha, setFormFecha] = useState('')
  const [formHora, setFormHora] = useState('')
  const [formDireccion, setFormDireccion] = useState('')
  const [errorForm, setErrorForm] = useState(null)
  const [guardando, setGuardando] = useState(false)

  const opcionesCliente = [
    ...new Set([...CLIENTES_MANUALES, ...wos.map(w => w.cliente).filter(Boolean)]),
  ]

  const [detalle, setDetalle] = useState(null)
  const [editando, setEditando] = useState(null)
  const [eliminando, setEliminando] = useState(null)
  const [eliminandoConfirmado, setEliminandoConfirmado] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const data = await refrescarCacheWos()
      setWos(data)
    } catch {
      try {
        setWos(await leerCacheWos())
        setMensaje({ color: 'warning', texto: "Sin conexión. Mostrando las Wo's locales." })
      } catch { /* silent */ }
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    let activo = true
    cargarNombresTecnicos().then(n => { if (activo) setNombres(n) })
    return () => { activo = false }
  }, [wos])

  // WOs propias importadas hace más de 6 meses (candidatas a limpieza)
  const wosAntiguas = useMemo(() => {
    const limite = new Date()
    limite.setMonth(limite.getMonth() - MESES_RETENCION)
    if (!esAdmin) return []
    return wos.filter(w => w.user_id === userId && w.created_at && new Date(w.created_at) < limite)
  }, [wos, userId, esAdmin])

  const [limpiezaPospuesta, setLimpiezaPospuesta] = useState(() => {
    try {
      const t = Number(localStorage.getItem(CLAVE_LIMPIEZA) || 0)
      return Date.now() - t < DIAS_POSPONER * 86400000
    } catch { return false }
  })
  const [limpiezaAbierta, setLimpiezaAbierta] = useState(false)
  const [limpiando, setLimpiando] = useState(false)

  function posponerLimpieza() {
    try { localStorage.setItem(CLAVE_LIMPIEZA, String(Date.now())) } catch { /* sin almacenamiento */ }
    setLimpiezaPospuesta(true)
  }

  async function eliminarAntiguas() {
    if (!esAdmin || !wosAntiguas.length || !userId) return
    setLimpiando(true)
    try {
      const ids = wosAntiguas.map(w => w.id)
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await supabase
          .from('workorders')
          .delete()
          .in('id', ids.slice(i, i + 100))
          .eq('user_id', userId)
        if (error) throw error
      }
      const set = new Set(ids)
      setWos(prev => prev.filter(w => !set.has(w.id)))
      try {
        await db.workorders.filter(w => set.has(w.idRemoto)).delete()
      } catch { /* silent */ }
      setMensaje({ color: 'success', texto: `${ids.length} WO${ids.length === 1 ? '' : 's'} antigua${ids.length === 1 ? '' : 's'} eliminada${ids.length === 1 ? '' : 's'}.` })
      setLimpiezaAbierta(false)
    } catch (e) {
      setMensaje({ color: 'danger', texto: e.message || 'No se pudieron eliminar las WOs antiguas.' })
    } finally {
      setLimpiando(false)
    }
  }

  const wosFiltradas = useMemo(() => {
    let resultado = wos
    if (seleccion) {
      resultado = resultado.filter(w => w.id === seleccion.id)
    }
    const hoy = hoyLima()
    const fechaFiltro = filtroHoy ? hoy : ''
    if (fechaFiltro) {
      resultado = resultado.filter(w => w.fecha === fechaFiltro)
    }
    if (hayFiltros(filtrosBusqueda)) {
      resultado = resultado.filter(w => coincideFiltros(w, filtrosBusqueda, nombres))
    }
    if (soloMios) {
      const mio = normalizarLegajo(legajoUsuario)
      resultado = resultado.filter(w => normalizarLegajo(w.legajo) === mio)
    }
    // Hoy y lo más próximo hacia el futuro (fecha y hora ascendente); las pasadas al final, de la más reciente a la más antigua
    return [...resultado].sort((a, b) => {
      const fa = String(a.fecha || '')
      const fb = String(b.fecha || '')
      const pasadaA = fa < hoy
      const pasadaB = fb < hoy
      if (pasadaA !== pasadaB) return pasadaA ? 1 : -1
      const cmpFecha = fa.localeCompare(fb)
      if (cmpFecha !== 0) return pasadaA ? -cmpFecha : cmpFecha
      const cmpHora = compararHora(a.hora, b.hora)
      if (cmpHora !== 0) return cmpHora
      return String(a.wo || '').localeCompare(String(b.wo || ''))
    })
  }, [wos, seleccion, filtroHoy, soloMios, filtrosBusqueda, nombres, legajoUsuario])

  const totalPaginas = Math.max(1, Math.ceil(wosFiltradas.length / tamanoPagina))
  const paginaSegura = Math.min(pagina, totalPaginas)
  const wosPagina = wosFiltradas.slice(
    (paginaSegura - 1) * tamanoPagina,
    paginaSegura * tamanoPagina
  )

  const filasPagina = wosPagina.map(wo => {
    const grupo = grupoDeLegajo(wo.legajo)
    return {
      wo,
      nota: notas[wo.wo]?.texto || '',
      estadoFecha: fechaEstado(wo.fecha),
      tecnico: nombreDeWo(wo, nombres),
      fondo: grupo ? clasesDeColor(colores[grupo]) : undefined,
      grupo: grupo ? GRUPOS.find(g => g.clave === grupo).etiqueta : '',
    }
  })

  // El parámetro ya quedó aplicado: se quita para que al recargar mande lo que elija el usuario
  useEffect(() => {
    if (searchParams.has('filtro')) setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  function abrirNuevo() {
    setFormWo('')
    setFormCliente('')
    setFormId('')
    setFormSerie('')
    setFormModelo('')
    setFormNombreEquipo('')
    setFormFecha('')
    setFormHora('')
    setFormDireccion('')
    setErrorForm(null)
    setGuardando(false)
    setNuevoAbierto(true)
  }

  async function guardarManual() {
    const wo = formWo.trim()
    const fecha = formFecha
    const hora = formHora
    const direccion = formDireccion.trim()
    if (!wo) {
      setErrorForm('La WO es obligatoria.')
      return
    }
    if (!fecha) {
      setErrorForm('La fecha es obligatoria (distingue repeticiones de la misma WO).')
      return
    }
    if (!hora) {
      setErrorForm('La hora es obligatoria.')
      return
    }
    if (!direccion) {
      setErrorForm('La dirección es obligatoria.')
      return
    }
    if (!userId || !esAdmin) return
    if (!legajoUsuario) {
      setErrorForm('Tu perfil no tiene legajo. Pide al administrador que te lo asigne.')
      return
    }

    // La base solo impide repetir (usuario, WO, fecha); aquí se revisan también las de otros usuarios
    if (wos.some(w => String(w.wo || '').trim().toUpperCase() === wo.toUpperCase() && w.fecha === fecha)) {
      setErrorForm(ERROR_WO_REPETIDA)
      return
    }

    setGuardando(true)
    setErrorForm(null)
    try {
      const payload = {
        user_id: userId,
        wo,
        fecha,
        hora,
        direccion,
        cliente: formCliente.trim(),
        codigo_equipo: formId.trim(),
        serie: formSerie.trim(),
        modelo: formModelo.trim(),
        nombre_equipo: formNombreEquipo.trim(),
        legajo: legajoUsuario,
        updated_at: new Date().toISOString(),
      }

      const { data, error } = await supabase
        .from('workorders')
        .insert(payload)
        .select('*')
        .single()

      if (error) throw error

      // El orden de la lista lo aplica wosFiltradas
      setWos(prev => [data, ...prev])

      await guardarWoEnCache(data)

      setNuevoAbierto(false)
      setMensaje({ color: 'success', texto: `WO ${data.wo} guardada.` })
    } catch (e) {
      if (e.code === '23505') {
        setErrorForm(ERROR_WO_REPETIDA)
      } else {
        setErrorForm(e.message || 'No se pudo guardar.')
      }
    } finally {
      setGuardando(false)
    }
  }

  async function eliminarWo() {
    if (!esAdmin || !eliminando) return
    setEliminandoConfirmado(true)
    try {
      const { error } = await supabase
        .from('workorders')
        .delete()
        .eq('id', eliminando.id)

      if (error) throw error

      setWos(prev => prev.filter(w => w.id !== eliminando.id))

      try {
        await db.workorders.filter(w => w.idRemoto === eliminando.id).delete()
      } catch { /* silent */ }

      setMensaje({ color: 'success', texto: 'WO eliminada.' })
      setEliminando(null)
    } catch (e) {
      setMensaje({ color: 'danger', texto: e.message || 'No se pudo eliminar.' })
    } finally {
      setEliminandoConfirmado(false)
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader icon={Headset} title="Wo's" subtitle="Órdenes de trabajo asignadas" />

      {mensaje && (
        <HeroAlert
          color={mensaje.color}
          title="Wo's"
          description={mensaje.texto}
          onClose={() => setMensaje(null)}
          className="mb-3"
        />
      )}

      {esAdmin && !legajoUsuario && (
        <HeroAlert
          color="warning"
          title="Sin legajo asignado"
          description="Tu perfil no tiene legajo todavía. Pide al administrador que lo asigne para importar o crear WOs."
          className="mb-3"
        />
      )}

      {wosAntiguas.length > 0 && !limpiezaPospuesta && (
        <HeroAlert
          color="warning"
          title="WOs antiguas"
          description={`Tienes ${wosAntiguas.length} WO${wosAntiguas.length === 1 ? '' : 's'} importada${wosAntiguas.length === 1 ? '' : 's'} hace más de ${MESES_RETENCION} meses.`}
          className="mb-3"
          endContent={
            <div className="flex gap-1">
              <Button size="sm" variant="light" onPress={posponerLimpieza}>Más tarde</Button>
              <Button size="sm" color="warning" variant="flat" onPress={() => setLimpiezaAbierta(true)}>Revisar</Button>
            </div>
          }
        />
      )}

      <div className="sticky top-14 z-20 -mx-4 bg-background px-4 pb-2 pt-1 md:-mx-6 md:px-6">
        <div className="flex items-center gap-1.5 pb-1">
          {seleccion && (
            <Chip color="primary" className="shrink-0" onClose={() => cambiarVista({ seleccion: null })}>
              {seleccion.wo}
            </Chip>
          )}
          {hayFiltros(filtrosBusqueda) && (
            <Chip color="primary" className="min-w-0" onClose={() => cambiarVista({ filtrosBusqueda: null })}>
              {resumenFiltros(filtrosBusqueda, nombres, wos)}
            </Chip>
          )}
          <span className="ml-auto shrink-0 text-xs text-default-500">{wosFiltradas.length} resultados</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Switch size="sm" isSelected={soloMios} onValueChange={v => cambiarVista({ soloMios: v })}>
            Asignados a mí
          </Switch>
          <Switch size="sm" isSelected={filtroHoy} onValueChange={v => cambiarVista({ filtroHoy: v })}>
            Work orders de hoy
          </Switch>
          <div className="ml-auto">
            <PaletaColores colores={colores} onCambiar={cambiarColor} onRestablecer={restablecerColores} />
          </div>
        </div>
      </div>

      {cargando ? (
        <WosSkeleton filas={6} className="pt-3" />
      ) : wosPagina.length === 0 ? (
        <EmptyState icon={Headset}>
          {seleccion || filtroHoy || soloMios || hayFiltros(filtrosBusqueda)
            ? 'Sin WOs para este filtro.'
            : (esAdmin ? 'No hay workorders. Toca + para importar un Excel o crear una.' : 'No hay workorders disponibles para tu legajo.')}
        </EmptyState>
      ) : (
        escritorio ? (
          <WosTabla filas={filasPagina} onAbrir={setDetalle} />
        ) : (
          <div>
            {filasPagina.map(({ wo, ...fila }) => (
              <WoCard key={wo.id} wo={wo} {...fila} onClick={() => setDetalle(wo)} />
            ))}
          </div>
        )
      )}

      {totalPaginas > 1 && (
        <div className="flex justify-center pt-3">
          <Pagination
            total={totalPaginas}
            page={paginaSegura}
            onChange={n => cambiarVista({ pagina: n })}
            size="sm"
            showControls
          />
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="text-xs text-default-500">Por página</span>
        <Select
          className="w-24"
          aria-label="Resultados por página"
          selectedKeys={[String(tamanoPagina)]}
          onSelectionChange={keys => cambiarVista({ tamanoPagina: Number(Array.from(keys)[0]) || 10 })}
        >
          <SelectItem key="10">10</SelectItem>
          <SelectItem key="20">20</SelectItem>
        </Select>
      </div>

      {fabAbierto && (
        <div className="fixed inset-0 z-20" onClick={() => setFabAbierto(false)} aria-hidden="true" />
      )}
      <div className="fixed bottom-20 right-4 z-30 flex flex-col items-end gap-3 lg:bottom-4">
        {fabAbierto && (
          <>
            <Button
              radius="full" className="bg-content1 font-medium text-foreground shadow-lg"
              startContent={<Search size={18} />}
              onPress={() => { setFabAbierto(false); setBuscarAbierto(true) }}
            >
              Buscar WO
            </Button>
            {esAdmin && (
              <>
                <Button
                  radius="full" className="bg-content1 font-medium text-foreground shadow-lg"
                  startContent={<FileSpreadsheet size={18} />}
                  onPress={() => { setFabAbierto(false); setImportarAbierto(true) }}
                >
                  Importar Excel
                </Button>
                <Button
                  radius="full" className="bg-content1 font-medium text-foreground shadow-lg"
                  startContent={<FilePlus2 size={18} />}
                  onPress={() => { setFabAbierto(false); abrirNuevo() }}
                >
                  Nueva WO
                </Button>
              </>
            )}
          </>
        )}
        <Button
          isIconOnly color="primary" radius="full" className="h-14 w-14 shadow-lg"
          aria-label={fabAbierto ? 'Cerrar acciones' : 'Abrir acciones'}
          aria-expanded={fabAbierto}
          onPress={() => setFabAbierto(v => !v)}
        >
          <Plus size={24} className={`transition-transform ${fabAbierto ? 'rotate-45' : ''}`} />
        </Button>
      </div>

      <BuscarWoModal
        isOpen={buscarAbierto}
        onClose={() => setBuscarAbierto(false)}
        nombres={nombres}
        filtrosIniciales={filtrosBusqueda}
        onSeleccionar={item => cambiarVista({
          seleccion: { id: item.id, wo: item.wo },
          filtrosBusqueda: null,
          filtroHoy: false,
          soloMios: false,
        })}
        onAplicar={filtros => cambiarVista({
          seleccion: null,
          filtroHoy: false,
          soloMios: false,
          filtrosBusqueda: filtros,
        })}
      />

      <ImportarWosExcel
        isOpen={importarAbierto}
        onClose={() => setImportarAbierto(false)}
        userId={userId}
        onImportado={cargar}
      />

      {/* Detalle de la WO */}
      <Modal
        isOpen={Boolean(detalle)}
        onOpenChange={abierto => !abierto && setDetalle(null)}
        placement={movil ? 'bottom' : 'center'}
        size="lg"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-0.5">
            <span className="text-lg">{detalle?.wo}</span>
            <span className="text-xs font-normal text-default-500">
              {formatearFecha(detalle?.fecha)}
              {detalle?.tipo_pm ? ` · ${detalle.tipo_pm}` : ''}
            </span>
          </ModalHeader>
          <ModalBody>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
              {detalle && CAMPOS_DETALLE.map(([etiqueta, campo]) => {
                const valor = campo === 'fecha' ? formatearFecha(detalle.fecha)
                  : campo === 'mes' ? (detalle.mes && formatMes(detalle.mes))
                    : campo === 'site' ? siteDeWo(detalle)
                      : detalle[campo]
                if (!valor) return null
                return (
                  <div key={campo}>
                    <dt className="text-xs text-default-500">{etiqueta}</dt>
                    <dd className="flex items-start gap-1 text-sm text-foreground">
                      <span className="min-w-0 break-words">{valor}</span>
                      {CAMPOS_COPIABLES.has(campo) && (
                        <BotonCopiar etiqueta={etiqueta} valor={valor} className="-my-1.5 p-2" tamano={16} />
                      )}
                    </dd>
                  </div>
                )
              })}
            </dl>
            {detalle && (
              <>
                <NotaWo key={detalle.wo} wo={detalle.wo} nota={notas[detalle.wo]} onGuardar={guardarNota} />
                <ComentariosWo
                  key={`c-${detalle.wo}`}
                  wo={detalle.wo}
                  lista={comentarios[detalle.wo]}
                  onAgregar={agregarComentario}
                  onEditar={editarComentario}
                  onEliminar={eliminarComentario}
                />
              </>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => setDetalle(null)}>Cerrar</Button>
            {esAdmin && (
              <>
                <Button color="danger" variant="flat" onPress={() => { setEliminando(detalle); setDetalle(null) }}>Eliminar</Button>
                <Button color="primary" startContent={<Pencil size={16} />} onPress={() => { setEditando(detalle); setDetalle(null) }}>Editar</Button>
              </>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>

      {editando && esAdmin && (
        <EditarWoModal
          key={editando.id}
          wo={editando}
          onClose={() => { setDetalle(editando); setEditando(null) }}
          onGuardada={async data => {
            setWos(prev => prev.map(w => (w.id === data.id ? data : w)))
            if (seleccion?.id === data.id) {
              cambiarVista({ seleccion: { id: data.id, wo: data.wo }, pagina })
            }
            setEditando(null)
            setDetalle(data)
            try {
              await guardarWoEnCache(data)
            } catch { /* el caché se rehace en la próxima carga */ }
          }}
        />
      )}

      {/* Modal: nueva WO manual (mínimo) */}
      <AppModal
        isOpen={nuevoAbierto}
        onClose={() => setNuevoAbierto(false)}
        titulo="Nueva WO (manual)"
        accion={{ label: '}> Guardar', onPress: guardarManual, isLoading: guardando }} size="md"
      >
            <Input
              label="WO"
              placeholder="Ej. WO12345"
              value={formWo}
              onValueChange={setFormWo}
              isRequired
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Fecha"
                type="date"
                value={formFecha}
                onValueChange={setFormFecha}
                isRequired
              />
              <Input
                label="Hora"
                type="time"
                value={formHora}
                onValueChange={setFormHora}
                isRequired
              />
            </div>
            <Input
              label="Dirección"
              value={formDireccion}
              onValueChange={setFormDireccion}
              isRequired
            />
            <Select
              label="Cliente"
              selectedKeys={formCliente ? [formCliente] : []}
              onSelectionChange={keys => setFormCliente(Array.from(keys)[0] || '')}
              aria-label="Cliente"
            >
              {opcionesCliente.map(cliente => (
                <SelectItem key={cliente}>{cliente}</SelectItem>
              ))}
            </Select>
            <Input
              label="ID"
              placeholder="Ej. C000213"
              value={formId}
              onValueChange={setFormId}
            />
            <Input label="N° de Serie" value={formSerie} onValueChange={setFormSerie} />
            <Select
              label="Modelo"
              selectedKeys={formModelo ? [formModelo] : []}
              onSelectionChange={keys => setFormModelo(Array.from(keys)[0] || '')}
              aria-label="Modelo"
            >
              {MODELOS_MANUALES.map(modelo => (
                <SelectItem key={modelo}>{modelo}</SelectItem>
              ))}
            </Select>
            <Input
              label="Nombre de Agencia"
              value={formNombreEquipo}
              onValueChange={setFormNombreEquipo}
            />
            <p className="text-xs text-default-400">
              Legajo asociado: <strong>{legajoUsuario || 'sin asignar'}</strong>. El resto de los datos se puede completar al editar la WO.
            </p>
            {errorForm && (
              <HeroAlert color="danger" title="No se pudo guardar" description={errorForm} />
            )}
          </AppModal>

      {/* Modal: limpieza de WOs antiguas */}
      <Modal isOpen={limpiezaAbierta} onOpenChange={setLimpiezaAbierta} placement="center" size="sm" scrollBehavior="inside">
        <ModalContent>
          <ModalHeader>Eliminar WOs antiguas</ModalHeader>
          <ModalBody>
            <p className="text-sm">
              Se eliminarán <strong>{wosAntiguas.length}</strong> WO{wosAntiguas.length === 1 ? '' : 's'} propia{wosAntiguas.length === 1 ? '' : 's'} importada{wosAntiguas.length === 1 ? '' : 's'} hace más de {MESES_RETENCION} meses. No se puede deshacer.
            </p>
            <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs text-default-500">
              {wosAntiguas.slice(0, 50).map(w => (
                <li key={w.id}>{w.wo} · {formatearFecha(w.fecha)}</li>
              ))}
              {wosAntiguas.length > 50 && <li>… y {wosAntiguas.length - 50} más</li>}
            </ul>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => setLimpiezaAbierta(false)}>Cancelar</Button>
            <Button color="danger" onPress={eliminarAntiguas} isLoading={limpiando}>Eliminar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Modal: eliminar */}
      <Modal isOpen={Boolean(eliminando)} onOpenChange={() => setEliminando(null)} placement="center" size="sm">
        <ModalContent>
          <ModalHeader>Eliminar WO</ModalHeader>
          <ModalBody>
            <p className="text-sm">
              ¿Eliminar la WO <strong>{eliminando?.wo}</strong> del {formatearFecha(eliminando?.fecha)}?
            </p>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => setEliminando(null)}>
              Cancelar
            </Button>
            <Button color="danger" onPress={eliminarWo} isLoading={eliminandoConfirmado}>
              Eliminar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  )
}
