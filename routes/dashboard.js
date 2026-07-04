import { Router } from 'express'
import pool from '../db/pool.js'
import { authenticate } from '../middleware/auth.js'

const router = Router()
router.use(authenticate)

router.get('/stats', async (req, res) => {
  try {
    const [
      areas, fauna, flora, incendios, reforestacion, alianzas, rondas, usuarios,
      faunaByTipo,
      incendiosByMes, arbolesbyMes,
      incendiosActivos, alianzasVencidas, rondasActivas
    ] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM bdttr_area'),
      pool.query('SELECT COUNT(*) FROM bdtma_faun'),
      pool.query('SELECT COUNT(*) FROM bdtma_flor'),
      pool.query('SELECT COUNT(*) FROM bdttr_ince'),
      pool.query('SELECT COUNT(*) FROM bdttr_refo'),
      pool.query('SELECT COUNT(*) FROM bdtma_alia'),
      pool.query('SELECT COUNT(*) FROM bdttr_rond'),
      pool.query('SELECT COUNT(*) FROM bdtus_usua WHERE activo = true'),

      pool.query(`
        SELECT tipo, COUNT(*) as total FROM bdtma_faun
        WHERE tipo IS NOT NULL AND tipo != ''
        GROUP BY tipo ORDER BY total DESC LIMIT 6
      `),
      pool.query(`
        SELECT TO_CHAR(fecha, 'Mon') as mes,
               EXTRACT(MONTH FROM fecha) as mes_num,
               EXTRACT(YEAR FROM fecha) as anio,
               COUNT(*) as total
        FROM bdttr_ince
        WHERE fecha >= NOW() - INTERVAL '6 months'
        GROUP BY mes, mes_num, anio ORDER BY anio, mes_num
      `),

      pool.query(`
        SELECT TO_CHAR(fecha, 'Mon') as mes,
               EXTRACT(MONTH FROM fecha) as mes_num,
               EXTRACT(YEAR FROM fecha) as anio,
               SUM(cantidad) as total
        FROM bdttr_refo
        WHERE fecha >= NOW() - INTERVAL '6 months'
        GROUP BY mes, mes_num, anio ORDER BY anio, mes_num
      `),

      pool.query(`
        SELECT i.id, i.latitud, i.longitud, i.fecha
        FROM bdttr_ince i
        JOIN bdtma_esta_ince ei ON i.estado_id = ei.id
        WHERE ei.nombre = 'Activo' ORDER BY i.fecha DESC LIMIT 5
      `),

      pool.query(`
        SELECT id, organizacion, fecha_fin,
          CASE WHEN fecha_fin < NOW() THEN 'Vencida' ELSE 'Por vencer' END as alerta
        FROM bdtma_alia
        WHERE fecha_fin IS NOT NULL AND fecha_fin <= NOW() + INTERVAL '30 days'
        ORDER BY fecha_fin ASC LIMIT 5
      `),

      pool.query(`
        SELECT r.id, r.vigilante, r.fecha, er.nombre AS estado, a.nombre as area_nombre
        FROM bdttr_rond r
        LEFT JOIN bdttr_area a ON r.area_id = a.id
        LEFT JOIN bdtma_esta_rond er ON r.estado_id = er.id
        ORDER BY r.created_at DESC LIMIT 5
      `)
    ])

    res.json({
      totales: {
        areas: parseInt(areas.rows[0].count),
        fauna: parseInt(fauna.rows[0].count),
        flora: parseInt(flora.rows[0].count),
        incendios: parseInt(incendios.rows[0].count),
        reforestacion: parseInt(reforestacion.rows[0].count),
        alianzas: parseInt(alianzas.rows[0].count),
        rondas: parseInt(rondas.rows[0].count),
        usuarios: parseInt(usuarios.rows[0].count),
      },
      faunaByTipo: faunaByTipo.rows,
      incendiosByMes: incendiosByMes.rows,
      arbolesbyMes: arbolesbyMes.rows,
      alertas: {
        incendiosActivos: incendiosActivos.rows,
        alianzasVencidas: alianzasVencidas.rows,
      },
      actividadReciente: rondasActivas.rows,
    })
  } catch (e) {
    console.error('Dashboard error:', e.message)
    res.status(500).json({ message: e.message })
  }
})

export default router
