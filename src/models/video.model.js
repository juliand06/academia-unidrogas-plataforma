// ============================================================================
// src/models/video.model.js
// Modelo relacional completo de videos, video_renders (1 fila por orientación),
// video_fuentes (trazabilidad RAG real) y flujo de revisión clínica.
// ============================================================================

const crypto = require('crypto');
const db = require('../config/db');
const auditoriaModel = require('./auditoria.model');

function crearEnCola({
  titulo,
  curso = 'General',
  plantillaMarca = 'Academia · Institucional',
  indicaciones = '',
  acabado = {},
  segundosAvatar = 0,
  estadoInicial = 'en_cola',
  guion,
  guionOrigen = 'manual',
  fuentesValidadas = [],
  orientacion = 'horizontal',
  vozId,
  avatarId,
  estabilidad = 0.6,
  velocidad = 1.0,
  modo = 'simulacion',
  creadoPor,
}) {
  return db.withTransaction(() => {
    const jobId = `VID-${crypto.randomUUID()}`;
    const usadoRag = guionOrigen === 'rag' || guionOrigen === 'rag_editado' ? 1 : 0;

    const res = db
      .prepare(`
        INSERT INTO videos (
          job_id, titulo, curso, plantilla_marca, indicaciones, acabado_json, segundos_avatar,
          guion, usado_rag, guion_origen, fuentes_rag_json,
          orientacion, voz_id, avatar_id, estabilidad, velocidad,
          modo, estado, creado_por
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        jobId,
        titulo,
        curso,
        plantillaMarca,
        indicaciones,
        JSON.stringify(acabado || {}),
        Number(segundosAvatar || 0),
        guion,
        usadoRag,
        guionOrigen,
        JSON.stringify(fuentesValidadas),
        orientacion,
        vozId,
        avatarId,
        estabilidad,
        velocidad,
        modo,
        estadoInicial,
        creadoPor
      );

    const videoId = Number(res.lastInsertRowid);

    // Insertar filas normalizadas en video_renders (1 por orientación)
    const orientaciones = orientacion === 'ambas' ? ['horizontal', 'vertical'] : [orientacion];
    const stmtRender = db.prepare(
      'INSERT INTO video_renders (video_id, orientacion, estado) VALUES (?, ?, ?)'
    );
    for (const ori of orientaciones) {
      stmtRender.run(videoId, ori, 'pendiente');
    }

    // Insertar filas normalizadas en video_fuentes (trazabilidad RAG real)
    if (fuentesValidadas.length > 0) {
      const stmtFuente = db.prepare(`
        INSERT OR IGNORE INTO video_fuentes
          (video_id, fragmento_id, documento_id, documento_version, relevancia)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const f of fuentesValidadas) {
        stmtFuente.run(videoId, f.fragmentoId, f.documentoId, f.documentoVersion || 1, f.relevancia);
      }
    }

    auditoriaModel.registrar({
      usuarioId: creadoPor,
      accion: 'CREAR_VIDEO',
      entidad: 'videos',
      entidadId: jobId,
      detalle: { titulo, orientacion, guionOrigen, totalFuentes: fuentesValidadas.length },
    });

    return obtenerPorId(videoId);
  });
}

function obtenerPorId(id) {
  const video = db
    .prepare(`
      SELECT
        v.*,
        u.nombre AS creador_nombre,
        u.rol AS creador_rol,
        u.correo AS creador_correo,
        rev.nombre AS aprobado_por_nombre
      FROM videos v
      INNER JOIN usuarios u ON u.id = v.creado_por
      LEFT JOIN usuarios rev ON rev.id = v.aprobado_por
      WHERE v.id = ?
    `)
    .get(id);

  if (!video) return null;

  video.renders = db
    .prepare('SELECT * FROM video_renders WHERE video_id = ? ORDER BY id ASC')
    .all(id);

  video.fuentes = db
    .prepare(`
      SELECT
        vf.fragmento_id, vf.documento_id, vf.documento_version, vf.relevancia,
        d.titulo AS documento_titulo, d.categoria AS documento_categoria,
        f.encabezado AS fragmento_encabezado
      FROM video_fuentes vf
      INNER JOIN documentos_rag d ON d.id = vf.documento_id
      INNER JOIN fragmentos_rag f ON f.id = vf.fragmento_id
      WHERE vf.video_id = ?
      ORDER BY vf.relevancia DESC
    `)
    .all(id);

  return video;
}

