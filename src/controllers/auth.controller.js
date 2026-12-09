// ============================================================================
// src/controllers/auth.controller.js
// Login (correo + contraseña con bcryptjs), sesión cookie httpOnly y logout.
// ============================================================================

const bcrypt = require('bcryptjs');
const usuarioModel = require('../models/usuario.model');
const auditoriaModel = require('../models/auditoria.model');
const {
  firmarToken,
  establecerCookieSesion,
  limpiarCookieSesion,
} = require('../middlewares/auth.middleware');

function login(req, res, next) {
  try {
    const { correo, password } = req.body;
    const usuario = usuarioModel.obtenerPorCorreoConPassword(correo);

    if (!usuario || !usuario.activo || !usuario.password_hash) {
      return res.status(401).json({ ok: false, error: 'Credenciales inválidas.' });
    }

    const coincide = bcrypt.compareSync(password, usuario.password_hash);
    if (!coincide) {
      return res.status(401).json({ ok: false, error: 'Credenciales inválidas.' });
    }

    const token = firmarToken(usuario);
    establecerCookieSesion(res, token);

    auditoriaModel.registrar({
      usuarioId: usuario.id,
      accion: 'LOGIN',
      entidad: 'usuarios',
      entidadId: usuario.id,
      detalle: { rol_sistema: usuario.rol_sistema },
    });

    return res.json({
      ok: true,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol,
        rol_sistema: usuario.rol_sistema,
        area: usuario.area,
      },
    });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  limpiarCookieSesion(res);
  res.json({ ok: true, mensaje: 'Sesión cerrada correctamente.' });
}

function me(req, res) {
  res.json({ ok: true, usuario: req.usuario });
}

module.exports = { login, logout, me };
