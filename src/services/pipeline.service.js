// ============================================================================
// src/services/pipeline.service.js
// Cola asíncrona en memoria respaldada por SQLite:
//   - Ejecuta ElevenLabs -> HeyGen -> Shotstack sin bloquear la petición HTTP.
//   - Compensación: conserva artefactos ya generados y nunca vuelve a pagar
//     una etapa ya completada al reintentar.
//   - Reanuda trabajos pendientes al arrancar el servidor.
// ============================================================================

const fs = require('fs');
const path = require('path');
const { cargarEntorno } = require('../config/env');
const logger = require('../config/logger');
const videoModel = require('../models/video.model');
const auditoriaModel = require('../models/auditoria.model');
const elevenlabsService = require('./elevenlabs.service');
const heygenService = require('./heygen.service');
const edicionService = require('./edicion.service');
const remotionService = require('./remotion.service');
const { parsearGuionEtiquetado } = require('./guion-etiquetas.service');
const { firmarUrlTemporal } = require('./media-token.service');

const cola = [];
const enProceso = new Set();
let procesando = false;

function encolarVideo(videoId) {
  if (enProceso.has(videoId) || cola.includes(videoId)) return;
  cola.push(videoId);
  setImmediate(drenarCola);
}

async function drenarCola() {
  if (procesando) return;
  procesando = true;
  try {
    while (cola.length > 0) {
      const videoId = cola.shift();
      enProceso.add(videoId);
      try {
        await ejecutarPipelineVideo(videoId);
      } finally {
        enProceso.delete(videoId);
      }
    }
  } finally {
    procesando = false;
  }
}

