// ============================================================================
// scripts/seed.js
// Carga cuentas demostrativas genéricas (sin datos personales reales) para
// pruebas locales: 1 admin, 1 revisor clínico y 1 productor de contenidos.
// ============================================================================

require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');

const usuariosDemo = [
  {
    nombre: 'Administrador Academia',
    correo: 'admin@academia.local',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin1234!',
    rol: 'Administrador',
    rol_sistema: 'admin',
    area: 'Coordinación',
  },
  {
    nombre: 'Revisor Clínico',
    correo: 'revisor@academia.local',
    password: process.env.SEED_REVISOR_PASSWORD || 'Revisor1234!',
    rol: 'Químico Farmacéutico Revisor',
    rol_sistema: 'revisor',
    area: 'Calidad Clínica',
  },
  {
    nombre: 'Productor de Contenidos',
    correo: 'productor@academia.local',
    password: process.env.SEED_PRODUCTOR_PASSWORD || 'Productor1234!',
    rol: 'Productor Audiovisual',
    rol_sistema: 'productor',
    area: 'Academia Unidrogas',
  },
];

const stmtBuscar = db.prepare('SELECT id FROM usuarios WHERE correo = ?');
const stmtInsert = db.prepare(`
  INSERT INTO usuarios (nombre, correo, password_hash, rol, rol_sistema, area)
  VALUES (?, ?, ?, ?, ?, ?)
`);

let creados = 0;
for (const u of usuariosDemo) {
  if (!stmtBuscar.get(u.correo)) {
    const hash = bcrypt.hashSync(u.password, 10);
    stmtInsert.run(u.nombre, u.correo, hash, u.rol, u.rol_sistema, u.area);
    creados++;
  }
}

console.log(`Seed completado. Usuarios nuevos creados: ${creados}`);
