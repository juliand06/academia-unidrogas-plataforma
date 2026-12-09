// ============================================================================
// scripts/reintentar-video-7.js
// Reintenta el video ID 7 reutilizando el audio de ElevenLabs ya generado,
// pasando por HeyGen (engine corregido) y luego Remotion 1080p.
// ============================================================================

require('dotenv').config();
const db = require('./../src/config/db');
const videoModel = require('./../src/models/video.model');
const pipeline = require('./../src/services/pipeline.service');
const fs = require('fs');
const path = require('path');
const { cargarEntorno } = require('./../src/config/env');

const VIDEO_ID = 7;

async function main() {
  const env = cargarEntorno();
  console.log('Modo simulacion:', env.modoSimulacion);

  const video = videoModel.obtenerPorId(VIDEO_ID);
  if (!video) {
    console.error('Video 7 no encontrado.');
    process.exit(1);
  }

  console.log('Estado actual:', video.estado);
  console.log('Audio existente:', video.archivo_audio);
  console.log('Duracion estimada:', video.duracion_estimada_seg);

  const rutaAudio = video.archivo_audio
    ? path.join(env.outputDir, video.archivo_audio)
    : null;
  console.log('Ruta audio:', rutaAudio);
  console.log('Audio existe en disco:', rutaAudio ? fs.existsSync(rutaAudio) : false);

  if (!rutaAudio || !fs.existsSync(rutaAudio)) {
    console.error('No hay audio de ElevenLabs previo para reutilizar. Abortando.');
    process.exit(1);
  }

  // Poner el video en cola para reintentar (reutiliza audio y avatar si ya existen)
  videoModel.actualizarEstado(VIDEO_ID, 'en_cola', null);
  const renders = db
    .prepare('SELECT * FROM video_renders WHERE video_id = ?')
    .all(VIDEO_ID);
  for (const render of renders) {
    db.prepare(
      `UPDATE video_renders SET estado = 'pendiente', archivo_final = NULL, error_mensaje = NULL WHERE id = ?`
    ).run(render.id);
  }

  console.log('Video 7 reencolado. Ejecutando pipeline...');
  await pipeline.ejecutarPipelineVideo(VIDEO_ID);

  const actualizado = videoModel.obtenerPorId(VIDEO_ID);
  console.log('Estado final:', actualizado.estado);
  console.log('Error:', actualizado.error_mensaje);
  console.log('Renders:', JSON.stringify(actualizado.renders, null, 2));

  if (actualizado.estado === 'en_revision' || actualizado.estado === 'aprobado') {
    console.log('EXITO: Video 7 renderizado y listo para revision.');
  } else if (actualizado.estado === 'error') {
    console.error('FALLO: El video quedo en error.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Error inesperado:', err);
  process.exit(1);
});
