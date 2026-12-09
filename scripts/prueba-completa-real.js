// ============================================================================
// scripts/prueba-completa-real.js
// PRUEBA REAL DE PUNTA A PUNTA (100% EN LA NUBE CON CUENTAS GRATUITAS):
//   1. RAG local (SQLite BM25) -> guion educativo de Academia Unidrogas
//   2. ElevenLabs REAL -> voz neural en español (.mp3)
//   3. HeyGen REAL -> subida del .mp3 + avatar hablando sincronizado (.mp4)
//   4. Shotstack Sandbox REAL -> cortinilla, logo, banner y cierre Unidrogas (.mp4)
//
// Uso: npm run prueba-completa
// ============================================================================

require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');

require('../src/config/db');
const ragService = require('../src/services/rag.service');
const { cargarConfigMarca, construirTimelineMarca } = require('../src/services/edicion.service');
const { fetchConReintentos, esperar } = require('../src/services/http.service');

const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || '';
const HEYGEN_KEY = process.env.HEYGEN_API_KEY || '';
const SHOTSTACK_KEY = process.env.SHOTSTACK_API_KEY || '';
const OUT_DIR = path.join(__dirname, '..', 'output');

async function main() {
  if (!ELEVEN_KEY || !HEYGEN_KEY || !SHOTSTACK_KEY) {
    throw new Error('Faltan claves en .env (ELEVENLABS_API_KEY, HEYGEN_API_KEY, SHOTSTACK_API_KEY).');
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  await ragService.indexarBaseConocimientoInicial();

  // --------------------------------------------------------------------------
  // PASO 1: RAG — Recuperar protocolo oficial y armar guion conciso (~15 s)
  // --------------------------------------------------------------------------
  console.log('1) Consultando RAG (Protocolo de Dispensación Segura)...');
  const rag = await ragService.generarGuionConRag({
    tema: 'dispensación segura y cadena de frío',
    topK: 2,
  });
  console.log(`   Fuentes RAG usadas: ${rag.fuentes.length}`);

  // Guion educativo conciso (~16 s) basado en el protocolo recuperado para cuidar créditos gratuitos
  const guion =
    'Bienvenidos a Academia Unidrogas. Antes de entregar un medicamento formulado, verifica siempre los cinco correctos y mantén la cadena de frío entre dos y ocho grados centígrados. En Unidrogas cuidamos la salud en cada entrega.';
  console.log(`   Guion listo (${guion.length} caracteres).`);

  // --------------------------------------------------------------------------
  // PASO 2: ELEVENLABS REAL — Reutiliza MP3 si se pasa por argumento o genera uno nuevo
  // --------------------------------------------------------------------------
  let rutaAudio = process.argv[2] ? path.resolve(process.argv[2]) : null;
  let audioBuffer;

  if (rutaAudio) {
    console.log(`\n2) Reutilizando audio real de ElevenLabs: ${rutaAudio}`);
    audioBuffer = await fs.readFile(rutaAudio);
  } else {
    console.log('\n2) Conectando a ElevenLabs (generando voz en español)...');
    const vocesResp = await fetchConReintentos('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': ELEVEN_KEY },
    });
    const vocesData = await vocesResp.json();
    const voz = vocesData.voices?.[0];
    if (!voz) throw new Error('No se encontraron voces disponibles en la cuenta de ElevenLabs.');
    console.log(`   Voz seleccionada: ${voz.name} (${voz.voice_id})`);

    const ttsResp = await fetchConReintentos(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz.voice_id)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': ELEVEN_KEY,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: guion,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability: 0.6, similarity_boost: 0.75, speed: 1.0 },
        }),
      }
    );

    audioBuffer = Buffer.from(await ttsResp.arrayBuffer());
    rutaAudio = path.join(OUT_DIR, `audio_real_elevenlabs_${Date.now()}.mp3`);
    await fs.writeFile(rutaAudio, audioBuffer);
    console.log(`   Audio MP3 real guardado: ${rutaAudio} (${(audioBuffer.length / 1024).toFixed(1)} KB)`);
  }

  // --------------------------------------------------------------------------
  // PASO 3: HEYGEN REAL — Subir MP3 (v3/assets) + avatar + generar video + polling
  // --------------------------------------------------------------------------
  console.log('\n3) Conectando a HeyGen (subiendo audio a /v3/assets y generando avatar)...');

  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: 'audio/mpeg' }), path.basename(rutaAudio));

  const uploadResp = await fetchConReintentos('https://api.heygen.com/v3/assets', {
    method: 'POST',
    headers: { 'x-api-key': HEYGEN_KEY },
    body: form,
  });
  const uploadData = await uploadResp.json();
  const audioAssetId = uploadData.data?.id || uploadData.data?.asset_id || uploadData.id || uploadData.asset_id;
  if (!audioAssetId) {
    throw new Error(`HeyGen no devolvió audio_asset_id: ${JSON.stringify(uploadData)}`);
  }
  console.log(`   Audio subido a HeyGen. Asset ID: ${audioAssetId}`);

  // 3b. Obtener un avatar disponible en la cuenta (/v3/avatars)
  const avResp = await fetchConReintentos('https://api.heygen.com/v3/avatars?limit=10', {
    headers: { 'x-api-key': HEYGEN_KEY, Accept: 'application/json' },
  });
  const avData = await avResp.json();
  const listaAvatares = avData.data?.avatars || avData.data || avData.avatars || [];
  const avatar = Array.isArray(listaAvatares) ? listaAvatares[0] : null;
  const avatarId = avatar?.avatar_id || avatar?.id;
  const avatarNombre = avatar?.avatar_name || avatar?.name || avatarId;
  if (!avatarId) throw new Error(`No se encontraron avatares en HeyGen v3: ${JSON.stringify(avData).slice(0, 300)}`);
  console.log(`   Avatar seleccionado: ${avatarNombre} (${avatarId})`);

  // 3c. Lanzar generación de video en HeyGen API v3 (/v3/videos)
  const genInicio = Date.now();
  const genResp = await fetchConReintentos('https://api.heygen.com/v3/videos', {
    method: 'POST',
    headers: {
      'x-api-key': HEYGEN_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'avatar',
      avatar_id: avatarId,
      title: 'Academia Unidrogas - Dispensación Segura',
      aspect_ratio: '16:9',
      audio_asset_id: audioAssetId,
    }),
  });
  const genData = await genResp.json();
  const heygenVideoId = genData.data?.video_id || genData.data?.id || genData.video_id || genData.id;
  if (!heygenVideoId) {
    throw new Error(`HeyGen v3 no devolvió video_id: ${JSON.stringify(genData)}`);
  }
  console.log(`   Render HeyGen v3 iniciado. Video ID: ${heygenVideoId}. Esperando...`);

  let heygenVideoUrl = null;
  let duracionReal = 16;

  for (let i = 1; i <= 60; i++) {
    const stResp = await fetchConReintentos(
      `https://api.heygen.com/v3/videos/${encodeURIComponent(heygenVideoId)}`,
      { headers: { 'x-api-key': HEYGEN_KEY } }
    );
    const stData = await stResp.json();
    const info = stData.data || stData;
    const estado = info.status;
    console.log(`   [HeyGen ${i}] Estado: ${estado}`);

    if (estado === 'completed' && info.video_url) {
      heygenVideoUrl = info.video_url;
      if (info.duration) duracionReal = Number(info.duration);
      const segs = ((Date.now() - genInicio) / 1000).toFixed(1);
      console.log(`   HeyGen completado en ${segs} s (duración video: ${duracionReal} s).`);

      const descHg = await fetchConReintentos(heygenVideoUrl);
      const hgBuf = Buffer.from(await descHg.arrayBuffer());
      const rutaHg = path.join(OUT_DIR, `avatar_real_heygen_${Date.now()}.mp4`);
      await fs.writeFile(rutaHg, hgBuf);
      console.log(`   Video avatar HeyGen guardado: ${rutaHg} (${(hgBuf.length / 1024).toFixed(1)} KB)`);
      break;
    }

    if (estado === 'failed') {
      throw new Error(`HeyGen falló: ${JSON.stringify(info.error || stData)}`);
    }

    await esperar(5000);
  }

  if (!heygenVideoUrl) throw new Error('Tiempo agotado esperando el render de HeyGen.');

  // --------------------------------------------------------------------------
  // PASO 4: SHOTSTACK SANDBOX REAL — Aplicar identidad Academia Unidrogas
  // --------------------------------------------------------------------------
  console.log('\n4) Conectando a Shotstack Sandbox (aplicando marca Academia Unidrogas)...');
  const configMarca = await cargarConfigMarca();
  const payloadShotstack = construirTimelineMarca({
    titulo: 'Academia Unidrogas · Dispensación Segura y Cadena de Frío',
    videoUrl: heygenVideoUrl,
    duracionSeg: duracionReal,
    orientacion: 'horizontal',
    configMarca,
  });

  const shotInicio = Date.now();
  const shotResp = await fetchConReintentos('https://api.shotstack.io/edit/stage/render', {
    method: 'POST',
    headers: {
      'x-api-key': SHOTSTACK_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payloadShotstack),
  });
  const shotData = await shotResp.json();
  const shotRenderId = shotData.response?.id;
  if (!shotRenderId) throw new Error(`Shotstack sin renderId: ${JSON.stringify(shotData)}`);
  console.log(`   Render Shotstack iniciado. ID: ${shotRenderId}`);

  for (let i = 1; i <= 40; i++) {
    const stResp = await fetchConReintentos(
      `https://api.shotstack.io/edit/stage/render/${encodeURIComponent(shotRenderId)}`,
      { headers: { 'x-api-key': SHOTSTACK_KEY } }
    );
    const stData = await stResp.json();
    const estado = stData.response?.status;
    console.log(`   [Shotstack ${i}] Estado: ${estado}`);

    if (estado === 'done' && stData.response?.url) {
      const segs = ((Date.now() - shotInicio) / 1000).toFixed(1);
      const urlFinal = stData.response.url;
      const desc = await fetchConReintentos(urlFinal);
      const buf = Buffer.from(await desc.arrayBuffer());
      const rutaFinal = path.join(OUT_DIR, `capsula_completa_real_unidrogas_${Date.now()}.mp4`);
      await fs.writeFile(rutaFinal, buf);

      console.log(`\n=== FLUJO COMPLETO REAL FINALIZADO (Shotstack: ${segs} s) ===`);
      console.log(`Audio ElevenLabs: ${rutaAudio}`);
      console.log(`URL Avatar HeyGen: ${heygenVideoUrl}`);
      console.log(`URL Video Final (con marca): ${urlFinal}`);
      console.log(`Archivo Final MP4 local: ${rutaFinal} (${(buf.length / 1024).toFixed(1)} KB)`);
      return;
    }

    if (estado === 'failed') {
      throw new Error(`Shotstack falló: ${stData.response?.error || 'sin detalle'}`);
    }

    await esperar(3000);
  }

  throw new Error('Tiempo agotado esperando Shotstack.');
}

main().catch((err) => {
  console.error('Error en flujo completo:', err.message);
  process.exit(1);
});
