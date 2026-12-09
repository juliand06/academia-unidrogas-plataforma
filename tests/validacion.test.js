// tests/validacion.test.js
// Pruebas de regresión para Hallazgos 5 (validación de entradas) y 11 (limite=-1).

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarServidorPrueba } = require('./helpers/setup');

let ctx;
let prodCookie;

before(async () => {
  ctx = await iniciarServidorPrueba();
  const login = await ctx.loginComo('productor@test.local', 'Productor1234!');
  prodCookie = login.cookie;
});

after(async () => {
  await ctx.cerrar();
});

describe('Validación centralizada con Zod', () => {
  it('velocidad="abc" responde 400 con detalles y nunca 500 (Hallazgo 5)', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/produccion/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
      body: JSON.stringify({
        titulo: 'Video prueba validación',
        guion: 'Este es un guion de prueba suficientemente largo para pasar el mínimo.',
        velocidad: 'abc',
      }),
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.ok, false);
    assert.ok(Array.isArray(data.detalles));
  });

  it('orientacion="diagonal" y voiceId fuera de catálogo responden 400 (Hallazgo 5)', async () => {
    const r1 = await fetch(`${ctx.baseUrl}/api/produccion/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
      body: JSON.stringify({
        titulo: 'Orientación inválida',
        guion: 'Este es un guion de prueba suficientemente largo para pasar el mínimo.',
        orientacion: 'diagonal',
      }),
    });
    assert.equal(r1.status, 400);

    const r2 = await fetch(`${ctx.baseUrl}/api/produccion/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
      body: JSON.stringify({
        titulo: 'Voz inválida',
        guion: 'Este es un guion de prueba suficientemente largo para pasar el mínimo.',
        voiceId: '../maliciosa',
      }),
    });
    assert.equal(r2.status, 400);
  });

  it('GET /api/usuarios/auditoria?limite=-1 responde 400 (Hallazgo 11)', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/usuarios/auditoria?limite=-1`, {
      headers: { Cookie: prodCookie },
    });
    assert.equal(res.status, 400);
  });
});
