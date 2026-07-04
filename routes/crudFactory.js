import { Router } from 'express'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/auth.js'
import { requirePermiso } from '../middleware/permisos.js'

export function crudFactory(table, fields, modulo = null, validate = null) {
  const router = Router()
  router.use(authenticate)

  const canWrite  = modulo ? requirePermiso(modulo, 'write')  : (req, res, next) => next()
  const canDelete = modulo ? requirePermiso(modulo, 'delete') : (req, res, next) => next()

  router.get('/', async (req, res) => {
    try {
      // Verificar si la tabla tiene created_at para ordenar correctamente
      const cols = await pool.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = $1 AND column_name = 'created_at'`,
        [table.toLowerCase()]
      )
      const orderBy = cols.rows.length > 0 ? 'created_at DESC' : 'id ASC'
      const result = await pool.query(`SELECT * FROM ${table} ORDER BY ${orderBy}`)
      res.json(result.rows)
    } catch (e) { res.status(500).json({ message: e.message }) }
  })

  router.get('/:id', async (req, res) => {
    try {
      const result = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [req.params.id])
      if (!result.rows[0]) return res.status(404).json({ message: 'No encontrado' })
      res.json(result.rows[0])
    } catch (e) { res.status(500).json({ message: e.message }) }
  })

  router.post('/', canWrite, async (req, res) => {
    try {
      if (validate) {
        const error = await validate(req.body)
        if (error) return res.status(400).json({ message: error })
      }
      const vals = fields.map(f => req.body[f] ?? null)
      const cols = fields.join(', ')
      const placeholders = fields.map((_, i) => `$${i + 1}`).join(', ')
      const result = await pool.query(
        `INSERT INTO ${table} (${cols}) VALUES (${placeholders}) RETURNING *`, vals
      )
      res.status(201).json(result.rows[0])
    } catch (e) { res.status(500).json({ message: e.message }) }
  })

  router.put('/:id', canWrite, async (req, res) => {
    try {
      if (validate) {
        const error = await validate(req.body, req.params.id)
        if (error) return res.status(400).json({ message: error })
      }
      const vals = fields.map(f => req.body[f] ?? null)
      const sets = fields.map((f, i) => `${f} = $${i + 1}`).join(', ')
      const result = await pool.query(
        `UPDATE ${table} SET ${sets} WHERE id = $${fields.length + 1} RETURNING *`,
        [...vals, req.params.id]
      )
      if (!result.rows[0]) return res.status(404).json({ message: 'No encontrado' })
      res.json(result.rows[0])
    } catch (e) { res.status(500).json({ message: e.message }) }
  })

  router.delete('/:id', canDelete, async (req, res) => {
    try {
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [req.params.id])
      res.json({ message: 'Eliminado correctamente' })
    } catch (e) { res.status(500).json({ message: e.message }) }
  })

  return router
}
