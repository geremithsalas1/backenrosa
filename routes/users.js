import { Router } from 'express'
import bcrypt from 'bcryptjs'
import pool from '../db/pool.js'
import { authenticate, requireAdmin } from '../middleware/auth.js'
import { validateEmail, validatePhone, validatePassword, validateRole, validateTextLength } from '../middleware/validators.js'

const router = Router()
router.use(authenticate)

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.nombres AS name, u.apellidos, u.tipo_documento, u.documento, u.telefono, u.correo AS email,
              u.activo AS active, r.nombre AS role, u.created_at
       FROM bdtus_usua u
       JOIN bdtma_role r ON u.rol_id = r.id
       ORDER BY u.created_at DESC`
    )
    res.json(result.rows)
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.post('/', requireAdmin, async (req, res) => {
  const { name, apellidos, tipo_documento = 'V', documento, telefono, email, password, role = 'guardaparque' } = req.body
  if (!name || !email || !password) return res.status(400).json({ message: 'Nombre, correo y contraseña son obligatorios' })
  if (!validateEmail(email)) return res.status(400).json({ message: 'Correo inválido' })
  if (!validatePassword(password)) return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres y combinar letras y números' })
  if (!validatePhone(telefono)) return res.status(400).json({ message: 'Teléfono inválido' })
  if (!validateRole(role)) return res.status(400).json({ message: 'Rol inválido' })
  if (!validateTextLength(name, 150) || !validateTextLength(apellidos, 150)) return res.status(400).json({ message: 'Nombre o apellidos demasiado largos' })
  if (!['V', 'E'].includes(tipo_documento)) return res.status(400).json({ message: 'Tipo de documento inválido' })
  try {
    const rolRow = await pool.query('SELECT id FROM bdtma_role WHERE nombre = $1', [role])
    if (!rolRow.rows[0]) return res.status(400).json({ message: 'Rol inválido' })
    const hash = await bcrypt.hash(password, 10)
    const result = await pool.query(
      `INSERT INTO bdtus_usua (nombres, apellidos, tipo_documento, documento, telefono, usuario, correo, contrasena, rol_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, nombres AS name, apellidos, tipo_documento, documento, telefono, correo AS email, activo AS active`,
      [name, apellidos || null, tipo_documento, documento || null, telefono || null, email.split('@')[0], email, hash, rolRow.rows[0].id]
    )
    res.status(201).json({ ...result.rows[0], role })
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ message: 'Correo o documento ya registrado' })
    res.status(500).json({ message: err.message })
  }
})

router.put('/:id', requireAdmin, async (req, res) => {
  const { name, apellidos, tipo_documento, documento, telefono, email, password, role, active } = req.body
  if (!name || !email) return res.status(400).json({ message: 'Nombre y correo son obligatorios' })
  if (!validateEmail(email)) return res.status(400).json({ message: 'Correo inválido' })
  if (password && !validatePassword(password)) return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres y combinar letras y números' })
  if (!validatePhone(telefono)) return res.status(400).json({ message: 'Teléfono inválido' })
  if (!validateRole(role)) return res.status(400).json({ message: 'Rol inválido' })
  if (!validateTextLength(name, 150) || !validateTextLength(apellidos, 150)) return res.status(400).json({ message: 'Nombre o apellidos demasiado largos' })
  if (tipo_documento && !['V', 'E'].includes(tipo_documento)) return res.status(400).json({ message: 'Tipo de documento inválido' })
  try {
    const rolRow = await pool.query('SELECT id FROM bdtma_role WHERE nombre = $1', [role])
    if (!rolRow.rows[0]) return res.status(400).json({ message: 'Rol inválido' })
    let query, params
    if (password) {
      const hash = await bcrypt.hash(password, 10)
      query = `UPDATE bdtus_usua SET nombres=$1, apellidos=$2, tipo_documento=$3, documento=$4, telefono=$5, correo=$6, contrasena=$7, rol_id=$8, activo=$9
               WHERE id=$10 RETURNING id, nombres AS name, apellidos, tipo_documento, documento, telefono, correo AS email, activo AS active`
      params = [name, apellidos || null, tipo_documento || 'V', documento || null, telefono || null, email, hash, rolRow.rows[0].id, active, req.params.id]
    } else {
      query = `UPDATE bdtus_usua SET nombres=$1, apellidos=$2, tipo_documento=$3, documento=$4, telefono=$5, correo=$6, rol_id=$7, activo=$8
               WHERE id=$9 RETURNING id, nombres AS name, apellidos, tipo_documento, documento, telefono, correo AS email, activo AS active`
      params = [name, apellidos || null, tipo_documento || 'V', documento || null, telefono || null, email, rolRow.rows[0].id, active, req.params.id]
    }
    const result = await pool.query(query, params)
    if (!result.rows[0]) return res.status(404).json({ message: 'Usuario no encontrado' })
    res.json({ ...result.rows[0], role })
  } catch (e) { res.status(500).json({ message: e.message }) }
})

router.delete('/:id', requireAdmin, async (req, res) => {
  await pool.query('DELETE FROM bdtus_usua WHERE id = $1', [req.params.id])
  res.json({ message: 'Usuario eliminado' })
})

export default router
