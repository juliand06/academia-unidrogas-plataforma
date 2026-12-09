// ============================================================================
// scripts/video-educativo-voz-mujer.js
// Genera una cápsula educativa REAL de Academia Unidrogas con:
//   1. Voz femenina real en español (ElevenLabs eleven_multilingual_v2)
//   2. Subida del MP3 a Shotstack Ingest API (stage)
//   3. Video educativo HD 16:9 de 5 escenas con la voz femenina narrando adentro
// ============================================================================

require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { fetchConReintentos, esperar } = require('../src/services/http.service');

const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || '';
const SHOTSTACK_KEY = process.env.SHOTSTACK_API_KEY || '';
const OUT_DIR = path.join(__dirname, '..', 'output');

function tarjetaHtml({ etiqueta, titulo, cuerpoHtml }) {
  return `
    <div style="width:1280px;height:720px;background:#F3F6FA;font-family:Arial,sans-serif;display:flex;flex-direction:column;justify-content:space-between;padding:56px 72px;box-sizing:border-box;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="background:#004B8D;color:#FFFFFF;padding:10px 22px;border-radius:999px;font-size:20px;font-weight:700;letter-spacing:1px;">${etiqueta}</span>
        <span style="background:#0E7A4B;color:#FFFFFF;padding:10px 20px;border-radius:10px;font-size:22px;font-weight:700;">AU · UNIDROGAS</span>
      </div>
      <div style="background:#FFFFFF;border:2px solid #CBD5E1;border-left:10px solid #004B8D;border-radius:18px;padding:44px 52px;box-shadow:0 12px 30px rgba(15,23,42,0.08);">
        <h1 style="margin:0 0 22px 0;font-size:46px;color:#0F172A;line-height:1.15;">${titulo}</h1>
        <div style="font-size:28px;color:#334155;line-height:1.45;">${cuerpoHtml}</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;color:#475569;font-size:20px;font-weight:600;">
        <span>Academia Unidrogas · Formación en Salud</span>
        <span style="color:#0E7A4B;">Protocolo oficial vigente</span>
      </div>
    </div>
  `;
}

