// ============================================================================
// src/config/env.js
// Validación y carga centralizada de variables de entorno al arrancar.
// Falla rápido si MODO_SIMULACION=false y faltan claves obligatorias.
// ============================================================================

const path = require('path');

function cargarEntorno() {
  const modoSimulacion = process.env.MODO_SIMULACION !== 'false';
  const modoHibrido = process.env.MODO_HIBRIDO === 'true';
  const nodeEnv = process.env.NODE_ENV || 'development';

  const config = {
    nodeEnv,
    port: Number(process.env.PORT || 3001),
    modoSimulacion,
    modoHibrido,
    motorRender: (process.env.MOTOR_RENDER || 'remotion').toLowerCase(),
    dbPath:
      process.env.DB_PATH === ':memory:'
        ? ':memory:'
        : process.env.DB_PATH
          ? path.resolve(__dirname, '..', '..', process.env.DB_PATH)
          : path.join(__dirname, '..', '..', 'database', 'academia.db'),
    outputDir: process.env.OUTPUT_DIR
      ? path.resolve(process.env.OUTPUT_DIR)
      : path.join(__dirname, '..', '..', 'output'),
    jwtSecret:
      process.env.JWT_SECRET ||
      (nodeEnv === 'production' ? '' : 'dev_secret_academia_unidrogas_cambiar_en_produccion'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
    publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3001}`,
    corsOrigin: process.env.CORS_ORIGIN || '',
    elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || '',
    elevenlabsVoiceId: process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM',
    heygenApiKey: process.env.HEYGEN_API_KEY || '',
    shotstackApiKey: process.env.SHOTSTACK_API_KEY || '',
    shotstackEnv: process.env.SHOTSTACK_ENV || 'stage',
    llmProvider: (process.env.LLM_PROVIDER || 'auto').toLowerCase(), // 'anthropic' | 'openai' | 'local' | 'auto'
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    ragMinScore: Number(process.env.RAG_MIN_SCORE || 0.15),
    logLevel: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'silent' : 'info'),
  };

  const faltantes = [];
  if (nodeEnv === 'production' && (!config.jwtSecret || config.jwtSecret.length < 24)) {
    faltantes.push('JWT_SECRET (mínimo 24 caracteres en producción)');
  }

  if (!config.modoSimulacion) {
    if (!config.elevenlabsApiKey || config.elevenlabsApiKey.startsWith('pega_aqui')) {
      faltantes.push('ELEVENLABS_API_KEY');
    }
    if (!config.heygenApiKey || config.heygenApiKey.startsWith('pega_aqui')) {
      faltantes.push('HEYGEN_API_KEY');
    }
    if (!config.shotstackApiKey || config.shotstackApiKey.startsWith('pega_aqui')) {
      faltantes.push('SHOTSTACK_API_KEY');
    }
  }

  if (faltantes.length > 0) {
    throw new Error(`Faltan variables de entorno obligatorias: ${faltantes.join(', ')}`);
  }

  return config;
}

module.exports = { cargarEntorno };
