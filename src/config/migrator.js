// ============================================================================
// src/config/migrator.js
// Ejecutor de migraciones versionadas (database/migrations/NNN_*.sql)
// con tabla schema_migrations y migración segura de datos heredados.
// ============================================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CARPETA_MIGRACIONES = path.join(__dirname, '..', '..', 'database', 'migrations');

function asegurarTablaMigraciones(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      nombre TEXT NOT NULL,
      aplicada_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
  `);
}

// Migra datos heredados tras aplicar 002 (hashes de documentos y separación de renders por coma)
function migrarDatosPost002(db) {
  // 1. Calcular hash SHA-256 para documentos existentes sin hash
  const docsSinHash = db
    .prepare('SELECT id, contenido FROM documentos_rag WHERE hash_contenido IS NULL')
    .all();
  const stmtHash = db.prepare('UPDATE documentos_rag SET hash_contenido = ? WHERE id = ?');
  for (const d of docsSinHash) {
    const hash = crypto.createHash('sha256').update(d.contenido.trim()).digest('hex');
    stmtHash.run(hash, d.id);
  }

  // 2. Migrar archivo_video_heygen / archivo_video_final separados por coma hacia video_renders
  const videosExistentes = db
    .prepare(
      `SELECT v.id, v.orientacion, v.archivo_video_heygen, v.archivo_video_final, v.estado
       FROM videos v
       WHERE NOT EXISTS (SELECT 1 FROM video_renders r WHERE r.video_id = v.id)`
    )
    .all();

  const stmtRender = db.prepare(`
    INSERT OR IGNORE INTO video_renders (video_id, orientacion, archivo_heygen, archivo_final, estado)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const v of videosExistentes) {
    const orientaciones = v.orientacion === 'ambas' ? ['horizontal', 'vertical'] : [v.orientacion];
    const hgList = (v.archivo_video_heygen || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const finList = (v.archivo_video_final || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const estadoRender = v.estado === 'en_revision' || v.estado === 'aprobado' ? 'completado' : 'pendiente';

    orientaciones.forEach((ori, idx) => {
      stmtRender.run(v.id, ori, hgList[idx] || null, finList[idx] || null, estadoRender);
    });
  }
}

function ejecutarMigraciones(db) {
  asegurarTablaMigraciones(db);

  const aplicadas = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version)
  );

  const archivos = fs
    .readdirSync(CARPETA_MIGRACIONES)
    .filter((f) => /^\d+_.*\.sql$/.test(f))
    .sort();

  const nuevasAplicadas = [];

  for (const archivo of archivos) {
    const version = Number(archivo.split('_')[0]);
    if (aplicadas.has(version)) continue;

    const sql = fs.readFileSync(path.join(CARPETA_MIGRACIONES, archivo), 'utf-8');

    // Desactivar temporalmente FK durante recreación de tablas en SQLite
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN TRANSACTION;');
    try {
      db.exec(sql);
      if (version === 2) {
        migrarDatosPost002(db);
      }
      db.prepare('INSERT INTO schema_migrations (version, nombre) VALUES (?, ?)').run(version, archivo);
      db.exec('COMMIT;');
      nuevasAplicadas.push(archivo);
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  return nuevasAplicadas;
}

module.exports = { ejecutarMigraciones };
