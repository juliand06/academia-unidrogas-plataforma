// src/routes/usuario.routes.js
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/usuario.controller');
const { requerirRol } = require('../middlewares/auth.middleware');
const {
  validar,
  crearUsuarioSchema,
  paginacionQuerySchema,
} = require('../middlewares/validar.middleware');

router.get('/', ctrl.listarUsuarios);
router.post('/', requerirRol('admin'), validar(crearUsuarioSchema), ctrl.crearUsuario);
router.patch('/:id/desactivar', requerirRol('admin'), ctrl.desactivarUsuario);
router.get('/auditoria', validar(paginacionQuerySchema, 'query'), ctrl.listarAuditoria);
router.get('/:id', ctrl.obtenerDetallePersona);

module.exports = router;
