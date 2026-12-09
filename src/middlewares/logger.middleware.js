// ============================================================================
// src/middlewares/logger.middleware.js
// Registro estructurado de peticiones HTTP con pino.
// ============================================================================

const logger = require('../config/logger');

function loggerMiddleware(req, res, next) {
  const inicio = Date.now();
  res.on('finish', () => {
    logger.info({
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Date.now() - inicio,
      userId: req.usuario?.id || null,
    });
  });
  next();
}

module.exports = loggerMiddleware;
