// ============================================================================
// src/services/elevenlabs.service.js
// Etapa 1: Generación de audio MP3 con soporte para /with-timestamps (subtítulos
// sincronizados por palabra), consulta de saldo real y prueba de conexión.
// ============================================================================

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { cargarEntorno } = require('../config/env');
const { fetchConReintentos } = require('./http.service');

const ELEVENLABS_BASE_URL = 'https://api.elevenlabs.io/v1';

const VOCES_SIMULADAS = [
  { voice_id: '21m00Tcm4TlvDq8ikWAM', name: 'Voz institucional 1 (Femenina)' },
  { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Voz institucional 2 (Sarah)' },
  { voice_id: 'ErXwobaYiN019PkySvjV', name: 'Voz corporativa (Masculina)' },
];

function usarElevenLabsReal(env) {
  const tieneKey = Boolean(env.elevenlabsApiKey && !env.elevenlabsApiKey.startsWith('pega_aqui'));
  return tieneKey && (!env.modoSimulacion || env.modoHibrido);
}

// Agrupa el alignment por caracteres de ElevenLabs en frases cortas de subtítulo
function construirSubtitulosDesdeAlignment(alignment, maxPalabras = 9) {
  if (!alignment || !Array.isArray(alignment.characters) || alignment.characters.length === 0) {
    return [];
  }
  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds || [];
  const ends = alignment.character_end_times_seconds || [];

  const palabras = [];
  let palabraActual = '';
  let inicioPalabra = null;
  let finPalabra = null;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (palabraActual) {
        palabras.push({ texto: palabraActual, inicio: inicioPalabra ?? 0, fin: finPalabra ?? (inicioPalabra ?? 0) + 0.25 });
        palabraActual = '';
        inicioPalabra = null;
        finPalabra = null;
      }
    } else {
      if (inicioPalabra === null) inicioPalabra = starts[i] ?? 0;
      finPalabra = ends[i] ?? inicioPalabra + 0.1;
      palabraActual += ch;
    }
  }
  if (palabraActual) {
    palabras.push({ texto: palabraActual, inicio: inicioPalabra ?? 0, fin: finPalabra ?? (inicioPalabra ?? 0) + 0.25 });
  }

  const bloques = [];
  for (let i = 0; i < palabras.length; i += maxPalabras) {
    const grupo = palabras.slice(i, i + maxPalabras);
    bloques.push({
      inicio: Number(grupo[0].inicio.toFixed(2)),
      fin: Number(grupo[grupo.length - 1].fin.toFixed(2)),
      texto: grupo.map((p) => p.texto).join(' '),
    });
  }
  return bloques;
}

async function obtenerVoces() {
  const env = cargarEntorno();
  if (!usarElevenLabsReal(env)) {
    return { modo: 'simulacion', voces: VOCES_SIMULADAS };
  }

  const resp = await fetchConReintentos(`${ELEVENLABS_BASE_URL}/voices`, {
    headers: { 'xi-api-key': env.elevenlabsApiKey },
  });
  const data = await resp.json();
  const lista = (data.voices || []).slice().sort((a, b) => {
    const score = (v) => {
      const lang = v.labels?.language || '';
      const accent = v.labels?.accent || '';
      if (v.category === 'cloned' && v.labels?.gender === 'female') return 0; // Daniela Mendoza (clonada Unidrogas)
      if (v.category === 'cloned') return 1;
      if (lang === 'es' && accent.includes('colombian') && v.labels?.use_case === 'informative_educational') return 2; // Lúminā / VALIENTE
      if (lang === 'es' && accent.includes('colombian')) return 3;
      if (lang === 'es') return 4;
      return 5;
    };
    return score(a) - score(b);
  });
  return {
    modo: 'real',
    voces: lista.map((v) => ({
      voice_id: v.voice_id,
      name: `${v.category === 'cloned' ? '★ ' : ''}${v.name}${v.labels?.accent?.includes('colombian') ? ' · CO' : ''}`,
      category: v.category || 'premade',
      accent: v.labels?.accent || '',
      language: v.labels?.language || '',
      gender: v.labels?.gender || '',
      use_case: v.labels?.use_case || '',
      preview_url: v.preview_url || null,
    })),
  };
}

