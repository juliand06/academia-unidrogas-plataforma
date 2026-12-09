-- ============================================================================
-- Migración 003: Estudio de Video (acabado, guion etiquetado, versiones,
-- trazabilidad de consumo y Biblioteca de Marca).
-- ============================================================================

ALTER TABLE videos ADD COLUMN curso TEXT NOT NULL DEFAULT 'General';
ALTER TABLE videos ADD COLUMN plantilla_marca TEXT NOT NULL DEFAULT 'Academia · Institucional';
ALTER TABLE videos ADD COLUMN indicaciones TEXT NOT NULL DEFAULT '';
ALTER TABLE videos ADD COLUMN acabado_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE videos ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE videos ADD COLUMN marcas_tiempo_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE videos ADD COLUMN segundos_avatar REAL NOT NULL DEFAULT 0;
ALTER TABLE videos ADD COLUMN minutos_render REAL NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS recursos_marca (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL,
  etiqueta_preview TEXT NOT NULL,
  color_fondo TEXT NOT NULL DEFAULT '#eef2f6',
  color_texto TEXT NOT NULL DEFAULT '#0f172a',
  subtitulo TEXT NOT NULL DEFAULT '',
  estado_uso TEXT NOT NULL DEFAULT 'Bloqueado · se usa sin cambios',
  archivo TEXT,
  bloqueado INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO recursos_marca (codigo, nombre, tipo, etiqueta_preview, color_fondo, color_texto, subtitulo, estado_uso, bloqueado) VALUES
  ('logo_principal', 'Logo principal', 'logo', '[LOGO]', '#f1f5f9', '#0f172a', 'PNG transparente', 'Bloqueado · se usa sin cambios', 1),
  ('logo_blanco', 'Logo en blanco', 'logo', '[LOGO]', '#1e293b', '#ffffff', 'PNG transparente', 'Bloqueado · se usa sin cambios', 1),
  ('fuente_titulos', 'Fuente de títulos', 'fuente', 'Aa', '#f1f5f9', '#0f172a', 'Montserrat · OTF', 'Bloqueado · se usa sin cambios', 1),
  ('fuente_texto', 'Fuente de texto', 'fuente', 'Aa', '#f1f5f9', '#0f172a', 'Inter · TTF', 'Bloqueado · se usa sin cambios', 1),
  ('cortinilla_entrada', 'Cortinilla de entrada', 'cortinilla', 'MOV', '#334155', '#ffffff', 'MOV con alfa · 16:9 y 9:16', 'Bloqueado · se usa sin cambios', 1),
  ('cortinilla_salida', 'Cortinilla de salida', 'cortinilla', 'MOV', '#334155', '#ffffff', 'MOV con alfa · 16:9 y 9:16', 'Bloqueado · se usa sin cambios', 1),
  ('banner_modulo', 'Banner de módulo', 'plantilla', 'BANNER', '#0f766e', '#ffffff', 'Plantilla · 16:9 y 9:16', 'Plantilla · solo cambia el texto', 0),
  ('texto_paso', 'Texto de paso', 'plantilla', '1. PASO', '#9a5b13', '#ffffff', 'Plantilla · numerado', 'Plantilla · solo cambia el texto', 0),
  ('look_academia', 'Look Academia', 'color', 'LUT', '#6d44b8', '#ffffff', 'Preset de color · Academia cálido', 'Preset de color', 0),
  ('tomas_apoyo', 'Tomas de apoyo', 'apoyo', 'MP4', '#475569', '#ffffff', 'MP4 · mostrador_01.mp4, mostrador_02.mp4', 'Bloqueado · se usa sin cambios', 0);
