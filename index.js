import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
dotenv.config()

import authRoutes from './routes/auth.js'
import usersRoutes from './routes/users.js'
import rondasRoutes from './routes/rondas.js'
import incendiosRoutes from './routes/incendios.js'
import reforestacionRoutes from './routes/reforestacion.js'
import alianzasRoutes from './routes/alianzas.js'
import dashboardRoutes from './routes/dashboard.js'
import { crudFactory } from './routes/crudFactory.js'
import { authenticate } from './middleware/auth.js'
import { getPermisos } from './middleware/permisos.js'
import { validateArea, validateFauna, validateObservacionFauna, validateFlora } from './middleware/validators.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()

const allowedOrigins = (process.env.CORS_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:5173,http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean)

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true)
      return
    }
    callback(null, false)
  },
  credentials: true
}))
app.use(express.json())
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

// Health check (público)
app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }))

// Auth
app.use('/api/auth', authRoutes)
app.use('/api/users', usersRoutes)
app.use('/api/dashboard', dashboardRoutes)

// Permisos del rol actual
app.get('/api/mis-permisos', authenticate, (req, res) => {
  res.json(getPermisos(req.user?.role))
})

// Módulos con rutas dedicadas
app.use('/api', rondasRoutes)
app.use('/api/incendios', incendiosRoutes)
app.use('/api/reforestacion', reforestacionRoutes)
app.use('/api/alianzas', alianzasRoutes)

// Catálogos (solo lectura)
app.use('/api/catalogos/estados-conservacion', crudFactory('bdtma_esta_cons', ['nombre', 'codigo', 'descripcion']))
app.use('/api/catalogos/tipos-alianza',        crudFactory('bdtma_tipo_alia', ['nombre']))
app.use('/api/catalogos/causas-incendio',      crudFactory('bdtma_caus_ince', ['nombre']))
app.use('/api/catalogos/metodos-observacion',  crudFactory('bdtma_meto_obse', ['nombre']))
app.use('/api/catalogos/tipos-incidencia',     crudFactory('bdtma_tipo_inci', ['nombre']))
app.use('/api/catalogos/severidades',          crudFactory('bdtma_seve',      ['nombre', 'nivel']))

// Módulos CRUD
app.use('/api/areas',            crudFactory('bdttr_area', ['nombre', 'latitud', 'longitud', 'extension', 'tipo', 'descripcion'], 'areas', validateArea))
app.use('/api/fauna',            crudFactory('bdtma_faun', ['nombre_comun', 'nombre_cientifico', 'tipo', 'estado_conservacion_id', 'poblacion_estimada', 'descripcion', 'amenazas'], 'fauna', validateFauna))
app.use('/api/fauna-seguimiento',crudFactory('bdttr_obfa', ['fauna_id', 'area_id', 'latitud', 'longitud', 'responsable', 'fecha', 'metodo_id'], 'fauna_seg', validateObservacionFauna))
app.use('/api/flora',            crudFactory('bdtma_flor', ['nombre_comun', 'nombre_cientifico', 'tipo', 'condiciones_optimas', 'apta_reforestacion', 'descripcion'], 'flora', validateFlora))

const PORT = process.env.PORT || 4000
app.listen(PORT, '0.0.0.0', () => console.log(`🌿 EcoGestión API corriendo en http://0.0.0.0:${PORT}`))
