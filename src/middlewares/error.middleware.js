// ============================================================================
// src/middlewares/error.middleware.js
// Manejo centralizado y seguro de errores: nunca filtra mensajes internos SQL
// ni stack traces al cliente; mapea UNIQUE -> 409 y FK/CHECK -> 400.
// ============================================================================

const crypto = require('crypto');
const logger = require('../config/logger');

function errorMiddleware(err, req, res, next) {
  const correlationId = crypto.randomUUID();
  const msg = String(err?.message || '');

  // Mapeo centralizado de errores SQLite
  if (msg.includes('UNIQUE constraint failed')) {
    return res.status(409).json({
      ok: false,
      error: 'Ya existe un registro con ese valor único.',
      correlationId,
    });
  }

  if (msg.includes('FOREIGN KEY constraint failed') || msg.includes('CHECK constraint failed')) {
    return res.status(400).json({
      ok: false,
      error: 'Los datos enviados incumplen una regla de integridad.',
      correlationId,
    });
  }

  // Errores JSON malformado enviados por express.json()
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      error: 'El cuerpo de la petición no es un JSON válido.',
      correlationId,
    });
  }

  // Errores HTTP controlados (4xx) lanzados explícitamente por la aplicación
  if (err?.status && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({
      ok: false,
      error: err.message,
      correlationId,
    });
  }

  // Errores internos 5xx: registrar detalle completo solo en el log estructurado
  logger.error(
    {
      correlationId,
      method: req.method,
      path: req.originalUrl,
      userId: req.usuario?.id || null,
      err: { message: err?.message, code: err?.code, stack: err?.stack },
    },
    'Error interno no controlado'
  );

  return res.status(500).json({
    ok: false,
    error: 'Error interno del servidor.',
    correlationId,
  });
}

module.exports = errorMiddleware;
