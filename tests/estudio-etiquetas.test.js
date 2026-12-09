const test = require('node:test');
const assert = require('node:assert/strict');
const { parsearGuionEtiquetado, analizarLecturaMaquina } = require('../src/services/guion-etiquetas.service');
const { construirSubtitulosDesdeAlignment } = require('../src/services/elevenlabs.service');
const { iniciarServidorPrueba } = require('./helpers/setup');

test('Estudio de Video: parser de etiquetas, timestamps y Biblioteca de marca', async (t) => {
  await t.test('parsearGuionEtiquetado separa AVATAR vs APOYO y limpia etiquetas del texto hablado', () => {
    const guion = `[CORTINILLA_ENTRADA]
[AVATAR] Hola equipo de Unidrogas.
[BANNER: "Módulo 3 · Atención"]
[APOYO: mostrador_01.mp4] Primero saluda y escucha al cliente.
[TEXTO: "1. Saludar"]
[CORTINILLA_SALIDA]`;

    const res = parsearGuionEtiquetado(guion);
    assert.equal(res.tieneEtiquetas, true);
    assert.equal(res.tieneCortinillaEntrada, true);
    assert.equal(res.tieneCortinillaSalida, true);
    assert.deepEqual(res.banners, ['Módulo 3 · Atención']);
    assert.deepEqual(res.archivosApoyo, ['mostrador_01.mp4']);
    assert.ok(!res.textoHabladoLimpio.includes('[AVATAR]'));
    assert.ok(!res.textoHabladoLimpio.includes('[BANNER'));
    assert.ok(res.textoHabladoLimpio.includes('Hola equipo de Unidrogas.'));
    assert.ok(res.textoHabladoLimpio.includes('Primero saluda y escucha al cliente.'));
  });

  await t.test('construirSubtitulosDesdeAlignment agrupa caracteres en bloques con tiempos reales', () => {
    const texto = 'Hola mundo de Unidrogas';
    const alignment = {
      characters: texto.split(''),
      character_start_times_seconds: texto.split('').map((_, i) => i * 0.1),
      character_end_times_seconds: texto.split('').map((_, i) => (i + 1) * 0.1),
    };
    const bloques = construirSubtitulosDesdeAlignment(alignment, 2);
    assert.equal(bloques.length, 2);
    assert.equal(bloques[0].texto, 'Hola mundo');
    assert.equal(bloques[1].texto, 'de Unidrogas');
  });

  await t.test('analizarLecturaMaquina detecta porcentajes, siglas y horas antes de gastar créditos', () => {
    const res = analizarLecturaMaquina('[AVATAR] El 15% de los productos BPM se revisan a las 2:30 p.m.');
    const tipos = res.hallazgos.map((h) => h.tipo);
    assert.ok(tipos.includes('porcentaje'));
    assert.ok(tipos.includes('hora'));
    assert.ok(tipos.includes('sigla'));
    assert.equal(res.aptoParaGenerar, false);
  });

  await t.test('GET /api/estudio/marca devuelve los 10 insumos base y POST /re-render incrementa versión sin borrar audio', async () => {
    const { baseUrl, loginComo, cerrar } = await iniciarServidorPrueba();
    try {
      const { cookie } = await loginComo('admin@test.local', 'Admin1234!');

      const resMarca = await fetch(`${baseUrl}/api/estudio/marca`, { headers: { Cookie: cookie } });
      assert.equal(resMarca.status, 200);
      const dataMarca = await resMarca.json();
      assert.ok(dataMarca.recursos.length >= 10);

      // Crear video con etiquetas y esperar a que termine en modo simulación
      const resCrear = await fetch(`${baseUrl}/api/produccion/videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          titulo: 'Atención al cliente Módulo 3',
          curso: 'Atención al cliente',
          guion: '[CORTINILLA_ENTRADA]\n[AVATAR] Hola bienvenidos al módulo tres de atención al cliente.\n[CORTINILLA_SALIDA]',
          orientacion: 'horizontal',
        }),
      });
      assert.equal(resCrear.status, 202);
      const { video } = await resCrear.json();

      // Esperar brevemente que termine el pipeline simulado
      let estado = video.estado;
      let audioOriginal = null;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 80));
        const st = await (await fetch(`${baseUrl}/api/produccion/videos/${video.id}`, { headers: { Cookie: cookie } })).json();
        estado = st.video.estado;
        audioOriginal = st.video.archivo_audio;
        if (estado === 'en_revision') break;
      }
      assert.equal(estado, 'en_revision');
      assert.ok(audioOriginal);

      // Pedir ajuste (re-render) sin gastar voz
      const resRe = await fetch(`${baseUrl}/api/produccion/videos/${video.id}/re-render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          ajusteTexto: 'Usar filtro neutro y banner arriba',
          acabado: { filtroColor: 'neutro', posicionBanner: 'arriba' },
        }),
      });
      assert.equal(resRe.status, 202);
      const dataRe = await resRe.json();
      assert.equal(dataRe.video.version, 2);
      assert.equal(dataRe.video.archivo_audio, audioOriginal);
    } finally {
      await cerrar();
    }
  });
});
