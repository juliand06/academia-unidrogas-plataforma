// ============================================================================
// src/controllers/usuario.controller.js
// Gestión de colaboradores (solo admin crea/desactiva) y auditoría paginada.
// ============================================================================

const bcrypt = require('bcryptjs');
const db = require('../config/db');
const usuarioModel = require('../models/usuario.model');
const auditoriaModel = require('../models/auditoria.model');
const videoModel = require('../models/video.model');

function listarUsuarios(req, res, next) {
  try {
    const incluirInactivos = req.usuario.rol_sistema === 'admin' && req.query.incluirInactivos === 'true';
    const usuarios = usuarioModel.listarConMetricas({ incluirInactivos });
    res.json({ ok: true, total: usuarios.length, usuarios });
  } catch (error) {
    next(error);
  }
}

function crearUsuario(req, res, next) {
  try {
    const { nombre, correo, password, rol, rol_sistema, area } = req.body;
    const passwordHash = bcrypt.hashSync(password, 10);

    const nuevo = db.withTransaction(() => {
      const creado = usuarioModel.crear({
        nombre,
        correo,
        passwordHash,
        rol,
        rol_sistema,
        area,
      });

      auditoriaModel.registrar({
        usuarioId: req.usuario.id,
        accion: 'CREAR_USUARIO',
        entidad: 'usuarios',
        entidadId: creado.id,
        detalle: { nombre: creado.nombre, rol_sistema: creado.rol_sistema, area: creado.area },
      });

      return creado;
    });

    res.status(201).json({ ok: true, usuario: nuevo });
  } catch (error) {
    next(error);
  }
}

function desactivarUsuario(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID de usuario inválido.' });
    }
    if (id === req.usuario.id) {
      return res.status(400).json({ ok: false, error: 'No puedes desactivar tu propia cuenta.' });
    }

    const desactivado = db.withTransaction(() => {
      const ok = usuarioModel.desactivar(id);
      if (!ok) return false;
      auditoriaModel.registrar({
        usuarioId: req.usuario.id,
        accion: 'DESACTIVAR_USUARIO',
        entidad: 'usuarios',
        entidadId: id,
        detalle: { desactivadoPor: req.usuario.id },
      });
      return true;
    });

    if (!desactivado) {
      return res.status(404).json({ ok: false, error: 'Usuario no encontrado o ya inactivo.' });
    }

    return res.json({ ok: true, mensaje: 'Usuario desactivado correctamente.' });
  } catch (error) {
    return next(error);
  }
}

function obtenerDetallePersona(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID inválido.' });
    }
    const usuario = usuarioModel.obtenerPorId(id);
    if (!usuario) {
      return res.status(404).json({ ok: false, error: 'Colaborador no encontrado.' });
    }

    const videosRes = videoModel.listar({ usuarioId: id, limite: 50, pagina: 1 });
    const audRes = auditoriaModel.listar({ usuarioId: id, limite: 30, pagina: 1 });
    return res.json({ ok: true, usuario, videos: videosRes.videos, acciones: audRes.registros });
  } catch (error) {
    return next(error);
  }
}

function listarAuditoria(req, res, next) {
  try {
    const { usuarioId, limite, pagina } = req.query;
    const resultado = auditoriaModel.listar({ usuarioId, limite, pagina });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listarUsuarios,
  crearUsuario,
  desactivarUsuario,
  obtenerDetallePersona,
  listarAuditoria,
};
