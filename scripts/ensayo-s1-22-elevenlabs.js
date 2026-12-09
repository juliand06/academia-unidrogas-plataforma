// ============================================================================
// scripts/ensayo-s1-22-elevenlabs.js
// Ejecuta 3 ensayos reales de parámetros en ElevenLabs para completar la
// tabla de 5 pruebas de la tarea S1-22, exporta el CSV listo para Drive
// y renderiza un video corporativo de Unidrogas con la voz masculina.
// ============================================================================

require('dotenv').config();
const fs = require('fs/promises');
const path = require('path');
const { fetchConReintentos, esperar } = require('../src/services/http.service');

const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || '';
const SHOTSTACK_KEY = process.env.SHOTSTACK_API_KEY || '';
const OUT_DIR = path.join(__dirname, '..', 'output');

async function main() {
  if (!ELEVEN_KEY || !SHOTSTACK_KEY) {
    throw new Error('Faltan ELEVENLABS_API_KEY o SHOTSTACK_API_KEY en .env');
  }
  await fs.mkdir(OUT_DIR, { recursive: true });

  // 1. Obtener voz masculina oficial disponible en la cuenta
  const vocesRes = await fetchConReintentos('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': ELEVEN_KEY },
  });
  const vocesData = await vocesRes.json();
  const vozHombre =
    (vocesData.voices || []).find((v) => String(v.labels?.gender || '').toLowerCase() === 'male') ||
    vocesData.voices?.[0];

  if (!vozHombre) throw new Error('No se encontró voz masculina en tu cuenta de ElevenLabs.');
  console.log(`Voz masculina oficial seleccionada: ${vozHombre.name} (${vozHombre.voice_id})`);

  const textoCorto =
    'Bienvenidos a Unidrogas. En cada punto de venta trabajamos con rigor farmacéutico, atención cercana y compromiso total con tu salud.';

  const pruebas = [
    {
      num: 3,
      stability: 0.35,
      speed: 1.0,
      format: 'mp3_44100_128',
      kbps: 128,
      nota: 'Estabilidad baja (0.35): más expresiva y dinámica, ligera variación de entonación.',
    },
    {
      num: 4,
      stability: 0.75,
      speed: 0.9,
      format: 'mp3_44100_128',
      kbps: 128,
      nota: 'Estabilidad alta (0.75) y ritmo pausado (0.90): ideal para indicaciones clínicas.',
    },
    {
      num: 5,
      stability: 0.6,
      speed: 1.1,
      format: 'mp3_22050_32',
      kbps: 32,
      nota: 'Formato liviano (32 kbps) y ritmo ágil (1.10): archivo 4x más pequeño, útil para borradores.',
    },
  ];

  const resultados = [
    {
      num: 1,
      voz: 'Roger (Masculina)',
      modelo: 'eleven_multilingual_v2',
      stability: 0.6,
      speed: 1.0,
      format: 'mp3_44100_128',
      caracteres: 226,
      pesoKb: 236.0,
      duracionSeg: 14.8,
      creditosMin: 916,
      archivo: 'audio_real_elevenlabs_1796236320112.mp3',
      nota: 'Voz masculina clara, balance estándar.',
    },
    {
      num: 2,
      voz: 'Sarah (Femenina)',
      modelo: 'eleven_multilingual_v2',
      stability: 0.65,
      speed: 1.0,
      format: 'mp3_44100_128',
      caracteres: 496,
      pesoKb: 570.7,
      duracionSeg: 35.7,
      creditosMin: 834,
      archivo: 'voz_femenina_unidrogas_1796237196696.mp3',
      nota: 'Voz femenina segura y cercana; excelente para formación.',
    },
  ];

  let bufferParaVideo = null;
  let duracionVideoSeg = 12;

  for (const p of pruebas) {
    console.log(`\nEjecutando Prueba #${p.num} (stability=${p.stability}, speed=${p.speed}, format=${p.format})...`);
    const t0 = Date.now();
    const res = await fetchConReintentos(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(vozHombre.voice_id)}?output_format=${encodeURIComponent(p.format)}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': ELEVEN_KEY,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: textoCorto,
          model_id: 'eleven_multilingual_v2',
          voice_settings: { stability: p.stability, similarity_boost: 0.75, speed: p.speed },
        }),
      }
    );

    const buf = Buffer.from(await res.arrayBuffer());
    const tiempoRespSeg = ((Date.now() - t0) / 1000).toFixed(2);
    const nombreArchivo = `ensayo_s1_22_p${p.num}_${p.format}_${Date.now()}.mp3`;
    const rutaArchivo = path.join(OUT_DIR, nombreArchivo);
    await fs.writeFile(rutaArchivo, buf);

    const pesoKb = Number((buf.length / 1024).toFixed(1));
    // Duración aproximada a partir del bitrate real del formato (bytes * 8 / (kbps * 1000))
    const duracionSeg = Number(((buf.length * 8) / (p.kbps * 1000)).toFixed(1));
    const creditosMin = Math.round((textoCorto.length / duracionSeg) * 60);

    console.log(`   OK en ${tiempoRespSeg}s -> ${nombreArchivo} (${pesoKb} KB · ~${duracionSeg}s · ~${creditosMin} créd/min)`);

    resultados.push({
      num: p.num,
      voz: `${vozHombre.name.split(' - ')[0]} (Masculina)`,
      modelo: 'eleven_multilingual_v2',
      stability: p.stability,
      speed: p.speed,
      format: p.format,
      caracteres: textoCorto.length,
      pesoKb,
      duracionSeg,
      creditosMin,
      archivo: nombreArchivo,
      nota: p.nota,
    });

    if (p.num === 4) {
      bufferParaVideo = buf;
      duracionVideoSeg = Math.max(10, Math.ceil(duracionSeg) + 2);
    }
  }

  // 2. Exportar tabla completa de 5 pruebas en CSV (BOM UTF-8 + ';' para Excel/Drive)
  const encabezados = [
    'Prueba', 'Voz', 'Modelo', 'Estabilidad', 'Velocidad', 'Formato',
    'Caracteres_Creditos', 'Peso_KB', 'Duracion_Seg', 'Creditos_Por_Minuto', 'Archivo', 'Observacion',
  ];
  const filasCsv = [
    encabezados.join(';'),
    ...resultados.map((r) =>
      [
        r.num, `"${r.voz}"`, r.modelo, r.stability, r.speed, r.format,
        r.caracteres, r.pesoKb, r.duracionSeg, r.creditosMin, `"${r.archivo}"`, `"${r.nota}"`,
      ].join(';')
    ),
  ];
  const rutaCsv = path.join(OUT_DIR, 'tabla_pruebas_S1_22_elevenlabs.csv');
  await fs.writeFile(rutaCsv, `\uFEFF${filasCsv.join('\r\n')}`, 'utf-8');
  console.log(`\nTabla CSV S1-22 exportada: ${rutaCsv}`);

  // 3. Subir audio masculino (Prueba 4) a Shotstack Ingest y renderizar video de presentación Unidrogas
  console.log('\nSubiendo audio masculino a Shotstack Ingest...');
  const upRes = await fetchConReintentos('https://api.shotstack.io/ingest/stage/upload', {
    method: 'POST',
    headers: { Accept: 'application/json', 'x-api-key': SHOTSTACK_KEY },
  });
  const upData = await upRes.json();
  const uploadId = upData.data?.id;
  const signedUrl = upData.data?.attributes?.url;
  await fetchConReintentos(signedUrl, { method: 'PUT', body: bufferParaVideo });

  let audioUrl = null;
  for (let i = 1; i <= 25; i++) {
    const srcRes = await fetchConReintentos(
      `https://api.shotstack.io/ingest/stage/sources/${encodeURIComponent(uploadId)}`,
      { headers: { Accept: 'application/json', 'x-api-key': SHOTSTACK_KEY } }
    );
    const srcData = await srcRes.json();
    if (srcData.data?.attributes?.status === 'ready' && srcData.data?.attributes?.source) {
      audioUrl = srcData.data.attributes.source;
      break;
    }
    await esperar(2000);
  }
  if (!audioUrl) throw new Error('Audio no quedó ready en Shotstack Ingest.');

  const payloadVideo = {
    timeline: {
      background: '#002A52',
      soundtrack: {
        src: 'https://s3-ap-southeast-2.amazonaws.com/shotstack-assets/music/moment.mp3',
        effect: 'fadeInFadeOut',
        volume: 0.12,
      },
      tracks: [
        {
          clips: [
            { asset: { type: 'audio', src: audioUrl, volume: 1 }, start: 0.5, length: duracionVideoSeg },
          ],
        },
        {
          clips: [
            {
              asset: {
                type: 'html',
                html: `<div style="background:#004B8D;color:#fff;padding:16px 28px;font-family:Arial,sans-serif;font-size:28px;font-weight:700;border-left:8px solid #0E7A4B;border-radius:10px;">Academia Unidrogas · Presentación Institucional</div>`,
                width: 960,
                height: 90,
              },
              start: 1,
              length: duracionVideoSeg - 1.5,
              position: 'bottom',
              offset: { y: 0.08 },
            },
          ],
        },
        {
          clips: [
            {
              asset: {
                type: 'video',
                src: 'https://s3-ap-southeast-2.amazonaws.com/shotstack-assets/footage/skater.hd.mp4',
                volume: 0,
              },
              start: 0,
              length: duracionVideoSeg,
            },
          ],
        },
      ],
    },
    output: { format: 'mp4', resolution: 'hd', aspectRatio: '16:9' },
  };

  console.log('Renderizando video corporativo con voz masculina en Shotstack Sandbox...');
  const tRender = Date.now();
  const rRes = await fetchConReintentos('https://api.shotstack.io/edit/stage/render', {
    method: 'POST',
    headers: { 'x-api-key': SHOTSTACK_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(payloadVideo),
  });
  const rData = await rRes.json();
  const renderId = rData.response?.id;

  for (let i = 1; i <= 40; i++) {
    const stRes = await fetchConReintentos(
      `https://api.shotstack.io/edit/stage/render/${encodeURIComponent(renderId)}`,
      { headers: { 'x-api-key': SHOTSTACK_KEY } }
    );
    const stData = await stRes.json();
    const st = stData.response?.status;
    console.log(`   [Render ${i}] Estado: ${st}`);
    if (st === 'done' && stData.response?.url) {
      const segs = ((Date.now() - tRender) / 1000).toFixed(1);
      const urlFinal = stData.response.url;
      const desc = await fetchConReintentos(urlFinal);
      const buf = Buffer.from(await desc.arrayBuffer());
      const rutaMp4 = path.join(OUT_DIR, `presentacion_unidrogas_voz_hombre_${Date.now()}.mp4`);
      await fs.writeFile(rutaMp4, buf);

      console.log(`\n=== ENSAYO S1-22 + VIDEO CON VOZ MASCULINA LISTOS (${segs}s) ===`);
      console.log(`URL Video MP4: ${urlFinal}`);
      console.log(`Archivo local: ${rutaMp4} (${(buf.length / 1024).toFixed(1)} KB)`);
      console.log(`Tabla CSV:     ${rutaCsv}`);
      return;
    }
    if (st === 'failed') throw new Error('Render fallido en Shotstack.');
    await esperar(3000);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
