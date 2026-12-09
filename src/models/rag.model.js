// ============================================================================
// src/models/rag.model.js
// Versionado de manuales (version, vigente, hash_contenido SHA-256),
// fragmentos con encabezado y validación de fuentes para video_fuentes.
// ============================================================================

const db = require('../config/db');
const auditoriaModel = require('./auditoria.model');

function listarDocumentos({ busqueda = null, pagina = 1, limite = 25, soloVigentes = true } = {}) {
  const cond = [];
  const params = [];

  if (soloVigentes) {
    cond.push('d.vigente = 1');
  }
  if (busqueda) {
    cond.push('(d.titulo LIKE ? OR d.categoria LIKE ?)');
    const like = `%${busqueda}%`;
    params.push(like, like);
  }

  const whereSql = cond.length ? `WHERE ${cond.join(' AND ')}` : '';
  const lim = Math.min(200, Math.max(1, Number(limite) || 25));
  const pag = Math.max(1, Number(pagina) || 1);
  const offset = (pag - 1) * lim;

  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM documentos_rag d ${whereSql}`).get(...params);

  const documentos = db
    .prepare(`
      SELECT
        d.id, d.titulo, d.categoria, d.version, d.vigente, d.hash_contenido,
        LENGTH(d.contenido) AS longitud_caracteres,
        d.creado_por, u.nombre AS autor_nombre, d.creado_en,
        (SELECT COUNT(*) FROM fragmentos_rag f WHERE f.documento_id = d.id) AS total_fragmentos
      FROM documentos_rag d
      LEFT JOIN usuarios u ON u.id = d.creado_por
      ${whereSql}
      ORDER BY d.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, lim, offset);

  return { total, pagina: pag, limite: lim, documentos };
}

function buscarVigentePorHash(hash) {
  return db.prepare('SELECT * FROM documentos_rag WHERE hash_contenido = ? AND vigente = 1').get(hash);
}

function buscarUltimaVersionPorTitulo(titulo) {
  return db
    .prepare('SELECT * FROM documentos_rag WHERE titulo = ? ORDER BY version DESC LIMIT 1')
    .get(titulo);
}

function obtenerPorId(id) {
  return db.prepare('SELECT * FROM documentos_rag WHERE id = ?').get(id);
}

function guardarDocumentoConFragmentos({ titulo, categoria, contenido, hashContenido, creadoPor, fragmentos }) {
  return db.withTransaction(() => {
    const anterior = buscarUltimaVersionPorTitulo(titulo);
    const nuevaVersion = anterior ? anterior.version + 1 : 1;

    // Si existía una versión vigente con el mismo título, marcarla como no vigente
    if (anterior && anterior.vigente === 1) {
      db.prepare('UPDATE documentos_rag SET vigente = 0 WHERE id = ?').run(anterior.id);
    }

    const resDoc = db
      .prepare(`
        INSERT INTO documentos_rag (titulo, categoria, contenido, version, vigente, hash_contenido, creado_por)
        VALUES (?, ?, ?, ?, 1, ?, ?)
      `)
      .run(titulo, categoria, contenido, nuevaVersion, hashContenido, creadoPor || null);

    const documentoId = Number(resDoc.lastInsertRowid);

    const stmtFrag = db.prepare(`
      INSERT INTO fragmentos_rag (documento_id, indice_fragmento, encabezado, contenido, terminos_json)
      VALUES (?, ?, ?, ?, ?)
    `);

    fragmentos.forEach((frag, idx) => {
      stmtFrag.run(documentoId, idx + 1, frag.encabezado || '', frag.contenido, JSON.stringify(frag.terminos));
    });

    if (creadoPor) {
      auditoriaModel.registrar({
        usuarioId: creadoPor,
        accion: 'CARGAR_DOCUMENTO_RAG',
        entidad: 'documentos_rag',
        entidadId: documentoId,
        detalle: { titulo, version: nuevaVersion, fragmentos: fragmentos.length },
      });
    }

    return { id: documentoId, titulo, categoria, version: nuevaVersion, totalFragmentos: fragmentos.length };
  });
}

function desactivarDocumento(id, usuarioId) {
  return db.withTransaction(() => {
    const res = db.prepare('UPDATE documentos_rag SET vigente = 0 WHERE id = ? AND vigente = 1').run(id);
    if (res.changes === 0) return false;
    auditoriaModel.registrar({
      usuarioId,
      accion: 'DESACTIVAR_DOCUMENTO_RAG',
      entidad: 'documentos_rag',
      entidadId: id,
      detalle: { documentoId: id },
    });
    return true;
  });
}

function obtenerFragmentosVigentes() {
  return db
    .prepare(`
      SELECT
        f.id, f.documento_id, f.indice_fragmento, f.encabezado, f.contenido, f.terminos_json,
        d.titulo AS documento_titulo, d.categoria AS documento_categoria, d.version AS documento_version
      FROM fragmentos_rag f
      INNER JOIN documentos_rag d ON d.id = f.documento_id
      WHERE d.vigente = 1
    `)
    .all();
}

// Valida que los pares (documentoId, fragmentoId) existan realmente en SQLite
function validarFuentes(fuentes = []) {
  const validas = [];
  const stmt = db.prepare(`
    SELECT f.id AS fragmentoId, f.documento_id AS documentoId, d.version AS documentoVersion
    FROM fragmentos_rag f
    INNER JOIN documentos_rag d ON d.id = f.documento_id
    WHERE f.id = ? AND f.documento_id = ?
  `);

  for (const f of fuentes) {
    const fila = stmt.get(f.fragmentoId, f.documentoId);
    if (fila) {
      validas.push({
        documentoId: fila.documentoId,
        fragmentoId: fila.fragmentoId,
        documentoVersion: fila.documentoVersion,
        relevancia: Number(f.relevancia || 0),
      });
    }
  }
  return validas;
}

module.exports = {
  listarDocumentos,
  buscarVigentePorHash,
  buscarUltimaVersionPorTitulo,
  obtenerPorId,
  guardarDocumentoConFragmentos,
  desactivarDocumento,
  obtenerFragmentosVigentes,
  validarFuentes,
};
