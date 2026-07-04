import { Router } from 'express'
import pool from '../db/pool.js'
import { authenticate, requireAdmin } from '../middleware/auth.js'
import { requirePermiso } from '../middleware/permisos.js'
import { validateLat, validateLng, validateDate, validateNonNegative, validateTextLength, validateIncendio } from '../middleware/validators.js'

const router = Router()
router.use(authenticate)

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT i.*, a.nombre AS area_nombre,
             ei.nombre AS estado, c.nombre AS causa_nombre, s.nombre AS severidad_nombre
      FROM bdttr_ince i
      LEFT JOIN bdttr_area a ON i.area_id = a.id
      LEFT JOIN bdtma_esta_ince ei ON i.estado_id = ei.id
      LEFT JOIN bdtma_caus_ince c ON i.causa_id = c.id
      LEFT JOIN bdtma_seve s ON i.severidad_id = s.id
      ORDER BY i.created_at DESC
    `)
    res.json(result.rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT i.*, a.nombre AS area_nombre, ei.nombre AS estado
      FROM bdttr_ince i
      LEFT JOIN bdttr_area a ON i.area_id = a.id
      LEFT JOIN bdtma_esta_ince ei ON i.estado_id = ei.id
      WHERE i.id = $1
    `, [req.params.id])
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrado' })
    res.json(result.rows[0])
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.post('/', requirePermiso('incendios', 'write'), async (req, res) => {
  const error = await validateIncendio(req.body)
  if (error) return res.status(400).json({ message: error })
  const { latitud, longitud, area_id, magnitud, hectareas_afectadas, causa_id, descripcion, fecha, hora, fecha_deteccion } = req.body
  if (fecha_deteccion && !validateDate(fecha_deteccion)) return res.status(400).json({ message: 'Fecha de detección inválida' })
  if (fecha && fecha_deteccion && new Date(fecha_deteccion) < new Date(fecha)) return res.status(400).json({ message: 'La fecha de detección no puede ser anterior a la fecha del incendio' })
  try {
    const estadoRow = await pool.query(`SELECT id FROM bdtma_esta_ince WHERE nombre = 'Activo'`)
    const result = await pool.query(
      `INSERT INTO bdttr_ince (latitud, longitud, area_id, magnitud, hectareas_afectadas, causa_id, descripcion, fecha, hora, estado_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [latitud, longitud, area_id || null, magnitud, hectareas_afectadas || null, causa_id || null, descripcion, fecha || null, hora || null, estadoRow.rows[0]?.id]
    )
    res.status(201).json({ ...result.rows[0], estado: 'Activo' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/:id', requirePermiso('incendios', 'write'), async (req, res) => {
  try {
    const check = await pool.query(
      `SELECT ei.nombre AS estado FROM bdttr_ince i JOIN bdtma_esta_ince ei ON i.estado_id = ei.id WHERE i.id=$1`,
      [req.params.id]
    )
    if (!check.rows[0]) return res.status(404).json({ message: 'No encontrado' })
    if (check.rows[0].estado === 'Extinguido') return res.status(400).json({ message: 'Un incendio extinguido no puede modificarse' })
    const { latitud, longitud, area_id, magnitud, hectareas_afectadas, descripcion, fecha, hora, fecha_deteccion } = req.body
    const validationError = await validateIncendio({ latitud, longitud, hectareas_afectadas, descripcion, fecha, hora, fecha_deteccion })
    if (validationError) return res.status(400).json({ message: validationError })
    const result = await pool.query(
      `UPDATE bdttr_ince SET latitud=$1, longitud=$2, area_id=$3, magnitud=$4,
       hectareas_afectadas=$5, descripcion=$6, fecha=$7, hora=$8 WHERE id=$9 RETURNING *`,
      [latitud, longitud, area_id || null, magnitud, hectareas_afectadas || null, descripcion, fecha || null, hora || null, req.params.id]
    )
    res.json(result.rows[0])
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/:id/estado', requirePermiso('incendios', 'write'), async (req, res) => {
  const { estado } = req.body
  if (!['Controlado', 'Extinguido'].includes(estado)) return res.status(400).json({ message: 'Estado inválido' })
  try {
    const check = await pool.query(
      `SELECT ei.nombre AS estado FROM bdttr_ince i JOIN bdtma_esta_ince ei ON i.estado_id = ei.id WHERE i.id=$1`,
      [req.params.id]
    )
    if (!check.rows[0]) return res.status(404).json({ message: 'No encontrado' })
    if (check.rows[0].estado === 'Extinguido') return res.status(400).json({ message: 'Un incendio extinguido no puede modificarse' })
    const estadoRow = await pool.query('SELECT id FROM bdtma_esta_ince WHERE nombre = $1', [estado])
    const now = new Date()
    const extra = estado === 'Controlado'
      ? ', fecha_controlado = $2'
      : ', fecha_controlado = COALESCE(fecha_controlado, $2), fecha_extinguido = $2'
    const result = await pool.query(
      `UPDATE bdttr_ince SET estado_id = $1 ${extra} WHERE id = $3 RETURNING *`,
      [estadoRow.rows[0]?.id, now, req.params.id]
    )
    res.json({ ...result.rows[0], estado })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.delete('/:id', requirePermiso('incendios', 'delete'), async (req, res) => {
  try {
    const check = await pool.query(
      `SELECT ei.nombre AS estado FROM bdttr_ince i JOIN bdtma_esta_ince ei ON i.estado_id = ei.id WHERE i.id=$1`,
      [req.params.id]
    )
    if (check.rows[0]?.estado === 'Extinguido') return res.status(400).json({ message: 'No se puede eliminar un incendio extinguido' })
    await pool.query('DELETE FROM bdttr_ince WHERE id=$1', [req.params.id])
    res.json({ message: 'Incendio eliminado' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

export default router
