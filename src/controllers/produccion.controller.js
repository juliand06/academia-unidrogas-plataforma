// ============================================================================
// src/controllers/produccion.controller.js
// Producción asíncrona (HTTP 202), seguimiento de estado, reintento con
// compensación, flujo de revisión clínica y descarga con soporte Range.
// ============================================================================

const fs = require('fs');
const path = require('path');
const { cargarEntorno } = require('../config/env');
const videoModel = require('../models/video.model');
const ragModel = require('../models/rag.model');
const ragService = require('../services/rag.service');
const elevenlabsService = require('../services/elevenlabs.service');
const heygenService = require('../services/heygen.service');
const edicionService = require('../services/edicion.service');
const pipelineService = require('../services/pipeline.service');
const { parsearGuionEtiquetado } = require('../services/guion-etiquetas.service');

async function obtenerCatalogos(req, res, next) {
  try {
    const [voces, avatares, marca] = await Promise.all([
      elevenlabsService.obtenerVoces(),
      heygenService.obtenerAvatares(),
      edicionService.cargarConfigMarca(),
    ]);
    res.json({ ok: true, voces: voces.voces, avatares: avatares.avatares, marca });
  } catch (error) {
    next(error);
  }
}

function obtenerEstadisticas(req, res, next) {
  try {
    const stats = videoModel.obtenerEstadisticasDashboard();
    res.json({ ok: true, ...stats });
  } catch (error) {
    next(error);
  }
}

function listarVideos(req, res, next) {
  try {
    const { usuarioId, estado, busqueda, pagina, limite } = req.query;
    const listado = videoModel.listar({ usuarioId, estado, busqueda, pagina, limite });
    const resumen = videoModel.obtenerResumenGlobal();
    res.json({ ok: true, resumen, ...listado });
  } catch (error) {
    next(error);
  }
}

function obtenerVideoPorId(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID de video inválido.' });
    }
    const video = videoModel.obtenerPorId(id);
    if (!video) {
      return res.status(404).json({ ok: false, error: 'Video no encontrado.' });
    }
    return res.json({ ok: true, video });
  } catch (error) {
    return next(error);
  }
}

async function crearVideo(req, res, next) {
  try {
    const env = cargarEntorno();
    const {
      titulo,
      curso,
      plantillaMarca,
      indicaciones,
      guardarBorrador,
      acabado,
      guion,
      usarRag,
      temaRag,
      guionOrigen,
      fuentes,
      orientacion,
      voiceId,
      avatarId,
      estabilidad,
      velocidad,
    } = req.body;

    // Validar voiceId y avatarId contra el catálogo permitido
    const vozFinal = voiceId || env.elevenlabsVoiceId;
    const avatarFinal = avatarId || heygenService.AVATARES_SIMULADOS[0].avatar_id;

    if (!(await elevenlabsService.esVozPermitida(vozFinal))) {
      return res.status(400).json({
        ok: false,
        error: 'Datos de entrada inválidos.',
        detalles: [{ campo: 'voiceId', mensaje: 'La voz seleccionada no pertenece al catálogo permitido.' }],
      });
    }

    if (!(await heygenService.esAvatarPermitido(avatarFinal))) {
      return res.status(400).json({
        ok: false,
        error: 'Datos de entrada inválidos.',
        detalles: [{ campo: 'avatarId', mensaje: 'El presentador seleccionado no pertenece al catálogo permitido.' }],
      });
    }

    // Resolver guion y fuentes RAG reales
    let guionFinal = (guion || '').trim();
    let origenFinal = guionOrigen;
    let fuentesBrutas = fuentes || [];

    if (usarRag && !guionFinal) {
      const resRag = await ragService.generarGuionConRag({
        tema: temaRag || titulo,
        usuarioId: req.usuario.id,
      });
      guionFinal = resRag.guion;
      origenFinal = resRag.encontroContexto ? 'rag' : 'manual';
      fuentesBrutas = resRag.fuentes || [];
    }

    if (!guionFinal || guionFinal.length < 20) {
      return res.status(400).json({
        ok: false,
        error: 'Datos de entrada inválidos.',
        detalles: [{ campo: 'guion', mensaje: 'El guion debe tener al menos 20 caracteres.' }],
      });
    }

    // Validar en SQLite que los IDs de fuentes enviados existan
    const fuentesValidadas = ragModel.validarFuentes(fuentesBrutas);
    if ((origenFinal === 'rag' || origenFinal === 'rag_editado') && fuentesValidadas.length === 0) {
      origenFinal = 'manual';
    }

    const parsedGuion = parsearGuionEtiquetado(guionFinal);

    const video = videoModel.crearEnCola({
      titulo,
      curso,
      plantillaMarca,
      indicaciones,
      acabado,
      segundosAvatar: parsedGuion.segundosAvatarEstimados,
      estadoInicial: guardarBorrador ? 'borrador' : 'en_cola',
      guion: guionFinal,
      guionOrigen: origenFinal,
      fuentesValidadas,
      orientacion,
      vozId: vozFinal,
      avatarId: avatarFinal,
      estabilidad,
      velocidad,
      modo: env.modoSimulacion ? 'simulacion' : 'real',
      creadoPor: req.usuario.id,
    });

    if (!guardarBorrador) {
      // Ejecutar en segundo plano sin bloquear la respuesta HTTP 202
      pipelineService.encolarVideo(video.id);
    }

    return res.status(guardarBorrador ? 201 : 202).json({
      ok: true,
      mensaje: guardarBorrador ? 'Borrador guardado.' : 'Video encolado para producción.',
      video,
    });
  } catch (error) {
    return next(error);
  }
}

