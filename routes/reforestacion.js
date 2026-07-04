import { Router } from 'express'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/auth.js'
import { requirePermiso } from '../middleware/permisos.js'
import { validateReforestacion, validateTextLength, validatePositive, validateDate } from '../middleware/validators.js'

function normalizeEstado(fecha, estado) {
  if (!fecha || !estado) return estado
  const fechaDate = new Date(fecha)
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  fechaDate.setHours(0, 0, 0, 0)
  if (fechaDate.getTime() === hoy.getTime() && estado === 'Programada') return 'En proceso'
  return estado
}

function formatDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function hoyString() {
  return formatDate(new Date())
}

const router = Router()
router.use(authenticate)

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*, a.nombre AS area_nombre,
             f.nombre_comun AS especie_nombre, f.nombre_cientifico AS especie_cientifica,
             er.nombre AS estado
      FROM bdttr_refo r
      LEFT JOIN bdttr_area a ON r.area_id = a.id
      LEFT JOIN bdtma_flor f ON r.flora_id = f.id
      LEFT JOIN bdtma_esta_refo er ON r.estado_id = er.id
      ORDER BY r.created_at DESC
    `)
    res.json(result.rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.get('/especies-aptas', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, nombre_comun, nombre_cientifico FROM bdtma_flor WHERE apta_reforestacion = true ORDER BY nombre_comun`
    )
    res.json(result.rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*, a.nombre AS area_nombre, f.nombre_comun AS especie_nombre, er.nombre AS estado
      FROM bdttr_refo r
      LEFT JOIN bdttr_area a ON r.area_id = a.id
      LEFT JOIN bdtma_flor f ON r.flora_id = f.id
      LEFT JOIN bdtma_esta_refo er ON r.estado_id = er.id
      WHERE r.id = $1
    `, [req.params.id])
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrado' })
    res.json(result.rows[0])
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.post('/', requirePermiso('reforestacion', 'write'), async (req, res) => {
  let { nombre_proyecto, area_id, flora_id, fecha, cantidad, responsable, zona_incendio, descripcion, estado = 'Programada' } = req.body
  estado = normalizeEstado(fecha, estado)
  const validationError = await validateReforestacion({ nombre_proyecto, cantidad, fecha, descripcion, estado })
  if (validationError) return res.status(400).json({ message: validationError })
  try {
    const estadoRow = await pool.query('SELECT id FROM bdtma_esta_refo WHERE nombre = $1', [estado])
    const result = await pool.query(
      `INSERT INTO bdttr_refo (nombre_proyecto, area_id, flora_id, fecha, cantidad, responsable, zona_incendio, descripcion, estado_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [nombre_proyecto, area_id || null, flora_id || null, fecha || null, cantidad || null, responsable, zona_incendio === true || zona_incendio === 'true', descripcion, estadoRow.rows[0]?.id]
    )
    res.status(201).json({ ...result.rows[0], estado })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/:id', requirePermiso('reforestacion', 'write'), async (req, res) => {
  let { nombre_proyecto, area_id, flora_id, fecha, cantidad, responsable, zona_incendio, descripcion, estado = 'Programada' } = req.body
  if (!nombre_proyecto || !nombre_proyecto.trim()) return res.status(400).json({ message: 'El nombre del proyecto es requerido' })
  if (!validateTextLength(nombre_proyecto, 200)) return res.status(400).json({ message: 'El nombre del proyecto no puede exceder 200 caracteres' })
  if (!validatePositive(cantidad)) return res.status(400).json({ message: 'La cantidad debe ser mayor a 0' })
  if (fecha && !validateDate(fecha)) return res.status(400).json({ message: 'Fecha inválida' })
  estado = normalizeEstado(fecha, estado)
  const validationError = await validateReforestacion({ nombre_proyecto, cantidad, fecha, descripcion, estado })
  if (validationError) return res.status(400).json({ message: validationError })
  try {
    const estadoRow = await pool.query('SELECT id FROM bdtma_esta_refo WHERE nombre = $1', [estado])
    const result = await pool.query(
      `UPDATE bdttr_refo SET nombre_proyecto=$1, area_id=$2, flora_id=$3, fecha=$4, cantidad=$5,
       responsable=$6, zona_incendio=$7, descripcion=$8, estado_id=$9 WHERE id=$10 RETURNING *`,
      [nombre_proyecto, area_id || null, flora_id || null, fecha || null, cantidad || null, responsable, zona_incendio === true || zona_incendio === 'true', descripcion, estadoRow.rows[0]?.id, req.params.id]
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrado' })
    res.json({ ...result.rows[0], estado })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/:id/estado', requirePermiso('reforestacion', 'write'), async (req, res) => {
  const { estado } = req.body
  if (!['En proceso', 'Terminada'].includes(estado)) {
    return res.status(400).json({ message: 'Estado inválido' })
  }
  try {
    const check = await pool.query(
      `SELECT er.nombre AS estado, r.fecha FROM bdttr_refo r
       JOIN bdtma_esta_refo er ON r.estado_id = er.id WHERE r.id = $1`,
      [req.params.id]
    )
    if (!check.rows[0]) return res.status(404).json({ message: 'No encontrado' })
    const actual = check.rows[0].estado
    const fechaProgramada = check.rows[0].fecha
    if (actual === 'Terminada') return res.status(400).json({ message: 'Un proyecto terminado no puede modificarse' })
    if (actual === 'En proceso' && estado === 'En proceso') return res.status(400).json({ message: 'Ya está en proceso' })
    if ((estado === 'En proceso' || estado === 'Terminada') && fechaProgramada) {
      const hoy = new Date()
      hoy.setHours(0, 0, 0, 0)
      const programada = new Date(fechaProgramada)
      programada.setHours(0, 0, 0, 0)
      if (hoy < programada) return res.status(400).json({ message: 'No se puede iniciar o terminar antes de la fecha programada' })
    }
    const estadoRow = await pool.query('SELECT id FROM bdtma_esta_refo WHERE nombre = $1', [estado])
    const now = new Date()
    const extra = estado === 'Terminada' ? ', fecha_terminada = $2' : ''
    const params = estado === 'Terminada'
      ? [estadoRow.rows[0].id, now, req.params.id]
      : [estadoRow.rows[0].id, req.params.id]
    const result = await pool.query(
      `UPDATE bdttr_refo SET estado_id = $1${extra} WHERE id = $${params.length} RETURNING *`,
      params
    )
    res.json({ ...result.rows[0], estado })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.delete('/:id', requirePermiso('reforestacion', 'write'), async (req, res) => {
  try {
    const check = await pool.query(
      `SELECT er.nombre AS estado FROM bdttr_refo r
       JOIN bdtma_esta_refo er ON r.estado_id = er.id WHERE r.id = $1`,
      [req.params.id]
    )
    if (check.rows[0]?.estado === 'Terminada') {
      return res.status(400).json({ message: 'Un proyecto terminado no puede eliminarse' })
    }
    await pool.query('DELETE FROM bdttr_refo WHERE id=$1', [req.params.id])
    res.json({ message: 'Eliminado' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

export default router
