// Campos de una WO (columnas de `workorders`) en el orden en que se muestran en el detalle
export const CAMPOS_DETALLE = [
  ['Año', 'anio'],
  ['Mes', 'mes'],
  ['Cliente', 'cliente'],
  ['N° de Serie', 'serie'],
  ['Modelo', 'modelo'],
  ['Tipo PM', 'tipo_pm'],
  ['Código del Equipo', 'codigo_equipo'],
  ['Nombre del Equipo', 'nombre_equipo'],
  ['Site', 'site'],
  ['Dirección', 'direccion'],
  ['Distrito', 'distrito'],
  ['Provincia', 'provincia'],
  ['Departamento', 'departamento'],
  ['L/P', 'lp'],
  ['Función ATM', 'funcion_atm'],
  ['Horario con PV', 'horario_pv'],
  ['Restricciones / Documentación', 'restricciones'],
  ['Responsable Bóveda', 'responsable_boveda'],
  ['WO', 'wo'],
  ['Fecha', 'fecha'],
  ['Hora', 'hora'],
  ['Hora PV', 'hora_pv'],
  ['Legajo', 'legajo'],
  ['CE', 'ce'],
  ['DNI', 'dni'],
]

export const CAMPOS_COPIABLES = new Set([
  'wo', 'serie', 'modelo', 'codigo_equipo', 'site', 'direccion', 'distrito',
])
