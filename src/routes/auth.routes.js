// src/routes/auth.routes.js
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/auth.controller');
const { requerirAuth } = require('../middlewares/auth.middleware');
const { validar, loginSchema } = require('../middlewares/validar.middleware');

router.post('/login', validar(loginSchema), ctrl.login);
router.post('/logout', ctrl.logout);
router.get('/me', requerirAuth, ctrl.me);

module.exports = router;
