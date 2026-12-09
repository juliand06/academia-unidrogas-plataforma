// ============================================================================
// src/models/auditoria.model.js
// Bitácora centralizada de auditoría con paginación y fechas ISO 8601 UTC.
// ============================================================================

const db = require('../config/db');

function registrar({ usuarioId = null, accion, entidad, entidadId = null, detalle = {} }) {
  db.prepare(`
    INSERT INTO auditoria_acciones (usuario_id, accion, entidad, entidad_id, detalle_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(usuarioId, accion, entidad, entidadId ? String(entidadId) : null, JSON.stringify(detalle));
}

function listar({ usuarioId = null, limite = 25, pagina = 1 } = {}) {
  const lim = Math.min(200, Math.max(1, Number(limite) || 25));
  const pag = Math.max(1, Number(pagina) || 1);
  const offset = (pag - 1) * lim;

  if (usuarioId) {
    const { total } = db
      .prepare('SELECT COUNT(*) AS total FROM auditoria_acciones WHERE usuario_id = ?')
      .get(usuarioId);
    const registros = db
      .prepare(`
        SELECT a.*, u.nombre AS usuario_nombre, u.rol AS usuario_rol
        FROM auditoria_acciones a
        LEFT JOIN usuarios u ON u.id = a.usuario_id
        WHERE a.usuario_id = ?
        ORDER BY a.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(usuarioId, lim, offset);
    return { total, pagina: pag, limite: lim, registros };
  }

  const { total } = db.prepare('SELECT COUNT(*) AS total FROM auditoria_acciones').get();
  const registros = db
    .prepare(`
      SELECT a.*, u.nombre AS usuario_nombre, u.rol AS usuario_rol
      FROM auditoria_acciones a
      LEFT JOIN usuarios u ON u.id = a.usuario_id
      ORDER BY a.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(lim, offset);

  return { total, pagina: pag, limite: lim, registros };
}

module.exports = {
  registrar,
  listar,
};
