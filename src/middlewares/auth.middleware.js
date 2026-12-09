// ============================================================================
// src/middlewares/auth.middleware.js
// Autenticación con JWT en cookie httpOnly (SameSite=Lax) o header Bearer,
// y autorización por roles ('admin', 'productor', 'revisor').
// ============================================================================

const jwt = require('jsonwebtoken');
const { cargarEntorno } = require('../config/env');
const usuarioModel = require('../models/usuario.model');

const COOKIE_NAME = 'academia_token';

function firmarToken(usuario) {
  const env = cargarEntorno();
  return jwt.sign(
    { sub: usuario.id, rol_sistema: usuario.rol_sistema },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function establecerCookieSesion(res, token) {
  const env = cargarEntorno();
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
}

function limpiarCookieSesion(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

function requerirAuth(req, res, next) {
  const env = cargarEntorno();
  let token = req.cookies?.[COOKIE_NAME];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({ ok: false, error: 'Autenticación requerida. Inicia sesión.' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const usuario = usuarioModel.obtenerActivoPorId(Number(payload.sub));
    if (!usuario) {
      limpiarCookieSesion(res);
      return res.status(401).json({ ok: false, error: 'Sesión inválida o usuario desactivado.' });
    }

    req.usuario = {
      id: usuario.id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
      rol_sistema: usuario.rol_sistema,
      area: usuario.area,
    };
    return next();
  } catch {
    return res.status(401).json({ ok: false, error: 'Token inválido o expirado.' });
  }
}

function requerirRol(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({ ok: false, error: 'Autenticación requerida.' });
    }
    if (!rolesPermitidos.includes(req.usuario.rol_sistema)) {
      return res.status(403).json({
        ok: false,
        error: `Permiso denegado. Se requiere rol: ${rolesPermitidos.join(' o ')}.`,
      });
    }
    return next();
  };
}

module.exports = {
  COOKIE_NAME,
  firmarToken,
  establecerCookieSesion,
  limpiarCookieSesion,
  requerirAuth,
  requerirRol,
};
