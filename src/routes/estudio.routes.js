// ============================================================================
// src/routes/estudio.routes.js
// Endpoints de Estudio de Video:
//   - GET  /api/estudio/creditos (saldos reales ElevenLabs/HeyGen + consumo)
//   - GET  /api/estudio/marca    (Biblioteca de marca oficial)
//   - POST /api/estudio/marca    (Registrar nuevo recurso de marca)
//   - GET  /api/estudio/integraciones
//   - POST /api/estudio/integraciones/probar/:proveedor
// ============================================================================

const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { cargarEntorno } = require('../config/env');
const videoModel = require('../models/video.model');
const elevenlabsService = require('../services/elevenlabs.service');
const heygenService = require('../services/heygen.service');
const edicionService = require('../services/edicion.service');
const remotionService = require('../services/remotion.service');
const { analizarLecturaMaquina } = require('../services/guion-etiquetas.service');
const { requerirRol } = require('../middlewares/auth.middleware');

function enmascararClave(valor) {
  if (!valor || valor.startsWith('pega_aqui')) return null;
  if (valor.length <= 6) return '••••••';
  return `••••••••••${valor.slice(-4)}`;
}

// Saldos en vivo + tabla de consumo por video
router.get('/creditos', async (req, res, next) => {
  try {
    const [saldoEleven, saldoHeygen] = await Promise.all([
      elevenlabsService.obtenerSaldoElevenLabs(),
      heygenService.obtenerSaldoHeyGen(),
    ]);
    const videos = videoModel.obtenerConsumoPorVideo();
    const totales = videos.reduce(
      (acc, v) => {
        acc.caracteres += Number(v.caracteres_elevenlabs || 0);
        acc.segundosAvatar += Number(v.segundos_avatar || 0);
        acc.minutosRender += Number(v.minutos_render || 0);
        return acc;
      },
      { caracteres: 0, segundosAvatar: 0, minutosRender: 0 }
    );
    totales.minutosRender = Number(totales.minutosRender.toFixed(1));
    totales.segundosAvatar = Math.round(totales.segundosAvatar);

    res.json({
      ok: true,
      saldos: {
        elevenlabs: saldoEleven,
        heygen: saldoHeygen,
      },
      totales,
      videos,
    });
  } catch (err) {
    next(err);
  }
});

// Biblioteca de marca: listar recursos
router.get('/marca', (req, res, next) => {
  try {
    const recursos = db.prepare('SELECT * FROM recursos_marca ORDER BY id ASC').all();
    res.json({ ok: true, recursos });
  } catch (err) {
    next(err);
  }
});

// Biblioteca de marca: registrar nuevo recurso (ej. toma de apoyo MP4, logo, plantilla)
router.post('/marca', (req, res, next) => {
  try {
    const { nombre, tipo = 'apoyo', subtitulo = '', archivo = '' } = req.body || {};
    if (!nombre || String(nombre).trim().length < 2) {
      return res.status(400).json({ ok: false, error: 'El nombre del recurso es obligatorio.' });
    }
    const codigo = `recurso_${Date.now()}`;
    const mapa = {
      logo: { etiqueta: '[LOGO]', fondo: '#f1f5f9', texto: '#0f172a' },
      fuente: { etiqueta: 'Aa', fondo: '#f1f5f9', texto: '#0f172a' },
      cortinilla: { etiqueta: 'MOV', fondo: '#334155', texto: '#ffffff' },
      plantilla: { etiqueta: 'BANNER', fondo: '#0f766e', texto: '#ffffff' },
      color: { etiqueta: 'LUT', fondo: '#6d44b8', texto: '#ffffff' },
      apoyo: { etiqueta: 'MP4', fondo: '#475569', texto: '#ffffff' },
    };
    const visual = mapa[tipo] || mapa.apoyo;
    const info = db
      .prepare(`
        INSERT INTO recursos_marca (codigo, nombre, tipo, etiqueta_preview, color_fondo, color_texto, subtitulo, estado_uso, archivo, bloqueado)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `)
      .run(
        codigo,
        String(nombre).trim(),
        tipo,
        visual.etiqueta,
        visual.fondo,
        visual.texto,
        String(subtitulo || archivo || 'Recurso corporativo').trim(),
        tipo === 'plantilla' ? 'Plantilla · solo cambia el texto' : 'Disponible · biblioteca',
        String(archivo || '').trim() || null
      );

    const recurso = db.prepare('SELECT * FROM recursos_marca WHERE id = ?').get(Number(info.lastInsertRowid));
    return res.status(201).json({ ok: true, recurso });
  } catch (err) {
    return next(err);
  }
});

// Estado de integraciones (claves enmascaradas, nunca expuestas)
router.get('/integraciones', (req, res) => {
  const env = cargarEntorno();
  res.json({
    ok: true,
    integraciones: {
      elevenlabs: {
        conectado: Boolean(enmascararClave(env.elevenlabsApiKey)),
        claveMascara: enmascararClave(env.elevenlabsApiKey),
        descripcion: 'Voz institucional con marcas de tiempo para subtítulos exactos.',
      },
      heygen: {
        conectado: Boolean(enmascararClave(env.heygenApiKey)),
        claveMascara: enmascararClave(env.heygenApiKey),
        descripcion: 'Avatar presentador vía API v3 (créditos prepago independientes del plan web).',
      },
      remotion: {
        conectado: remotionService.probarConexionRemotion().ok,
        activo: env.motorRender === 'remotion',
        descripcion: 'Motor principal local (1080p · 16:9 y 9:16 · US$0 · Sin marca de agua) con insumos EDICIÓN BASE.',
      },
      shotstack: {
        conectado: Boolean(enmascararClave(env.shotstackApiKey)),
        activo: env.motorRender === 'shotstack',
        claveMascara: enmascararClave(env.shotstackApiKey),
        entorno: env.shotstackEnv,
        descripcion: `Motor de respaldo en la nube (Shotstack ${env.shotstackEnv === 'stage' ? 'Sandbox' : 'Producción'}).`,
      },
      motorRender: env.motorRender,
      almacenamiento: {
        configurado: true,
        ruta: env.outputDir,
      },
      modoHibrido: env.modoHibrido,
      modoSimulacion: env.modoSimulacion,
    },
  });
});

// Botón "Probar conexión" en Configuración -> Integraciones
router.post('/integraciones/probar/:proveedor', requerirRol('admin', 'productor'), async (req, res, next) => {
  try {
    const prov = String(req.params.proveedor || '').toLowerCase();
    if (prov === 'elevenlabs') {
      const r = await elevenlabsService.probarConexionElevenLabs();
      return res.json(r);
    }
    if (prov === 'heygen') {
      const r = await heygenService.probarConexionHeyGen();
      return res.json(r);
    }
    if (prov === 'remotion') {
      const r = remotionService.probarConexionRemotion();
      return res.json(r);
    }
    if (prov === 'shotstack') {
      const r = await edicionService.probarConexionShotstack();
      return res.json(r);
    }
    return res.status(400).json({ ok: false, mensaje: 'Proveedor no reconocido.' });
  } catch (err) {
    return next(err);
  }
});

// Validador previo de lectura de máquina y pronunciación farmacéutica (costo 0 créditos)
router.post('/validar-guion', (req, res) => {
  const guion = String(req.body?.guion || '');
  if (!guion.trim()) {
    return res.status(400).json({ ok: false, error: 'Escribe o pega un guion primero.' });
  }
  const analisis = analizarLecturaMaquina(guion);
  return res.json({ ok: true, analisis });
});

module.exports = router;
