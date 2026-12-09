// ============================================================================
// src/models/usuario.model.js
// Gestión de usuarios con control de estado activo y métricas de productividad.
// ============================================================================

const db = require('../config/db');

function listarConMetricas({ incluirInactivos = false } = {}) {
  const filtro = incluirInactivos ? '' : 'WHERE u.activo = 1';
  return db
    .prepare(`
      SELECT
        u.id,
        u.nombre,
        u.correo,
        u.rol,
        u.rol_sistema,
        u.area,
        u.activo,
        u.creado_en,
        (SELECT COUNT(*) FROM videos v WHERE v.creado_por = u.id) AS total_videos,
        (SELECT COUNT(*) FROM videos v WHERE v.creado_por = u.id AND v.estado = 'aprobado') AS videos_aprobados,
        (SELECT COALESCE(SUM(v.caracteres_elevenlabs), 0) FROM videos v WHERE v.creado_por = u.id) AS total_caracteres,
        (SELECT COALESCE(SUM(v.creditos_heygen), 0) FROM videos v WHERE v.creado_por = u.id) AS total_creditos_heygen,
        (SELECT COALESCE(SUM(v.renders_shotstack), 0) FROM videos v WHERE v.creado_por = u.id) AS total_renders,
        (SELECT COUNT(*) FROM documentos_rag d WHERE d.creado_por = u.id AND d.vigente = 1) AS total_documentos_rag,
        (SELECT COUNT(*) FROM auditoria_acciones a WHERE a.usuario_id = u.id) AS total_acciones
      FROM usuarios u
      ${filtro}
      ORDER BY total_videos DESC, u.nombre ASC
    `)
    .all();
}

function obtenerPorId(id) {
  return db
    .prepare('SELECT id, nombre, correo, rol, rol_sistema, area, activo, creado_en FROM usuarios WHERE id = ?')
    .get(id);
}

// Solo devuelve el usuario si está activo (usado para autenticación y escrituras)
function obtenerActivoPorId(id) {
  return db
    .prepare('SELECT id, nombre, correo, rol, rol_sistema, area, activo, creado_en FROM usuarios WHERE id = ? AND activo = 1')
    .get(id);
}

function obtenerPorCorreoConPassword(correo) {
  return db.prepare('SELECT * FROM usuarios WHERE correo = ?').get(correo.trim().toLowerCase());
}

function crear({ nombre, correo, passwordHash, rol = 'Productor', rol_sistema = 'productor', area = 'Academia Unidrogas' }) {
  const res = db
    .prepare(`
      INSERT INTO usuarios (nombre, correo, password_hash, rol, rol_sistema, area)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(nombre.trim(), correo.trim().toLowerCase(), passwordHash, rol.trim(), rol_sistema, area.trim());

  return obtenerPorId(Number(res.lastInsertRowid));
}

function desactivar(id) {
  const res = db.prepare('UPDATE usuarios SET activo = 0 WHERE id = ? AND activo = 1').run(id);
  return res.changes > 0;
}

module.exports = {
  listarConMetricas,
  obtenerPorId,
  obtenerActivoPorId,
  obtenerPorCorreoConPassword,
  crear,
  desactivar,
};
