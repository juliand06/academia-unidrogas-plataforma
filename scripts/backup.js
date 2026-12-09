// ============================================================================
// scripts/backup.js
// Respaldo consistente de SQLite usando VACUUM INTO con rotación automática.
// Uso: npm run backup
// ============================================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('../src/config/db');

const CARPETA_BACKUPS = path.join(__dirname, '..', 'database', 'backups');
const MAX_BACKUPS = Number(process.env.BACKUP_RETENTION || 7);

fs.mkdirSync(CARPETA_BACKUPS, { recursive: true });

const sello = new Date().toISOString().replace(/[:.]/g, '-');
const archivoDestino = path.join(CARPETA_BACKUPS, `academia_${sello}.db`);
const rutaSql = archivoDestino.replace(/'/g, "''");

db.exec(`VACUUM INTO '${rutaSql}';`);
console.log(`Respaldo creado correctamente: ${archivoDestino}`);

// Rotación: conservar solo los últimos MAX_BACKUPS archivos
const existentes = fs
  .readdirSync(CARPETA_BACKUPS)
  .filter((f) => f.endsWith('.db'))
  .sort()
  .reverse();

for (const viejo of existentes.slice(MAX_BACKUPS)) {
  fs.unlinkSync(path.join(CARPETA_BACKUPS, viejo));
  console.log(`Respaldo antiguo eliminado por rotación: ${viejo}`);
}
