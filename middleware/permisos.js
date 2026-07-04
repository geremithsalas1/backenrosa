/**
 * Matriz de permisos por rol y módulo
 * Acciones: read | write | delete
 */
const PERMISOS = {
  admin: {
    usuarios:      ['read', 'write', 'delete'],
    areas:         ['read', 'write', 'delete'],
    rondas:        ['read', 'write', 'delete'],
    fauna:         ['read', 'write', 'delete'],
    fauna_seg:     ['read', 'write', 'delete'],
    flora:         ['read', 'write', 'delete'],
    incendios:     ['read', 'write', 'delete'],
    reforestacion: ['read', 'write', 'delete'],
    alianzas:      ['read', 'write', 'delete'],
    reportes:      ['read'],
    config:        ['read', 'write'],
  },
  guardaparque: {
    areas:         ['read'],
    rondas:        ['read', 'write'],
    fauna:         ['read'],
    fauna_seg:     ['read', 'write'],
    flora:         ['read'],
    incendios:     ['read', 'write'],   // puede registrar y cambiar estado
    reforestacion: ['read'],
    alianzas:      [],
    reportes:      ['read'],
  },
  investigador: {
    areas:         ['read'],
    rondas:        ['read'],
    fauna:         ['read', 'write'],
    fauna_seg:     ['read', 'write'],
    flora:         ['read', 'write'],
    incendios:     ['read'],
    reforestacion: ['read'],
    alianzas:      [],
    reportes:      ['read'],
  },
  coordinador: {
    areas:         ['read'],
    rondas:        ['read'],
    fauna:         ['read'],
    fauna_seg:     ['read'],
    flora:         ['read'],
    incendios:     ['read'],
    reforestacion: ['read', 'write'],
    alianzas:      ['read', 'write'],
    reportes:      ['read'],
  },
}

/**
 * Middleware: verifica si el rol tiene permiso sobre un módulo y acción
 */
export function requirePermiso(modulo, accion) {
  return (req, res, next) => {
    const role = req.user?.role
    if (!role) return res.status(401).json({ message: 'No autenticado' })
    const perms = PERMISOS[role]?.[modulo] || []
    if (!perms.includes(accion)) {
      return res.status(403).json({ message: `Sin permiso: ${accion} en ${modulo}` })
    }
    next()
  }
}

/**
 * Devuelve los permisos de un rol (para el frontend)
 */
export function getPermisos(role) {
  return PERMISOS[role] || {}
}

export { PERMISOS }
