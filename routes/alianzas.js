import { Router } from 'express'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/auth.js'
import { requirePermiso } from '../middleware/permisos.js'
import { validateDate, validateEmail, validateTextLength } from '../middleware/validators.js'

const router = Router()
router.use(authenticate)

const calcEstado = (fecha_fin) => {
  if (!fecha_fin) return 'Activa'
  return new Date(fecha_fin) < new Date() ? 'Vencida' : 'Activa'
}

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT a.*, ta.nombre AS tipo_nombre
      FROM bdtma_alia a
      LEFT JOIN bdtma_tipo_alia ta ON a.tipo_id = ta.id
      ORDER BY a.created_at DESC
    `)
    const rows = result.rows.map(r => ({ ...r, tipo: r.tipo_nombre || r.tipo, estado: calcEstado(r.fecha_fin) }))
    res.json(rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM bdtma_alia WHERE id=$1', [req.params.id])
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrada' })
    res.json({ ...result.rows[0], estado: calcEstado(result.rows[0].fecha_fin) })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.post('/', requirePermiso('alianzas', 'write'), async (req, res) => {
  const { organizacion, tipo, contacto, email, fecha_inicio, fecha_fin, descripcion, acuerdos, compromisos, recursos_aportados } = req.body
  if (!organizacion || !organizacion.trim()) return res.status(400).json({ message: 'La organización es requerida' })
  if (email && !validateEmail(email)) return res.status(400).json({ message: 'Correo de contacto inválido' })
  if (fecha_inicio && !validateDate(fecha_inicio)) return res.status(400).json({ message: 'Fecha de inicio inválida' })
  if (fecha_fin && !validateDate(fecha_fin)) return res.status(400).json({ message: 'Fecha de fin inválida' })
  if (fecha_inicio && fecha_fin) {
    const inicio = new Date(fecha_inicio)
    const fin = new Date(fecha_fin)
    if (fin < inicio) return res.status(400).json({ message: 'La fecha de fin no puede ser anterior a la fecha de inicio' })
    const maxFin = new Date(inicio)
    maxFin.setFullYear(maxFin.getFullYear() + 10)
    if (fin > maxFin) return res.status(400).json({ message: 'La fecha de fin no puede ser mayor a 10 años después de la fecha de inicio' })
  }
  if (!validateTextLength(organizacion, 150)) return res.status(400).json({ message: 'El nombre de la organización no puede exceder 150 caracteres' })
  if (!validateTextLength(descripcion, 1000)) return res.status(400).json({ message: 'La descripción no puede exceder 1000 caracteres' })
  try {
    const tipoRow = tipo ? await pool.query('SELECT id FROM bdtma_tipo_alia WHERE nombre = $1', [tipo]) : { rows: [] }
    const estado = calcEstado(fecha_fin)
    const result = await pool.query(
      `INSERT INTO bdtma_alia (organizacion, tipo_id, contacto, email, fecha_inicio, fecha_fin, descripcion, acuerdos, compromisos, recursos_aportados, estado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [organizacion, tipoRow.rows[0]?.id || null, contacto, email, fecha_inicio || null, fecha_fin || null, descripcion, acuerdos, compromisos, recursos_aportados, estado]
    )
    res.status(201).json({ ...result.rows[0], tipo, estado })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/:id', requirePermiso('alianzas', 'write'), async (req, res) => {
  const { organizacion, tipo, contacto, email, fecha_inicio, fecha_fin, descripcion, acuerdos, compromisos, recursos_aportados } = req.body
  if (!organizacion || !organizacion.trim()) return res.status(400).json({ message: 'La organización es requerida' })
  if (email && !validateEmail(email)) return res.status(400).json({ message: 'Correo de contacto inválido' })
  if (fecha_inicio && !validateDate(fecha_inicio)) return res.status(400).json({ message: 'Fecha de inicio inválida' })
  if (fecha_fin && !validateDate(fecha_fin)) return res.status(400).json({ message: 'Fecha de fin inválida' })
  if (fecha_inicio && fecha_fin) {
    const inicio = new Date(fecha_inicio)
    const fin = new Date(fecha_fin)
    if (fin < inicio) return res.status(400).json({ message: 'La fecha de fin no puede ser anterior a la fecha de inicio' })
    const maxFin = new Date(inicio)
    maxFin.setFullYear(maxFin.getFullYear() + 10)
    if (fin > maxFin) return res.status(400).json({ message: 'La fecha de fin no puede ser mayor a 10 años después de la fecha de inicio' })
  }
  if (!validateTextLength(organizacion, 150)) return res.status(400).json({ message: 'El nombre de la organización no puede exceder 150 caracteres' })
  if (!validateTextLength(descripcion, 1000)) return res.status(400).json({ message: 'La descripción no puede exceder 1000 caracteres' })
  try {
    const tipoRow = tipo ? await pool.query('SELECT id FROM bdtma_tipo_alia WHERE nombre = $1', [tipo]) : { rows: [] }
    const estado = calcEstado(fecha_fin)
    const result = await pool.query(
      `UPDATE bdtma_alia SET organizacion=$1, tipo_id=$2, contacto=$3, email=$4, fecha_inicio=$5, fecha_fin=$6,
       descripcion=$7, acuerdos=$8, compromisos=$9, recursos_aportados=$10, estado=$11 WHERE id=$12 RETURNING *`,
      [organizacion, tipoRow.rows[0]?.id || null, contacto, email, fecha_inicio || null, fecha_fin || null, descripcion, acuerdos, compromisos, recursos_aportados, estado, req.params.id]
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrada' })
    res.json({ ...result.rows[0], tipo, estado })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.delete('/:id', requirePermiso('alianzas', 'write'), async (req, res) => {
  try {
    await pool.query('DELETE FROM bdtma_alia WHERE id=$1', [req.params.id])
    res.json({ message: 'Eliminada' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

export default router
