import pool from '../db/pool.js'

const eliminar = ['Canto o vocalización', 'Telemetría']

const r = await pool.query(
  `DELETE FROM bdtma_meto_obse WHERE nombre = ANY($1::text[]) RETURNING nombre`,
  [eliminar]
)
console.log('Eliminados:', r.rows.map(x => x.nombre).join(', '))

const restantes = await pool.query('SELECT nombre FROM bdtma_meto_obse ORDER BY id')
console.log('Restantes:', restantes.rows.map(x => x.nombre).join(', '))

await pool.end()
