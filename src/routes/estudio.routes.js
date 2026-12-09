// ============================================================================
// src/routes/estudio.routes.js
// Endpoints de Estudio de Video:
//   - GET  /api/estudio/creditos (saldos reales ElevenLabs/HeyGen + consumo)
//   - GET  /api/estudio/marca    (Biblioteca de marca oficial)
//   - POST /api/estudio/marca    (Registrar nuevo recurso de marca)
//   - GET  /api/estudio/integraciones
//   - POST /api/estudio/integraciones/probar/:proveedor
// ============================================================================

const fs = require('fs');
const path = require('path');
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

const CARPETA_EDICION_BASE = path.join(__dirname, '..', '..', 'assets', 'edicion-base');
const CARPETA_ASSETS = path.join(__dirname, '..', '..', 'assets');

const MAPA_ARCHIVOS_BASE = {
  logo_principal: 'logo-principal.png',
  logo_blanco: 'logo-academia-blanco.png',
  fuente_titulos: 'Poppins-Bold.ttf',
  fuente_texto: 'Poppins-Regular.ttf',
  cortinilla_entrada: 'cortinilla-2.mp4',
  cortinilla_salida: 'cortinilla-1.mp4',
  tomas_apoyo: 'fondo-3.mp4',
};

function clasificarArchivo(nombre) {
  const ext = path.extname(nombre).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext)) return 'imagen';
  if (['.mp4', '.mov', '.webm'].includes(ext)) return 'video';
  if (['.mp3', '.wav', '.ogg'].includes(ext)) return 'audio';
  if (['.ttf', '.otf', '.woff2'].includes(ext)) return 'fuente';
  return 'archivo';
}

function leerArchivosRealesMarca() {
  const lista = [];
  if (fs.existsSync(CARPETA_EDICION_BASE)) {
    const entries = fs.readdirSync(CARPETA_EDICION_BASE);
    for (const nombre of entries) {
      const ruta = path.join(CARPETA_EDICION_BASE, nombre);
      const st = fs.statSync(ruta);
      if (!st.isFile()) continue;
      const tipoMedia = clasificarArchivo(nombre);
      let categoria = 'Otros';
      if (/logo/i.test(nombre)) categoria = 'Logos';
      else if (/cortinilla/i.test(nombre)) categoria = 'Cortinillas';
      else if (/fondo/i.test(nombre)) categoria = 'Fondos';
      else if (/aviso/i.test(nombre)) categoria = 'Aviso Legal';
      else if (/musica/i.test(nombre)) categoria = 'Música';
      else if (/poppins/i.test(nombre)) categoria = 'Tipografía';
      else if (/camila/i.test(nombre)) categoria = 'Presentadora';

      lista.push({
        nombre,
        categoria,
        tipoMedia,
        pesoMB: Number((st.size / (1024 * 1024)).toFixed(2)),
        url: `/api/estudio/marca/archivo/${encodeURIComponent(nombre)}`,
      });
    }
  }
  const uni3d = path.join(CARPETA_ASSETS, 'personaje-unidrogas-3d.jpg');
  if (fs.existsSync(uni3d)) {
    const st = fs.statSync(uni3d);
    lista.push({
      nombre: 'personaje-unidrogas-3d.jpg',
      categoria: 'Presentadora',
      tipoMedia: 'imagen',
      pesoMB: Number((st.size / (1024 * 1024)).toFixed(2)),
      url: '/api/estudio/marca/archivo/personaje-unidrogas-3d.jpg',
    });
  }
  return lista;
}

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

// Servir archivos reales de Biblioteca de Marca (EDICIÓN BASE) con soporte Range para video/audio
router.get('/marca/archivo/:nombre', (req, res) => {
  const seguro = path.basename(String(req.params.nombre || ''));
  let ruta = path.join(CARPETA_EDICION_BASE, seguro);
  if (!fs.existsSync(ruta)) {
    ruta = path.join(CARPETA_ASSETS, seguro);
  }
  if (!seguro || !fs.existsSync(ruta)) {
    return res.status(404).json({ ok: false, error: 'Archivo de marca no encontrado.' });
  }

  const ext = path.extname(seguro).toLowerCase();
  const mimeMap = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
  };
  const contentType = mimeMap[ext] || 'application/octet-stream';
  const stat = fs.statSync(ruta);
  const range = req.headers.range;

  if (range) {
    const [iniStr, finStr] = range.replace(/bytes=/, '').split('-');
    const inicio = Number.parseInt(iniStr, 10);
    const fin = finStr ? Number.parseInt(finStr, 10) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${inicio}-${fin}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': fin - inicio + 1,
      'Content-Type': contentType,
    });
    return fs.createReadStream(ruta, { start: inicio, end: fin }).pipe(res);
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
  });
  return fs.createReadStream(ruta).pipe(res);
});

// Biblioteca de marca conectada: insumos reales de disco + avatares HeyGen + voces ElevenLabs + saldos
router.get('/marca', async (req, res, next) => {
  try {
    const archivosReales = leerArchivosRealesMarca();
    const mapaArchivos = new Map(archivosReales.map((a) => [a.nombre, a]));
    const recursosDb = db.prepare('SELECT * FROM recursos_marca ORDER BY id ASC').all();

    const recursos = recursosDb.map((r) => {
      const nombreAsociado = r.archivo || MAPA_ARCHIVOS_BASE[r.codigo] || null;
      const real = nombreAsociado ? mapaArchivos.get(nombreAsociado) : null;
      return {
        ...r,
        archivoReal: real?.nombre || nombreAsociado,
        urlArchivo: real?.url || null,
        tipoMedia: real?.tipoMedia || null,
        pesoMB: real?.pesoMB ?? null,
      };
    });

    const incluirApis = req.query.completo === '1';
    if (!incluirApis) {
      return res.json({ ok: true, recursos, archivosReales });
    }

    const [vocesRes, avataresRes, saldoEleven, saldoHeygen] = await Promise.all([
      elevenlabsService.obtenerVoces().catch(() => ({ modo: 'error', voces: [] })),
      heygenService.obtenerAvatares().catch(() => ({ modo: 'error', avatares: [] })),
      elevenlabsService.obtenerSaldoElevenLabs().catch(() => ({ conectado: false })),
      heygenService.obtenerSaldoHeyGen().catch(() => ({ conectado: false })),
    ]);

    return res.json({
      ok: true,
      recursos,
      archivosReales,
      avatares: avataresRes.avatares || [],
      voces: vocesRes.voces || [],
      saldos: {
        elevenlabs: saldoEleven,
        heygen: saldoHeygen,
        remotion: remotionService.probarConexionRemotion(),
      },
    });
  } catch (err) {
    return next(err);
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
