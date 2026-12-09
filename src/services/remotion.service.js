// ============================================================================
// src/services/remotion.service.js
// Motor de renderizado local en 1080p (16:9 y 9:16) con Remotion + React + Edge:
//   - Sin marca de agua y costo US$0 por render.
//   - Usa los insumos oficiales de EDICIÓN BASE (cortinillas, fondos, aviso legal,
//     logo blanco, logo principal, música cursos y fuentes Poppins TTF).
// ============================================================================

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { cargarEntorno } = require('../config/env');

const REMOTION_DIR = path.join(__dirname, '..', '..', 'remotion-studio');
const REMOTION_PUBLIC = path.join(REMOTION_DIR, 'public');
const REMOTION_TEMP_MEDIA = path.join(REMOTION_PUBLIC, '_renders');

function construirSubtitulosFallback(guion, duracionSeg) {
  const frases = String(guion || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((f) => f.length > 3);
  if (frases.length === 0) return [];
  const total = frases.reduce((a, f) => a + f.length, 0) || 1;
  let cursor = 0.2;
  const maxDur = Math.max(3, (Number(duracionSeg) || 8) - 0.4);
  return frases.map((frase) => {
    const dur = Math.max(1.8, Number(((frase.length / total) * maxDur).toFixed(2)));
    const inicio = Number(cursor.toFixed(2));
    cursor += dur;
    return { inicio, fin: Number(cursor.toFixed(2)), texto: frase };
  });
}

function ejecutarComandoRemotion(args) {
  return new Promise((resolve, reject) => {
    const isWin = process.platform === 'win32';
    const cmd = isWin ? 'cmd.exe' : 'npx';
    const finalArgs = isWin ? ['/c', 'npx', 'remotion', ...args] : ['remotion', ...args];

    const proc = spawn(cmd, finalArgs, {
      cwd: REMOTION_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    // Consumir stdout para que el pipe no se llene y bloquee el render en Windows (shortcut: sin parseo de progreso, solo descarga del buffer).
    proc.stdout.on('data', () => {});

    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) return resolve();
      return reject(new Error(`Remotion finalizó con código ${code}: ${stderr.slice(-500)}`));
    });
  });
}

async function renderizarConRemotion({
  titulo,
  curso = 'Academia Unidrogas',
  rutaAvatarLocal = null,
  rutaAudioLocal = null,
  duracionSeg = 10,
  orientacion = 'horizontal',
  acabado = {},
  marcasTiempo = [],
  guion = '',
  creditos = [],
  textosPantalla = [],
}) {
  const env = cargarEntorno();
  await fsp.mkdir(env.outputDir, { recursive: true });
  await fsp.mkdir(REMOTION_TEMP_MEDIA, { recursive: true });

  const renderId = `remotion_${orientacion}_${crypto.randomUUID()}`;
  const nombreFinal = `final_${renderId}.mp4`;
  const rutaSalida = path.join(env.outputDir, nombreFinal);
  const rutaProps = path.join(REMOTION_TEMP_MEDIA, `props_${renderId}.json`);
  const temporales = [rutaProps];

  let avatarPublicRel = '';
  let audioPublicRel = '';

  try {
    if (rutaAvatarLocal && fs.existsSync(rutaAvatarLocal)) {
      const nombreAv = `av_${renderId}.mp4`;
      const destAv = path.join(REMOTION_TEMP_MEDIA, nombreAv);
      await fsp.copyFile(rutaAvatarLocal, destAv);
      temporales.push(destAv);
      avatarPublicRel = `_renders/${nombreAv}`;
    } else if (rutaAudioLocal && fs.existsSync(rutaAudioLocal)) {
      const nombreAu = `au_${renderId}.mp3`;
      const destAu = path.join(REMOTION_TEMP_MEDIA, nombreAu);
      await fsp.copyFile(rutaAudioLocal, destAu);
      temporales.push(destAu);
      audioPublicRel = `_renders/${nombreAu}`;
    }

    const cortinillaNum = String(acabado.cortinilla || '2');
    const cortinillaArchivo = ['1', '2', '3'].includes(cortinillaNum)
      ? `cortinilla-${cortinillaNum}.mp4`
      : 'cortinilla-2.mp4';

    const subtitulos =
      Array.isArray(marcasTiempo) && marcasTiempo.length > 0
        ? marcasTiempo
        : construirSubtitulosFallback(guion, duracionSeg);

    const cred = creditos?.[0];
    const props = {
      titulo: acabado.textoBanner || titulo,
      curso: curso || 'Academia Unidrogas',
      tagline: 'Aprender para crecer',
      creditoNombre: cred?.nombre || 'Camila',
      creditoCargo: cred?.cargo || 'Aprendizaje y Desarrollo',
      textoPaso: textosPantalla?.[0] || '',
      avatarVideo: avatarPublicRel,
      audioSolo: audioPublicRel,
      duracionAvatarSeg: Math.max(4, Number(duracionSeg) || 10),
      incluirAviso: acabado.posicionLeccion === 'primera' || acabado.posicionLeccion === 'ultima',
      cortinilla: cortinillaArchivo,
      tipoBanner: acabado.tipoBanner === 'v2' ? 'v2' : 'v1',
      retrasoBannerSeg: Number(acabado.retrasoBannerSeg ?? 0.3),
      filtroColor: acabado.filtroColor || 'ninguno',
      mostrarSubtitulos: acabado.subtitulos !== false,
      subtitulos,
    };

    await fsp.writeFile(rutaProps, JSON.stringify(props, null, 2), 'utf-8');

    const composicion = orientacion === 'vertical' ? 'CapsulaUnidrogasVertical' : 'CapsulaUnidrogas';
    await ejecutarComandoRemotion(['render', 'src/index.ts', composicion, rutaSalida, `--props=${rutaProps}`]);

    if (!fs.existsSync(rutaSalida)) {
      throw new Error('Remotion no generó el archivo MP4 final.');
    }

    return {
      shotstackRenderId: renderId,
      archivoFinal: nombreFinal,
      rutaArchivo: rutaSalida,
    };
  } finally {
    for (const tmp of temporales) {
      await fsp.unlink(tmp).catch(() => {});
    }
  }
}

function probarConexionRemotion() {
  const tieneCli = fs.existsSync(path.join(REMOTION_DIR, 'node_modules', '.bin', 'remotion.cmd'))
    || fs.existsSync(path.join(REMOTION_DIR, 'node_modules', '.bin', 'remotion'));
  const tieneMusica = fs.existsSync(path.join(REMOTION_PUBLIC, 'musica-cursos.mp3'));
  const tieneCortinilla = fs.existsSync(path.join(REMOTION_PUBLIC, 'cortinilla-2.mp4'));

  if (!tieneCli) {
    return { ok: false, mensaje: 'Remotion no está instalado en remotion-studio/.' };
  }
  return {
    ok: true,
    mensaje: `Remotion 1080p listo (16:9 y 9:16 · US$0 · Sin marca de agua) · Insumos EDICIÓN BASE: ${tieneMusica && tieneCortinilla ? 'completos' : 'parciales'}.`,
  };
}

module.exports = {
  renderizarConRemotion,
  probarConexionRemotion,
};
