// src/routes/rag.routes.js
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/rag.controller');
const { requerirRol } = require('../middlewares/auth.middleware');
const {
  validar,
  cargarDocumentoSchema,
  consultarRagSchema,
  paginacionQuerySchema,
} = require('../middlewares/validar.middleware');

router.get('/documentos', validar(paginacionQuerySchema, 'query'), ctrl.listarDocumentos);
router.post('/documentos', validar(cargarDocumentoSchema), ctrl.cargarDocumento);
router.delete('/documentos/:id', requerirRol('admin', 'revisor'), ctrl.desactivarDocumento);
router.post('/consultar', validar(consultarRagSchema), ctrl.consultarRag);

module.exports = router;
