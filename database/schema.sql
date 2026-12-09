-- ============================================================================
-- database/schema.sql
-- Modelo relacional completo — Plataforma Academia Unidrogas
-- Motor: SQLite (node:sqlite)
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Personas / colaboradores que operan la plataforma y crean videos
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL DEFAULT 'Productor',
  area TEXT NOT NULL DEFAULT 'Academia Unidrogas',
  activo INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Documentos institucionales cargados a la base de conocimiento (RAG)
CREATE TABLE IF NOT EXISTS documentos_rag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'General',
  contenido TEXT NOT NULL,
  creado_por INTEGER,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

-- 3. Fragmentos (chunks) indexados para recuperación semántica / TF-IDF (RAG)
CREATE TABLE IF NOT EXISTS fragmentos_rag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  documento_id INTEGER NOT NULL,
  indice_fragmento INTEGER NOT NULL,
  contenido TEXT NOT NULL,
  terminos_json TEXT NOT NULL,
  FOREIGN KEY (documento_id) REFERENCES documentos_rag(id) ON DELETE CASCADE
);

-- 4. Registro relacional de videos creados, autor, parámetros y consumos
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
  estado TEXT NOT NULL DEFAULT 'completado',
  creado_por INTEGER NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE RESTRICT
);

-- 5. Bitácora completa de auditoría (qué hizo cada persona y cuándo)
CREATE TABLE IF NOT EXISTS auditoria_acciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER,
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  entidad_id TEXT,
  detalle_json TEXT NOT NULL DEFAULT '{}',
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_videos_creado_por ON videos(creado_por);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria_acciones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_fragmentos_doc ON fragmentos_rag(documento_id);
