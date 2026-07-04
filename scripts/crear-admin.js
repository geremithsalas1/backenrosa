import bcrypt from 'bcryptjs'
import pool from '../db/pool.js'

async function crearAdmin() {
  try {
    // 1. Verificar conexión
    await pool.query('SELECT 1')
    console.log('✓ Conexión a BD exitosa')

    // 2. Verificar tablas
    const tablas = await pool.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename"
    )
    console.log('Tablas encontradas:', tablas.rows.map(r => r.tablename).join(', '))

    // 3. Verificar/crear roles
    const roles = await pool.query('SELECT * FROM bdtma_role')
    if (roles.rows.length === 0) {
      await pool.query(`
        INSERT INTO bdtma_role (nombre, descripcion) VALUES
        ('admin',        'Control total del sistema'),
        ('guardaparque', 'Vigilancia y monitoreo en campo'),
        ('investigador', 'Análisis de biodiversidad y monitoreo científico'),
        ('coordinador',  'Planificación y gestión estratégica')
      `)
      console.log('✓ Roles creados')
    } else {
      console.log('✓ Roles existentes:', roles.rows.map(r => r.nombre).join(', '))
    }

    // 4. Obtener ID del rol admin
    const rolAdmin = await pool.query("SELECT id FROM bdtma_role WHERE nombre = 'admin'")
    const rolId = rolAdmin.rows[0].id
    console.log('✓ Rol admin ID:', rolId)

    // 5. Generar hash
    const hash = await bcrypt.hash('admin123', 10)
    console.log('✓ Hash generado')

    // 6. Crear o actualizar admin
    const result = await pool.query(`
      INSERT INTO bdtus_usua (nombres, apellidos, usuario, correo, contrasena, rol_id, activo)
      VALUES ($1, $2, $3, $4, $5, $6, true)
      ON CONFLICT (usuario) DO UPDATE
        SET contrasena = $5, activo = true, rol_id = $6, correo = $4
      RETURNING id, nombres, correo, activo
    `, ['Administrador', 'Sistema', 'admin', 'admin@ecogestion.com', hash, rolId])

    console.log('\n✅ Admin listo:')
    console.log('   Email:    admin@ecogestion.com')
    console.log('   Password: admin123')
    console.log('   ID:', result.rows[0].id)

    // 7. Verificar que el hash funciona
    const ok = await bcrypt.compare('admin123', hash)
    console.log('   Hash válido:', ok)

  } catch (e) {
    console.error('❌ Error:', e.message)
  } finally {
    await pool.end()
  }
}

crearAdmin()
