// ============================================================================
// src/services/heygen.service.js
// Etapa 2: Generación de video con presentador (HeyGen v2), polling hasta
// estado 'completed' y descarga real del MP4 a OUTPUT_DIR.
// ============================================================================

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { cargarEntorno } = require('../config/env');
const { fetchConReintentos, esperar } = require('./http.service');

const HEYGEN_BASE_URL = 'https://api.heygen.com';

const AVATARES_SIMULADOS = [
  { avatar_id: 'Angela-inblackskirt-20220820', avatar_name: 'Angela (Corporativa)' },
  { avatar_id: 'Josh_lite3_20230714', avatar_name: 'Josh (Instructor)' },
  { avatar_id: 'Kristin_public_2_20240108', avatar_name: 'Kristin (Salud / Farmacia)' },
];

function usarHeyGenReal(env) {
  const tieneKey = Boolean(env.heygenApiKey && !env.heygenApiKey.startsWith('pega_aqui'));
  return tieneKey && !env.modoSimulacion;
}

async function obtenerAvatares() {
  const env = cargarEntorno();
  if (!usarHeyGenReal(env) && !env.modoHibrido) {
    return { modo: 'simulacion', avatares: AVATARES_SIMULADOS };
  }
  if (!env.heygenApiKey || env.heygenApiKey.startsWith('pega_aqui')) {
    return { modo: 'simulacion', avatares: AVATARES_SIMULADOS };
  }

  // Consultar primero los avatares privados oficiales de Unidrogas (ej. Avatar Academia Unidrogas)
  const [respPriv, respPub] = await Promise.all([
    fetchConReintentos(`${HEYGEN_BASE_URL}/v3/avatars/looks?ownership=private&limit=20`, {
      headers: { 'x-api-key': env.heygenApiKey, Accept: 'application/json' },
    }).catch(() => null),
    fetchConReintentos(`${HEYGEN_BASE_URL}/v3/avatars/looks?limit=25`, {
      headers: { 'x-api-key': env.heygenApiKey, Accept: 'application/json' },
    }),
  ]);

  const dataPriv = respPriv ? await respPriv.json() : { data: [] };
  const dataPub = await respPub.json();
  const privados = Array.isArray(dataPriv.data) ? dataPriv.data : [];
  const publicos = Array.isArray(dataPub.data) ? dataPub.data : [];

  const AVATAR_CAMILA_ID = 'd4bf05112605279cc492b38d50eb4750';
  const AVATAR_UNI_ID = '385887f4217afd8eb5689e9085f0ce86';
  const AVATAR_EXCLUIDO_ID = 'd0c21e688d7dc969b877451fee29e6e0';
  const prioridadOficial = (id) => (id === AVATAR_CAMILA_ID ? 0 : id === AVATAR_UNI_ID ? 1 : 2);
  const vistos = new Set();
  const combinados = [];
  const ordenadosPrivados = [...privados]
    .filter((x) => (x.id || x.avatar_id) !== AVATAR_EXCLUIDO_ID)
    .sort((a, b) => prioridadOficial(a.id || a.avatar_id) - prioridadOficial(b.id || b.avatar_id));
  for (const a of [...ordenadosPrivados.map((x) => ({ ...x, _esOficial: true })), ...publicos]) {
    const id = a.id || a.avatar_id;
    if (!id || id === AVATAR_EXCLUIDO_ID || vistos.has(id)) continue;
    vistos.add(id);
    const esOficial = id === AVATAR_CAMILA_ID || id === AVATAR_UNI_ID;
    combinados.push({
      avatar_id: id,
      avatar_name: `${esOficial ? '★ ' : ''}${a.name || a.avatar_name || id}${esOficial ? ' (Oficial Academia)' : ''}${a.preferred_orientation ? ` · ${a.preferred_orientation === 'portrait' ? '9:16' : '16:9'}` : ''}`,
      oficial: esOficial,
      preview_image_url: a.preview_image_url || null,
      preferred_orientation: a.preferred_orientation || 'landscape',
      gender: a.gender || '',
      engines: Array.isArray(a.supported_api_engines) ? a.supported_api_engines : [],
    });
  }

  return {
    modo: 'real',
    avatares: combinados.slice(0, 30),
  };
}

