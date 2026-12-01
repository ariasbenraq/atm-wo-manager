// Estilos compartidos por la tarjeta (móvil) y la tabla (escritorio) de WOs

export const CLASES_ESTADO = {
  hoy: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  pasado: 'bg-default-200 text-default-600',
  futuro: 'bg-green-100 text-green-800 dark:bg-green-500/20 dark:text-green-200',
}

export const CHIP_FECHA_HORA = 'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium'

export function clasesEstado(estado) {
  return CLASES_ESTADO[estado] || 'bg-default-100 text-default-700'
}

// Color del ID según el banco (campo `cliente`, comparado sin tildes ni mayúsculas)
const COLORES_BANCO = [
  { patron: /credito|bcp/, clases: 'bg-blue-700 text-white' },
  { patron: /interbank|ibk/, clases: 'bg-green-700 text-white' },
  { patron: /bbva|continental/, clases: 'bg-sky-700 text-white' },
  { patron: /nacion|bn\b/, clases: 'bg-red-600 text-white' },
]

export function clasesBanco(cliente) {
  const texto = String(cliente || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
  return COLORES_BANCO.find(c => c.patron.test(texto))?.clases || null
}