function reintentarVideo(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID inválido.' });
    }
    const video = videoModel.obtenerPorId(id);
    if (!video) {
      return res.status(404).json({ ok: false, error: 'Video no encontrado.' });
    }
    if (video.estado !== 'error') {
      return res.status(409).json({ ok: false, error: 'Solo se pueden reintentar videos en estado de error.' });
    }

    videoModel.actualizarEstado(id, 'en_cola', null);
    pipelineService.encolarVideo(id);

    return res.status(202).json({
      ok: true,
      mensaje: 'Video reencolado; se reutilizarán los artefactos ya generados.',
      video: videoModel.obtenerPorId(id),
    });
  } catch (error) {
    return next(error);
  }
}

function revisarVideo(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID inválido.' });
    }
    const video = videoModel.obtenerPorId(id);
    if (!video) {
      return res.status(404).json({ ok: false, error: 'Video no encontrado.' });
    }
    if (!['en_revision', 'rechazado'].includes(video.estado)) {
      return res.status(409).json({
        ok: false,
        error: 'El video debe estar en revisión para poder aprobarlo o rechazarlo.',
      });
    }

    const { decision, comentario } = req.body;
    const actualizado = videoModel.registrarRevision(id, {
      decision,
      comentario,
      revisorId: req.usuario.id,
    });

    return res.json({
      ok: true,
      mensaje: decision === 'aprobado' ? 'Video aprobado para publicación.' : 'Video rechazado con observaciones.',
      video: actualizado,
    });
  } catch (error) {
    return next(error);
  }
}

// Sirve audio o video final con Content-Type correcto y soporte de Range HTTP
function servirArchivoVideo(req, res, next) {
  try {
    const env = cargarEntorno();
    const id = Number(req.params.id);
    const tipo = req.query.tipo || 'video';
    const orientacion = req.query.orientacion || null;

    const video = videoModel.obtenerPorId(id);
    if (!video) {
      return res.status(404).json({ ok: false, error: 'Video no encontrado.' });
    }

    let nombreArchivo = null;
    let contentType = 'video/mp4';

    if (tipo === 'audio') {
      nombreArchivo = video.archivo_audio;
      contentType = 'audio/mpeg';
    } else {
      const render = orientacion
        ? video.renders.find((r) => r.orientacion === orientacion)
        : video.renders.find((r) => r.archivo_final) || video.renders[0];
      nombreArchivo = render?.archivo_final || null;
    }

    if (!nombreArchivo) {
      return res.status(404).json({ ok: false, error: 'El archivo solicitado aún no está disponible.' });
    }

    const ruta = path.join(env.outputDir, path.basename(nombreArchivo));
    if (!fs.existsSync(ruta)) {
      return res.status(404).json({ ok: false, error: 'Archivo no encontrado en almacenamiento.' });
    }

    const stat = fs.statSync(ruta);
    const range = req.headers.range;

    if (range) {
      const [inicioStr, finStr] = range.replace(/bytes=/, '').split('-');
      const inicio = Number.parseInt(inicioStr, 10);
      const fin = finStr ? Number.parseInt(finStr, 10) : stat.size - 1;
      const chunkSize = fin - inicio + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${inicio}-${fin}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      return fs.createReadStream(ruta, { start: inicio, end: fin }).pipe(res);
    }

    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `inline; filename="${path.basename(nombreArchivo)}"`,
    });
    return fs.createReadStream(ruta).pipe(res);
  } catch (error) {
    return next(error);
  }
}

function reRenderVideo(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID de video inválido.' });
    }
    const { ajusteTexto, acabado } = req.body;
    const video = videoModel.prepararReRender(id, {
      ajusteTexto,
      acabadoParcial: acabado || {},
      usuarioId: req.usuario.id,
    });
    if (!video) {
      return res.status(404).json({ ok: false, error: 'Video no encontrado.' });
    }
    pipelineService.encolarVideo(video.id);
    return res.status(202).json({
      ok: true,
      mensaje: 'Re-renderizado encolado reutilizando voz y avatar (sin consumo extra de ElevenLabs ni HeyGen).',
      video,
    });
  } catch (error) {
    return next(error);
  }
}

function publicarBorrador(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID de video inválido.' });
    }
    const existente = videoModel.obtenerPorId(id);
    if (!existente) {
      return res.status(404).json({ ok: false, error: 'Video no encontrado.' });
    }
    const video = videoModel.publicarBorrador(id, req.usuario.id);
    pipelineService.encolarVideo(video.id);
    return res.status(202).json({ ok: true, mensaje: 'Borrador enviado a generación.', video });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  obtenerCatalogos,
  obtenerEstadisticas,
  listarVideos,
  obtenerVideoPorId,
  crearVideo,
  reintentarVideo,
  reRenderVideo,
  publicarBorrador,
  revisarVideo,
  servirArchivoVideo,
};