async function obtenerSaldoElevenLabs() {
  const env = cargarEntorno();
  if (!usarElevenLabsReal(env)) {
    return {
      conectado: false,
      modo: 'simulacion',
      caracteresUsados: 0,
      caracteresLimite: 10000,
      caracteresDisponibles: 10000,
      plan: 'Simulación local',
    };
  }

  try {
    const resp = await fetchConReintentos(`${ELEVENLABS_BASE_URL}/user/subscription`, {
      headers: { 'xi-api-key': env.elevenlabsApiKey },
    }, { reintentos: 1, timeoutMs: 10000 });
    const data = await resp.json();
    const usados = Number(data.character_count || 0);
    const limite = Number(data.character_limit || 0);
    return {
      conectado: true,
      modo: 'real',
      caracteresUsados: usados,
      caracteresLimite: limite,
      caracteresDisponibles: Math.max(0, limite - usados),
      plan: data.tier || 'Pago',
      renovacion: data.next_character_count_reset_unix || null,
    };
  } catch (err) {
    return {
      conectado: false,
      modo: 'real',
      error: err.message,
      caracteresUsados: null,
      caracteresLimite: null,
      caracteresDisponibles: null,
      plan: 'Error de consulta',
    };
  }
}

async function probarConexionElevenLabs() {
  const env = cargarEntorno();
  if (!env.elevenlabsApiKey || env.elevenlabsApiKey.startsWith('pega_aqui')) {
    return { ok: false, mensaje: 'No hay API key de ElevenLabs configurada en .env.' };
  }
  const saldo = await obtenerSaldoElevenLabs();
  if (!saldo.conectado) {
    return { ok: false, mensaje: saldo.error || 'No se pudo conectar con ElevenLabs.' };
  }
  return {
    ok: true,
    mensaje: `Conectado (${saldo.plan}) · ${saldo.caracteresDisponibles.toLocaleString('es-CO')} caracteres disponibles.`,
    saldo,
  };
}

async function esVozPermitida(voiceId) {
  const { voces } = await obtenerVoces();
  return voces.some((v) => v.voice_id === voiceId);
}

async function generarAudio({
  texto,
  voiceId,
  stability = 0.6,
  speed = 1.0,
  outputFormat = 'mp3_44100_128',
}) {
  const env = cargarEntorno();
  const vozFinal = voiceId || env.elevenlabsVoiceId;

  await fs.mkdir(env.outputDir, { recursive: true });
  const caracteres = texto.length;
  let duracionEstimadaSeg = Number(((caracteres / 15) / speed).toFixed(2));
  const nombreArchivo = `audio_${crypto.randomUUID()}.mp3`;
  const rutaArchivo = path.join(env.outputDir, nombreArchivo);

  let bufferAudio;
  let marcasTiempo = [];

  if (!usarElevenLabsReal(env)) {
    bufferAudio = Buffer.from(
      `ID3\x03\x00\x00\x00\x00\x00\x00[AUDIO SIMULADO]\nVoz: ${vozFinal}\nCaracteres: ${caracteres}\n`,
      'utf-8'
    );
  } else {
    // Intentar primero /with-timestamps para obtener sincronización real de subtítulos
    try {
      const urlTs = `${ELEVENLABS_BASE_URL}/text-to-speech/${encodeURIComponent(vozFinal)}/with-timestamps?output_format=${encodeURIComponent(outputFormat)}`;
      const respTs = await fetchConReintentos(urlTs, {
        method: 'POST',
        headers: {
          'xi-api-key': env.elevenlabsApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: texto,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability, similarity_boost: 0.75, speed },
        }),
      });
      const dataTs = await respTs.json();
      if (dataTs.audio_base64) {
        bufferAudio = Buffer.from(dataTs.audio_base64, 'base64');
        marcasTiempo = construirSubtitulosDesdeAlignment(dataTs.alignment || dataTs.normalized_alignment);
        if (marcasTiempo.length > 0) {
          duracionEstimadaSeg = Number(marcasTiempo[marcasTiempo.length - 1].fin.toFixed(2));
        }
      }
    } catch {
      // Fallback limpio al endpoint estándar sin timestamps
      bufferAudio = null;
    }

    if (!bufferAudio) {
      const url = `${ELEVENLABS_BASE_URL}/text-to-speech/${encodeURIComponent(vozFinal)}?output_format=${encodeURIComponent(outputFormat)}`;
      const resp = await fetchConReintentos(url, {
        method: 'POST',
        headers: {
          'xi-api-key': env.elevenlabsApiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: texto,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability, similarity_boost: 0.75, speed },
        }),
      });
      bufferAudio = Buffer.from(await resp.arrayBuffer());
    }
  }

  await fs.writeFile(rutaArchivo, bufferAudio);

  return {
    archivoGuardado: nombreArchivo,
    rutaArchivo,
    caracteresUsados: caracteres,
    duracionEstimadaSeg,
    marcasTiempo,
  };
}

module.exports = {
  obtenerVoces,
  obtenerSaldoElevenLabs,
  probarConexionElevenLabs,
  esVozPermitida,
  generarAudio,
  construirSubtitulosDesdeAlignment,
  VOCES_SIMULADAS,
};