async function esAvatarPermitido(avatarId) {
  const { avatares } = await obtenerAvatares();
  return avatares.some((a) => a.avatar_id === avatarId);
}

async function subirAudioAHeyGen(rutaAudioLocal) {
  const env = cargarEntorno();
  const audioBuffer = await fs.readFile(rutaAudioLocal);
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: 'audio/mpeg' }), path.basename(rutaAudioLocal));

  const uploadResp = await fetchConReintentos(`${HEYGEN_BASE_URL}/v3/assets`, {
    method: 'POST',
    headers: { 'x-api-key': env.heygenApiKey },
    body: form,
  });
  const uploadData = await uploadResp.json();
  const audioAssetId = uploadData.data?.id || uploadData.data?.asset_id || uploadData.id || uploadData.asset_id;
  if (!audioAssetId) {
    throw new Error('HeyGen /v3/assets no devolvió un audio_asset_id válido.');
  }
  return audioAssetId;
}

async function generarYEsperarVideo({
  titulo = 'Academia Unidrogas',
  avatarId,
  audioUrlPublica,
  rutaAudioLocal = null,
  heygenVideoIdExistente = null,
  onVideoIdCreado = null,
  orientacion = 'horizontal',
  pollIntervalMs = 8000,
  maxIntentosPoll = 240,
}) {
  const env = cargarEntorno();
  await fs.mkdir(env.outputDir, { recursive: true });

  if (!usarHeyGenReal(env)) {
    const videoId = `heygen_${orientacion}_${crypto.randomUUID()}`;
    const nombreArchivo = `video_${videoId}.mp4`;
    const rutaArchivo = path.join(env.outputDir, nombreArchivo);
    await fs.writeFile(
      rutaArchivo,
      Buffer.from(`[VIDEO HEYGEN SIMULADO]\nAvatar: ${avatarId}\nOrientacion: ${orientacion}\nAudioURL: ${audioUrlPublica}\n`, 'utf-8')
    );
    return {
      heygenVideoId: videoId,
      videoUrl: audioUrlPublica,
      archivoGuardado: nombreArchivo,
      rutaArchivo,
      duracionSeg: null,
    };
  }

  let heygenVideoId = heygenVideoIdExistente || null;

  if (!heygenVideoId) {
    // Modo real: subir MP3 local a /v3/assets (si existe en disco) para no depender de localhost
    let payloadAudio = { audio_url: audioUrlPublica };
    if (rutaAudioLocal) {
      const audioAssetId = await subirAudioAHeyGen(rutaAudioLocal);
      payloadAudio = { audio_asset_id: audioAssetId };
    }

    // Lanzar render en HeyGen API v3 (/v3/videos) + polling en /v3/videos/:id
    const aspectRatio = orientacion === 'vertical' ? '9:16' : '16:9';
    const genResp = await fetchConReintentos(`${HEYGEN_BASE_URL}/v3/videos`, {
      method: 'POST',
      headers: {
        'x-api-key': env.heygenApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'avatar',
        avatar_id: avatarId,
        aspect_ratio: aspectRatio,
        title: titulo,
        ...payloadAudio,
      }),
    });

    const genData = await genResp.json();
    heygenVideoId = genData.data?.video_id || genData.data?.id || genData.video_id || genData.id;
    if (!heygenVideoId) {
      throw new Error('HeyGen v3 no devolvió un video_id válido.');
    }
    if (typeof onVideoIdCreado === 'function') {
      onVideoIdCreado(heygenVideoId);
    }
  }

  // Polling hasta que HeyGen termine el render
  for (let i = 0; i < maxIntentosPoll; i++) {
    const statusUrl = `${HEYGEN_BASE_URL}/v3/videos/${encodeURIComponent(heygenVideoId)}`;
    const stResp = await fetchConReintentos(statusUrl, {
      headers: { 'x-api-key': env.heygenApiKey },
    });
    const stData = await stResp.json();
    const info = stData.data || stData;
    const estado = info.status;

    if (estado === 'completed' && info.video_url) {
      const videoUrl = info.video_url;
      const desc = await fetchConReintentos(videoUrl);
      const buffer = Buffer.from(await desc.arrayBuffer());
      const nombreArchivo = `video_${heygenVideoId}.mp4`;
      const rutaArchivo = path.join(env.outputDir, nombreArchivo);
      await fs.writeFile(rutaArchivo, buffer);

      return {
        heygenVideoId,
        videoUrl,
        archivoGuardado: nombreArchivo,
        rutaArchivo,
        duracionSeg: info.duration || null,
      };
    }

    if (estado === 'failed') {
      throw new Error(`Render fallido en HeyGen: ${info.error?.message || 'error desconocido'}`);
    }

    await esperar(pollIntervalMs);
  }

  throw new Error('Tiempo de espera agotado esperando el render de HeyGen.');
}