function listar({ usuarioId = null, estado = null, busqueda = null, pagina = 1, limite = 25 } = {}) {
  const condiciones = [];
  const params = [];

  if (usuarioId) {
    condiciones.push('v.creado_por = ?');
    params.push(usuarioId);
  }
  if (estado) {
    condiciones.push('v.estado = ?');
    params.push(estado);
  }
  if (busqueda) {
    condiciones.push('(v.titulo LIKE ? OR u.nombre LIKE ? OR v.job_id LIKE ?)');
    const like = `%${busqueda}%`;
    params.push(like, like, like);
  }

  const whereSql = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const lim = Math.min(200, Math.max(1, Number(limite) || 25));
  const pag = Math.max(1, Number(pagina) || 1);
  const offset = (pag - 1) * lim;

  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM videos v INNER JOIN usuarios u ON u.id = v.creado_por ${whereSql}`)
    .get(...params);

  const videos = db
    .prepare(`
      SELECT
        v.*,
        u.nombre AS creador_nombre,
        u.rol AS creador_rol,
        rev.nombre AS aprobado_por_nombre,
        (SELECT COUNT(*) FROM video_fuentes vf WHERE vf.video_id = v.id) AS total_fuentes
      FROM videos v
      INNER JOIN usuarios u ON u.id = v.creado_por
      LEFT JOIN usuarios rev ON rev.id = v.aprobado_por
      ${whereSql}
      ORDER BY v.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, lim, offset);

  return { total, pagina: pag, limite: lim, videos };
}

function actualizarEstado(videoId, estado, errorMensaje = null) {
  db.prepare('UPDATE videos SET estado = ?, error_mensaje = ? WHERE id = ?').run(
    estado,
    errorMensaje,
    videoId
  );
}

function registrarAudioCompletado(videoId, { archivoAudio, caracteres, duracionSeg }) {
  db.prepare(`
    UPDATE videos
    SET archivo_audio = ?, caracteres_elevenlabs = ?, duracion_estimada_seg = ?
    WHERE id = ?
  `).run(archivoAudio, caracteres, duracionSeg, videoId);
}

function actualizarRender(renderId, campos) {
  const sets = [];
  const params = [];
  for (const [k, v] of Object.entries(campos)) {
    sets.push(`${k} = ?`);
    params.push(v);
  }
  if (!sets.length) return;
  params.push(renderId);
  db.prepare(`UPDATE video_renders SET ${sets.join(', ')} WHERE id = ?`).run(...params);
}

function sincronizarResumenRenders(videoId) {
  const renders = db.prepare('SELECT * FROM video_renders WHERE video_id = ?').all(videoId);
  const heygenArchivos = renders.map((r) => r.archivo_heygen).filter(Boolean);
  const finalArchivos = renders.map((r) => r.archivo_final).filter(Boolean);
  const creditosHeygen = renders.filter((r) => r.archivo_heygen).length;
  const rendersShotstack = renders.filter((r) => r.archivo_final).length;

  db.prepare(`
    UPDATE videos
    SET archivo_video_heygen = ?, archivo_video_final = ?,
        creditos_heygen = ?, renders_shotstack = ?
    WHERE id = ?
  `).run(
    heygenArchivos.join(', ') || null,
    finalArchivos.join(', ') || null,
    creditosHeygen,
    rendersShotstack,
    videoId
  );
}

function registrarRevision(videoId, { decision, comentario, revisorId }) {
  return db.withTransaction(() => {
    const ahora = new Date().toISOString();
    db.prepare(`
      UPDATE videos
      SET estado = ?, aprobado_por = ?, aprobado_en = ?, comentario_revision = ?
      WHERE id = ?
    `).run(decision, revisorId, ahora, comentario || null, videoId);

    auditoriaModel.registrar({
      usuarioId: revisorId,
      accion: decision === 'aprobado' ? 'APROBAR_VIDEO' : 'RECHAZAR_VIDEO',
      entidad: 'videos',
      entidadId: videoId,
      detalle: { decision, comentario },
    });

    return obtenerPorId(videoId);
  });
}

function listarPendientesDeReanudar() {
  return db
    .prepare(
      "SELECT id FROM videos WHERE estado IN ('en_cola', 'generando_audio', 'generando_avatar', 'renderizando') ORDER BY id ASC"
    )
    .all()
    .map((r) => r.id);
}

function obtenerResumenGlobal() {
  return db
    .prepare(`
      SELECT
        COUNT(*) AS total_videos,
        SUM(CASE WHEN estado = 'aprobado' THEN 1 ELSE 0 END) AS videos_aprobados,
        SUM(CASE WHEN estado = 'en_revision' THEN 1 ELSE 0 END) AS videos_en_revision,
        SUM(CASE WHEN estado = 'error' THEN 1 ELSE 0 END) AS videos_con_error,
        COALESCE(SUM(caracteres_elevenlabs), 0) AS total_caracteres,
        COALESCE(SUM(creditos_heygen), 0) AS total_creditos_heygen,
        COALESCE(SUM(renders_shotstack), 0) AS total_renders,
        COALESCE(SUM(CASE WHEN guion_origen = 'rag' THEN 1 ELSE 0 END), 0) AS videos_con_rag_pleno,
        COALESCE(SUM(usado_rag), 0) AS videos_con_rag
      FROM videos
    `)
    .get();
}

