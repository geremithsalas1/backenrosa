-- ============================================================
-- EcoGestión - Schema PostgreSQL v3.1 (limpio)
-- Solo tablas activamente usadas por el sistema
-- ============================================================

-- ============================================================
-- BLOQUE 1: TABLAS MAESTRAS (catálogos)
-- ============================================================

CREATE TABLE IF NOT EXISTS bdtma_role (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(50) NOT NULL UNIQUE,
  descripcion TEXT
);

CREATE TABLE IF NOT EXISTS bdtma_esta_ince (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bdtma_esta_cons (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  codigo VARCHAR(10),
  descripcion TEXT
);

CREATE TABLE IF NOT EXISTS bdtma_seve (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE,
  nivel INTEGER
);

CREATE TABLE IF NOT EXISTS bdtma_tipo_inci (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bdtma_esta_rond (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bdtma_esta_refo (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bdtma_tipo_alia (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bdtma_caus_ince (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bdtma_meto_obse (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE
);

-- ============================================================
-- BLOQUE 2: USUARIOS
-- ============================================================

CREATE TABLE IF NOT EXISTS bdtus_usua (
  id SERIAL PRIMARY KEY,
  nombres VARCHAR(150) NOT NULL,
  apellidos VARCHAR(150),
  tipo_documento CHAR(1) NOT NULL DEFAULT 'V' CHECK (tipo_documento IN ('V', 'E')),
  documento VARCHAR(30) UNIQUE,
  telefono VARCHAR(20),
  usuario VARCHAR(80) UNIQUE NOT NULL,
  correo VARCHAR(150) UNIQUE NOT NULL,
  contrasena VARCHAR(255) NOT NULL,
  rol_id INTEGER NOT NULL REFERENCES bdtma_role(id),
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (char_length(nombres) <= 150),
  CHECK (char_length(apellidos) <= 150)
);

-- ============================================================
-- BLOQUE 3: ÁREAS PROTEGIDAS
-- ============================================================

CREATE TABLE IF NOT EXISTS bdttr_area (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  latitud DECIMAL(10,7) NOT NULL,
  longitud DECIMAL(10,7) NOT NULL,
  extension DECIMAL(12,2) NOT NULL,
  tipo VARCHAR(100),
  descripcion TEXT,
  fecha_registro DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (nombre, latitud, longitud),
  CHECK (latitud BETWEEN -90 AND 90),
  CHECK (longitud BETWEEN -180 AND 180),
  CHECK (extension > 0),
  CHECK (char_length(nombre) <= 150),
  CHECK (char_length(descripcion) <= 1000)
);

-- ============================================================
-- BLOQUE 4: RONDAS E INCIDENCIAS
-- ============================================================

CREATE TABLE IF NOT EXISTS bdttr_rond (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES bdtus_usua(id),
  area_id INTEGER NOT NULL REFERENCES bdttr_area(id) ON DELETE CASCADE,
  vigilante VARCHAR(150),
  fecha DATE NOT NULL,
  hora_inicio TIME,
  hora_fin TIME,
  lat_inicio DECIMAL(10,7),
  lng_inicio DECIMAL(10,7),
  lat_fin DECIMAL(10,7),
  lng_fin DECIMAL(10,7),
  estado_id INTEGER REFERENCES bdtma_esta_rond(id),
  observaciones TEXT,
  descripcion TEXT,
  foto_inicio VARCHAR(500),
  foto_fin VARCHAR(500),
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (lat_inicio IS NULL OR lat_inicio BETWEEN -90 AND 90),
  CHECK (lng_inicio IS NULL OR lng_inicio BETWEEN -180 AND 180),
  CHECK (lat_fin IS NULL OR lat_fin BETWEEN -90 AND 90),
  CHECK (lng_fin IS NULL OR lng_fin BETWEEN -180 AND 180),
  CHECK (char_length(vigilante) <= 150),
  CHECK (char_length(descripcion) <= 1000),
  CHECK (fecha <= CURRENT_DATE)
);

CREATE TABLE IF NOT EXISTS bdttr_inci (
  id SERIAL PRIMARY KEY,
  ronda_id INTEGER NOT NULL REFERENCES bdttr_rond(id) ON DELETE CASCADE,
  tipo_id INTEGER REFERENCES bdtma_tipo_inci(id),
  severidad_id INTEGER REFERENCES bdtma_seve(id),
  descripcion TEXT,
  latitud DECIMAL(10,7),
  longitud DECIMAL(10,7),
  requiere_intervencion BOOLEAN DEFAULT false,
  foto VARCHAR(500),
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (latitud IS NULL OR latitud BETWEEN -90 AND 90),
  CHECK (longitud IS NULL OR longitud BETWEEN -180 AND 180),
  CHECK (char_length(descripcion) <= 1000)
);

-- ============================================================
-- BLOQUE 5: FLORA
-- ============================================================

CREATE TABLE IF NOT EXISTS bdtma_flor (
  id SERIAL PRIMARY KEY,
  nombre_comun VARCHAR(60) NOT NULL,
  nombre_cientifico VARCHAR(60),
  tipo VARCHAR(100),
  condiciones_optimas TEXT,
  apta_reforestacion BOOLEAN DEFAULT false,
  descripcion TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (char_length(nombre_comun) <= 60),
  CHECK (char_length(nombre_cientifico) <= 60),
  CHECK (char_length(condiciones_optimas) <= 1000),
  CHECK (char_length(descripcion) <= 1000)
);

-- ============================================================
-- BLOQUE 6: FAUNA
-- ============================================================

CREATE TABLE IF NOT EXISTS bdtma_faun (
  id SERIAL PRIMARY KEY,
  nombre_comun VARCHAR(60) NOT NULL,
  nombre_cientifico VARCHAR(60),
  tipo VARCHAR(100),
  estado_conservacion_id INTEGER REFERENCES bdtma_esta_cons(id),
  poblacion_estimada INTEGER DEFAULT 0 CHECK (poblacion_estimada >= 0),
  descripcion TEXT,
  amenazas TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (char_length(nombre_comun) <= 60),
  CHECK (char_length(nombre_cientifico) <= 60),
  CHECK (char_length(descripcion) <= 1000),
  CHECK (char_length(amenazas) <= 1000)
);

CREATE TABLE IF NOT EXISTS bdttr_obfa (
  id SERIAL PRIMARY KEY,
  fauna_id INTEGER NOT NULL REFERENCES bdtma_faun(id) ON DELETE CASCADE,
  area_id INTEGER REFERENCES bdttr_area(id) ON DELETE SET NULL,
  fecha DATE NOT NULL,
  hora TIME,
  latitud DECIMAL(10,7) NOT NULL,
  longitud DECIMAL(10,7) NOT NULL,
  metodo_id INTEGER NOT NULL REFERENCES bdtma_meto_obse(id),
  responsable VARCHAR(150),
  observacion TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (latitud BETWEEN -90 AND 90),
  CHECK (longitud BETWEEN -180 AND 180),
  CHECK (char_length(responsable) <= 150),
  CHECK (char_length(observacion) <= 1000)
);

-- ============================================================
-- BLOQUE 7: REFORESTACIÓN
-- ============================================================

CREATE TABLE IF NOT EXISTS bdttr_refo (
  id SERIAL PRIMARY KEY,
  nombre_proyecto VARCHAR(200) NOT NULL,
  area_id INTEGER REFERENCES bdttr_area(id) ON DELETE SET NULL,
  flora_id INTEGER REFERENCES bdtma_flor(id) ON DELETE SET NULL,
  fecha DATE,
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  responsable VARCHAR(150),
  zona_incendio BOOLEAN DEFAULT false,
  descripcion TEXT,
  estado_id INTEGER REFERENCES bdtma_esta_refo(id),
  fecha_terminada TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (char_length(nombre_proyecto) <= 200),
  CHECK (char_length(descripcion) <= 1000),
  CHECK (char_length(responsable) <= 150)
);

-- ============================================================
-- BLOQUE 8: INCENDIOS FORESTALES
-- ============================================================

CREATE TABLE IF NOT EXISTS bdttr_ince (
  id SERIAL PRIMARY KEY,
  area_id INTEGER REFERENCES bdttr_area(id) ON DELETE SET NULL,
  latitud DECIMAL(10,7) NOT NULL,
  longitud DECIMAL(10,7) NOT NULL,
  fecha DATE,
  hora TIME,
  fecha_deteccion TIMESTAMP,
  causa_id INTEGER REFERENCES bdtma_caus_ince(id),
  severidad_id INTEGER REFERENCES bdtma_seve(id),
  estado_id INTEGER REFERENCES bdtma_esta_ince(id),
  magnitud VARCHAR(50),
  hectareas_afectadas DECIMAL(10,2),
  descripcion TEXT,
  responsable VARCHAR(150),
  fecha_controlado TIMESTAMP,
  fecha_extinguido TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (latitud BETWEEN -90 AND 90),
  CHECK (longitud BETWEEN -180 AND 180),
  CHECK (hectareas_afectadas IS NULL OR hectareas_afectadas >= 0),
  CHECK (fecha_deteccion IS NULL OR fecha IS NULL OR fecha_deteccion::date >= fecha),
  CHECK (char_length(descripcion) <= 1000),
  CHECK (char_length(responsable) <= 150)
);

-- ============================================================
-- BLOQUE 9: ALIANZAS INSTITUCIONALES
-- ============================================================

CREATE TABLE IF NOT EXISTS bdtma_alia (
  id SERIAL PRIMARY KEY,
  organizacion VARCHAR(150) NOT NULL,
  tipo_id INTEGER REFERENCES bdtma_tipo_alia(id),
  contacto VARCHAR(150),
  email VARCHAR(150) CHECK (email IS NULL OR email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  fecha_inicio DATE,
  fecha_fin DATE,
  acuerdos TEXT,
  compromisos TEXT,
  recursos_aportados TEXT,
  descripcion TEXT,
  estado VARCHAR(50) DEFAULT 'Activa',
  created_at TIMESTAMP DEFAULT NOW(),
  CHECK (fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio),
  CHECK (char_length(organizacion) <= 150),
  CHECK (char_length(descripcion) <= 1000)
);

-- ============================================================
-- ÍNDICES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rond_area     ON bdttr_rond(area_id);
CREATE INDEX IF NOT EXISTS idx_rond_usuario  ON bdttr_rond(usuario_id);
CREATE INDEX IF NOT EXISTS idx_rond_fecha    ON bdttr_rond(fecha);
CREATE INDEX IF NOT EXISTS idx_inci_ronda    ON bdttr_inci(ronda_id);
CREATE INDEX IF NOT EXISTS idx_obfa_fauna    ON bdttr_obfa(fauna_id);
CREATE INDEX IF NOT EXISTS idx_obfa_fecha    ON bdttr_obfa(fecha);
CREATE INDEX IF NOT EXISTS idx_ince_area     ON bdttr_ince(area_id);
CREATE INDEX IF NOT EXISTS idx_ince_fecha    ON bdttr_ince(fecha);
CREATE INDEX IF NOT EXISTS idx_refo_area     ON bdttr_refo(area_id);

-- ============================================================
-- DATOS INICIALES
-- ============================================================

INSERT INTO bdtma_role (nombre, descripcion) VALUES
  ('admin',        'Control total del sistema'),
  ('guardaparque', 'Vigilancia y monitoreo en campo'),
  ('investigador', 'Análisis de biodiversidad y monitoreo científico'),
  ('coordinador',  'Planificación y gestión estratégica')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_esta_ince (nombre) VALUES
  ('Activo'), ('Controlado'), ('Extinguido')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_esta_cons (nombre, codigo, descripcion) VALUES
  ('Preocupación menor',          'LC', 'Especie abundante y no amenazada'),
  ('Casi amenazada',              'NT', 'Próxima a calificar como amenazada'),
  ('Vulnerable',                  'VU', 'Alto riesgo de extinción en estado silvestre'),
  ('En peligro',                  'EN', 'Muy alto riesgo de extinción'),
  ('En peligro crítico',          'CR', 'Riesgo extremadamente alto de extinción'),
  ('Extinto en estado silvestre', 'EW', 'Solo sobrevive en cautiverio'),
  ('Extinto',                     'EX', 'No quedan individuos vivos')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_seve (nombre, nivel) VALUES
  ('Leve', 1), ('Moderada', 2), ('Alta', 3), ('Crítica', 4)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_tipo_inci (nombre) VALUES
  ('Incendio'), ('Tala ilegal'), ('Presencia de fauna'), ('Contaminación'), ('Otro')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_esta_rond (nombre) VALUES
  ('Activa'), ('Finalizada')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_esta_refo (nombre) VALUES
  ('Programada'), ('En proceso'), ('Terminada')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_tipo_alia (nombre) VALUES
  ('ONG'), ('Gobierno'), ('Empresa privada'), ('Universidad'),
  ('Organismo internacional'), ('Comunidad local'), ('Otro')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_caus_ince (nombre) VALUES
  ('Quema agrícola'), ('Rayo'), ('Negligencia'), ('Intencional'),
  ('Accidente'), ('Desconocida'), ('Actividad industrial')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO bdtma_meto_obse (nombre) VALUES
  ('Avistamiento directo'), ('Trampa cámara'), ('Huella o rastro'),
  ('Canto o vocalización'), ('Captura y liberación'), ('Telemetría'), ('Dron')
ON CONFLICT (nombre) DO NOTHING;

-- ============================================================
-- USUARIO ADMINISTRADOR POR DEFECTO (password: admin123)
-- ============================================================

INSERT INTO bdtus_usua (nombres, apellidos, usuario, correo, contrasena, rol_id)
SELECT 'Administrador', 'Sistema', 'admin', 'admin@ecogestion.com',
  '$2b$10$yQo.Bf8ZvaX9y0jsnyc1FeSsSN59pfnqhlhCSp74WwqwJOu1tfbBa',
  (SELECT id FROM bdtma_role WHERE nombre = 'admin')
WHERE NOT EXISTS (SELECT 1 FROM bdtus_usua WHERE correo = 'admin@ecogestion.com');
