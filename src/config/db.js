// ============================================================================
// src/config/db.js
// Conexión SQLite con PRAGMAs de integridad/concurrencia, migraciones
// versionadas automáticas y helper de transacciones.
// ============================================================================

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { cargarEntorno } = require('./env');
const { ejecutarMigraciones } = require('./migrator');

const env = cargarEntorno();

if (env.dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(env.dbPath), { recursive: true });
}

const db = new DatabaseSync(env.dbPath);

// PRAGMAs obligatorios en cada conexión
db.exec('PRAGMA foreign_keys = ON;');
if (env.dbPath !== ':memory:') {
  db.exec('PRAGMA journal_mode = WAL;');
}
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA synchronous = NORMAL;');

// Aplicar migraciones pendientes
ejecutarMigraciones(db);

// Ejecuta una función síncrona dentro de una transacción atómica SQLite
function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const res = fn(db);
    db.exec('COMMIT;');
    return res;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignorar si no había transacción activa
    }
    throw err;
  }
}

module.exports = db;
module.exports.withTransaction = withTransaction;
