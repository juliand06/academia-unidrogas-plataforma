// ============================================================================
// scripts/prueba-educativa-gratis.js
// Prueba 100% GRATIS de punta a punta para Academia Unidrogas:
//   1. Guion educativo real desde nuestro motor RAG en SQLite ($0)
//   2. Locución real en español con Microsoft Helena (Windows TTS, $0)
//   3. Video educativo HD multi-escena con identidad Unidrogas en Shotstack Sandbox ($0)
//
// Uso: npm run prueba-gratis
// ============================================================================

require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

require('../src/config/db');
const ragService = require('../src/services/rag.service');
const { fetchConReintentos, esperar } = require('../src/services/http.service');

const API_KEY = process.env.SHOTSTACK_API_KEY || '';
const OUT_DIR = path.join(__dirname, '..', 'output');

function generarAudioLocalEspanol(texto, rutaWav) {
  const textoSeguro = texto.replace(/'/g, "''").replace(/\r?\n/g, ' ');
  const psScript = `
    Add-Type -AssemblyName System.Speech;
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer;
    $helena = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'es*' } | Select-Object -First 1;
    if ($helena) { $s.SelectVoice($helena.VoiceInfo.Name) }
    $s.Rate = 0;
    $s.SetOutputToWaveFile('${rutaWav.replace(/'/g, "''")}');
    $s.Speak('${textoSeguro}');
    $s.Dispose();
  `;
  return execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
}

function tarjetaHtml({ etiqueta, titulo, cuerpoHtml, pie = 'Academia Unidrogas · Formación en Salud' }) {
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
        <span>${pie}</span>
        <span style="color:#0E7A4B;">Protocolo oficial vigente</span>
      </div>
    </div>
  `;
}

async function main() {
  if (!API_KEY || API_KEY.startsWith('pega_aqui')) {
    throw new Error('Falta SHOTSTACK_API_KEY en .env');
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  await ragService.indexarBaseConocimientoInicial();

  // 1. ETAPA RAG ($0): Consultar manual oficial de dispensación segura
  console.log('1) Consultando Base de Conocimiento (RAG local BM25)...');
  const rag = await ragService.generarGuionConRag({
    tema: 'dispensación segura, cinco correctos, cadena de frío y regla FEFO',
    topK: 3,
  });
  console.log(`   Fuentes recuperadas: ${rag.fuentes.length} (${rag.fuentes.map((f) => f.titulo).join(', ')})`);
  console.log(`   Guion generado (${rag.guion.length} caracteres).`);

  // 2. ETAPA VOZ LOCAL EN ESPAÑOL ($0): Microsoft Helena
  const rutaWav = path.join(OUT_DIR, `locucion_unidrogas_gratis_${Date.now()}.wav`);
  console.log('2) Generando locución real en español (Windows TTS · Microsoft Helena)...');
  await generarAudioLocalEspanol(rag.guion, rutaWav);
  const statWav = await fs.stat(rutaWav);
  console.log(`   Audio WAV generado: ${rutaWav} (${(statWav.size / 1024).toFixed(1)} KB)`);

  // 3. ETAPA VIDEO EDUCATIVO MULTI-ESCENA ($0): Shotstack Sandbox
  const timelinePayload = {
    timeline: {
      background: '#002A52',
      soundtrack: {
        src: 'https://s3-ap-southeast-2.amazonaws.com/shotstack-assets/music/moment.mp3',
        effect: 'fadeInFadeOut',
        volume: 0.35,
      },
      tracks: [
        {
          clips: [
            // Escena 1: Portada institucional (0s - 4s)
            {
              asset: {
                type: 'html',
                html: `
                  <div style="width:1280px;height:720px;background:linear-gradient(135deg,#002A52,#004B8D);color:#FFFFFF;font-family:Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:80px;box-sizing:border-box;">
                    <div style="background:#0E7A4B;color:#FFFFFF;padding:10px 22px;border-radius:999px;font-size:20px;font-weight:700;width:fit-content;margin-bottom:28px;">ACADEMIA UNIDROGAS · CÁPSULA FORMATIVA</div>
                    <h1 style="margin:0 0 18px 0;font-size:58px;line-height:1.12;">Protocolo de Dispensación Segura de Medicamentos</h1>
                    <p style="margin:0;font-size:28px;color:#DBEAFE;">Estándares obligatorios para puntos de venta · 5 Correctos · Cadena de Frío · FEFO</p>
                  </div>
                `,
                width: 1280,
                height: 720,
              },
              start: 0,
              length: 4,
              transition: { in: 'fade', out: 'fade' },
            },
            // Escena 2: Los 5 Correctos (4s - 10s)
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
              start: 4,
              length: 6,
              transition: { in: 'fade', out: 'fade' },
            },
            // Escena 3: Cadena de Frío (10s - 16s)
            {
              asset: {
                type: 'html',
                html: tarjetaHtml({
                  etiqueta: 'PASO 2 · CADENA DE FRÍO',
                  titulo: 'Control estricto entre 2 °C y 8 °C',
                  cuerpoHtml:
                    '• Mantén los medicamentos refrigerados entre <b>2 °C y 8 °C</b>.<br/>• Registra la temperatura de la nevera <b>dos veces al día</b> (mañana y tarde).<br/>• Entrega siempre con <b>gel refrigerante</b> cuando aplique.',
                }),
                width: 1280,
                height: 720,
              },
              start: 10,
              length: 6,
              transition: { in: 'fade', out: 'fade' },
            },
            // Escena 4: Regla FEFO (16s - 21s)
            {
              asset: {
                type: 'html',
                html: tarjetaHtml({
                  etiqueta: 'PASO 3 · INVENTARIO FEFO',
                  titulo: 'First Expired, First Out',
                  cuerpoHtml:
                    '• Ubica adelante los lotes con fecha de vencimiento más próxima.<br/>• Revisa mensualmente el semáforo de alertas a <b>90, 60 y 30 días</b>.',
                }),
                width: 1280,
                height: 720,
              },
              start: 16,
              length: 5,
              transition: { in: 'fade', out: 'fade' },
            },
            // Escena 5: Cierre institucional (21s - 24s)
            {
              asset: {
                type: 'html',
                html: `
                  <div style="width:1280px;height:720px;background:linear-gradient(135deg,#004B8D,#0E7A4B);color:#FFFFFF;font-family:Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:60px;box-sizing:border-box;">
                    <div style="background:#FFFFFF;color:#004B8D;padding:14px 28px;border-radius:14px;font-size:30px;font-weight:800;margin-bottom:24px;">AU · ACADEMIA UNIDROGAS</div>
                    <h2 style="margin:0 0 12px 0;font-size:44px;">Formación que cuida vidas</h2>
                    <p style="margin:0;font-size:24px;color:#ECFDF5;">Aplica estos protocolos en cada turno · Contenido respaldado por manuales oficiales</p>
                  </div>
                `,
                width: 1280,
                height: 720,
              },
              start: 21,
              length: 3,
              transition: { in: 'fade', out: 'fade' },
            },
          ],
        },
      ],
    },
    output: {
      format: 'mp4',
      resolution: 'hd',
      aspectRatio: '16:9',
    },
  };

  console.log('3) Enviando video educativo de 5 escenas (24 s) a Shotstack Sandbox...');
  const inicio = Date.now();
  const res = await fetchConReintentos('https://api.shotstack.io/edit/stage/render', {
    method: 'POST',
    headers: { 'x-api-key': API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(timelinePayload),
  });
  const data = await res.json();
  const renderId = data.response?.id;
  if (!renderId) throw new Error(`Sin renderId: ${JSON.stringify(data)}`);
  console.log(`   Render iniciado. ID: ${renderId}`);

  for (let i = 1; i <= 45; i++) {
    const stRes = await fetchConReintentos(
      `https://api.shotstack.io/edit/stage/render/${encodeURIComponent(renderId)}`,
      { headers: { 'x-api-key': API_KEY } }
    );
    const stData = await stRes.json();
    const estado = stData.response?.status;
    console.log(`   [${i}] Estado: ${estado}`);

    if (estado === 'done' && stData.response?.url) {
      const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
      const urlFinal = stData.response.url;
      const desc = await fetchConReintentos(urlFinal);
      const buffer = Buffer.from(await desc.arrayBuffer());
      const rutaMp4 = path.join(OUT_DIR, `capsula_educativa_unidrogas_gratis_${Date.now()}.mp4`);
      await fs.writeFile(rutaMp4, buffer);

      console.log(`\n=== PRUEBA 100% GRATIS COMPLETADA EN ${segundos} s ===`);
      console.log(`URL video educativo: ${urlFinal}`);
      console.log(`Video MP4 local:     ${rutaMp4} (${(buffer.length / 1024).toFixed(1)} KB)`);
      console.log(`Audio WAV español:   ${rutaWav} (${(statWav.size / 1024).toFixed(1)} KB)`);
      return;
    }
    if (estado === 'failed') {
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
