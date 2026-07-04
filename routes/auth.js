import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/auth.js'
import { validateEmail, validatePassword } from '../middleware/validators.js'

const router = Router()

router.post('/register', async (req, res) => {
  const { name, nombres, apellidos, documento, email, password, role = 'guardaparque' } = req.body
  const nombresVal = nombres || name || ''
  if (!nombresVal || !email || !password) return res.status(400).json({ message: 'Campos requeridos' })
  if (!validateEmail(email)) return res.status(400).json({ message: 'Correo inválido' })
  if (!validatePassword(password)) return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres y combinar letras y números' })
  try {
    const rolRow = await pool.query('SELECT id FROM bdtma_role WHERE nombre = $1', [role])
    if (!rolRow.rows[0]) return res.status(400).json({ message: 'Rol inválido' })
    const usuario = email.split('@')[0]
    const hash = await bcrypt.hash(password, 10)
    const result = await pool.query(
      `INSERT INTO bdtus_usua (nombres, apellidos, documento, usuario, correo, contrasena, rol_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, nombres AS name, correo AS email, rol_id`,
      [nombresVal, apellidos || null, documento || null, usuario, email, hash, rolRow.rows[0].id]
    )
    const u = result.rows[0]
    res.status(201).json({ message: 'Usuario creado', user: { id: u.id, name: u.name, email: u.email, role } })
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ message: 'El correo o documento ya está registrado' })
    res.status(500).json({ message: err.message })
  }
})

router.post('/login', async (req, res) => {  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ message: 'Campos requeridos' })
  try {
    const result = await pool.query(
      `SELECT u.*, r.nombre AS role
       FROM bdtus_usua u
       JOIN bdtma_role r ON u.rol_id = r.id
       WHERE u.correo = $1`, [email]
    )
    const user = result.rows[0]
    if (!user) return res.status(401).json({ message: 'Credenciales incorrectas' })
    if (!user.activo) return res.status(403).json({ message: 'Usuario inactivo' })
    const valid = await bcrypt.compare(password, user.contrasena)
    if (!valid) return res.status(401).json({ message: 'Credenciales incorrectas' })
    const token = jwt.sign(
      { id: user.id, email: user.correo, role: user.role, name: user.nombres },
      process.env.JWT_SECRET, { expiresIn: '8h' }
    )
    res.json({ token, user: { id: user.id, name: user.nombres, email: user.correo, role: user.role } })
  } catch (e) {
    res.status(500).json({ message: e.message })
  }
})

router.post('/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body
  if (!currentPassword || !newPassword) return res.status(400).json({ message: 'Contraseña actual y nueva contraseña son obligatorias' })
  if (!validatePassword(newPassword)) return res.status(400).json({ message: 'La nueva contraseña debe tener al menos 8 caracteres y combinar letras y números' })

  try {
    const result = await pool.query('SELECT contrasena FROM bdtus_usua WHERE id = $1', [req.user.id])
    const user = result.rows[0]
    if (!user) return res.status(404).json({ message: 'Usuario no encontrado' })

    const valid = await bcrypt.compare(currentPassword, user.contrasena)
    if (!valid) return res.status(401).json({ message: 'Contraseña actual incorrecta' })

    const hash = await bcrypt.hash(newPassword, 10)
    await pool.query('UPDATE bdtus_usua SET contrasena = $1 WHERE id = $2', [hash, req.user.id])
    res.json({ message: 'Contraseña actualizada correctamente' })
  } catch (e) {
    res.status(500).json({ message: e.message })
  }
})

router.post('/forgot', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ message: 'Correo y nueva contraseña son obligatorios' })
  if (!validateEmail(email)) return res.status(400).json({ message: 'Correo inválido' })
  if (!validatePassword(password)) return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres y combinar letras y números' })
  try {
    const result = await pool.query('SELECT id FROM bdtus_usua WHERE correo = $1', [email])
    const user = result.rows[0]
    if (!user) return res.status(404).json({ message: 'No existe un usuario con ese correo' })
    const hash = await bcrypt.hash(password, 10)
    await pool.query('UPDATE bdtus_usua SET contrasena = $1 WHERE id = $2', [hash, user.id])
    res.json({ message: 'Contraseña actualizada correctamente' })
  } catch (e) {
    res.status(500).json({ message: e.message })
  }
})

// Perfil actualizado desde la BD (para refrescar rol en el frontend)
router.get('/me', authenticate, (req, res) => {
  res.json({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    role: req.user.role
  })
})

export default router