async function main() {
  if (!ELEVEN_KEY || !SHOTSTACK_KEY) {
    throw new Error('Faltan ELEVENLABS_API_KEY o SHOTSTACK_API_KEY en .env');
  }
  await fs.mkdir(OUT_DIR, { recursive: true });

  // 1. Buscar una voz FEMENINA en tu cuenta de ElevenLabs
  console.log('1) Buscando voz femenina disponible en ElevenLabs...');
  const vocesRes = await fetchConReintentos('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': ELEVEN_KEY },
  });
  const vocesData = await vocesRes.json();
  const vozMujer =
    (vocesData.voices || []).find((v) => String(v.labels?.gender || '').toLowerCase() === 'female') ||
    (vocesData.voices || []).find((v) => /sarah|laura|alice|matilda|rachel|bella|jessica|lily/i.test(v.name));

  if (!vozMujer) {
    throw new Error('No se encontró una voz femenina en el catálogo de tu cuenta de ElevenLabs.');
  }
  console.log(`   Voz femenina seleccionada: ${vozMujer.name} (${vozMujer.voice_id})`);

  // Guion educativo claro de ~24 segundos sincronizado con las 5 escenas
  const guion =
    'Bienvenidos a Academia Unidrogas. Hoy repasaremos el protocolo de dispensación segura de medicamentos. ' +
    'Primero, verifica siempre los cinco correctos: paciente, medicamento, concentración, forma farmacéutica y fecha vigente. ' +
    'Segundo, conserva la cadena de frío entre dos y ocho grados centígrados y registra la temperatura dos veces al día. ' +
    'Por último, organiza tu inventario bajo la regla FEFO, revisando alertas a noventa, sesenta y treinta días. ' +
    'En Academia Unidrogas, tu formación cuida vidas.';

  console.log(`2) Generando audio MP3 en español con ${vozMujer.name} (${guion.length} caracteres)...`);
  const ttsRes = await fetchConReintentos(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(vozMujer.voice_id)}?output_format=mp3_44100_128`,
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
        voice_settings: { stability: 0.65, similarity_boost: 0.78, speed: 1.0 },
      }),
    }
  );
  const audioBuffer = Buffer.from(await ttsRes.arrayBuffer());
  const rutaAudio = path.join(OUT_DIR, `voz_femenina_unidrogas_${Date.now()}.mp3`);
  await fs.writeFile(rutaAudio, audioBuffer);
  // Estimación de duración real del MP3 a 128 kbps (~16 KB/s)
  const duracionAudioSeg = Math.max(24, Math.ceil(audioBuffer.length / 16000) + 1);
  console.log(`   MP3 guardado: ${rutaAudio} (${(audioBuffer.length / 1024).toFixed(1)} KB · ~${duracionAudioSeg} s)`);

  // 3. Subir el MP3 femenino a Shotstack Ingest API (stage)
  console.log('3) Subiendo audio femenino a Shotstack Ingest API...');
  const initUp = await fetchConReintentos('https://api.shotstack.io/ingest/stage/upload', {
    method: 'POST',
    headers: { Accept: 'application/json', 'x-api-key': SHOTSTACK_KEY },
  });
  const initData = await initUp.json();
  const uploadId = initData.data?.id;
  const signedUrl = initData.data?.attributes?.url;
  if (!uploadId || !signedUrl) {
    throw new Error(`No se obtuvo URL de subida en Shotstack: ${JSON.stringify(initData)}`);
  }

  const putRes = await fetchConReintentos(signedUrl, {
    method: 'PUT',
    body: audioBuffer,
  });
  if (!putRes.ok) throw new Error(`Fallo al subir MP3 a S3 de Shotstack (${putRes.status})`);

  // Esperar a que Shotstack Ingest deje el audio en estado 'ready' y obtener su URL pública
  let audioUrlShotstack = null;
  for (let i = 1; i <= 25; i++) {
    const srcRes = await fetchConReintentos(
      `https://api.shotstack.io/ingest/stage/sources/${encodeURIComponent(uploadId)}`,
      { headers: { Accept: 'application/json', 'x-api-key': SHOTSTACK_KEY } }
    );
    const srcData = await srcRes.json();
    const st = srcData.data?.attributes?.status;
    console.log(`   [Ingest ${i}] Estado audio: ${st}`);
    if (st === 'ready' && srcData.data?.attributes?.source) {
      audioUrlShotstack = srcData.data.attributes.source;
      break;
    }
    if (st === 'failed') {
      throw new Error(`Shotstack Ingest falló: ${JSON.stringify(srcData)}`);
    }
    await esperar(2000);
  }
  if (!audioUrlShotstack) throw new Error('No se obtuvo URL lista del audio en Shotstack Ingest.');
  console.log(`   Audio listo en Shotstack: ${audioUrlShotstack}`);

  // 4. Armar las 5 escenas educativas proporcionales a la duración real de la narración
  const d1 = Math.round(duracionAudioSeg * 0.16);
  const d2 = Math.round(duracionAudioSeg * 0.25);
  const d3 = Math.round(duracionAudioSeg * 0.25);
  const d4 = Math.round(duracionAudioSeg * 0.20);
  const d5 = Math.max(3, duracionAudioSeg - (d1 + d2 + d3 + d4));

  const payload = {
    timeline: {
      background: '#002A52',
      soundtrack: {
        src: 'https://s3-ap-southeast-2.amazonaws.com/shotstack-assets/music/moment.mp3',
        effect: 'fadeInFadeOut',
        volume: 0.12,
      },
      tracks: [
        // Track 0: Narración femenina real de ElevenLabs
        {
          clips: [
            {
              asset: {
                type: 'audio',
                src: audioUrlShotstack,
                volume: 1,
              },
              start: 0.3,
              length: duracionAudioSeg,
            },
          ],
        },
        // Track 1: 5 Escenas educativas Academia Unidrogas
        {
          clips: [
            {
              asset: {
                type: 'html',
                html: `
                  <div style="width:1280px;height:720px;background:linear-gradient(135deg,#002A52,#004B8D);color:#FFFFFF;font-family:Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:80px;box-sizing:border-box;">
                    <div style="background:#0E7A4B;color:#FFFFFF;padding:10px 22px;border-radius:999px;font-size:20px;font-weight:700;width:fit-content;margin-bottom:28px;">ACADEMIA UNIDROGAS · CÁPSULA FORMATIVA</div>
                    <h1 style="margin:0 0 18px 0;font-size:58px;line-height:1.12;">Protocolo de Dispensación Segura de Medicamentos</h1>
                    <p style="margin:0;font-size:28px;color:#DBEAFE;">Formación oficial para puntos de venta · 5 Correctos · Cadena de Frío · FEFO</p>
                  </div>
                `,
                width: 1280,
                height: 720,
              },
              start: 0,
              length: d1,
              transition: { in: 'fade', out: 'fade' },
            },
            {
              asset: {
                type: 'html',
                html: tarjetaHtml({
                  etiqueta: 'PASO 1 · DISPENSACIÓN SEGURA',
                  titulo: 'Verifica siempre los 5 Correctos',
                  cuerpoHtml:
                    '1. Paciente correcto &nbsp;·&nbsp; 2. Medicamento correcto<br/>3. Concentración correcta &nbsp;·&nbsp; 4. Forma farmacéutica<br/>5. Fecha de vencimiento vigente antes de entregar.',
                }),
                width: 1280,
                height: 720,
              },
              start: d1,
              length: d2,
              transition: { in: 'fade', out: 'fade' },
            },
            {
              asset: {
                type: 'html',
                html: tarjetaHtml({
                  etiqueta: 'PASO 2 · CADENA DE FRÍO',
                  titulo: 'Control estricto entre 2 °C y 8 °C',
                  cuerpoHtml:
                    '• Conserva los refrigerados entre <b>2 °C y 8 °C</b>.<br/>• Registra la temperatura de la nevera <b>dos veces al día</b>.<br/>• Entrega siempre con <b>gel refrigerante</b> cuando aplique.',
                }),
                width: 1280,
                height: 720,
              },
              start: d1 + d2,
              length: d3,
              transition: { in: 'fade', out: 'fade' },
            },
            {
              asset: {
                type: 'html',
                html: tarjetaHtml({
                  etiqueta: 'PASO 3 · INVENTARIO FEFO',
                  titulo: 'First Expired, First Out',
                  cuerpoHtml:
                    '• Ubica adelante los lotes con vencimiento más próximo.<br/>• Revisa mensualmente alertas a <b>90, 60 y 30 días</b>.',
                }),
                width: 1280,
                height: 720,
              },
              start: d1 + d2 + d3,
              length: d4,
              transition: { in: 'fade', out: 'fade' },
            },
            {
              asset: {
                type: 'html',
                html: `
                  <div style="width:1280px;height:720px;background:linear-gradient(135deg,#004B8D,#0E7A4B);color:#FFFFFF;font-family:Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:60px;box-sizing:border-box;">
                    <div style="background:#FFFFFF;color:#004B8D;padding:14px 28px;border-radius:14px;font-size:30px;font-weight:800;margin-bottom:24px;">AU · ACADEMIA UNIDROGAS</div>
                    <h2 style="margin:0 0 12px 0;font-size:44px;">Tu formación cuida vidas</h2>
                    <p style="margin:0;font-size:24px;color:#ECFDF5;">Protocolo oficial · Academia Unidrogas</p>
                  </div>
                `,
                width: 1280,
                height: 720,
              },
              start: d1 + d2 + d3 + d4,
              length: d5,
              transition: { in: 'fade', out: 'fade' },
            },
          ],
        },
      ],
    },
    output: { format: 'mp4', resolution: 'hd', aspectRatio: '16:9' },
  };

  console.log(`4) Renderizando video educativo con voz femenina (${duracionAudioSeg} s) en Shotstack...`);
  const inicio = Date.now();
  const resRender = await fetchConReintentos('https://api.shotstack.io/edit/stage/render', {
    method: 'POST',
    headers: { 'x-api-key': SHOTSTACK_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const dataRender = await resRender.json();
  const renderId = dataRender.response?.id;
  if (!renderId) throw new Error(`Shotstack no devolvió renderId: ${JSON.stringify(dataRender)}`);

  for (let i = 1; i <= 45; i++) {
    const stRes = await fetchConReintentos(
      `https://api.shotstack.io/edit/stage/render/${encodeURIComponent(renderId)}`,
      { headers: { 'x-api-key': SHOTSTACK_KEY } }
    );
    const stData = await stRes.json();
    const st = stData.response?.status;
    console.log(`   [Render ${i}] Estado: ${st}`);

    if (st === 'done' && stData.response?.url) {
      const segs = ((Date.now() - inicio) / 1000).toFixed(1);
      const urlFinal = stData.response.url;
      const desc = await fetchConReintentos(urlFinal);
      const buf = Buffer.from(await desc.arrayBuffer());
      const rutaMp4 = path.join(OUT_DIR, `capsula_educativa_voz_mujer_${Date.now()}.mp4`);
      await fs.writeFile(rutaMp4, buf);

      console.log(`\n=== VIDEO EDUCATIVO CON VOZ FEMENINA LISTO EN ${segs} s ===`);
      console.log(`Voz usada: ${vozMujer.name}`);
      console.log(`URL directa MP4: ${urlFinal}`);
      console.log(`Archivo local:   ${rutaMp4} (${(buf.length / 1024).toFixed(1)} KB)`);
      return;
    }
    if (st === 'failed') {
      throw new Error(`Render fallido: ${stData.response?.error || 'sin detalle'}`);
    }
    await esperar(3000);
  }
  throw new Error('Tiempo de espera agotado.');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
