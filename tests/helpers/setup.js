// tests/helpers/setup.js
// Inicializa entorno aislado para pruebas: DB en memoria + OUTPUT_DIR temporal.

const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');

const tempOutputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unidrogas-test-'));
process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.OUTPUT_DIR = tempOutputDir;
process.env.MODO_SIMULACION = 'true';
process.env.MODO_HIBRIDO = 'false';
process.env.LOG_LEVEL = 'silent';

const db = require('../../src/config/db');
const { app, listo } = require('../../src/server');

function sembrarUsuariosPrueba() {
  const cuentas = [
    ['Admin Test', 'admin@test.local', 'Admin1234!', 'Administrador', 'admin'],
    ['Revisor Test', 'revisor@test.local', 'Revisor1234!', 'Revisor Clínico', 'revisor'],
    ['Productor Test', 'productor@test.local', 'Productor1234!', 'Productor', 'productor'],
  ];

  const stmtBuscar = db.prepare('SELECT id FROM usuarios WHERE correo = ?');
  const stmtInsert = db.prepare(
    'INSERT INTO usuarios (nombre, correo, password_hash, rol, rol_sistema, area) VALUES (?, ?, ?, ?, ?, ?)'
  );

  for (const [nombre, correo, pass, rol, rolSistema] of cuentas) {
    if (!stmtBuscar.get(correo)) {
      stmtInsert.run(nombre, correo, bcrypt.hashSync(pass, 8), rol, rolSistema, 'Pruebas');
    }
  }
}

async function iniciarServidorPrueba() {
  await listo;
  sembrarUsuariosPrueba();
  let servidor;
  let baseUrl;
  await new Promise((resolve) => {
    servidor = app.listen(0, () => {
      baseUrl = `http://localhost:${servidor.address().port}`;
      resolve();
    });
  });

  async function loginComo(correo, password) {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo, password }),
    });
    const setCookie = res.headers.get('set-cookie') || '';
    const cookie = setCookie.split(';')[0];
    const data = await res.json();
    return { status: res.status, cookie, data };
  }

  async function cerrar() {
    await new Promise((resolve) => servidor.close(resolve));
    fs.rmSync(tempOutputDir, { recursive: true, force: true });
  }

  return { baseUrl, tempOutputDir, loginComo, cerrar, db };
}

module.exports = { iniciarServidorPrueba, tempOutputDir };
