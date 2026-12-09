// tests/auth-usuarios.test.js
// Pruebas de regresión para Hallazgos 1 (autenticación/roles) y 13 (desactivación).

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarServidorPrueba } = require('./helpers/setup');

let ctx;

before(async () => {
  ctx = await iniciarServidorPrueba();
});

after(async () => {
  await ctx.cerrar();
});

describe('Autenticación, roles y gestión de usuarios', () => {
  it('POST /api/usuarios sin sesión responde 401 (Hallazgo 1)', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/usuarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: 'Intruso', correo: 'x@test.local', password: 'Password123!' }),
    });
    assert.equal(res.status, 401);
  });

  it('POST /api/usuarios con rol productor responde 403 (Hallazgo 1)', async () => {
    const { cookie } = await ctx.loginComo('productor@test.local', 'Productor1234!');
    const res = await fetch(`${ctx.baseUrl}/api/usuarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ nombre: 'Nuevo', correo: 'nuevo@test.local', password: 'Password123!' }),
    });
    assert.equal(res.status, 403);
  });

  it('Admin crea usuario y luego lo desactiva; el usuario desactivado pierde acceso (Hallazgo 13)', async () => {
    const { cookie: adminCookie } = await ctx.loginComo('admin@test.local', 'Admin1234!');

    const crearRes = await fetch(`${ctx.baseUrl}/api/usuarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        nombre: 'Temporal Test',
        correo: 'temporal@test.local',
        password: 'Password123!',
        rol: 'Productor',
        rol_sistema: 'productor',
      }),
    });
    assert.equal(crearRes.status, 201);
    const { usuario } = await crearRes.json();

    // Inicia sesión mientras está activo
    const sesion = await ctx.loginComo('temporal@test.local', 'Password123!');
    assert.equal(sesion.status, 200);

    // Admin lo desactiva
    const desRes = await fetch(`${ctx.baseUrl}/api/usuarios/${usuario.id}/desactivar`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie },
    });
    assert.equal(desRes.status, 200);

    // Con su token anterior ya no puede acceder a /api/auth/me (401)
    const meRes = await fetch(`${ctx.baseUrl}/api/auth/me`, {
      headers: { Cookie: sesion.cookie },
    });
    assert.equal(meRes.status, 401);

    // Tampoco puede volver a iniciar sesión
    const reLogin = await ctx.loginComo('temporal@test.local', 'Password123!');
    assert.equal(reLogin.status, 401);
  });
});
