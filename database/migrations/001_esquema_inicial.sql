-- ============================================================================
-- Migración 001: Esquema base inicial
-- ============================================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
  rol TEXT NOT NULL DEFAULT 'Productor',
  area TEXT NOT NULL DEFAULT 'Academia Unidrogas',
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS documentos_rag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'General',
  contenido TEXT NOT NULL,
  creado_por INTEGER,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS fragmentos_rag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  documento_id INTEGER NOT NULL,
  indice_fragmento INTEGER NOT NULL,
  contenido TEXT NOT NULL,
  terminos_json TEXT NOT NULL,
  FOREIGN KEY (documento_id) REFERENCES documentos_rag(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  guion TEXT NOT NULL,
  usado_rag INTEGER NOT NULL DEFAULT 0,
  fuentes_rag_json TEXT NOT NULL DEFAULT '[]',
  orientacion TEXT NOT NULL DEFAULT 'horizontal',
  voz_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  estabilidad REAL NOT NULL DEFAULT 0.6,
  velocidad REAL NOT NULL DEFAULT 1.0,
  archivo_audio TEXT,
  archivo_video_heygen TEXT,
  archivo_video_final TEXT,
  caracteres_elevenlabs INTEGER NOT NULL DEFAULT 0,
  creditos_heygen INTEGER NOT NULL DEFAULT 0,
  renders_shotstack INTEGER NOT NULL DEFAULT 0,
  duracion_estimada_seg REAL NOT NULL DEFAULT 0,
  modo TEXT NOT NULL DEFAULT 'simulacion',
  estado TEXT NOT NULL DEFAULT 'en_cola',
  creado_por INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS auditoria_acciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER,
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  entidad_id TEXT,
  detalle_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);
