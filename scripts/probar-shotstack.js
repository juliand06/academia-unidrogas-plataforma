// ============================================================================
// scripts/probar-shotstack.js
// Prueba REAL independiente contra https://api.shotstack.io/edit/stage/render
// Renderiza un video MP4 real con la identidad de Academia Unidrogas,
// mide el tiempo exacto de render y descarga el archivo en output/.
//
// Uso: npm run probar-shotstack
// ============================================================================

require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { cargarConfigMarca, construirTimelineMarca } = require('../src/services/edicion.service');
const { fetchConReintentos, esperar } = require('../src/services/http.service');

const API_KEY = process.env.SHOTSTACK_API_KEY || '';
const ENV = process.env.SHOTSTACK_ENV || 'stage';
const ORIENTACION = process.argv[2] === 'vertical' ? 'vertical' : 'horizontal';

// Video público de muestra oficial de Shotstack para probar sin necesitar HeyGen todavía
const VIDEO_MUESTRA_URL =
  process.env.SHOTSTACK_SAMPLE_VIDEO ||
  'https://s3-ap-southeast-2.amazonaws.com/shotstack-assets/footage/skater.hd.mp4';

async function main() {
  if (!API_KEY || API_KEY.startsWith('pega_aqui')) {
    console.error('Falta SHOTSTACK_API_KEY real en tu archivo .env.');
    console.error('Obtenla gratis en https://dashboard.shotstack.io -> API Keys -> Sandbox (stage).');
    process.exit(1);
  }

  const configMarca = await cargarConfigMarca();
  const payload = construirTimelineMarca({
    titulo: 'Academia Unidrogas · Protocolo de Dispensación Segura',
    videoUrl: VIDEO_MUESTRA_URL,
    duracionSeg: 8,
    orientacion: ORIENTACION,
    configMarca,
  });

  const baseUrl = `https://api.shotstack.io/edit/${encodeURIComponent(ENV)}`;
  console.log(`Enviando render REAL a ${baseUrl}/render (${ORIENTACION})...`);
  const inicio = Date.now();

  const res = await fetchConReintentos(`${baseUrl}/render`, {
    method: 'POST',
    headers: {
      'x-api-key': API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  const renderId = data.response?.id;
  if (!renderId) {
    throw new Error(`Shotstack no devolvió renderId: ${JSON.stringify(data)}`);
  }

  console.log(`Render iniciado. ID: ${renderId}. Consultando estado cada 3 segundos...`);

  for (let i = 1; i <= 40; i++) {
    const stRes = await fetchConReintentos(`${baseUrl}/render/${encodeURIComponent(renderId)}`, {
      headers: { 'x-api-key': API_KEY },
    });
    const stData = await stRes.json();
    const estado = stData.response?.status;
    console.log(`  [${i}] Estado: ${estado}`);

    if (estado === 'done' && stData.response?.url) {
      const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
      const urlFinal = stData.response.url;
      console.log(`\nRender completado en ${segundos} s.`);
      console.log(`URL del video en Shotstack: ${urlFinal}`);

      const desc = await fetchConReintentos(urlFinal);
      const buffer = Buffer.from(await desc.arrayBuffer());
      const outDir = path.join(__dirname, '..', 'output');
      await fs.mkdir(outDir, { recursive: true });
      const archivo = path.join(outDir, `prueba_real_shotstack_${ORIENTACION}_${Date.now()}.mp4`);
      await fs.writeFile(archivo, buffer);

      console.log(`Video MP4 real descargado en: ${archivo} (${(buffer.length / 1024).toFixed(1)} KB)`);
      return;
    }

    if (estado === 'failed') {
      throw new Error(`Render fallido en Shotstack: ${stData.response?.error || 'sin detalle'}`);
    }

    await esperar(3000);
  }

  throw new Error('Tiempo de espera agotado esperando el render.');
}

main().catch((err) => {
  console.error('Error en prueba de Shotstack:', err.message);
  process.exit(1);
});
