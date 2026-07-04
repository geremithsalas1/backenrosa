import pool from '../db/pool.js'

export function validateEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export function validatePhone(phone) {
  if (phone === undefined || phone === null || phone === '') return true
  return typeof phone === 'string' && /^[0-9+\-\s]{7,20}$/.test(phone.trim())
}

export function validateLat(lat) {
  if (lat === undefined || lat === null || lat === '') return true
  const n = Number(lat)
  return !Number.isNaN(n) && n >= -90 && n <= 90
}

export function validateLng(lng) {
  if (lng === undefined || lng === null || lng === '') return true
  const n = Number(lng)
  return !Number.isNaN(n) && n >= -180 && n <= 180
}

export function validatePositive(value) {
  if (value === undefined || value === null || value === '') return true
  const n = Number(value)
  return !Number.isNaN(n) && n > 0
}

export function validateNonNegative(value) {
  if (value === undefined || value === null || value === '') return true
  const n = Number(value)
  return !Number.isNaN(n) && n >= 0
}

export function validateDate(value) {
  if (!value) return false
  return !Number.isNaN(Date.parse(value))
}

function parseDate(value) {
  if (!value) return null
  if (value instanceof Date) {
    const date = new Date(value)
    date.setHours(0, 0, 0, 0)
    return date
  }
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (match) {
    const [, year, month, day] = match
    return new Date(Number(year), Number(month) - 1, Number(day))
  }
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return null
  date.setHours(0, 0, 0, 0)
  return date
}

function addMonths(date, months) {
  const result = new Date(date)
  result.setMonth(result.getMonth() + months)
  result.setHours(0, 0, 0, 0)
  return result
}

export function validateTime(value) {
  if (!value) return false
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value)
}

export function validatePassword(password) {
  return typeof password === 'string' && password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password)
}

export function validateTextLength(value, max) {
  if (value === undefined || value === null) return true
  return typeof value === 'string' && value.trim().length <= max
}

export function validateRole(role) {
  return ['admin', 'guardaparque', 'investigador', 'coordinador'].includes(role)
}

export async function existsInTable(table, id) {
  if (!id) return false
  const result = await pool.query(`SELECT 1 FROM ${table} WHERE id = $1`, [id])
  return result.rows.length > 0
}

export function parseBoolean(value) {
  return value === true || value === 'true' || value === '1' || value === 1
}

export async function validateArea(record, id = null) {
  if (!record.nombre || !record.nombre.trim()) return 'El nombre del área es obligatorio'
  if (!validateTextLength(record.nombre, 150)) return 'El nombre del área no puede exceder 150 caracteres'
  if (!validateLat(record.latitud)) return 'Latitud inválida'
  if (!validateLng(record.longitud)) return 'Longitud inválida'
  if (!validatePositive(record.extension)) return 'La extensión debe ser un valor mayor que 0'
  if (!validateTextLength(record.descripcion, 1000)) return 'La descripción no puede exceder 1000 caracteres'
  const duplicate = await pool.query(
    `SELECT 1 FROM bdttr_area WHERE LOWER(nombre)=LOWER($1) AND latitud=$2 AND longitud=$3 AND COALESCE(id,0) <> COALESCE($4,0)`,
    [record.nombre.trim(), record.latitud || null, record.longitud || null, id || 0]
  )
  if (duplicate.rows.length) return 'Ya existe un área con el mismo nombre y coordenadas'
  return null
}

export async function validateFauna(record) {
  if (!record.nombre_comun || !record.nombre_comun.trim()) return 'El nombre común de fauna es obligatorio'
  if (!validateTextLength(record.nombre_comun, 60)) return 'El nombre común no puede exceder 60 caracteres'
  if (record.nombre_cientifico && !validateTextLength(record.nombre_cientifico, 60)) return 'El nombre científico no puede exceder 60 caracteres'
  if (!validateNonNegative(record.poblacion_estimada)) return 'La población estimada debe ser un número mayor o igual a 0'
  if (record.estado_conservacion_id && !(await existsInTable('bdtma_esta_cons', record.estado_conservacion_id))) return 'Estado de conservación inválido'
  if (!validateTextLength(record.descripcion, 1000)) return 'La descripción no puede exceder 1000 caracteres'
  return null
}

export async function validateObservacionFauna(record) {
  if (!record.fauna_id) return 'La especie es obligatoria'
  if (!await existsInTable('bdtma_faun', record.fauna_id)) return 'Especie de fauna no encontrada'
  if (!record.metodo_id) return 'El método de observación es obligatorio'
  if (!await existsInTable('bdtma_meto_obse', record.metodo_id)) return 'Método de observación inválido'
  if (!validateDate(record.fecha)) return 'La fecha es obligatoria y debe ser válida'
  if (new Date(record.fecha) > new Date()) return 'La fecha no puede ser futura'
  if (record.hora && !validateTime(record.hora)) return 'La hora debe tener formato HH:MM'
  if (!validateLat(record.latitud)) return 'Latitud inválida'
  if (!validateLng(record.longitud)) return 'Longitud inválida'
  if (!validateTextLength(record.observacion, 1000)) return 'La observación no puede exceder 1000 caracteres'
  return null
}

