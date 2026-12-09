import { useState, useEffect, useCallback } from 'react'
import { useApp } from '../context/AppContext'
import { supabase } from '../lib/supabase'
import { leerCacheWos, siteDeWo } from '../lib/wosCache'
import { ordenarWosCatalogo, CAMPOS_CATALOGO_WO } from '../lib/wosCatalogo'
import { db } from '../lib/db'
import { recepcionarPedido, actualizarPedido, mensajeErrorInventario, codigoErrorInventario } from '../lib/inventario'
import { useIsAdmin, usePuedeGestionarWos } from '../hooks/usePermissions'
import { useLegajo } from '../hooks/useLegajo'
import { normalizarLegajo } from '../lib/wosTecnicos'
import { usaKit, KIT_POR_ATM, normalizarPartNumber } from '../lib/kitMantenimiento'
import useMediaQuery from '@mui/material/useMediaQuery'
import { formatearFecha, formatearFechaHora } from '../lib/date'
import OpcionDosLineas from '../components/ui/OpcionDosLineas'
import { LISTA_DOS_LINEAS, CLASE_DOS_LINEAS } from '../components/ui/listaOpciones'
import PersonasPedidos from '../components/pedidos/PersonasPedidos'
import {
  Card, CardBody, CardHeader, Divider,
  Input, Button, Chip, Tabs, Tab,
  Autocomplete, AutocompleteItem,
  Modal, ModalContent, ModalHeader, ModalBody, ModalFooter,
  Alert as HeroAlert, Switch,
} from '@heroui/react'
import {
  ShoppingCart, Plus, Minus, Trash2, X, Check, Package, ClipboardCheck, ChevronRight, ArrowLeft, ArrowRight, PackagePlus, Pencil,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'

function agruparItemsPorPedido(items) {
  const porPedido = new Map()
  for (const item of items || []) {
    const lista = porPedido.get(item.pedido_id) || []
    lista.push(item)
    porPedido.set(item.pedido_id, lista)
  }
  return porPedido
}

const PASOS = ['WO', 'Repuestos', 'Confirmar']

export default function PedidosPage() {
  const { session } = useApp()
  const userId = session?.user?.id
  const esAdminReal = useIsAdmin()
  // Admin o cuenta demo (en memoria): pueden elegir cualquier WO o ingresar sus datos a mano
  const esAdmin = usePuedeGestionarWos()
  const legajoUsuario = useLegajo()

  const [pestana, setPestana] = useState('pedidos')
  const [pedidos, setPedidos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState(null)

  const [repuestos, setRepuestos] = useState([])
  const [wosCatalogo, setWosCatalogo] = useState([])
  const [verTodasWos, setVerTodasWos] = useState(false)
  const [personas, setPersonas] = useState([])

  const movil = useMediaQuery('(max-width:639px)')
  const [nuevoAbierto, setNuevoAbierto] = useState(false)
  const [paso, setPaso] = useState(1)
  const [pedidoEditando, setPedidoEditando] = useState(null) // pedido en edición (null = pedido nuevo)
  const [datosManuales, setDatosManuales] = useState(false)
  const [woCatalogoKey, setWoCatalogoKey] = useState(null)
  const [formWo, setFormWo] = useState('')
  const [formIdAtm, setFormIdAtm] = useState('')
  const [formSite, setFormSite] = useState('')
  const [formModelo, setFormModelo] = useState('')
  const [formDireccion, setFormDireccion] = useState('')
  const [itemsForm, setItemsForm] = useState([])
  const [itemRepuestoId, setItemRepuestoId] = useState('')
  const [itemCantidadStr, setItemCantidadStr] = useState('1')
  const [guardandoPedido, setGuardandoPedido] = useState(false)
  const [catalogosCargando, setCatalogosCargando] = useState(false)

  const [recepcionAbierta, setRecepcionAbierta] = useState(false)
  const [pedidoRecepcion, setPedidoRecepcion] = useState(null)
  const [recepcionPorId, setRecepcionPorId] = useState('ninguno')
  const [entregaPorId, setEntregaPorId] = useState('ninguno')
  const [confirmandoRecepcion, setConfirmandoRecepcion] = useState(false)
  const [errorRecepcion, setErrorRecepcion] = useState(null)

  const [pedidoDetalle, setPedidoDetalle] = useState(null)

  const [eliminando, setEliminando] = useState(null)
  const [eliminandoConfirmado, setEliminandoConfirmado] = useState(false)

  const cargarPedidos = useCallback(async () => {
    setCargando(true)
    try {
      // Cada usuario (admin incluido) ve solo los pedidos creados por él; la RLS también lo impone
      if (!userId) { setCargando(false); return }
      const { data, error } = await supabase
        .from('pedidos')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (error) throw error

      let itemsRemotos = []
      const { data: itemsData, error: errItems } = await supabase
        .from('pedido_items')
        .select('*, repuestos(nombre, part_number)')

      if (!errItems) itemsRemotos = itemsData || []

      const porPedido = agruparItemsPorPedido(itemsRemotos)
      const pedidosConItems = (data || []).map(p => ({
        ...p,
        items: (porPedido.get(p.id) || []).map(i => ({
          id: i.id,
          spare_part_id: i.spare_part_id,
          quantity: i.quantity,
          repuesto: i.repuestos || null,
        })),
      }))

      setPedidos(pedidosConItems)

      await db.pedidos.clear()
      await db.pedidoItems.clear()
      if (pedidosConItems.length) {
        await db.pedidos.bulkAdd(pedidosConItems.map(p => ({
          idRemoto: p.id,
          userId: p.user_id,
          estado: p.estado,
          wo: p.wo || '',
          idAtm: p.id_atm || '',
          site: p.site || '',
          modelo: p.modelo || '',
          direccion: p.direccion || '',
          recepcionadoPorNombre: p.recepcionado_por_nombre || '',
          entregadoPorNombre: p.entregado_por_nombre || '',
          recepcionadoAt: p.recepcionado_at || null,
          creadoEn: p.created_at,
        })))
        const itemsPlanos = pedidosConItems.flatMap(p =>
          p.items.map(i => ({
            idRemoto: i.id,
            pedidoId: p.id,
            sparePartId: i.spare_part_id,
            quantity: i.quantity,
          }))
        )
        if (itemsPlanos.length) await db.pedidoItems.bulkAdd(itemsPlanos)
      }
    } catch {
      try {
        const locales = await db.pedidos.orderBy('localId').reverse().toArray()
        const itemsLocales = await db.pedidoItems.toArray()
        const porPedido = new Map()
        for (const i of itemsLocales) {
          const lista = porPedido.get(i.pedidoId) || []
          lista.push({
            id: i.idRemoto,
            spare_part_id: i.sparePartId,
            quantity: i.quantity,
            repuesto: null,
          })
          porPedido.set(i.pedidoId, lista)
        }
        setPedidos(locales.filter(p => p.userId === userId).map(p => ({
          id: p.idRemoto,
          user_id: p.userId,
          estado: p.estado,
          wo: p.wo || '',
          id_atm: p.idAtm || '',
          site: p.site || '',
          modelo: p.modelo || '',
          direccion: p.direccion || '',
          recepcionado_por_nombre: p.recepcionadoPorNombre || '',
          entregado_por_nombre: p.entregadoPorNombre || '',
          recepcionado_at: p.recepcionadoAt || null,
          items: porPedido.get(p.idRemoto) || [],
        })))
        setMensaje({ color: 'warning', texto: 'Sin conexión. Mostrando los pedidos locales.' })
      } catch { /* silent */ }
    } finally {
      setCargando(false)
    }
  }, [userId])

  useEffect(() => { cargarPedidos() }, [cargarPedidos])

  async function cargarCatalogosNuevo() {
    setCatalogosCargando(true)
    try {
      const [repRes, woRes] = await Promise.all([
        supabase.from('repuestos').select('id, nombre, part_number').order('nombre'),
        supabase
          .from('workorders')
          .select(CAMPOS_CATALOGO_WO),
      ])
      if (repRes.data) setRepuestos(repRes.data)
      if (woRes.data) setWosCatalogo(ordenarWosCatalogo(woRes.data))
      if (repRes.error || woRes.error) throw new Error('parcial')
    } catch {
      if (!repuestos.length) {
        const local = await db.repuestos.toArray()
        setRepuestos(local.map(r => ({
          id: r.idRemoto || r.localId,
          nombre: r.nombre,
          part_number: r.partNumber,
        })))
      }
      if (!wosCatalogo.length) {
        setWosCatalogo(ordenarWosCatalogo(await leerCacheWos()))
      }
    } finally {
      setCatalogosCargando(false)
    }
  }

  async function cargarPersonas() {
    try {
      const { data, error } = await supabase
        .from('pedidos_personas')
        .select('*')
        .order('nombre')
      if (error) throw error
      setPersonas(data || [])
    } catch {
      const local = await db.pedidosPersonas.toArray()
      setPersonas(local.map(p => ({ id: p.idRemoto, nombre: p.nombre, tipo: p.tipo })))
    }
  }

  // Por defecto todos ven solo las WOs de su legajo; el admin puede activar «Ver todas»
  const wosDisponibles = esAdmin && verTodasWos
    ? wosCatalogo
    : wosCatalogo.filter(w => legajoUsuario && normalizarLegajo(w.legajo) === legajoUsuario)

  function abrirNuevo() {
    setPedidoEditando(null)
    setPaso(1)
    setDatosManuales(false)
    setWoCatalogoKey(null)
    setFormWo('')
    setFormIdAtm('')
    setFormSite('')
    setFormModelo('')
    setFormDireccion('')
    setItemsForm([])
    setItemRepuestoId('')
    setItemCantidadStr('1')
    setGuardandoPedido(false)
    setNuevoAbierto(true)
    cargarCatalogosNuevo()
  }

  // Solo pedidos «guardado»: empieza en el paso de repuestos (lo que más se edita)
  function abrirEditar(pedido) {
    if (pedido.estado !== 'guardado') return
    setPedidoDetalle(null)
    setPedidoEditando(pedido)
    setPaso(2)
    setDatosManuales(false)
    setWoCatalogoKey(null)
    setFormWo(pedido.wo || '')
    setFormIdAtm(pedido.id_atm || '')
    setFormSite(pedido.site || '')
    setFormModelo(pedido.modelo || '')
    setFormDireccion(pedido.direccion || '')
    setItemsForm((pedido.items || []).map(i => ({
      spare_part_id: i.spare_part_id,
      nombre: i.repuesto?.nombre || 'Repuesto',
      part_number: i.repuesto?.part_number || '',
      quantity: i.quantity ?? 1,
    })))
    setItemRepuestoId('')
    setItemCantidadStr('1')
    setGuardandoPedido(false)
    setNuevoAbierto(true)
    cargarCatalogosNuevo()
  }

  async function guardarEdicion() {
    if (!pedidoEditando || !itemsForm.length) return
    setGuardandoPedido(true)
    try {
      await actualizarPedido({
        pedidoId: pedidoEditando.id,
        wo: formWo, idAtm: formIdAtm, site: formSite, modelo: formModelo, direccion: formDireccion,
        items: itemsForm.map(i => ({ spare_part_id: i.spare_part_id, quantity: i.quantity })),
      })
      setNuevoAbierto(false)
      setMensaje({ color: 'success', texto: 'Pedido actualizado.' })
      await cargarPedidos()
    } catch (e) {
      const noEditable = codigoErrorInventario(e) === 'PEDIDO_NO_EDITABLE'
      setMensaje({ color: noEditable ? 'warning' : 'danger', texto: mensajeErrorInventario(e, 'No se pudieron guardar los cambios.') })
      if (noEditable) {
        setNuevoAbierto(false)
        await cargarPedidos()
      }
    } finally {
      setGuardandoPedido(false)
    }
  }

  function seleccionarWoCatalogo(woKey) {
    setWoCatalogoKey(woKey)
    const wo = wosCatalogo.find(w => w.wo === woKey)
    if (!wo) return
    setFormWo(wo.wo || '')
    setFormIdAtm(wo.codigo_equipo || '')
    setFormSite(siteDeWo(wo))
    setFormModelo(wo.modelo || '')
    setFormDireccion(wo.direccion || '')
  }

  function agregarItemForm() {
    if (!itemRepuestoId) return
    const repuesto = repuestos.find(r => r.id === itemRepuestoId)
    if (!repuesto) return
    const cantidad = Math.max(1, parseInt(itemCantidadStr, 10) || 1)

    const existente = itemsForm.find(i => i.spare_part_id === itemRepuestoId)
    if (existente) {
      setItemsForm(prev => prev.map(i =>
        i.spare_part_id === itemRepuestoId ? { ...i, quantity: i.quantity + cantidad } : i
      ))
    } else {
      setItemsForm(prev => [...prev, {
        spare_part_id: repuesto.id,
        nombre: repuesto.nombre,
        part_number: repuesto.part_number,
        quantity: cantidad,
      }])
    }
    setItemRepuestoId('')
    setItemCantidadStr('1')
  }

  function cambiarCantidadItem(sparePartId, delta) {
    setItemsForm(prev => prev.map(i =>
      i.spare_part_id === sparePartId ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i
    ))
  }

  // Kit de un ATM de los modelos 6623/6627/6628/6612: 1 filtro + 8 ventosas
  const kitDisponible = KIT_POR_ATM.map(k => ({
    ...k,
    repuesto: repuestos.find(r => normalizarPartNumber(r.part_number) === normalizarPartNumber(k.part_number)) || null,
  }))
  const kitCompleto = kitDisponible.every(k => k.repuesto)

  function agregarKit() {
    setItemsForm(prev => {
      const lista = [...prev]
      for (const k of kitDisponible) {
        if (!k.repuesto) continue
        const idx = lista.findIndex(i => i.spare_part_id === k.repuesto.id)
        if (idx >= 0) lista[idx] = { ...lista[idx], quantity: Math.max(lista[idx].quantity, k.porAtm) }
        else lista.push({ spare_part_id: k.repuesto.id, nombre: k.repuesto.nombre, part_number: k.repuesto.part_number, quantity: k.porAtm })
      }
      return lista
    })
  }

  function quitarItemForm(sparePartId) {
    setItemsForm(prev => prev.filter(i => i.spare_part_id !== sparePartId))
  }

  async function guardarPedido() {
    if (!userId) return
    if (!esAdmin && !formWo.trim()) {
      setMensaje({ color: 'warning', texto: 'Selecciona una WO de tu legajo para crear el pedido.' })
      return
    }
    if (!itemsForm.length) {
      setMensaje({ color: 'warning', texto: 'Agrega al menos un repuesto al pedido.' })
      return
    }

    setGuardandoPedido(true)
    try {
      const { data: pedido, error } = await supabase
        .from('pedidos')
        .insert({
          user_id: userId,
          estado: 'guardado',
          wo: formWo.trim(),
          id_atm: formIdAtm.trim(),
          site: formSite.trim(),
          modelo: formModelo.trim(),
          direccion: formDireccion.trim(),
        })
        .select('*')
        .single()

      if (error) throw error

      const itemsPayload = itemsForm.map(i => ({
        pedido_id: pedido.id,
        spare_part_id: i.spare_part_id,
        quantity: i.quantity,
      }))

      const { data: itemsCreados, error: errItems } = await supabase
        .from('pedido_items')
        .insert(itemsPayload)
        .select('*')

      if (errItems) {
        await supabase.from('pedidos').delete().eq('id', pedido.id)
        throw errItems
      }

      const nuevoPedido = {
        ...pedido,
        items: (itemsCreados || []).map(i => {
          const form = itemsForm.find(f => f.spare_part_id === i.spare_part_id)
          return {
            id: i.id,
            spare_part_id: i.spare_part_id,
            quantity: i.quantity,
            repuesto: form ? { nombre: form.nombre, part_number: form.part_number } : null,
          }
        }),
      }
      setPedidos(prev => [nuevoPedido, ...prev])

      await db.pedidos.add({
        idRemoto: pedido.id,
        userId,
        estado: 'guardado',
        wo: pedido.wo || '',
        idAtm: pedido.id_atm || '',
        site: pedido.site || '',
        modelo: pedido.modelo || '',
        direccion: pedido.direccion || '',
        recepcionadoPorNombre: '',
        entregadoPorNombre: '',
        recepcionadoAt: null,
        creadoEn: pedido.created_at,
      })
      await db.pedidoItems.bulkAdd((itemsCreados || []).map(i => ({
        idRemoto: i.id,
        pedidoId: pedido.id,
        sparePartId: i.spare_part_id,
        quantity: i.quantity,
      })))

      setNuevoAbierto(false)
      setMensaje({ color: 'success', texto: 'Pedido guardado.' })
    } catch (e) {
      setMensaje({ color: 'danger', texto: /PEDIDO_WO_AJENA/.test(e.message || '') ? 'Solo puedes crear pedidos con WOs asignadas a tu legajo.' : (e.message || 'No se pudo guardar el pedido.') })
    } finally {
      setGuardandoPedido(false)
    }
  }

  async function eliminarPedido() {
    if (!eliminando) return
    setEliminandoConfirmado(true)
    try {
      const { error } = await supabase
        .from('pedidos')
        .delete()
        .eq('id', eliminando.id)

      if (error) throw error

      setPedidos(prev => prev.filter(p => p.id !== eliminando.id))

      try {
        await db.pedidos.filter(p => p.idRemoto === eliminando.id).delete()
        await db.pedidoItems.filter(i => i.pedidoId === eliminando.id).delete()
      } catch { /* silent */ }

      setMensaje({ color: 'success', texto: 'Pedido eliminado.' })
      setEliminando(null)
    } catch (e) {
      setMensaje({ color: 'danger', texto: e.message || 'No se pudo eliminar el pedido.' })
    } finally {
      setEliminandoConfirmado(false)
    }
  }

  function abrirRecepcion(pedido) {
    setPedidoRecepcion(pedido)
    setRecepcionPorId('ninguno')
    setEntregaPorId('ninguno')
    setErrorRecepcion(null)
    setRecepcionAbierta(true)
    cargarPersonas()
  }

  async function confirmarRecepcion() {
    const pedido = pedidoRecepcion
    if (!pedido?.items?.length) {
      setErrorRecepcion('El pedido no tiene items.')
      return
    }

    setConfirmandoRecepcion(true)
    setErrorRecepcion(null)

    try {
      // Ingreso al almacén, lista "Uso de repuestos" y cambio de estado en una sola operación
      const resultado = await recepcionarPedido({
        pedidoId: pedido.id,
        recepcionadoPorId: recepcionPorId === 'ninguno' ? null : recepcionPorId,
        entregadoPorId: entregaPorId === 'ninguno' ? null : entregaPorId,
      })
      const { lista, item_count: itemCount, recepcionado_at: recepcionadoAt } = resultado
      const recepcionadoPorNombre = resultado.recepcionado_por_nombre || ''
      const entregadoPorNombre = resultado.entregado_por_nombre || ''

      await db.sparePartLists.add({
        idRemoto: lista.id,
        userId: lista.user_id,
        name: lista.name,
        site: lista.site || '',
        workOrder: lista.work_order || '',
        itemCount,
        inventorySynced: false,
        inventorySyncedAt: null,
        creadoEn: lista.created_at,
      })

      await db.pedidos.filter(p => p.idRemoto === pedido.id).modify({
        estado: 'recepcionado',
        recepcionadoPorNombre,
        entregadoPorNombre,
        recepcionadoAt,
      })

      setPedidos(prev => prev.map(p => p.id === pedido.id
        ? {
            ...p,
            estado: 'recepcionado',
            recepcionado_por_nombre: recepcionadoPorNombre,
            entregado_por_nombre: entregadoPorNombre,
            recepcionado_at: recepcionadoAt,
          }
        : p
      ))

      setRecepcionAbierta(false)
      setPedidoRecepcion(null)
      setMensaje({
        color: 'success',
        texto: `Pedido recepcionado: inventario actualizado y lista "${lista.name}" creada.`,
      })
    } catch (e) {
      if (codigoErrorInventario(e) === 'PEDIDO_YA_RECEPCIONADO') {
        setRecepcionAbierta(false)
        setPedidoRecepcion(null)
        setMensaje({ color: 'warning', texto: mensajeErrorInventario(e) })
        cargarPedidos()
        return
      }
      setErrorRecepcion(mensajeErrorInventario(e, 'Ocurrió un error durante la recepción. No se aplicó ningún cambio.'))
    } finally {
      setConfirmandoRecepcion(false)
    }
  }

  function totalUnidades(pedido) {
    return (pedido.items || []).reduce((suma, i) => suma + (i.quantity ?? 1), 0)
  }

  return (
    <div className="space-y-4">
      {mensaje && (
        <HeroAlert
          color={mensaje.color}
          title="Pedidos"
          description={mensaje.texto}
          onClose={() => setMensaje(null)}
        />
      )}

      <PageHeader icon={ShoppingCart} title="Pedidos" subtitle="Pedidos de repuestos por WO: crea, edita y recepciona" />

      <Tabs selectedKey={pestana} onSelectionChange={setPestana} aria-label="Secciones de pedidos">
        <Tab key="pedidos" title="Pedidos">
          <div className="pt-3">
            <Card shadow="sm">
              <CardHeader className="flex items-center justify-between gap-3 pb-0">
                <div className="flex items-center gap-2">
                  <ShoppingCart size={18} className="text-default-400" />
                  <p className="text-sm font-semibold">Pedidos</p>
                  <span className="text-xs text-default-400">({pedidos.length})</span>
                </div>
                <Button size="sm" color="primary" variant="flat" startContent={<Plus size={16} />} onPress={abrirNuevo}>
                  Nuevo pedido
                </Button>
              </CardHeader>
              <Divider className="mt-3" />
              <CardBody>
                {cargando ? (
                  <p className="text-sm text-default-400 py-4 text-center">Cargando pedidos...</p>
                ) : pedidos.length === 0 ? (
                  <p className="text-sm text-default-400 py-4 text-center">
                    No hay pedidos. Crea uno con repuestos y datos del WO (del catálogo o manuales).
                  </p>
                ) : (
                  <ul className="divide-y divide-default-100">
                    {pedidos.map(pedido => (
                      <li key={pedido.id} className="py-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            onClick={() => setPedidoDetalle(pedido)}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-default-900">
                                {pedido.wo || `Pedido ${String(pedido.id).slice(0, 8)}`}
                              </p>
                              <Chip
                                size="sm"
                                variant="flat"
                                color={pedido.estado === 'recepcionado' ? 'success' : 'warning'}
                              >
                                {pedido.estado === 'recepcionado' ? 'Recepcionado' : 'Guardado'}
                              </Chip>
                            </div>
                            <p className="text-xs text-default-500 mt-0.5">
                              {[
                                pedido.id_atm && `ID: ${pedido.id_atm}`,
                                pedido.site && `Site: ${pedido.site}`,
                                pedido.modelo && `Modelo: ${pedido.modelo}`,
                                `${(pedido.items || []).length} repuestos · ${totalUnidades(pedido)} uds.`,
                              ].filter(Boolean).join(' · ')}
                            </p>
                            {pedido.estado === 'recepcionado' && (
                              <p className="text-xs text-default-400 mt-0.5">
                                {[
                                  pedido.recepcionado_por_nombre && `Recibió: ${pedido.recepcionado_por_nombre}`,
                                  pedido.entregado_por_nombre && `Entregó: ${pedido.entregado_por_nombre}`,
                                  pedido.recepcionado_at && formatearFechaHora(pedido.recepcionado_at),
                                ].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </button>
                          <div className="flex shrink-0 flex-wrap items-center gap-1 sm:justify-end">
                            {pedido.estado === 'guardado' && (
                              <Button
                                size="sm"
                                variant="flat"
                                startContent={<Pencil size={15} />}
                                onPress={() => abrirEditar(pedido)}
                              >
                                Editar
                              </Button>
                            )}
                            {pedido.estado === 'guardado' && (
                              <Button
                                size="sm"
                                color="success"
                                variant="flat"
                                startContent={<ClipboardCheck size={15} />}
                                onPress={() => abrirRecepcion(pedido)}
                              >
                                Recepcionar
                              </Button>
                            )}
                            {pedido.estado === 'guardado' && (
                              <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                color="danger"
                                aria-label="Eliminar pedido"
                                onPress={() => setEliminando(pedido)}
                              >
                                <Trash2 size={15} />
                              </Button>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>
        </Tab>

        {esAdminReal && (
          <Tab key="personas" title="Personas">
            <div className="pt-3">
              <PersonasPedidos />
            </div>
          </Tab>
        )}
      </Tabs>

      {/* Modal: nuevo pedido */}
      <Modal
        isOpen={nuevoAbierto}
        onOpenChange={setNuevoAbierto}
        placement={movil ? 'top' : 'center'}
        size={movil ? 'full' : 'lg'}
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-2">
            {movil && (
              <div className="flex items-center justify-between gap-2">
            {paso === 1 ? (
                  <Button className="min-h-11" variant="flat" onPress={() => setNuevoAbierto(false)} startContent={<X size={16} />}>Cancelar</Button>
                ) : (
                  <Button className="min-h-11" variant="flat" onPress={() => setPaso(p => p - 1)} startContent={<ArrowLeft size={16} />}>Atrás</Button>
                )}
                {paso < 3 ? (
                  <Button className="min-h-11" color="primary" onPress={() => setPaso(p => p + 1)} isDisabled={(paso === 1 && !esAdmin && !formWo.trim()) || (paso === 2 && !itemsForm.length)} endContent={<ArrowRight size={16} />}>
                    Continuar
                  </Button>
                ) : (
                  <Button
                    color="primary"
                    onPress={pedidoEditando ? guardarEdicion : guardarPedido}
                    isLoading={guardandoPedido}
                    isDisabled={!itemsForm.length}
                    startContent={<Check size={16} />}
                  >
                    {pedidoEditando ? 'Guardar cambios' : 'Guardar pedido'}
                  </Button>
                )}
              </div>
            )}
            <span>{pedidoEditando ? `Editar pedido${pedidoEditando.wo ? ` — ${pedidoEditando.wo}` : ''}` : 'Nuevo pedido'}</span>
            <div className="flex items-center gap-2" role="group" aria-label={`Paso ${paso} de ${PASOS.length}: ${PASOS[paso - 1]}`}>
              {PASOS.map((nombre, idx) => (
                <div key={nombre} className="flex flex-1 flex-col gap-1">
                  <span className={`h-1.5 rounded-full ${idx + 1 <= paso ? 'bg-primary' : 'bg-default-200'}`} />
                  <span className={`text-xs font-medium ${idx + 1 === paso ? 'text-primary' : 'text-default-400'}`}>
                    {idx + 1}. {nombre}
                  </span>
                </div>
              ))}
            </div>
          </ModalHeader>
          <ModalBody className="gap-3">
            {paso === 1 && (
              <>
                <Autocomplete
                  {...LISTA_DOS_LINEAS}
                  label="Buscar WO"
                  placeholder="Busca por WO, ID o nombre de equipo"
                  selectedKey={woCatalogoKey}
                  onSelectionChange={key => { seleccionarWoCatalogo(key); setDatosManuales(false) }}
                  isLoading={catalogosCargando}
                  emptyContent={esAdmin && verTodasWos ? 'Sin workorders. Puedes ingresar los datos manualmente.' : (legajoUsuario ? 'No hay workorders asignadas a tu legajo.' : 'Tu perfil no tiene legajo asignado.')}
                >
                  {wosDisponibles.map(w => (
                    <AutocompleteItem key={w.wo} className={CLASE_DOS_LINEAS} textValue={`${w.wo} ${w.codigo_equipo || ''} ${siteDeWo(w)}`}>
                      <OpcionDosLineas
                        principal={w.wo}
                        derecha={w.fecha ? formatearFecha(w.fecha) : ''}
                        secundario={[w.codigo_equipo, siteDeWo(w)].filter(Boolean).join(' · ') || 'Sin ID ni site'}
                      />
                    </AutocompleteItem>
                  ))}
                </Autocomplete>

                {esAdmin && (
                  <Switch size="sm" isSelected={verTodasWos} onValueChange={setVerTodasWos}>
                    <span className="text-sm">Ver WOs de todos los legajos</span>
                  </Switch>
                )}

                {esAdmin && datosManuales ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input label="WO" placeholder="W23456789" value={formWo} onValueChange={setFormWo} />
                    <Input label="ID ATM" placeholder="ID del cajero" value={formIdAtm} onValueChange={setFormIdAtm} />
                    <Input label="Site" placeholder="Nombre del equipo" value={formSite} onValueChange={setFormSite} />
                    <Input label="Modelo" placeholder="Modelo del equipo" value={formModelo} onValueChange={setFormModelo} />
                    <Input label="Dirección" placeholder="Dirección del ATM" value={formDireccion} onValueChange={setFormDireccion} className="sm:col-span-2" />
                  </div>
                ) : formWo || formIdAtm || formSite ? (
                  <div className="rounded-xl border border-default-200 bg-default-50 p-3">
                    <p className="text-base font-semibold text-foreground">{formWo || 'Sin WO'}</p>
                    <dl className="mt-1 space-y-0.5 text-sm text-default-600">
                      {formIdAtm && <div className="flex gap-2"><dt className="w-16 shrink-0 text-default-400">ID</dt><dd>{formIdAtm}</dd></div>}
                      {formSite && <div className="flex gap-2"><dt className="w-16 shrink-0 text-default-400">Site</dt><dd>{formSite}</dd></div>}
                      {formModelo && <div className="flex gap-2"><dt className="w-16 shrink-0 text-default-400">Modelo</dt><dd>{formModelo}</dd></div>}
                      {formDireccion && <div className="flex gap-2"><dt className="w-16 shrink-0 text-default-400">Dirección</dt><dd>{formDireccion}</dd></div>}
                    </dl>
                    {esAdmin && (
                      <Button size="sm" variant="light" className="mt-2 -ml-2" startContent={<Pencil size={14} />} onPress={() => setDatosManuales(true)}>
                        Editar datos
                      </Button>
                    )}
                  </div>
                ) : esAdmin ? (
                  <Button variant="flat" startContent={<Pencil size={16} />} onPress={() => setDatosManuales(true)}>
                    Ingresar datos manualmente
                  </Button>
                ) : null}
                {!esAdmin && !formWo.trim() && (
                  <p className="text-xs text-default-500">Selecciona una de las WOs asignadas a tu legajo para continuar.</p>
                )}
                {esAdmin && !formWo.trim() && (
                  <p className="text-xs text-default-400">Sin WO el pedido no se vincula a una visita (no cuenta en el resumen de Inicio).</p>
                )}
              </>
            )}

            {paso === 2 && (
              <>
                {formWo && <p className="text-xs text-default-500">Pedido para <strong className="text-foreground">{formWo}</strong>{formModelo ? ` · ${formModelo}` : ''}</p>}

                {usaKit(formModelo) && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 p-3">
                    <p className="text-xs text-primary-800">Este modelo usa <strong>1 filtro + 8 ventosas</strong> por visita.</p>
                    <Button
                      size="sm" color="primary" startContent={<PackagePlus size={15} />}
                      onPress={agregarKit} isDisabled={!kitCompleto && !kitDisponible.some(k => k.repuesto)}
                    >
                      Agregar kit
                    </Button>
                  </div>
                )}
                {usaKit(formModelo) && !kitCompleto && (
                  <p className="text-xs text-warning-700">
                    {kitDisponible.filter(k => !k.repuesto).map(k => k.nombre).join(' y ')} no está en el catálogo de repuestos; agrégalo allí o búscalo abajo.
                  </p>
                )}

                <Autocomplete
                  {...LISTA_DOS_LINEAS}
                  label="Repuesto"
                  placeholder="Busca por nombre o part number"
                  selectedKey={itemRepuestoId || null}
                  onSelectionChange={key => setItemRepuestoId(key || '')}
                  isLoading={catalogosCargando}
                  emptyContent="Sin repuestos disponibles."
                >
                  {repuestos.map(r => (
                    <AutocompleteItem key={r.id} className={CLASE_DOS_LINEAS} textValue={`${r.nombre} ${r.part_number}`}>
                      <OpcionDosLineas principal={r.nombre} derecha={r.part_number} derechaMono />
                    </AutocompleteItem>
                  ))}
                </Autocomplete>
                <div className="flex items-center gap-2">
                  <Button isIconOnly variant="flat" aria-label="Menos" className="h-11 w-11 min-w-11"
                    onPress={() => setItemCantidadStr(String(Math.max(1, (parseInt(itemCantidadStr, 10) || 1) - 1)))}>
                    <Minus size={16} />
                  </Button>
                  <Input
                    className="w-20" aria-label="Cantidad" type="number" min={1} inputMode="numeric"
                    classNames={{ input: 'text-center' }}
                    value={itemCantidadStr} onValueChange={setItemCantidadStr}
                  />
                  <Button isIconOnly variant="flat" aria-label="Más" className="h-11 w-11 min-w-11"
                    onPress={() => setItemCantidadStr(String((parseInt(itemCantidadStr, 10) || 0) + 1))}>
                    <Plus size={16} />
                  </Button>
                  <Button color="primary" className="ml-auto h-11" startContent={<Plus size={16} />} onPress={agregarItemForm} isDisabled={!itemRepuestoId}>
                    Agregar
                  </Button>
                </div>

                {itemsForm.length > 0 ? (
                  <ul className="divide-y divide-default-100 rounded-lg border border-default-200">
                    {itemsForm.map(item => (
                      <li key={item.spare_part_id} className="flex items-center gap-2 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-default-900">{item.nombre}</p>
                          <p className="font-mono text-xs text-default-400">{item.part_number}</p>
                        </div>
                        <Button isIconOnly size="sm" variant="light" aria-label={`Quitar una unidad de ${item.nombre}`} className="h-9 w-9 min-w-9"
                          isDisabled={item.quantity <= 1} onPress={() => cambiarCantidadItem(item.spare_part_id, -1)}>
                          <Minus size={14} />
                        </Button>
                        <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">{item.quantity}</span>
                        <Button isIconOnly size="sm" variant="light" aria-label={`Agregar una unidad de ${item.nombre}`} className="h-9 w-9 min-w-9"
                          onPress={() => cambiarCantidadItem(item.spare_part_id, 1)}>
                          <Plus size={14} />
                        </Button>
                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Quitar repuesto" className="h-9 w-9 min-w-9"
                          onPress={() => quitarItemForm(item.spare_part_id)}>
                          <X size={15} />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-2 text-center text-sm text-default-400">Aún no agregaste repuestos.</p>
                )}
              </>
            )}

            {paso === 3 && (
              <>
                <div className="rounded-xl border border-default-200 bg-default-50 p-3 text-sm">
                  <p className="font-semibold text-foreground">{formWo || 'Sin WO'}</p>
                  <p className="text-default-500">{[formIdAtm, formSite, formModelo].filter(Boolean).join(' · ') || 'Sin datos del equipo'}</p>
                  {formDireccion && <p className="text-xs text-default-400">{formDireccion}</p>}
                </div>
                <ul className="divide-y divide-default-100 rounded-lg border border-default-200">
                  {itemsForm.map(item => (
                    <li key={item.spare_part_id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-default-900">{item.nombre}</p>
                        <p className="font-mono text-xs text-default-400">{item.part_number}</p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">× {item.quantity}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-right text-xs text-default-500">
                  {itemsForm.length} repuesto{itemsForm.length === 1 ? '' : 's'} · {itemsForm.reduce((n, i) => n + i.quantity, 0)} unidades
                </p>
              </>
            )}
          </ModalBody>
          {!movil && <ModalFooter>
            {paso === 1 ? (
              <Button variant="flat" onPress={() => setNuevoAbierto(false)} startContent={<X size={16} />}>Cancelar</Button>
            ) : (
              <Button variant="flat" onPress={() => setPaso(p => p - 1)} startContent={<ArrowLeft size={16} />}>Atrás</Button>
            )}
            {paso < 3 ? (
              <Button color="primary" onPress={() => setPaso(p => p + 1)} isDisabled={(paso === 1 && !esAdmin && !formWo.trim()) || (paso === 2 && !itemsForm.length)} endContent={<ArrowRight size={16} />}>
                Continuar
              </Button>
            ) : (
              <Button
                color="primary"
                onPress={pedidoEditando ? guardarEdicion : guardarPedido}
                isLoading={guardandoPedido}
                isDisabled={!itemsForm.length}
                startContent={<Check size={16} />}
              >
                {pedidoEditando ? 'Guardar cambios' : 'Guardar pedido'}
              </Button>
            )}
          </ModalFooter>}
        </ModalContent>
      </Modal>

      {/* Modal: recepción */}
      <Modal isOpen={recepcionAbierta} onOpenChange={setRecepcionAbierta} placement="center" size="md">
        <ModalContent>
          <ModalHeader>
            Recepcionar pedido — {pedidoRecepcion?.wo || String(pedidoRecepcion?.id || '').slice(0, 8)}
          </ModalHeader>
          <ModalBody className="gap-3">
            <p className="text-sm text-default-600">
              Al confirmar, todo el pedido ingresará al inventario personal del almacén y se creará la lista{' '}
              <strong>Uso de repuestos - {pedidoRecepcion?.wo || String(pedidoRecepcion?.id || '').slice(0, 8)}</strong>.
            </p>

            <ul className="divide-y divide-default-100 rounded-lg border border-default-200">
              {(pedidoRecepcion?.items || []).map(item => (
                <li key={item.id || item.spare_part_id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm text-default-900 truncate">{item.repuesto?.nombre || '—'}</p>
                    <p className="text-xs text-default-400">{item.repuesto?.part_number || ''}</p>
                  </div>
                  <Chip size="sm" variant="flat">{item.quantity ?? 1} uds.</Chip>
                </li>
              ))}
            </ul>

            <Autocomplete
              label="Quién recepcionó la llamada/pedido (opcional)"
              placeholder="Seleccionar persona"
              selectedKey={recepcionPorId}
              onSelectionChange={key => setRecepcionPorId(key || 'ninguno')}
              emptyContent="Sin personas de recepción. Gestiónalas en la pestaña Personas (admin)."
            >
              <AutocompleteItem key="ninguno" textValue="Sin asignar">— Sin asignar —</AutocompleteItem>
              {personas.filter(p => p.tipo === 'recepcion').map(p => (
                <AutocompleteItem key={p.id} textValue={p.nombre}>
                  {p.nombre}
                </AutocompleteItem>
              ))}
            </Autocomplete>

            <Autocomplete
              label="Motorizado que entregó el pedido (opcional)"
              placeholder="Seleccionar motorizado"
              selectedKey={entregaPorId}
              onSelectionChange={key => setEntregaPorId(key || 'ninguno')}
              emptyContent="Sin motorizados. Gestiónalos en la pestaña Personas (admin)."
            >
              <AutocompleteItem key="ninguno" textValue="Sin asignar">— Sin asignar —</AutocompleteItem>
              {personas.filter(p => p.tipo === 'entrega').map(p => (
                <AutocompleteItem key={p.id} textValue={p.nombre}>
                  {p.nombre}
                </AutocompleteItem>
              ))}
            </Autocomplete>

            <Input
              label="Fecha y hora de recepción"
              value={formatearFechaHora(new Date().toISOString())}
              isReadOnly
              description="Se registra al confirmar la recepción."
            />

            {errorRecepcion && (
              <HeroAlert color="danger" title="Error en la recepción" description={errorRecepcion} />
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => setRecepcionAbierta(false)} startContent={<X size={16} />}>
              Cancelar
            </Button>
            <Button
              color="success"
              onPress={confirmarRecepcion}
              isLoading={confirmandoRecepcion}
              startContent={<ClipboardCheck size={16} />}
            >
              Confirmar recepción
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Modal: detalle */}
      <Modal isOpen={Boolean(pedidoDetalle)} onOpenChange={setPedidoDetalle} placement="center" size="md">
        <ModalContent>
          <ModalHeader>
            Detalle del pedido — {pedidoDetalle?.wo || String(pedidoDetalle?.id || '').slice(0, 8)}
          </ModalHeader>
          <ModalBody className="gap-3">
            <div className="space-y-1 text-sm">
              <p><span className="text-default-400">WO:</span> {pedidoDetalle?.wo || '—'}</p>
              <p><span className="text-default-400">ID ATM:</span> {pedidoDetalle?.id_atm || '—'}</p>
              <p><span className="text-default-400">Site:</span> {pedidoDetalle?.site || '—'}</p>
              <p><span className="text-default-400">Modelo:</span> {pedidoDetalle?.modelo || '—'}</p>
              <p><span className="text-default-400">Dirección:</span> {pedidoDetalle?.direccion || '—'}</p>
              <p>
                <span className="text-default-400">Estado:</span>{' '}
                <Chip size="sm" variant="flat" color={pedidoDetalle?.estado === 'recepcionado' ? 'success' : 'warning'}>
                  {pedidoDetalle?.estado === 'recepcionado' ? 'Recepcionado' : 'Guardado'}
                </Chip>
              </p>
              {pedidoDetalle?.estado === 'recepcionado' && (
                <>
                  <p><span className="text-default-400">Recibió:</span> {pedidoDetalle?.recepcionado_por_nombre || '—'}</p>
                  <p><span className="text-default-400">Entregó:</span> {pedidoDetalle?.entregado_por_nombre || '—'}</p>
                  <p><span className="text-default-400">Fecha recepción:</span> {formatearFechaHora(pedidoDetalle?.recepcionado_at)}</p>
                </>
              )}
            </div>

            <Divider />

            <p className="text-xs font-semibold uppercase tracking-wide text-default-400">Repuestos</p>
            <ul className="divide-y divide-default-100">
              {(pedidoDetalle?.items || []).map(item => (
                <li key={item.id || item.spare_part_id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0 flex items-center gap-1.5">
                    <ChevronRight size={14} className="text-default-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm text-default-900 truncate">{item.repuesto?.nombre || 'Repuesto'}</p>
                      <p className="text-xs text-default-400">{item.repuesto?.part_number || ''}</p>
                    </div>
                  </div>
                  <Chip size="sm" variant="flat" startContent={<Package size={12} />}>
                    {item.quantity ?? 1}
                  </Chip>
                </li>
              ))}
            </ul>
          </ModalBody>
          <ModalFooter>
            {pedidoDetalle?.estado === 'recepcionado' && (
              <p className="mr-auto text-xs text-default-500">Recepcionado: solo lectura.</p>
            )}
            <Button variant="flat" onPress={() => setPedidoDetalle(null)}>
              Cerrar
            </Button>
            {pedidoDetalle?.estado === 'guardado' && (
              <Button color="primary" startContent={<Pencil size={16} />} onPress={() => abrirEditar(pedidoDetalle)}>
                Editar pedido
              </Button>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Modal: eliminar pedido */}
      <Modal isOpen={Boolean(eliminando)} onOpenChange={() => setEliminando(null)} placement="center" size="sm">
        <ModalContent>
          <ModalHeader>Eliminar pedido</ModalHeader>
          <ModalBody>
            <p className="text-sm">
              ¿Eliminar el pedido <strong>{eliminando?.wo || String(eliminando?.id || '').slice(0, 8)}</strong> y todos sus items? Solo se pueden eliminar pedidos guardados.
            </p>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={() => setEliminando(null)}>
              Cancelar
            </Button>
            <Button color="danger" onPress={eliminarPedido} isLoading={eliminandoConfirmado}>
              Eliminar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  )
}
