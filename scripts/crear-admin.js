// ============================================================================
// scripts/crear-admin.js
// Uso: npm run crear-admin -- "Nombre Admin" "admin@unidrogas.com" "ClaveSegura123!"
// ============================================================================

require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');

const nombre = process.argv[2] || process.env.ADMIN_NOMBRE || 'Administrador Academia';
const correo = (process.argv[3] || process.env.ADMIN_CORREO || 'admin@academia.local').trim().toLowerCase();
const password = process.argv[4] || process.env.ADMIN_PASSWORD || 'Admin1234!';

if (password.length < 8) {
  console.error('Error: la contraseña debe tener al menos 8 caracteres.');
  process.exit(1);
}

const passwordHash = bcrypt.hashSync(password, 10);
const existente = db.prepare('SELECT id FROM usuarios WHERE correo = ?').get(correo);

if (existente) {
  db.prepare(
    'UPDATE usuarios SET nombre = ?, password_hash = ?, rol_sistema = ?, activo = 1 WHERE id = ?'
  ).run(nombre, passwordHash, 'admin', existente.id);
  console.log(`Administrador actualizado: ${correo} (id=${existente.id})`);
} else {
  const res = db
    .prepare(
      'INSERT INTO usuarios (nombre, correo, password_hash, rol, rol_sistema, area) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(nombre, correo, passwordHash, 'Administrador de Plataforma', 'admin', 'Coordinación');
  console.log(`Administrador creado: ${correo} (id=${res.lastInsertRowid})`);
}