export async function validateFlora(record) {
  if (!record.nombre_comun || !record.nombre_comun.trim()) return 'El nombre común de flora es obligatorio'
  if (!validateTextLength(record.nombre_comun, 60)) return 'El nombre común no puede exceder 60 caracteres'
  if (record.nombre_cientifico && !validateTextLength(record.nombre_cientifico, 60)) return 'El nombre científico no puede exceder 60 caracteres'
  if (record.apta_reforestacion && (!record.condiciones_optimas || !record.condiciones_optimas.trim())) return 'Las condiciones óptimas son obligatorias para especies aptas para reforestación'
  if (!validateTextLength(record.condiciones_optimas, 1000)) return 'Las condiciones óptimas no pueden exceder 1000 caracteres'
  if (!validateTextLength(record.descripcion, 1000)) return 'La descripción no puede exceder 1000 caracteres'
  return null
}

export async function validateRonda(record) {
  if (!record.area_id) return 'El área es obligatoria'
  if (!await existsInTable('bdttr_area', record.area_id)) return 'Área no encontrada'
  if (!record.vigilante || !record.vigilante.trim()) return 'El vigilante es obligatorio'
  if (!validateTextLength(record.vigilante, 150)) return 'El nombre del vigilante no puede exceder 150 caracteres'
  if (!validateDate(record.fecha)) return 'La fecha es obligatoria y debe ser válida'
  const fecha = parseDate(record.fecha)
  if (!fecha) return 'La fecha es obligatoria y debe ser válida'
  const hoy = parseDate(new Date().toISOString().split('T')[0])
  if (fecha > hoy) return 'La fecha no puede ser futura'
  if (record.hora_inicio && !validateTime(record.hora_inicio)) return 'La hora de inicio debe tener formato HH:MM'
  if (record.hora_fin && !validateTime(record.hora_fin)) return 'La hora de fin debe tener formato HH:MM'
  if (record.lat_inicio !== undefined && !validateLat(record.lat_inicio)) return 'Latitud de inicio inválida'
  if (record.lng_inicio !== undefined && !validateLng(record.lng_inicio)) return 'Longitud de inicio inválida'
  if (record.lat_fin !== undefined && !validateLat(record.lat_fin)) return 'Latitud de fin inválida'
  if (record.lng_fin !== undefined && !validateLng(record.lng_fin)) return 'Longitud de fin inválida'
  if (!validateTextLength(record.descripcion, 1000)) return 'La descripción no puede exceder 1000 caracteres'
  return null
}

export async function validateIncendio(record) {
  if (!validateLat(record.latitud)) return 'Latitud inválida'
  if (!validateLng(record.longitud)) return 'Longitud inválida'
  if (record.hectareas_afectadas !== undefined && !validateNonNegative(record.hectareas_afectadas)) return 'Las hectáreas deben ser mayor o igual a 0'
  if (record.fecha && !validateDate(record.fecha)) return 'La fecha debe ser válida'
  if (record.fecha && new Date(record.fecha) > new Date()) return 'La fecha no puede ser futura'
  if (record.fecha_deteccion && !validateDate(record.fecha_deteccion)) return 'La fecha de detección debe ser válida'
  if (record.fecha_deteccion && new Date(record.fecha_deteccion) > new Date()) return 'La fecha de detección no puede ser futura'
  if (record.fecha && record.fecha_deteccion && new Date(record.fecha_deteccion) < new Date(record.fecha)) return 'La fecha de detección no puede ser anterior a la fecha del incendio'
  if (record.hora && !validateTime(record.hora)) return 'La hora debe tener formato HH:MM'
  if (!validateTextLength(record.descripcion, 1000)) return 'La descripción no puede exceder 1000 caracteres'
  return null
}

export async function validateReforestacion(record) {
  if (!record.nombre_proyecto || !record.nombre_proyecto.trim()) return 'El nombre del proyecto es obligatorio'
  if (!validateTextLength(record.nombre_proyecto, 200)) return 'El nombre del proyecto no puede exceder 200 caracteres'
  if (!record.cantidad || !validatePositive(record.cantidad)) return 'La cantidad debe ser mayor a 0'
  if (record.fecha && !validateDate(record.fecha)) return 'La fecha debe ser válida'
  if (record.fecha) {
    const fecha = parseDate(record.fecha)
    const hoy = parseDate(new Date().toISOString().split('T')[0])
    const maxFecha = addMonths(hoy, 2)
    if (!fecha) return 'La fecha debe ser válida'
    if (fecha < hoy) return 'La fecha no puede ser anterior a hoy'
    if (fecha > maxFecha) return 'La fecha no puede ser mayor a dos meses desde hoy'
    if (fecha.getTime() === hoy.getTime() && record.estado === 'Programada') return 'En la fecha actual el estado debe ser En proceso'
  }
  if (!validateTextLength(record.descripcion, 1000)) return 'La descripción no puede exceder 1000 caracteres'
  return null
}