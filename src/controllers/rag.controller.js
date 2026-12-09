// ============================================================================
// src/controllers/rag.controller.js
// Controlador HTTP para Biblioteca de Manuales (RAG): listar paginado,
// cargar nueva versión, desactivar lógicamente y consultar guion.
// ============================================================================

const ragModel = require('../models/rag.model');
const ragService = require('../services/rag.service');

function listarDocumentos(req, res, next) {
  try {
    const { busqueda, pagina, limite } = req.query;
    const resultado = ragModel.listarDocumentos({ busqueda, pagina, limite, soloVigentes: true });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    next(error);
  }
}

function cargarDocumento(req, res, next) {
  try {
    const { titulo, categoria, contenido } = req.body;
    const doc = ragService.ingestarDocumento({
      titulo,
      categoria,
      contenido,
      creadoPor: req.usuario.id,
    });
    res.status(201).json({ ok: true, documento: doc });
  } catch (error) {
    next(error);
  }
}

function desactivarDocumento(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, error: 'ID de documento inválido.' });
    }
    const ok = ragModel.desactivarDocumento(id, req.usuario.id);
    if (!ok) {
      return res.status(404).json({ ok: false, error: 'Documento no encontrado o ya inactivo.' });
    }
    return res.json({ ok: true, mensaje: 'Documento marcado como no vigente.' });
  } catch (error) {
    return next(error);
  }
}

async function consultarRag(req, res, next) {
  try {
    const { tema, topK } = req.body;
    const resultado = await ragService.generarGuionConRag({
      tema,
      usuarioId: req.usuario.id,
      topK,
    });
    res.json({ ok: true, ...resultado });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listarDocumentos,
  cargarDocumento,
  desactivarDocumento,
  consultarRag,
};
