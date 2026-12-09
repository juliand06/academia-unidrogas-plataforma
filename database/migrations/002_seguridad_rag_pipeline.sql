-- ============================================================================
-- Migración 002: Seguridad (auth/roles), versionado RAG, máquina de estados,
-- tablas normalizadas video_renders y video_fuentes, CHECKs e índices.
-- ============================================================================

-- 1. Reconstruir tabla usuarios con COLLATE NOCASE, password_hash, rol_sistema y CHECKs
CREATE TABLE usuarios_nueva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  rol TEXT NOT NULL DEFAULT 'Productor',
  rol_sistema TEXT NOT NULL DEFAULT 'productor' CHECK (rol_sistema IN ('admin', 'productor', 'revisor')),
  area TEXT NOT NULL DEFAULT 'Academia Unidrogas',
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO usuarios_nueva (id, nombre, correo, rol, area, activo, creado_en)
SELECT id, nombre, LOWER(TRIM(correo)), rol, area, activo, creado_en FROM usuarios;

DROP TABLE usuarios;
ALTER TABLE usuarios_nueva RENAME TO usuarios;

-- 2. Reconstruir documentos_rag con version, vigente y hash_contenido
CREATE TABLE documentos_rag_nueva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'General',
  contenido TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  vigente INTEGER NOT NULL DEFAULT 1 CHECK (vigente IN (0, 1)),
  hash_contenido TEXT,
  creado_por INTEGER,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
);

INSERT INTO documentos_rag_nueva (id, titulo, categoria, contenido, creado_por, creado_en)
SELECT id, titulo, categoria, contenido, creado_por, creado_en FROM documentos_rag;

DROP TABLE documentos_rag;
ALTER TABLE documentos_rag_nueva RENAME TO documentos_rag;

CREATE UNIQUE INDEX IF NOT EXISTS uq_doc_hash ON documentos_rag(hash_contenido) WHERE vigente = 1 AND hash_contenido IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_docs_creado_por ON documentos_rag(creado_por);

-- 3. Reconstruir fragmentos_rag añadiendo encabezado y embedding_blob
CREATE TABLE fragmentos_rag_nueva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  documento_id INTEGER NOT NULL,
  indice_fragmento INTEGER NOT NULL,
  encabezado TEXT NOT NULL DEFAULT '',
  contenido TEXT NOT NULL,
  terminos_json TEXT NOT NULL,
  embedding_blob BLOB,
  FOREIGN KEY (documento_id) REFERENCES documentos_rag(id) ON DELETE CASCADE
);

INSERT INTO fragmentos_rag_nueva (id, documento_id, indice_fragmento, contenido, terminos_json)
SELECT id, documento_id, indice_fragmento, contenido, terminos_json FROM fragmentos_rag;

DROP TABLE fragmentos_rag;
ALTER TABLE fragmentos_rag_nueva RENAME TO fragmentos_rag;

CREATE INDEX IF NOT EXISTS idx_fragmentos_doc ON fragmentos_rag(documento_id);

