// ============================================================================
// src/services/http.service.js
// Cliente HTTP con AbortController (timeout) y reintentos con backoff
// exponencial únicamente para errores transitorios (429, 5xx o red).
// ============================================================================

const logger = require('../config/logger');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchConReintentos(
  url,
  opciones = {},
  { timeoutMs = 30000, maxReintentos = 3, backoffBaseMs = 500 } = {}
) {
  let ultimoError;

  for (let intento = 0; intento <= maxReintentos; intento++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const resp = await fetch(url, { ...opciones, signal: controller.signal });
      clearTimeout(timer);

      if (resp.ok) return resp;

      // Reintentar solo en 429 o 5xx
      if ((resp.status === 429 || resp.status >= 500) && intento < maxReintentos) {
        const espera = backoffBaseMs * 2 ** intento;
        logger.warn({ url, status: resp.status, intento, espera }, 'Reintentando petición HTTP');
        await esperar(espera);
        continue;
      }

      const detalle = await resp.text().catch(() => '');
      const err = new Error(`HTTP ${resp.status} en servicio externo: ${detalle.slice(0, 200)}`);
      err.httpStatus = resp.status;
      throw err;
    } catch (err) {
      clearTimeout(timer);
      ultimoError = err;
      const esTransitorio = err.name === 'AbortError' || !err.httpStatus || err.httpStatus >= 500 || err.httpStatus === 429;
      if (esTransitorio && intento < maxReintentos) {
        const espera = backoffBaseMs * 2 ** intento;
        await esperar(espera);
        continue;
      }
      throw ultimoError;
    }
  }

  throw ultimoError;
}

module.exports = { fetchConReintentos, esperar };
