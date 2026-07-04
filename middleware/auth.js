import jwt from 'jsonwebtoken'
import pool from '../db/pool.js'

export async function authenticate(req, res, next) {
  const auth = req.headers.authorization
  if (!auth?.startsWith('Bearer ')) return res.status(401).json({ message: 'No autorizado' })
  try {
    const decoded = jwt.verify(auth.split(' ')[1], process.env.JWT_SECRET)

    // Siempre consulta el rol actual desde la BD para evitar tokens desactualizados
    const result = await pool.query(
      `SELECT u.id, u.nombres, u.correo, u.activo, r.nombre AS role
       FROM bdtus_usua u
       JOIN bdtma_role r ON u.rol_id = r.id
       WHERE u.id = $1`,
      [decoded.id]
    )
    const user = result.rows[0]
    if (!user) return res.status(401).json({ message: 'Usuario no encontrado' })
    if (!user.activo) return res.status(403).json({ message: 'Usuario inactivo' })

    req.user = { id: user.id, email: user.correo, name: user.nombres, role: user.role }
    next()
  } catch {
    res.status(401).json({ message: 'Token inválido' })
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Acceso denegado' })
  next()
}
