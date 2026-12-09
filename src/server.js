// ============================================================================
// src/server.js
// Servidor Express endurecido: helmet, rate limiting, cookies httpOnly,
// autenticación obligatoria en /api/*, /api/salud, /media/:token temporal
// y reanudación automática de jobs pendientes.
// ============================================================================

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { cargarEntorno } = require('./config/env');
const logger = require('./config/logger');
const db = require('./config/db');
const ragService = require('./services/rag.service');
const pipelineService = require('./services/pipeline.service');
const { verificarTokenMedia } = require('./services/media-token.service');

const loggerMiddleware = require('./middlewares/logger.middleware');
const errorMiddleware = require('./middlewares/error.middleware');
const { requerirAuth } = require('./middlewares/auth.middleware');

const authRoutes = require('./routes/auth.routes');
const usuarioRoutes = require('./routes/usuario.routes');
const ragRoutes = require('./routes/rag.routes');
const produccionRoutes = require('./routes/produccion.routes');
const estudioRoutes = require('./routes/estudio.routes');

const env = cargarEntorno();
const app = express();

// Seguridad HTTP y límites
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://files2.heygen.ai', 'https://resource2.heygen.ai'],
        mediaSrc: ["'self'", 'blob:', 'https://storage.googleapis.com', 'https://api.elevenlabs.io'],
      },
    },
  })
);

// CORS cerrado por defecto (solo permite origen explícito si CORS_ORIGIN está configurado)
if (env.corsOrigin) {
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', env.corsOrigin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
  });
}

app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
app.use(loggerMiddleware);

// Rate limit general y estricto para login
const limiteGeneral = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === 'test' ? 5000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Demasiadas peticiones. Intenta nuevamente en unos minutos.' },
});

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === 'test' ? 200 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Demasiados intentos de inicio de sesión. Espera unos minutos.' },
});

app.use('/api', limiteGeneral);
app.use('/api/auth/login', limiteLogin);

// Archivos estáticos del frontend React compilado
const carpetaPublic = path.join(__dirname, '..', 'public');
app.use('/', express.static(carpetaPublic));
app.use('/panel', express.static(carpetaPublic));

// Ruta temporal firmada para que servicios externos (HeyGen/Shotstack) descarguen artefactos
app.get('/media/:token', (req, res) => {
  try {
    const archivo = verificarTokenMedia(req.params.token);
    const ruta = path.join(env.outputDir, path.basename(archivo));
    if (!fs.existsSync(ruta)) {
      return res.status(404).json({ ok: false, error: 'Archivo no disponible.' });
    }
    const contentType = archivo.endsWith('.mp3') ? 'audio/mpeg' : 'video/mp4';
    res.setHeader('Content-Type', contentType);
    return fs.createReadStream(ruta).pipe(res);
  } catch {
    return res.status(401).json({ ok: false, error: 'Enlace temporal inválido o expirado.' });
  }
});

// Rutas públicas de estado y salud
app.get('/api/estado', (req, res) => {
  res.json({
    ok: true,
    plataforma: 'Academia Unidrogas — Plataforma Audiovisual',
    modoSimulacion: env.modoSimulacion,
    modoHibrido: env.modoHibrido,
  });
});

app.get('/api/salud', (req, res) => {
  try {
    db.prepare('SELECT 1 AS ok').get();
    fs.mkdirSync(env.outputDir, { recursive: true });
    let espacioLibreMB = null;
    if (typeof fs.statfsSync === 'function') {
      const st = fs.statfsSync(env.outputDir);
      espacioLibreMB = Math.round((st.bavail * st.bsize) / (1024 * 1024));
    }
    res.json({
      ok: true,
      db: 'ok',
      modo: env.modoSimulacion ? 'simulacion' : 'real',
      espacioLibreMB,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error({ err: err.message }, 'Fallo en verificación de salud');
    res.status(503).json({ ok: false, db: 'error' });
  }
});

// Rutas de autenticación (públicas: login/logout)
app.use('/api/auth', authRoutes);

// TODAS las demás rutas /api/* requieren sesión autenticada
app.use('/api/usuarios', requerirAuth, usuarioRoutes);
app.use('/api/rag', requerirAuth, ragRoutes);
app.use('/api/produccion', requerirAuth, produccionRoutes);
app.use('/api/estudio', requerirAuth, estudioRoutes);

// 404 para rutas API inexistentes
app.use('/api', (req, res) => {
  res.status(404).json({ ok: false, error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

app.use(errorMiddleware);

// Indexación inicial de manuales y reanudación de jobs pendientes
const listo = ragService.indexarBaseConocimientoInicial().then(() => {
  if (env.nodeEnv !== 'test') {
    const reanudados = pipelineService.reanudarPendientes();
    if (reanudados > 0) {
      logger.info({ reanudados }, 'Jobs pendientes reanudados al arrancar');
    }
  }
});

if (require.main === module) {
  listo.then(() => {
    app.listen(env.port, () => {
      logger.info({ port: env.port, modo: env.modoSimulacion ? 'simulacion' : 'real' }, 'Servidor iniciado');
    });
  });
}

module.exports = { app, listo };
