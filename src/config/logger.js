// ============================================================================
// src/config/logger.js
// Logger estructurado con pino (nunca registra secretos ni guiones completos).
// ============================================================================

const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'password_hash',
      'token',
      'apiKey',
      '*.apiKey',
      '*.password',
    ],
    censor: '[REDACTADO]',
  },
  base: { servicio: 'academia-unidrogas-plataforma' },
  timestamp: pino.stdTimeFunctions.isoTime,
});

module.exports = logger;