async function obtenerSaldoHeyGen() {
  const env = cargarEntorno();
  const tieneKey = Boolean(env.heygenApiKey && !env.heygenApiKey.startsWith('pega_aqui'));
  if (!tieneKey || (env.modoSimulacion && !env.modoHibrido)) {
    return {
      conectado: false,
      modo: 'simulacion',
      creditosDisponibles: 0,
      detalle: 'Sin API key activa',
    };
  }
  try {
    const resp = await fetchConReintentos(`${HEYGEN_BASE_URL}/v3/users/me`, {
      headers: { 'x-api-key': env.heygenApiKey, Accept: 'application/json' },
    }, { reintentos: 1, timeoutMs: 8000 });
    const data = await resp.json();
    const u = data.data || {};
    const saldoUsd = u.wallet?.remaining_balance;
    const moneda = (u.wallet?.currency || 'usd').toUpperCase();
    const quota = saldoUsd !== undefined && saldoUsd !== null
      ? `${moneda} $${Number(saldoUsd).toFixed(2)}`
      : String(u.remaining_quota ?? 0);
    return {
      conectado: true,
      modo: 'real',
      creditosDisponibles: quota,
      saldoUsd: Number(saldoUsd ?? 0),
      cuenta: u.email || null,
      detalle: `Wallet activa (${quota})`,
    };
  } catch (err) {
    return {
      conectado: false,
      modo: 'real',
      creditosDisponibles: 0,
      detalle: err.message,
    };
  }
}

async function probarConexionHeyGen() {
  const env = cargarEntorno();
  if (!env.heygenApiKey || env.heygenApiKey.startsWith('pega_aqui')) {
    return { ok: false, mensaje: 'No hay API key de HeyGen configurada en .env.' };
  }
  try {
    const resp = await fetchConReintentos(`${HEYGEN_BASE_URL}/v3/avatars?limit=3`, {
      headers: { 'x-api-key': env.heygenApiKey, Accept: 'application/json' },
    }, { reintentos: 1, timeoutMs: 8000 });
    const data = await resp.json();
    const total = (data.data?.avatars || data.data || []).length;
    const saldo = await obtenerSaldoHeyGen();
    return {
      ok: true,
      mensaje: `Conectado a HeyGen API v3 (${total} avatares visibles) · ${saldo.detalle}.`,
      saldo,
    };
  } catch (err) {
    return { ok: false, mensaje: err.message };
  }
}

module.exports = {
  obtenerAvatares,
  obtenerSaldoHeyGen,
  probarConexionHeyGen,
  esAvatarPermitido,
  generarYEsperarVideo,
  AVATARES_SIMULADOS,
};