-- 4. Reconstruir videos con CHECKs, máquina de estados completa, revisión y guion_origen
CREATE TABLE videos_nueva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  guion TEXT NOT NULL,
  usado_rag INTEGER NOT NULL DEFAULT 0 CHECK (usado_rag IN (0, 1)),
  guion_origen TEXT NOT NULL DEFAULT 'manual' CHECK (guion_origen IN ('rag', 'manual', 'rag_editado')),
  fuentes_rag_json TEXT NOT NULL DEFAULT '[]',
  orientacion TEXT NOT NULL DEFAULT 'horizontal' CHECK (orientacion IN ('horizontal', 'vertical', 'ambas')),
  voz_id TEXT NOT NULL,
  avatar_id TEXT NOT NULL,
  estabilidad REAL NOT NULL DEFAULT 0.6 CHECK (estabilidad >= 0 AND estabilidad <= 1),
  velocidad REAL NOT NULL DEFAULT 1.0 CHECK (velocidad >= 0.7 AND velocidad <= 1.2),
  archivo_audio TEXT,
  archivo_video_heygen TEXT,
  archivo_video_final TEXT,
  caracteres_elevenlabs INTEGER NOT NULL DEFAULT 0,
  creditos_heygen INTEGER NOT NULL DEFAULT 0,
  renders_shotstack INTEGER NOT NULL DEFAULT 0,
  duracion_estimada_seg REAL NOT NULL DEFAULT 0,
  modo TEXT NOT NULL DEFAULT 'simulacion' CHECK (modo IN ('simulacion', 'real')),
  estado TEXT NOT NULL DEFAULT 'en_cola' CHECK (
    estado IN (
      'en_cola', 'generando_audio', 'generando_avatar', 'renderizando',
      'en_revision', 'aprobado', 'rechazado', 'error'
    )
  ),
  error_mensaje TEXT,
  aprobado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  aprobado_en TEXT,
  comentario_revision TEXT,
  creado_por INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO videos_nueva (
  id, job_id, titulo, guion, usado_rag, guion_origen, fuentes_rag_json,
  orientacion, voz_id, avatar_id, estabilidad, velocidad,
  archivo_audio, archivo_video_heygen, archivo_video_final,
  caracteres_elevenlabs, creditos_heygen, renders_shotstack,
  duracion_estimada_seg, modo, estado, creado_por, creado_en
)
SELECT
  id, job_id, titulo, guion,
  CASE WHEN usado_rag IN (0, 1) THEN usado_rag ELSE 0 END,
  CASE WHEN usado_rag = 1 THEN 'rag' ELSE 'manual' END,
  COALESCE(fuentes_rag_json, '[]'),
  CASE WHEN orientacion IN ('horizontal', 'vertical', 'ambas') THEN orientacion ELSE 'horizontal' END,
  voz_id, avatar_id,
  MIN(1.0, MAX(0.0, COALESCE(estabilidad, 0.6))),
  MIN(1.2, MAX(0.7, COALESCE(velocidad, 1.0))),
  archivo_audio, archivo_video_heygen, archivo_video_final,
  COALESCE(caracteres_elevenlabs, 0),
  COALESCE(creditos_heygen, 0),
  COALESCE(renders_shotstack, 0),
  COALESCE(duracion_estimada_seg, 0),
  CASE WHEN modo IN ('simulacion', 'real') THEN modo ELSE 'simulacion' END,
  CASE
    WHEN estado = 'completado' THEN 'en_revision'
    WHEN estado = 'en_proceso' THEN 'en_cola'
    WHEN estado IN ('en_cola','generando_audio','generando_avatar','renderizando','en_revision','aprobado','rechazado','error') THEN estado
    ELSE 'en_revision'
  END,
  creado_por, creado_en
FROM videos;

DROP TABLE videos;
ALTER TABLE videos_nueva RENAME TO videos;

-- 5. Tabla normalizada video_renders (1 fila por orientación)
CREATE TABLE IF NOT EXISTS video_renders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  orientacion TEXT NOT NULL CHECK (orientacion IN ('horizontal', 'vertical')),
  heygen_video_id TEXT,
  shotstack_render_id TEXT,
  archivo_heygen TEXT,
  archivo_final TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (
    estado IN ('pendiente', 'generando_avatar', 'renderizando', 'completado', 'error')
  ),
  error_mensaje TEXT,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (video_id, orientacion)
);

-- 6. Tabla normalizada video_fuentes (trazabilidad RAG real)
CREATE TABLE IF NOT EXISTS video_fuentes (
  video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  fragmento_id INTEGER NOT NULL REFERENCES fragmentos_rag(id) ON DELETE RESTRICT,
  documento_id INTEGER NOT NULL REFERENCES documentos_rag(id) ON DELETE RESTRICT,
  documento_version INTEGER NOT NULL DEFAULT 1,
  relevancia REAL NOT NULL,
  PRIMARY KEY (video_id, fragmento_id)
);

-- 7. Índices de rendimiento
CREATE INDEX IF NOT EXISTS idx_videos_creado_por ON videos(creado_por);
CREATE INDEX IF NOT EXISTS idx_videos_estado_fecha ON videos(estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria_acciones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_fecha ON auditoria_acciones(creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_entidad ON auditoria_acciones(entidad, entidad_id);
CREATE INDEX IF NOT EXISTS idx_renders_video ON video_renders(video_id);
