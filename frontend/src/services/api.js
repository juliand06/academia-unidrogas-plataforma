// ============================================================================
// frontend/src/services/api.js
// Cliente HTTP robusto: verifica res.ok, timeout con AbortController,
// errores tipados, manejo de respuestas no-JSON y callback global en 401.
// ============================================================================

export class ApiError extends Error {
  constructor(message, { status = 0, detalles = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detalles = detalles;
  }
}

let onUnauthorizedHandler = null;

export function setOnUnauthorized(fn) {
  onUnauthorizedHandler = fn;
}

async function request(url, options = {}, { timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;

    if (res.status === 401 && onUnauthorizedHandler && !url.includes('/api/auth/login')) {
      onUnauthorizedHandler();
    }

    if (!res.ok) {
      const msg = data?.error || `Error HTTP ${res.status}`;
      throw new ApiError(msg, { status: res.status, detalles: data?.detalles || [] });
    }

    if (!data) {
      throw new ApiError('Respuesta inesperada del servidor.', { status: res.status });
    }

    return data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError('La solicitud excedió el tiempo de espera.', { status: 408 });
    }
    if (err instanceof ApiError) throw err;
    throw new ApiError('No se pudo conectar con el servidor. Verifica tu conexión.', { status: 0 });
  } finally {
    clearTimeout(timer);
  }
}

function toQuery(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const q = sp.toString();
  return q ? `?${q}` : '';
}

export const api = {
  obtenerEstado: () => request('/api/estado'),
  me: () => request('/api/auth/me'),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  obtenerCatalogos: () => request('/api/produccion/catalogos'),
  obtenerEstadisticas: () => request('/api/produccion/estadisticas'),
  listarUsuarios: (params) => request(`/api/usuarios${toQuery(params)}`),
  crearUsuario: (payload) => request('/api/usuarios', { method: 'POST', body: JSON.stringify(payload) }),
  desactivarUsuario: (id) => request(`/api/usuarios/${id}/desactivar`, { method: 'PATCH' }),
  listarAuditoria: (params) => request(`/api/usuarios/auditoria${toQuery(params)}`),

  listarDocumentos: (params) => request(`/api/rag/documentos${toQuery(params)}`),
  cargarDocumento: (payload) => request('/api/rag/documentos', { method: 'POST', body: JSON.stringify(payload) }),
  desactivarDocumento: (id) => request(`/api/rag/documentos/${id}`, { method: 'DELETE' }),
  sugerirGuion: (payload) => request('/api/rag/consultar', { method: 'POST', body: JSON.stringify(payload) }),

  listarVideos: (params) => request(`/api/produccion/videos${toQuery(params)}`),
  obtenerVideo: (id) => request(`/api/produccion/videos/${id}`),
  crearVideo: (payload) => request('/api/produccion/videos', { method: 'POST', body: JSON.stringify(payload) }),
  reintentarVideo: (id) => request(`/api/produccion/videos/${id}/reintentar`, { method: 'POST' }),
  reRenderVideo: (id, payload) =>
    request(`/api/produccion/videos/${id}/re-render`, { method: 'POST', body: JSON.stringify(payload) }),
  publicarBorrador: (id) => request(`/api/produccion/videos/${id}/publicar-borrador`, { method: 'POST' }),
  revisarVideo: (id, payload) =>
    request(`/api/produccion/videos/${id}/revision`, { method: 'PATCH', body: JSON.stringify(payload) }),

  obtenerCreditos: () => request('/api/estudio/creditos'),
  validarGuion: (guion) => request('/api/estudio/validar-guion', { method: 'POST', body: JSON.stringify({ guion }) }),
  listarMarca: () => request('/api/estudio/marca'),
  listarMarcaCompleto: () => request('/api/estudio/marca?completo=1'),
  crearRecursoMarca: (payload) => request('/api/estudio/marca', { method: 'POST', body: JSON.stringify(payload) }),
  obtenerIntegraciones: () => request('/api/estudio/integraciones'),
  probarIntegracion: (proveedor) =>
    request(`/api/estudio/integraciones/probar/${encodeURIComponent(proveedor)}`, { method: 'POST' }),
};
