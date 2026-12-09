// src/routes/produccion.routes.js
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const ctrl = require('../controllers/produccion.controller');
const { requerirRol } = require('../middlewares/auth.middleware');
const {
  validar,
  crearVideoSchema,
  reRenderSchema,
  revisionVideoSchema,
  paginacionQuerySchema,
} = require('../middlewares/validar.middleware');

// Límite más estricto para producción de videos (desactivado en NODE_ENV=test)
const limiteProduccion = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Demasiadas solicitudes de producción. Intenta más tarde.' },
});

router.get('/catalogos', ctrl.obtenerCatalogos);
router.get('/estadisticas', ctrl.obtenerEstadisticas);
router.get('/videos', validar(paginacionQuerySchema, 'query'), ctrl.listarVideos);
router.get('/videos/:id', ctrl.obtenerVideoPorId);
router.get('/videos/:id/archivo', ctrl.servirArchivoVideo);
router.post('/videos', limiteProduccion, validar(crearVideoSchema), ctrl.crearVideo);
router.post('/videos/:id/reintentar', ctrl.reintentarVideo);
router.post('/videos/:id/re-render', validar(reRenderSchema), ctrl.reRenderVideo);
router.post('/videos/:id/publicar-borrador', ctrl.publicarBorrador);
router.patch('/videos/:id/revision', requerirRol('admin', 'revisor'), validar(revisionVideoSchema), ctrl.revisarVideo);

module.exports = router;
