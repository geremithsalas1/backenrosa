import { Router } from 'express'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/auth.js'
import { requirePermiso } from '../middleware/permisos.js'
import { upload } from '../middleware/upload.js'
import { validateDate, validateTime, validateLat, validateLng, parseBoolean, validateTextLength, validateRonda } from '../middleware/validators.js'

const router = Router()
router.use(authenticate)

// —”€—”€—”€ RONDAS —”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€

router.get('/rondas', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*, a.nombre AS area_nombre,
             er.nombre AS estado_nombre
      FROM bdttr_rond r
      LEFT JOIN bdttr_area a ON r.area_id = a.id
      LEFT JOIN bdtma_esta_rond er ON r.estado_id = er.id
      ORDER BY r.created_at DESC
    `)
    // Normalizar campos para compatibilidad con frontend
    const rows = result.rows.map(r => ({
      ...r,
      estado: r.estado_nombre || 'Activa',
    }))
    res.json(rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.get('/rondas/:id', async (req, res) => {
  try {
    const ronda = await pool.query(`
      SELECT r.*, a.nombre AS area_nombre, er.nombre AS estado_nombre
      FROM bdttr_rond r
      LEFT JOIN bdttr_area a ON r.area_id = a.id
      LEFT JOIN bdtma_esta_rond er ON r.estado_id = er.id
      WHERE r.id = $1
    `, [req.params.id])
    if (!ronda.rows[0]) return res.status(404).json({ message: 'No encontrada' })

    const incidencias = await pool.query(`
      SELECT i.*, ti.nombre AS tipo, s.nombre AS severidad_nombre
      FROM bdttr_inci i
      LEFT JOIN bdtma_tipo_inci ti ON i.tipo_id = ti.id
      LEFT JOIN bdtma_seve s ON i.severidad_id = s.id
      WHERE i.ronda_id = $1 ORDER BY i.created_at ASC
    `, [req.params.id])

    const row = { ...ronda.rows[0], estado: ronda.rows[0].estado_nombre || 'Activa' }
    res.json({ ...row, incidencias: incidencias.rows })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.post('/rondas', requirePermiso('rondas', 'write'), upload.single('foto_inicio'), async (req, res) => {
  const record = { ...req.body, usuario_id: req.user.id }
  const error = await validateRonda(record)
  if (error) return res.status(400).json({ message: error })
  const foto_inicio = req.file ? `/uploads/${req.file.filename}` : null
  try {
    const estadoRow = await pool.query(`SELECT id FROM bdtma_esta_rond WHERE nombre = 'Activa'`)
    const result = await pool.query(
      `INSERT INTO bdttr_rond (area_id, vigilante, fecha, hora_inicio, lat_inicio, lng_inicio, foto_inicio, descripcion, estado_id, usuario_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [record.area_id, record.vigilante, record.fecha, record.hora_inicio || null, record.lat_inicio || null, record.lng_inicio || null, foto_inicio, record.descripcion || null, estadoRow.rows[0]?.id, req.user.id]
    )
    res.status(201).json({ ...result.rows[0], estado: 'Activa' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/rondas/:id/finalizar', requirePermiso('rondas', 'write'), upload.single('foto_fin'), async (req, res) => {
  const { observaciones, descripcion, hora_fin, lat_fin, lng_fin } = req.body
  if (hora_fin && !validateTime(hora_fin)) return res.status(400).json({ message: 'Hora de finalización inválida' })
  if (!validateLat(lat_fin) || !validateLng(lng_fin)) return res.status(400).json({ message: 'Coordenadas de finalización inválidas' })
  const foto_fin = req.file ? `/uploads/${req.file.filename}` : null
  try {
    const estadoRow = await pool.query(`SELECT id FROM bdtma_esta_rond WHERE nombre = 'Finalizada'`)
    const { hora_inicio } = (await pool.query(`SELECT hora_inicio FROM bdttr_rond WHERE id = $1`, [req.params.id])).rows[0] || {}
    if (hora_fin && hora_inicio && validateTime(hora_fin) && validateTime(hora_inicio)) {
      const parseMinutes = (time) => {
        const [hour, minute] = time.split(':').map(Number)
        return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null
      }
      const inicioMin = parseMinutes(hora_inicio)
      const finMin = parseMinutes(hora_fin)
      if (inicioMin === null || finMin === null || finMin - inicioMin < 30) {
        return res.status(400).json({ message: 'La hora de fin debe ser al menos 30 minutos después de la hora de inicio' })
      }
    }
    const sets = [`estado_id = $1`]
    const vals = [estadoRow.rows[0]?.id]
    let i = 2
    if (observaciones !== undefined) { sets.push(`observaciones = $${i++}`); vals.push(observaciones) }
    if (descripcion !== undefined)   { sets.push(`descripcion = $${i++}`);   vals.push(descripcion) }
    if (hora_fin !== undefined)      { sets.push(`hora_fin = $${i++}`);      vals.push(hora_fin) }
    if (lat_fin)                     { sets.push(`lat_fin = $${i++}`);       vals.push(lat_fin) }
    if (lng_fin)                     { sets.push(`lng_fin = $${i++}`);       vals.push(lng_fin) }
    if (foto_fin)                    { sets.push(`foto_fin = $${i++}`);      vals.push(foto_fin) }
    vals.push(req.params.id)
    const result = await pool.query(
      `UPDATE bdttr_rond SET ${sets.join(', ')} WHERE id = $${i} RETURNING *`, vals
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrada' })
    res.json({ ...result.rows[0], estado: 'Finalizada' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/rondas/:id', requirePermiso('rondas', 'write'), async (req, res) => {
  const record = req.body
  const error = await validateRonda(record)
  if (error) return res.status(400).json({ message: error })
  try {
    const check = await pool.query(
      `SELECT er.nombre AS estado FROM bdttr_rond r JOIN bdtma_esta_rond er ON r.estado_id = er.id WHERE r.id = $1`,
      [req.params.id]
    )
    if (!check.rows[0]) return res.status(404).json({ message: 'No encontrada' })
    if (check.rows[0].estado === 'Finalizada') return res.status(400).json({ message: 'No se puede editar una ronda finalizada' })
    const result = await pool.query(
      `UPDATE bdttr_rond SET area_id=$1, vigilante=$2, fecha=$3, hora_inicio=$4, lat_inicio=$5, lng_inicio=$6, descripcion=$7
       WHERE id=$8 RETURNING *`,
      [record.area_id, record.vigilante, record.fecha, record.hora_inicio || null, record.lat_inicio || null, record.lng_inicio || null, record.descripcion || null, req.params.id]
    )
    res.json(result.rows[0])
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.delete('/rondas/:id', requirePermiso('rondas', 'delete'), async (req, res) => {
  try {
    await pool.query('DELETE FROM bdttr_rond WHERE id=$1', [req.params.id])
    res.json({ message: 'Ronda eliminada' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

// —”€—”€—”€ INCIDENCIAS —”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€—”€

router.get('/rondas/:id/incidencias', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT i.*, ti.nombre AS tipo, s.nombre AS severidad_nombre
       FROM bdttr_inci i
       LEFT JOIN bdtma_tipo_inci ti ON i.tipo_id = ti.id
       LEFT JOIN bdtma_seve s ON i.severidad_id = s.id
       WHERE i.ronda_id=$1 ORDER BY i.created_at ASC`,
      [req.params.id]
    )
    res.json(result.rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.post('/rondas/:id/incidencias', requirePermiso('rondas', 'write'), upload.single('foto'), async (req, res) => {
  const { tipo, descripcion, latitud, longitud, requiere_intervencion } = req.body
  if (!tipo) return res.status(400).json({ message: 'El tipo es requerido' })
  const necesitaIntervencion = parseBoolean(requiere_intervencion)
  if (necesitaIntervencion && (!descripcion || !descripcion.trim())) return res.status(400).json({ message: 'Descripción obligatoria cuando se requiere intervención' })
  if (!validateLat(latitud) || !validateLng(longitud)) return res.status(400).json({ message: 'Coordenadas inválidas' })
  const foto = req.file ? `/uploads/${req.file.filename}` : null
  try {
    const rondaRow = await pool.query('SELECT 1 FROM bdttr_rond WHERE id = $1', [req.params.id])
    if (!rondaRow.rows[0]) return res.status(404).json({ message: 'Ronda no encontrada' })
    const tipoRow = await pool.query('SELECT id FROM bdtma_tipo_inci WHERE nombre = $1', [tipo])
    if (!tipoRow.rows[0]) return res.status(400).json({ message: 'Tipo de incidencia inválido' })
    const result = await pool.query(
      `INSERT INTO bdttr_inci (ronda_id, tipo_id, descripcion, latitud, longitud, requiere_intervencion, foto)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.params.id, tipoRow.rows[0].id, descripcion || null, latitud || null, longitud || null, necesitaIntervencion, foto]
    )
    res.status(201).json({ ...result.rows[0], tipo })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.put('/incidencias/:id', requirePermiso('rondas', 'write'), upload.single('foto'), async (req, res) => {
  const { tipo, descripcion, latitud, longitud, requiere_intervencion } = req.body
  if (!tipo) return res.status(400).json({ message: 'El tipo es requerido' })
  const necesitaIntervencion = parseBoolean(requiere_intervencion)
  if (necesitaIntervencion && (!descripcion || !descripcion.trim())) return res.status(400).json({ message: 'Descripción obligatoria cuando se requiere intervención' })
  if (!validateLat(latitud) || !validateLng(longitud)) return res.status(400).json({ message: 'Coordenadas inválidas' })
  const foto = req.file ? `/uploads/${req.file.filename}` : undefined
  try {
    const tipoRow = await pool.query('SELECT id FROM bdtma_tipo_inci WHERE nombre = $1', [tipo])
    if (!tipoRow.rows[0]) return res.status(400).json({ message: 'Tipo de incidencia inválido' })
    const sets = ['tipo_id=$1', 'descripcion=$2', 'latitud=$3', 'longitud=$4', 'requiere_intervencion=$5']
    const vals = [tipoRow.rows[0].id, descripcion || null, latitud || null, longitud || null, necesitaIntervencion]
    if (foto) { sets.push(`foto=$${vals.length + 1}`); vals.push(foto) }
    vals.push(req.params.id)
    const result = await pool.query(
      `UPDATE bdttr_inci SET ${sets.join(', ')} WHERE id=$${vals.length} RETURNING *`, vals
    )
    if (!result.rows[0]) return res.status(404).json({ message: 'No encontrada' })
    res.json({ ...result.rows[0], tipo })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.delete('/incidencias/:id', requirePermiso('rondas', 'delete'), async (req, res) => {
  try {
    await pool.query('DELETE FROM bdttr_inci WHERE id=$1', [req.params.id])
    res.json({ message: 'Incidencia eliminada' })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

export default router
