import { ChevronRight, StickyNote } from 'lucide-react'
import SectionCard from './ui/SectionCard'
import BotonCopiar from './ui/BotonCopiar'
import BotonDatosInforme from './BotonDatosInforme'
import BotonCopiarInforme from './BotonCopiarInforme'
import { formatearFecha } from '../lib/date'
import { siteDeWo } from '../lib/wosCache'
import { CHIP_FECHA_HORA, clasesEstado, clasesBanco } from '../lib/wosEstilos'

const COLUMNAS = [
  ['Fecha y hora', 'w-32'],
  ['WO', 'w-44'],
  ['ID', 'hidden w-40 xl:table-cell'],
  ['Site', ''],
  ['Modelo / Serie', 'w-40 xl:w-48'],
  ['Técnico', 'hidden w-48 xl:table-cell'],
]

function Tecnico({ tecnico, grupo, legajo }) {
  return (
    <>
      <p className="truncate font-medium" title={tecnico || undefined}>{tecnico || 'Sin nombre'}</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-1">
        {grupo && <span className="rounded-md border border-default-300 px-1.5 py-0.5 text-xs font-medium text-default-700">{grupo}</span>}
        {legajo && <span className="rounded-md bg-default-100 px-1.5 py-0.5 font-mono text-xs text-default-700 dark:bg-white/10">{legajo}</span>}
      </div>
    </>
  )
}

function Copiable({ etiqueta, valor, className = '', clasesValor = '' }) {
  return (
    <div className={`flex min-w-0 items-center gap-0.5 ${className}`}>
      <span className={`min-w-0 truncate ${clasesValor}`} title={valor || undefined}>{valor || '—'}</span>
      <BotonCopiar etiqueta={etiqueta} valor={valor} className="p-1.5" />
    </div>
  )
}

// Vista de escritorio de la lista de WOs. `filas`: [{ wo, estadoFecha, tecnico, fondo, grupo, nota }]
export default function WosTabla({ filas, onAbrir }) {
  return (
    <SectionCard padding="none" className="overflow-x-auto">
      <table className="w-full min-w-[44rem] table-fixed text-left text-sm" aria-label="Órdenes de trabajo">
        <thead>
          <tr className="border-b border-default-200 bg-default-100">
            {COLUMNAS.map(([titulo, ancho]) => (
              <th key={titulo} scope="col" className={`px-3 py-2.5 text-xs font-medium uppercase tracking-wide text-default-600 ${ancho}`}>
                {titulo}
              </th>
            ))}
            <th scope="col" className="w-12"><span className="sr-only">Detalle</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-default-200">
          {filas.map(({ wo, estadoFecha, tecnico, fondo = '', grupo, nota }) => {
            const banco = clasesBanco(wo.cliente)
            const id = (
              <Copiable
                etiqueta="ID"
                valor={wo.codigo_equipo}
                clasesValor={banco && wo.codigo_equipo ? `rounded-md px-2 py-0.5 ${banco}` : ''}
              />
            )
            const ubicacion = [wo.distrito, wo.direccion].filter(Boolean).join(' · ')
            return (
              <tr
                key={wo.id}
                onClick={() => onAbrir(wo)}
                className={`cursor-pointer transition hover:brightness-95 dark:hover:brightness-125 ${fondo}`}
              >
                <td className="px-3 py-2.5">
                  <div className="flex flex-col items-start gap-1">
                    {wo.fecha && <span className={`${CHIP_FECHA_HORA} ${clasesEstado(estadoFecha)}`}>{formatearFecha(wo.fecha)}</span>}
                    {wo.hora && <span className={`${CHIP_FECHA_HORA} ${clasesEstado(estadoFecha)}`}>{wo.hora}</span>}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <Copiable etiqueta="WO" valor={wo.wo} clasesValor="font-semibold" />
                  {nota && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary-700">
                      <StickyNote size={14} aria-hidden="true" /> Con nota
                    </span>
                  )}
                  <BotonDatosInforme wo={wo} nota={nota} className="mt-1 min-h-8 w-full" />
                  <BotonCopiarInforme nota={nota} className="mt-1 min-h-8 w-full" />
                  {/* En pantallas sin columna «ID», va debajo de la WO */}
                  <div className="mt-1 xl:hidden">{id}</div>
                </td>
                <td className="hidden px-3 py-2.5 xl:table-cell">{id}</td>
                <td className="px-3 py-2.5">
                  <Copiable etiqueta="Site" valor={siteDeWo(wo)} />
                  {ubicacion && <p className="truncate text-xs text-default-500" title={ubicacion}>{ubicacion}</p>}
                  {/* En pantallas sin columna «Técnico», va debajo del site */}
                  <div className="mt-1 text-xs xl:hidden">
                    <Tecnico tecnico={tecnico} grupo={grupo} legajo={wo.legajo} />
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <Copiable etiqueta="Modelo" valor={wo.modelo} />
                  <Copiable etiqueta="Serie" valor={wo.serie} className="text-xs text-default-600" />
                </td>
                <td className="hidden px-3 py-2.5 xl:table-cell">
                  <Tecnico tecnico={tecnico} grupo={grupo} legajo={wo.legajo} />
                </td>
                <td className="pr-2 text-right">
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); onAbrir(wo) }}
                    className="cursor-pointer rounded-md p-2 text-primary-700 hover:bg-black/5 dark:hover:bg-white/10"
                    aria-label={`Ver detalle de la WO ${wo.wo}`}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </SectionCard>
  )
}