async function ejecutarPipelineVideo(videoId) {
  const env = cargarEntorno();
  const video = videoModel.obtenerPorId(videoId);
  if (!video) return;

  let etapaActual = 'inicio';
  const parsed = parsearGuionEtiquetado(video.guion);
  let acabado = {};
  try {
    acabado = JSON.parse(video.acabado_json || '{}');
  } catch {
    acabado = {};
  }
  if (!acabado.textoBanner && parsed.banners.length > 0) {
    acabado.textoBanner = parsed.banners[0];
  }

  let marcasTiempo = [];
  try {
    marcasTiempo = JSON.parse(video.marcas_tiempo_json || '[]');
  } catch {
    marcasTiempo = [];
  }

  try {
    // ------------------------------------------------------------------------
    // ETAPA 1: AUDIO (ElevenLabs) — reutiliza si ya fue generado en intento previo
    // ------------------------------------------------------------------------
    let archivoAudio = video.archivo_audio;
    let duracionSeg = video.duracion_estimada_seg;
    const rutaAudioExistente = archivoAudio ? path.join(env.outputDir, archivoAudio) : null;

    if (!archivoAudio || !fs.existsSync(rutaAudioExistente)) {
      etapaActual = 'generando_audio';
      videoModel.actualizarEstado(videoId, 'generando_audio', null);

      const audio = await elevenlabsService.generarAudio({
        texto: parsed.textoHabladoLimpio,
        voiceId: video.voz_id,
        stability: video.estabilidad,
        speed: video.velocidad,
      });

      archivoAudio = audio.archivoGuardado;
      duracionSeg = audio.duracionEstimadaSeg;
      marcasTiempo = audio.marcasTiempo || [];
      videoModel.registrarAudioCompletado(videoId, {
        archivoAudio,
        caracteres: audio.caracteresUsados,
        duracionSeg,
      });
      if (marcasTiempo.length > 0) {
        videoModel.registrarMarcasTiempo(videoId, marcasTiempo);
      }
    }

    const audioUrlPublica = firmarUrlTemporal(archivoAudio);

    // ------------------------------------------------------------------------
    // ETAPA 2 y 3: POR CADA ORIENTACIÓN (video_renders)
    // ------------------------------------------------------------------------
    const renders = video.renders || [];
    for (const render of renders) {
      if (render.estado === 'completado' && render.archivo_final) {
        continue; // Ya completado, no repetir
      }

      const estiloSinAvatar = acabado.estiloNarrativo === 'storytelling' || acabado.estiloNarrativo === 'motion_graphics';
      const usarRemotion = !env.modoSimulacion && env.motorRender === 'remotion';
      const usarModoSinAvatar = (env.modoHibrido || (!env.modoSimulacion && estiloSinAvatar))
        && (usarRemotion || (env.shotstackApiKey && !env.shotstackApiKey.startsWith('pega_aqui')));

      if (usarModoSinAvatar) {
        // MODO SIN AVATAR / STORYTELLING REAL: ElevenLabs MP3 real -> Remotion 1080p (o Shotstack)
        etapaActual = `renderizando:${render.orientacion}`;
        videoModel.actualizarEstado(videoId, 'renderizando', null);
        videoModel.actualizarRender(render.id, { estado: 'renderizando', error_mensaje: null });

        const ed = usarRemotion
          ? await remotionService.renderizarConRemotion({
              titulo: video.titulo,
              curso: video.curso,
              rutaAudioLocal: path.join(env.outputDir, archivoAudio),
              duracionSeg,
              orientacion: render.orientacion,
              acabado,
              marcasTiempo,
              guion: parsed.textoHabladoLimpio,
              creditos: parsed.creditos,
              textosPantalla: parsed.textosPantalla,
            })
          : await edicionService.renderizarCapsulaHibrida({
              titulo: video.titulo,
              guion: parsed.textoHabladoLimpio,
              rutaAudioLocal: path.join(env.outputDir, archivoAudio),
              duracionSeg,
              orientacion: render.orientacion,
              acabado,
              marcasTiempo,
            });

        videoModel.actualizarRender(render.id, {
          shotstack_render_id: ed.shotstackRenderId,
          archivo_final: ed.archivoFinal,
          estado: 'completado',
          error_mensaje: null,
        });
        videoModel.registrarMinutosRender(videoId, Number(((duracionSeg || 15) / 60).toFixed(2)));
        videoModel.sincronizarResumenRenders(videoId);
        continue;
      }

      // ETAPA 2: AVATAR (HeyGen)
      let archivoHeygen = render.archivo_heygen;
      let heygenVideoUrl = archivoHeygen ? firmarUrlTemporal(archivoHeygen) : null;
      const rutaHeygenExistente = archivoHeygen ? path.join(env.outputDir, archivoHeygen) : null;

      if (!archivoHeygen || !fs.existsSync(rutaHeygenExistente)) {
        etapaActual = `generando_avatar:${render.orientacion}`;
        videoModel.actualizarEstado(videoId, 'generando_avatar', null);
        videoModel.actualizarRender(render.id, { estado: 'generando_avatar', error_mensaje: null });

        const hg = await heygenService.generarYEsperarVideo({
          titulo: video.titulo,
          avatarId: video.avatar_id,
          audioUrlPublica,
          rutaAudioLocal: env.modoSimulacion ? null : path.join(env.outputDir, archivoAudio),
          heygenVideoIdExistente: render.heygen_video_id || null,
          onVideoIdCreado: (nuevoId) => videoModel.actualizarRender(render.id, { heygen_video_id: nuevoId }),
          orientacion: render.orientacion,
        });

        archivoHeygen = hg.archivoGuardado;
        heygenVideoUrl = hg.videoUrl || firmarUrlTemporal(archivoHeygen);
        if (hg.duracionSeg) duracionSeg = hg.duracionSeg;

        videoModel.actualizarRender(render.id, {
          heygen_video_id: hg.heygenVideoId,
          archivo_heygen: archivoHeygen,
          estado: 'renderizando',
        });
        videoModel.sincronizarResumenRenders(videoId);
      }

      // ETAPA 3: EDICIÓN CON MARCA (Remotion 1080p sin marca de agua por defecto, o Shotstack)
      etapaActual = `renderizando:${render.orientacion}`;
      videoModel.actualizarEstado(videoId, 'renderizando', null);
      videoModel.actualizarRender(render.id, { estado: 'renderizando', error_mensaje: null });

      let ed;
      if (usarRemotion) {
        ed = await remotionService.renderizarConRemotion({
          titulo: video.titulo,
          curso: video.curso,
          rutaAvatarLocal: path.join(env.outputDir, archivoHeygen),
          duracionSeg,
          orientacion: render.orientacion,
          acabado,
          marcasTiempo,
          guion: parsed.textoHabladoLimpio,
          creditos: parsed.creditos,
          textosPantalla: parsed.textosPantalla,
        });
      } else {
        // Si estamos en modo real con Shotstack y el video de HeyGen se reutilizó de disco (en re-render), subirlo a Shotstack Ingest
        if (!env.modoSimulacion && (!heygenVideoUrl || heygenVideoUrl.includes('localhost')) && rutaHeygenExistente && fs.existsSync(rutaHeygenExistente)) {
          heygenVideoUrl = await edicionService.subirAudioAShotstack(rutaHeygenExistente);
        }

        ed = await edicionService.renderizarYEsperar({
          titulo: video.titulo,
          videoUrl: heygenVideoUrl,
          duracionSeg,
          orientacion: render.orientacion,
          acabado,
          marcasTiempo,
          guion: parsed.textoHabladoLimpio,
          creditos: parsed.creditos,
          textosPantalla: parsed.textosPantalla,
        });
      }

      videoModel.actualizarRender(render.id, {
        shotstack_render_id: ed.shotstackRenderId,
        archivo_final: ed.archivoFinal,
        estado: 'completado',
        error_mensaje: null,
      });
      videoModel.registrarMinutosRender(videoId, Number(((duracionSeg || 15) / 60).toFixed(2)));
      videoModel.sincronizarResumenRenders(videoId);
    }

    // Nunca se publica sin revisión humana explícita -> pasa a 'en_revision'
    videoModel.actualizarEstado(videoId, 'en_revision', null);
    auditoriaModel.registrar({
      usuarioId: video.creado_por,
      accion: 'VIDEO_LISTO_REVISION',
      entidad: 'videos',
      entidadId: video.job_id,
      detalle: { videoId },
    });
  } catch (err) {
    logger.error({ videoId, etapaActual, err: err.message }, 'Error en pipeline de video');
    videoModel.actualizarEstado(videoId, 'error', `Falló en ${etapaActual}: ${err.message}`);
    auditoriaModel.registrar({
      usuarioId: video.creado_por,
      accion: 'ERROR_PIPELINE_VIDEO',
      entidad: 'videos',
      entidadId: video.job_id,
      detalle: { etapaActual, error: err.message },
    });
  }
}

function reanudarPendientes() {
  const pendientes = videoModel.listarPendientesDeReanudar();
  for (const id of pendientes) {
    encolarVideo(id);
  }
  return pendientes.length;
}

// Espera a que un video termine de procesarse (útil en pruebas automatizadas)
async function esperarVideo(videoId, timeoutMs = 10000) {
  const limite = Date.now() + timeoutMs;
  while (Date.now() < limite) {
    const v = videoModel.obtenerPorId(videoId);
    if (v && ['en_revision', 'aprobado', 'rechazado', 'error'].includes(v.estado)) {
      return v;
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  return videoModel.obtenerPorId(videoId);
}

module.exports = {
  encolarVideo,
  ejecutarPipelineVideo,
  reanudarPendientes,
  esperarVideo,
};
