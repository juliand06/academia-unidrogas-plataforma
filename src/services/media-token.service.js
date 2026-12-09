// ============================================================================
// src/services/media-token.service.js
// Genera y verifica tokens JWT temporales para exponer un archivo puntual
// (ej. audio MP3) a servicios externos como HeyGen vía GET /media/:token.
// ============================================================================

const jwt = require('jsonwebtoken');
const { cargarEntorno } = require('../config/env');

function firmarUrlTemporal(nombreArchivo, expiracion = '30m') {
  const env = cargarEntorno();
  const token = jwt.sign({ tipo: 'media', archivo: nombreArchivo }, env.jwtSecret, {
    expiresIn: expiracion,
  });
  return `${env.publicBaseUrl.replace(/\/$/, '')}/media/${encodeURIComponent(token)}`;
}

function verificarTokenMedia(token) {
  const env = cargarEntorno();
  const payload = jwt.verify(token, env.jwtSecret);
  if (payload.tipo !== 'media' || !payload.archivo || payload.archivo.includes('..') || payload.archivo.includes('/') || payload.archivo.includes('\\')) {
    throw new Error('Token de archivo inválido');
  }
  return payload.archivo;
}

module.exports = { firmarUrlTemporal, verificarTokenMedia };