function obtenerEstadisticasDashboard() {
  const porSemana = db
    .prepare(`
      SELECT
        strftime('%Y-W%W', creado_en) AS semana,
        COUNT(*) AS total,
        SUM(CASE WHEN estado = 'aprobado' THEN 1 ELSE 0 END) AS aprobados
      FROM videos
      GROUP BY semana
      ORDER BY semana DESC
      LIMIT 8
    `)
    .all()
    .reverse();

  const porIntegrante = db
    .prepare(`
      SELECT
        u.nombre,
        COUNT(v.id) AS videos,
        COALESCE(SUM(v.caracteres_elevenlabs), 0) AS caracteres,
        COALESCE(SUM(v.creditos_heygen), 0) AS creditos_heygen
      FROM usuarios u
      LEFT JOIN videos v ON v.creado_por = u.id
      WHERE u.activo = 1
      GROUP BY u.id
      ORDER BY videos DESC, u.nombre ASC
      LIMIT 8
    `)
    .all();

  return { resumen: obtenerResumenGlobal(), porSemana, porIntegrante };
}

function registrarMarcasTiempo(videoId, marcasTiempo = []) {
  db.prepare('UPDATE videos SET marcas_tiempo_json = ? WHERE id = ?').run(
    JSON.stringify(marcasTiempo || []),
    videoId
  );
}

function registrarMinutosRender(videoId, minutosSumados) {
  db.prepare('UPDATE videos SET minutos_render = ROUND(COALESCE(minutos_render, 0) + ?, 2) WHERE id = ?').run(
    Number(minutosSumados || 0),
    videoId
  );
}

function publicarBorrador(videoId, usuarioId) {
  return db.withTransaction(() => {
    db.prepare("UPDATE videos SET estado = 'en_cola', error_mensaje = NULL WHERE id = ?").run(videoId);
    auditoriaModel.registrar({
      usuarioId,
      accion: 'PUBLICAR_BORRADOR',
      entidad: 'videos',
      entidadId: videoId,
      detalle: {},
    });
    return obtenerPorId(videoId);
  });
}

// Re-renderiza únicamente la capa de edición (Shotstack) sin volver a gastar voz (ElevenLabs) ni avatar (HeyGen)
function prepararReRender(videoId, { ajusteTexto = '', acabadoParcial = {}, usuarioId }) {
  return db.withTransaction(() => {
    const actual = obtenerPorId(videoId);
    if (!actual) return null;

    let acabadoActual = {};
    try {
      acabadoActual = JSON.parse(actual.acabado_json || '{}');
    } catch {
      acabadoActual = {};
    }

    const nuevoAcabado = { ...acabadoActual, ...acabadoParcial };
    const nuevaIndicacion = ajusteTexto
      ? [actual.indicaciones, `Ajuste v${(actual.version || 1) + 1}: ${ajusteTexto}`].filter(Boolean).join('\n')
      : actual.indicaciones;

    db.prepare(`
      UPDATE videos
      SET acabado_json = ?, indicaciones = ?, version = COALESCE(version, 1) + 1, estado = 'en_cola', error_mensaje = NULL
      WHERE id = ?
    `).run(JSON.stringify(nuevoAcabado), nuevaIndicacion, videoId);

    // Mantener archivo_heygen intacto; solo marcar archivo_final = NULL y estado = 'pendiente' para re-renderizar
    db.prepare(`
      UPDATE video_renders
      SET estado = 'pendiente', archivo_final = NULL, error_mensaje = NULL
      WHERE video_id = ?
    `).run(videoId);

    auditoriaModel.registrar({
      usuarioId,
      accion: 'RE_RENDER_SIN_GASTO_VOZ',
      entidad: 'videos',
      entidadId: videoId,
      detalle: { ajusteTexto, nuevoAcabado, version: (actual.version || 1) + 1 },
    });

    return obtenerPorId(videoId);
  });
}

function obtenerConsumoPorVideo() {
  return db
    .prepare(`
      SELECT
        v.id, v.titulo, v.curso, v.estado, v.version, v.orientacion,
        v.caracteres_elevenlabs, v.segundos_avatar, v.duracion_estimada_seg,
        v.minutos_render, v.renders_shotstack, v.creado_en,
        u.nombre AS creador_nombre
      FROM videos v
      INNER JOIN usuarios u ON u.id = v.creado_por
      ORDER BY v.id DESC
      LIMIT 50
    `)
    .all();
}

module.exports = {
  crearEnCola,
  obtenerPorId,
  listar,
  actualizarEstado,
  registrarAudioCompletado,
  registrarMarcasTiempo,
  registrarMinutosRender,
  publicarBorrador,
  prepararReRender,
  obtenerConsumoPorVideo,
  actualizarRender,
  sincronizarResumenRenders,
  registrarRevision,
  listarPendientesDeReanudar,
  obtenerResumenGlobal,
  obtenerEstadisticasDashboard,
};
