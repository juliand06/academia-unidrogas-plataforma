// tests/video-pipeline.test.js
// Pruebas de pipeline asíncrono (202), trazabilidad RAG (video_fuentes - Hallazgo 6),
// flujo de revisión clínica, compensación en reintento, streaming Range y /api/salud.

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarServidorPrueba } = require('./helpers/setup');
const pipelineService = require('../src/services/pipeline.service');
const heygenService = require('../src/services/heygen.service');

let ctx;
let prodCookie;
let revCookie;

before(async () => {
  ctx = await iniciarServidorPrueba();
  prodCookie = (await ctx.loginComo('productor@test.local', 'Productor1234!')).cookie;
  revCookie = (await ctx.loginComo('revisor@test.local', 'Revisor1234!')).cookie;
});

after(async () => {
  await ctx.cerrar();
});

describe('Pipeline asíncrono, trazabilidad RAG y compensación', () => {
  it('GET /api/salud responde ok con estado de DB', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/salud`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.db, 'ok');
  });

  it('Guarda video_fuentes desde la UI (Hallazgo 6), avanza a en_revision y requiere revisor para aprobar', async () => {
    // 1. Consultar RAG
    const ragRes = await fetch(`${ctx.baseUrl}/api/rag/consultar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
      body: JSON.stringify({ tema: 'cadena de frío medicamentos refrigerados' }),
    }).then((r) => r.json());
    assert.equal(ragRes.encontroContexto, true);
    assert.ok(ragRes.fuentes.length > 0);

    // 2. Crear video enviando guion + fuentes (como hace el frontend)
    const crearRes = await fetch(`${ctx.baseUrl}/api/produccion/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
      body: JSON.stringify({
        titulo: 'Cápsula Cadena de Frío',
        guion: ragRes.guion,
        guionOrigen: 'rag',
        fuentes: ragRes.fuentes.map((f) => ({
          documentoId: f.documentoId,
          fragmentoId: f.fragmentoId,
          relevancia: f.relevancia,
        })),
        orientacion: 'horizontal',
      }),
    });
    assert.equal(crearRes.status, 202);
    const { video: encolado } = await crearRes.json();
    assert.equal(encolado.estado, 'en_cola');

    // 3. Esperar finalización del pipeline asíncrono
    const listo = await pipelineService.esperarVideo(encolado.id);
    assert.equal(listo.estado, 'en_revision');
    assert.ok(listo.fuentes.length > 0, 'Debe persistir filas en video_fuentes');
    assert.equal(listo.renders.length, 1);

    // 4. Productor NO puede aprobar (403)
    const forbRes = await fetch(`${ctx.baseUrl}/api/produccion/videos/${listo.id}/revision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
      body: JSON.stringify({ decision: 'aprobado' }),
    });
    assert.equal(forbRes.status, 403);

    // 5. Revisor aprueba correctamente
    const okRev = await fetch(`${ctx.baseUrl}/api/produccion/videos/${listo.id}/revision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: revCookie },
      body: JSON.stringify({ decision: 'aprobado', comentario: 'Verificado contra protocolo vigente' }),
    });
    assert.equal(okRev.status, 200);
    const { video: aprobado } = await okRev.json();
    assert.equal(aprobado.estado, 'aprobado');

    // 6. Descarga de audio con Range HTTP 206
    const rangeRes = await fetch(`${ctx.baseUrl}/api/produccion/videos/${listo.id}/archivo?tipo=audio`, {
      headers: { Cookie: prodCookie, Range: 'bytes=0-10' },
    });
    assert.equal(rangeRes.status, 206);
  });

  it('Compensación: si HeyGen falla, conserva el audio y el reintento reutiliza el mismo archivo', async () => {
    const originalFn = heygenService.generarYEsperarVideo;
    let fallarUnaVez = true;
    heygenService.generarYEsperarVideo = async (args) => {
      if (fallarUnaVez) {
        fallarUnaVez = false;
        throw new Error('Fallo simulado de HeyGen');
      }
      return originalFn(args);
    };

    try {
      const res = await fetch(`${ctx.baseUrl}/api/produccion/videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: prodCookie },
        body: JSON.stringify({
          titulo: 'Prueba de compensación',
          guion: 'Este guion verifica que ante un fallo en HeyGen se conserve el audio generado.',
          orientacion: 'horizontal',
        }),
      });
      assert.equal(res.status, 202);
      const { video } = await res.json();

      const fallido = await pipelineService.esperarVideo(video.id);
      assert.equal(fallido.estado, 'error');
      assert.ok(fallido.archivo_audio, 'El audio generado debe conservarse');
      const audioOriginal = fallido.archivo_audio;

      // Reintentar
      const retRes = await fetch(`${ctx.baseUrl}/api/produccion/videos/${video.id}/reintentar`, {
        method: 'POST',
        headers: { Cookie: prodCookie },
      });
      assert.equal(retRes.status, 202);

      const recuperado = await pipelineService.esperarVideo(video.id);
      assert.equal(recuperado.estado, 'en_revision');
      assert.equal(recuperado.archivo_audio, audioOriginal, 'Debe reutilizar exactamente el mismo audio');
    } finally {
      heygenService.generarYEsperarVideo = originalFn;
    }
  });
});
