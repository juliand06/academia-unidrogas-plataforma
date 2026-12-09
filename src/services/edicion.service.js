// ============================================================================
// src/services/edicion.service.js
// Etapa 3: Postproducción automatizada con identidad de marca real
// (marca.config.json: logo, banner con título, cortinillas y duración real)
// + polling de Shotstack y descarga del MP4 final.
// ============================================================================

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { cargarEntorno } = require('../config/env');
const { fetchConReintentos, esperar } = require('./http.service');

const RUTA_MARCA = path.join(__dirname, '..', '..', 'assets', 'marca.config.json');
const RUTA_INSUMOS_SHOTSTACK = path.join(__dirname, '..', '..', 'assets', 'insumos-shotstack.json');

async function cargarConfigMarca() {
  return JSON.parse(await fs.readFile(RUTA_MARCA, 'utf-8'));
}

async function cargarInsumosShotstack() {
  try {
    return JSON.parse(await fs.readFile(RUTA_INSUMOS_SHOTSTACK, 'utf-8'));
  } catch {
    return {};
  }
}

function escaparHtml(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function construirTimelineMarca({
  titulo,
  videoUrl,
  duracionSeg,
  orientacion,
  configMarca,
  insumos = {},
  acabado = {},
  marcasTiempo = [],
  guion = '',
  creditos = [],
  textosPantalla = [],
}) {
  const plantilla = configMarca.plantillas[orientacion] || configMarca.plantillas.horizontal;
  const duracionReal = Math.max(5, Math.ceil(Number(duracionSeg) || 15));
  const llevaAviso = acabado.posicionLeccion === 'primera' || acabado.posicionLeccion === 'ultima';
  const introSeg = 2.8;
  const avisoSeg = llevaAviso ? 3.0 : 0;
  const cortinillaSeg = 2.2;
  const inicioContenido = introSeg + avisoSeg + cortinillaSeg;
  const finContenido = inicioContenido + duracionReal;
  const otroAvisoFin = llevaAviso ? 2.5 : 0;
  const outroSeg = 2.8;

  const mostrarSubtitulos = acabado.subtitulos !== false;
  const tipoBanner = acabado.tipoBanner || 'v1';
  const retrasoSubPorBannerV2 = tipoBanner === 'v2' ? 3.2 : 0;

  let subtitulos = [];
  if (mostrarSubtitulos) {
    if (Array.isArray(marcasTiempo) && marcasTiempo.length > 0) {
      subtitulos = marcasTiempo
        .filter((m) => m.fin > retrasoSubPorBannerV2)
        .map((m) => ({
          asset: {
            type: 'html',
            html: `<div style="background:rgba(0,25,84,0.75);color:#ffffff;padding:12px 24px;border-radius:10px;font-family:'Poppins',Arial,sans-serif;font-weight:400;font-size:${plantilla.ancho < 1200 ? 24 : 28}px;line-height:1.35;text-align:center;">${escaparHtml(m.texto)}</div>`,
            width: Math.max(520, plantilla.ancho - 220),
            height: 120,
          },
          start: Number((inicioContenido + Math.max(m.inicio, retrasoSubPorBannerV2)).toFixed(2)),
          length: Math.max(1.2, Number((m.fin - Math.max(m.inicio, retrasoSubPorBannerV2)).toFixed(2))),
          position: 'bottom',
          offset: { y: 0.06 },
        }));
    } else if (guion) {
      subtitulos = construirClipsSubtitulos(
        guion,
        Math.max(4, duracionReal - retrasoSubPorBannerV2),
        plantilla.ancho,
        inicioContenido + retrasoSubPorBannerV2
      );
    }
  }

  const textoBanner = acabado.textoBanner || titulo;
  const bannerClip = tipoBanner === 'v1'
    ? {
        asset: {
          type: 'html',
          html: `<div style="background:linear-gradient(135deg,#00A3E0,#0E7A4B);color:#ffffff;padding:14px 24px;border-radius:0 16px 16px 0;font-family:'Poppins',Arial,sans-serif;border-left:6px solid #ffffff;"><div style="font-size:12px;font-weight:400;letter-spacing:0.08em;opacity:0.92;">ACADEMIA UNIDROGAS</div><div style="font-size:${plantilla.ancho < 1200 ? 20 : 24}px;font-weight:700;line-height:1.2;">${escaparHtml(textoBanner)}</div></div>`,
          width: Math.min(580, Math.round(plantilla.ancho * 0.44)),
          height: 104,
        },
        start: inicioContenido + 0.4,
        length: Math.min(5.5, Math.max(2.5, duracionReal * 0.35)),
        position: 'topLeft',
        offset: { x: 0.02, y: -0.06 },
        transition: { in: 'slideRight', out: 'slideLeft' },
      }
    : {
        asset: {
          type: 'html',
          html: `<div style="background:linear-gradient(90deg,#00A3E0,#0E7A4B);color:#ffffff;padding:12px 26px;border-radius:10px;font-family:'Poppins',Arial,sans-serif;text-align:center;"><span style="font-size:12px;display:block;opacity:0.9;">ACADEMIA UNIDROGAS</span><span style="font-size:${plantilla.ancho < 1200 ? 20 : 24}px;font-weight:700;">${escaparHtml(textoBanner)}</span></div>`,
          width: Math.max(520, plantilla.ancho - 240),
          height: 90,
        },
        start: inicioContenido + 0.2,
        length: 2.8,
        position: 'bottom',
        offset: { y: 0.07 },
        transition: { in: 'fade', out: 'fade' },
      };

  // Crédito de presentador (una sola vez por lección en la primera intervención)
  const cred = creditos?.[0];
  const creditoClip = cred
    ? [{
        asset: {
          type: 'html',
          html: `<div style="background:#ffffff;border-radius:12px;padding:10px 18px;font-family:'Poppins',Arial,sans-serif;border-left:6px solid #00A3E0;box-shadow:0 4px 12px rgba(0,0,0,0.18);"><div style="color:#0f172a;font-weight:800;font-size:18px;line-height:1.15;">${escaparHtml(cred.nombre)}</div><div style="background:linear-gradient(90deg,#00A3E0,#0E7A4B);color:#ffffff;font-weight:700;font-size:13px;padding:2px 8px;border-radius:4px;margin-top:4px;display:inline-block;">${escaparHtml(cred.cargo)}</div></div>`,
          width: 420,
          height: 82,
        },
        start: inicioContenido + 1.2,
        length: Math.min(4.2, Math.max(2, duracionReal * 0.25)),
        position: 'bottomLeft',
        offset: { x: 0.03, y: 0.18 },
        transition: { in: 'fade', out: 'fade' },
      }]
    : [];

  // Textos de paso [TEXTO: "..."] distribuidos en la segunda mitad de la cápsula
  const pasosClips = (textosPantalla || []).slice(0, 3).map((txt, idx, arr) => {
    const tramo = Math.max(3, (duracionReal * 0.65) / arr.length);
    const startPaso = Number((inicioContenido + duracionReal * 0.28 + idx * tramo).toFixed(2));
    return {
      asset: {
        type: 'html',
        html: `<div style="background:#ffffff;color:#0f172a;padding:10px 18px;border-radius:10px;border-left:6px solid #00A3E0;font-family:'Poppins',Arial,sans-serif;font-weight:700;font-size:20px;">${escaparHtml(txt)}</div>`,
        width: 480,
        height: 68,
      },
      start: startPaso,
      length: Math.min(3.5, tramo - 0.3),
      position: 'topLeft',
      offset: { x: 0.03, y: -0.06 },
      transition: { in: 'fade', out: 'fade' },
    };
  });

  // Isotipo puntual en esquina superior derecha (logo PNG blanco oficial, nunca permanente)
  const isotipoInicio = inicioContenido + Math.min(7, Math.max(3.5, duracionReal * 0.55));
  const isotipoClip = isotipoInicio + 2.2 < finContenido
    ? [{
        asset: insumos.logoBlanco?.source
          ? { type: 'image', src: insumos.logoBlanco.source }
          : {
              type: 'html',
              html: `<div style="color:#ffffff;background:rgba(0,25,84,0.68);padding:6px 14px;border-radius:8px;font-family:'Poppins',Arial,sans-serif;font-weight:700;font-size:15px;">AU · UNIDROGAS</div>`,
              width: 190,
              height: 44,
            },
        ...(insumos.logoBlanco?.source ? { scale: 0.14 } : {}),
        start: Number(isotipoInicio.toFixed(2)),
        length: Math.min(3.5, Math.max(2, finContenido - isotipoInicio - 0.5)),
        position: 'topRight',
        offset: { x: -0.04, y: -0.05 },
        transition: { in: 'fade', out: 'fade' },
      }]
    : [];

  // Filtro de color aplicado SOLO a la toma de video del avatar (nunca a logos, textos ni cortinillas)
  const filtroMap = {
    calido: 'boost',
    alto_contraste: 'contrast',
    neutro: undefined,
    ninguno: undefined,
  };
  const filtroShotstack = filtroMap[acabado.filtroColor];

  // Cortinilla oficial real (1, 2 o 3) de EDICIÓN BASE
  const cortinillaMap = {
    '1': insumos.cortinilla1?.source,
    '2': insumos.cortinilla2?.source,
    '3': insumos.cortinilla3?.source,
  };
  const cortinillaUrl = cortinillaMap[String(acabado.cortinilla || '1')] || insumos.cortinilla1?.source;

  // Overlay de Intro (Logo oficial + título sobre Fondo animado oficial) y Outro
  const overlaysIntroOutro = [];
  if (insumos.fondo3?.source) {
    overlaysIntroOutro.push({
      asset: {
        type: 'html',
        html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:rgba(0,25,84,0.52);color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:64px;box-sizing:border-box;">${insumos.logoPrincipal?.source ? `<img src="${insumos.logoPrincipal.source}" style="height:170px;margin-bottom:20px;" />` : ''}<h1 style="margin:0 0 10px;font-size:${plantilla.ancho < 1200 ? 40 : 52}px;font-weight:700;line-height:1.15;">${escaparHtml(titulo)}</h1><div style="font-size:20px;color:#00A3E0;font-weight:600;">${escaparHtml(configMarca.tagline || 'Aprender para crecer')}</div></div>`,
        width: plantilla.ancho,
        height: plantilla.alto,
      },
      start: 0,
      length: introSeg,
      transition: { in: 'fade', out: 'fade' },
    });
  }
  if (insumos.fondo1?.source) {
    overlaysIntroOutro.push({
      asset: {
        type: 'html',
        html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:rgba(0,25,84,0.56);color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:64px;box-sizing:border-box;"><div style="border:3px solid #ffffff;padding:26px 52px;border-radius:14px;display:flex;flex-direction:column;align-items:center;">${insumos.logoBlanco?.source ? `<img src="${insumos.logoBlanco.source}" style="height:110px;margin-bottom:14px;" />` : ''}<div style="font-size:19px;color:#00A3E0;font-weight:600;margin-bottom:6px;">${escaparHtml(configMarca.tagline || 'Aprender para crecer')}</div><div style="font-size:34px;font-weight:700;">ACADEMIA UNIDROGAS</div></div></div>`,
        width: plantilla.ancho,
        height: plantilla.alto,
      },
      start: finContenido + otroAvisoFin,
      length: outroSeg,
      transition: { in: 'slideUp', out: 'fade' },
    });
  }

  const pistaPrincipal = [
    insumos.fondo3?.source
      ? {
          asset: { type: 'video', src: insumos.fondo3.source, volume: 0 },
          start: 0,
          length: introSeg,
          transition: { in: 'fade', out: 'fade' },
        }
      : {
          asset: {
            type: 'html',
            html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:linear-gradient(135deg,#001954,#004B8D);color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:64px;box-sizing:border-box;"><div style="font-size:18px;letter-spacing:0.14em;color:#00A3E0;font-weight:700;margin-bottom:14px;">ACADEMIA UNIDROGAS</div><h1 style="margin:0 0 12px;font-size:${plantilla.ancho < 1200 ? 44 : 56}px;line-height:1.15;">${escaparHtml(titulo)}</h1><div style="font-size:20px;opacity:0.88;">${escaparHtml(configMarca.tagline || 'Aprender para crecer')}</div></div>`,
            width: plantilla.ancho,
            height: plantilla.alto,
          },
          start: 0,
          length: introSeg,
          transition: { in: 'fade', out: 'fade' },
        },
  ];

  if (llevaAviso) {
    pistaPrincipal.push(
      insumos.avisoPropiedad?.source
        ? {
            asset: { type: 'video', src: insumos.avisoPropiedad.source, volume: 0.4 },
            start: introSeg,
            length: avisoSeg,
          }
        : {
            asset: {
              type: 'html',
              html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#001954;color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:80px;box-sizing:border-box;"><div style="font-size:22px;font-weight:700;color:#00A3E0;margin-bottom:14px;">AVISO DE PROPIEDAD INTELECTUAL</div><p style="font-size:20px;max-width:900px;line-height:1.5;margin:0;opacity:0.92;">Material formativo exclusivo de ${escaparHtml(configMarca.propiedadIntelectual || 'UNIDROGAS S.A.S. y Dropopular S.A.S © 2024')}. Prohibida su reproducción o distribución sin autorización.</p></div>`,
              width: plantilla.ancho,
              height: plantilla.alto,
            },
            start: introSeg,
            length: avisoSeg,
          }
    );
  }

  pistaPrincipal.push(
    cortinillaUrl
      ? {
          asset: { type: 'video', src: cortinillaUrl, volume: 0.5 },
          start: introSeg + avisoSeg,
          length: cortinillaSeg,
          transition: { in: 'fade', out: 'fade' },
        }
      : {
          asset: {
            type: 'html',
            html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:linear-gradient(120deg,#00A3E0,#0E7A4B);color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;align-items:center;justify-content:center;font-size:${plantilla.ancho < 1200 ? 36 : 48}px;font-weight:700;">CORTINILLA ${escaparHtml(String(acabado.cortinilla || '1'))} · UNIDROGAS</div>`,
            width: plantilla.ancho,
            height: plantilla.alto,
          },
          start: introSeg + avisoSeg,
          length: cortinillaSeg,
          transition: { in: 'wipeRight', out: 'fade' },
        }
  );

  const clipAvatar = {
    asset: {
      type: 'video',
      src: videoUrl,
      volume: 1,
    },
    start: inicioContenido,
    length: duracionReal,
    ...(filtroShotstack ? { filter: filtroShotstack } : {}),
  };
  pistaPrincipal.push(clipAvatar);

  if (llevaAviso) {
    pistaPrincipal.push(
      insumos.avisoPropiedad?.source
        ? {
            asset: { type: 'video', src: insumos.avisoPropiedad.source, volume: 0.35 },
            start: finContenido,
            length: otroAvisoFin,
          }
        : {
            asset: {
              type: 'html',
              html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#001954;color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:80px;box-sizing:border-box;"><div style="font-size:20px;font-weight:700;color:#00A3E0;margin-bottom:10px;">PROPIEDAD INTELECTUAL</div><p style="font-size:18px;margin:0;opacity:0.9;">${escaparHtml(configMarca.propiedadIntelectual || 'UNIDROGAS S.A.S. y Dropopular S.A.S © 2024')}</p></div>`,
              width: plantilla.ancho,
              height: plantilla.alto,
            },
            start: finContenido,
            length: otroAvisoFin,
          }
    );
  }

  pistaPrincipal.push(
    insumos.fondo1?.source
      ? {
          asset: { type: 'video', src: insumos.fondo1.source, volume: 0 },
          start: finContenido + otroAvisoFin,
          length: outroSeg,
          transition: { in: 'slideUp', out: 'fade' },
        }
      : {
          asset: {
            type: 'html',
            html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#001954;color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:64px;box-sizing:border-box;"><div style="border:3px solid #ffffff;padding:24px 48px;border-radius:12px;"><div style="font-size:18px;color:#00A3E0;margin-bottom:8px;">${escaparHtml(configMarca.tagline || 'Aprender para crecer')}</div><div style="font-size:36px;font-weight:700;">ACADEMIA UNIDROGAS</div></div></div>`,
            width: plantilla.ancho,
            height: plantilla.alto,
          },
          start: finContenido + otroAvisoFin,
          length: outroSeg,
          transition: { in: 'slideUp', out: 'fade' },
        }
  );

  const fuentesOficiales = [
    insumos.poppinsRegular?.source,
    insumos.poppinsBold?.source,
    insumos.poppinsExtraBold?.source,
  ]
    .filter(Boolean)
    .map((src) => ({ src }));

  return {
    timeline: {
      background: configMarca.colores.primario,
      fonts: fuentesOficiales.length > 0
        ? fuentesOficiales
        : [{ src: 'https://fonts.gstatic.com/s/poppins/v21/pxiEyp8kv8JHgFVrJJfecg.woff2' }],
      ...(insumos.musicaCursos?.source
        ? {
            soundtrack: {
              src: insumos.musicaCursos.source,
              effect: 'fadeInFadeOut',
              volume: 0.1,
            },
          }
        : {}),
      tracks: [
        ...(subtitulos.length > 0 ? [{ clips: subtitulos }] : []),
        { clips: [bannerClip] },
        ...(creditoClip.length > 0 ? [{ clips: creditoClip }] : []),
        ...(pasosClips.length > 0 ? [{ clips: pasosClips }] : []),
        ...(isotipoClip.length > 0 ? [{ clips: isotipoClip }] : []),
        ...(overlaysIntroOutro.length > 0 ? [{ clips: overlaysIntroOutro }] : []),
        { clips: pistaPrincipal },
      ],
    },
    output: {
      format: 'mp4',
      resolution: plantilla.resolucion,
      aspectRatio: plantilla.relacionAspecto,
    },
  };
}

async function renderizarYEsperar({
  titulo,
  videoUrl,
  duracionSeg,
  orientacion = 'horizontal',
  acabado = {},
  marcasTiempo = [],
  guion = '',
  creditos = [],
  textosPantalla = [],
  pollIntervalMs = 5000,
  maxIntentosPoll = 60,
}) {
  const env = cargarEntorno();
  await fs.mkdir(env.outputDir, { recursive: true });
  const [configMarca, insumos] = await Promise.all([cargarConfigMarca(), cargarInsumosShotstack()]);
  const payload = construirTimelineMarca({
    titulo,
    videoUrl,
    duracionSeg,
    orientacion,
    configMarca,
    insumos,
    acabado,
    marcasTiempo,
    guion,
    creditos,
    textosPantalla,
  });

  if (env.modoSimulacion) {
    const renderId = `shotstack_${orientacion}_${crypto.randomUUID()}`;
    const nombreArchivo = `final_${renderId}.mp4`;
    const rutaArchivo = path.join(env.outputDir, nombreArchivo);
    await fs.writeFile(
      rutaArchivo,
      Buffer.from(
        `[VIDEO FINAL CON MARCA]\nTitulo: ${titulo}\nAspectRatio: ${payload.output.aspectRatio}\nDuracionSeg: ${duracionSeg}\n`,
        'utf-8'
      )
    );
    return { shotstackRenderId: renderId, archivoFinal: nombreArchivo, rutaArchivo };
  }

  // Modo real: enviar timeline con marca a Shotstack y hacer polling hasta 'done'
  const baseUrl = `https://api.shotstack.io/edit/${encodeURIComponent(env.shotstackEnv)}`;
  const resRender = await fetchConReintentos(`${baseUrl}/render`, {
    method: 'POST',
    headers: {
      'x-api-key': env.shotstackApiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const dataRender = await resRender.json();
  const renderId = dataRender.response?.id;
  if (!renderId) {
    throw new Error('Shotstack no devolvió un ID de render válido.');
  }

  for (let i = 0; i < maxIntentosPoll; i++) {
    const stResp = await fetchConReintentos(`${baseUrl}/render/${encodeURIComponent(renderId)}`, {
      headers: { 'x-api-key': env.shotstackApiKey },
    });
    const stData = await stResp.json();
    const estado = stData.response?.status;

    if (estado === 'done' && stData.response?.url) {
      const desc = await fetchConReintentos(stData.response.url);
      const buffer = Buffer.from(await desc.arrayBuffer());
      const nombreArchivo = `final_${renderId}.mp4`;
      const rutaArchivo = path.join(env.outputDir, nombreArchivo);
      await fs.writeFile(rutaArchivo, buffer);
      return { shotstackRenderId: renderId, archivoFinal: nombreArchivo, rutaArchivo };
    }

    if (estado === 'failed') {
      throw new Error(`Render fallido en Shotstack: ${stData.response?.error || 'error desconocido'}`);
    }

    await esperar(pollIntervalMs);
  }

  throw new Error('Tiempo de espera agotado esperando el render de Shotstack.');
}

// Divide el guion en bloques cortos con el estilo oficial Unidrogas (Poppins Regular + #001954 al 75%)
function construirClipsSubtitulos(guion, duracionTotalSeg, ancho, inicioBase = 0.5) {
  const frases = String(guion || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((f) => f.length > 4);

  if (frases.length === 0) return [];

  const totalChars = frases.reduce((acc, f) => acc + f.length, 0) || 1;
  let cursor = inicioBase;
  const maxDur = Math.max(4, duracionTotalSeg - 1);

  return frases.map((frase) => {
    const dur = Math.max(2, Number(((frase.length / totalChars) * maxDur).toFixed(2)));
    const inicio = Number(cursor.toFixed(2));
    cursor += dur;
    return {
      asset: {
        type: 'html',
        html: `<div style="background:rgba(0,25,84,0.75);color:#ffffff;padding:12px 24px;border-radius:10px;font-family:'Poppins',Arial,sans-serif;font-weight:400;font-size:${ancho < 1200 ? 24 : 28}px;line-height:1.35;text-align:center;">${escaparHtml(frase)}</div>`,
        width: Math.max(520, ancho - 220),
        height: 120,
      },
      start: inicio,
      length: dur,
      position: 'bottom',
      offset: { y: 0.06 },
    };
  });
}

// Sube un archivo de audio MP3 local a Shotstack Ingest API y devuelve su URL pública lista
async function subirAudioAShotstack(rutaAudioLocal) {
  const env = cargarEntorno();
  const baseIngest = `https://api.shotstack.io/ingest/${encodeURIComponent(env.shotstackEnv)}`;
  const audioBuffer = await fs.readFile(rutaAudioLocal);

  const initRes = await fetchConReintentos(`${baseIngest}/upload`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'x-api-key': env.shotstackApiKey },
  });
  const initData = await initRes.json();
  const uploadId = initData.data?.id;
  const signedUrl = initData.data?.attributes?.url;
  if (!uploadId || !signedUrl) {
    throw new Error('Shotstack Ingest no devolvió URL de subida.');
  }

  await fetchConReintentos(signedUrl, { method: 'PUT', body: audioBuffer });

  for (let i = 0; i < 25; i++) {
    const srcRes = await fetchConReintentos(`${baseIngest}/sources/${encodeURIComponent(uploadId)}`, {
      headers: { Accept: 'application/json', 'x-api-key': env.shotstackApiKey },
    });
    const srcData = await srcRes.json();
    const st = srcData.data?.attributes?.status;
    if (st === 'ready' && srcData.data?.attributes?.source) {
      return srcData.data.attributes.source;
    }
    if (st === 'failed') {
      throw new Error('Error procesando el audio en Shotstack Ingest.');
    }
    await esperar(2000);
  }
  throw new Error('Tiempo agotado esperando el audio en Shotstack Ingest.');
}

// Renderiza una cápsula educativa real en Shotstack cumpliendo el Manual de Lineamientos de Edición
async function renderizarCapsulaHibrida({
  titulo,
  guion,
  rutaAudioLocal,
  duracionSeg,
  orientacion = 'horizontal',
  acabado = {},
  marcasTiempo = [],
}) {
  const env = cargarEntorno();
  await fs.mkdir(env.outputDir, { recursive: true });
  const configMarca = await cargarConfigMarca();
  const plantilla = configMarca.plantillas[orientacion] || configMarca.plantillas.horizontal;
  const durAudio = Math.max(8, Math.ceil(Number(duracionSeg) || 15));

  const llevaAviso = acabado.posicionLeccion === 'primera' || acabado.posicionLeccion === 'ultima';
  const introSeg = 2.5;
  const avisoSeg = llevaAviso ? 2.5 : 0;
  const cortinillaSeg = 1.5;
  const inicioContenido = introSeg + avisoSeg + cortinillaSeg;
  const finContenido = inicioContenido + durAudio;
  const otroAvisoFin = llevaAviso ? 2.5 : 0;
  const outroSeg = 2.5;

  const audioUrl = await subirAudioAShotstack(rutaAudioLocal);
  const mostrarSubtitulos = acabado.subtitulos !== false;
  const tipoBanner = acabado.tipoBanner || 'v1';

  // Si es Banner V2 (franja inferior centrada), los subtítulos esperan a que salga el banner
  const retrasoSubPorBannerV2 = tipoBanner === 'v2' ? 3.2 : 0;

  let subtitulos = [];
  if (mostrarSubtitulos) {
    if (Array.isArray(marcasTiempo) && marcasTiempo.length > 0) {
      subtitulos = marcasTiempo
        .filter((m) => m.fin > retrasoSubPorBannerV2)
        .map((m) => ({
          asset: {
            type: 'html',
            html: `<div style="background:rgba(0,25,84,0.75);color:#ffffff;padding:12px 24px;border-radius:10px;font-family:'Poppins',Arial,sans-serif;font-weight:400;font-size:${plantilla.ancho < 1200 ? 24 : 28}px;line-height:1.35;text-align:center;">${escaparHtml(m.texto)}</div>`,
            width: Math.max(520, plantilla.ancho - 220),
            height: 120,
          },
          start: Number((inicioContenido + Math.max(m.inicio, retrasoSubPorBannerV2)).toFixed(2)),
          length: Math.max(1.2, Number((m.fin - Math.max(m.inicio, retrasoSubPorBannerV2)).toFixed(2))),
          position: 'bottom',
          offset: { y: 0.06 },
        }));
    } else {
      subtitulos = construirClipsSubtitulos(
        guion,
        Math.max(4, durAudio - retrasoSubPorBannerV2),
        plantilla.ancho,
        inicioContenido + retrasoSubPorBannerV2
      );
    }
  }

  // Banner V1 (lateral izquierdo chevron, compatible con subtítulos) vs Banner V2 (inferior centrado, sale antes de subtítulos)
  const textoBanner = acabado.textoBanner || titulo;
  const bannerClip = tipoBanner === 'v1'
    ? {
        asset: {
          type: 'html',
          html: `<div style="background:linear-gradient(135deg,#00A3E0,#0E7A4B);color:#ffffff;padding:16px 26px;border-radius:0 16px 16px 0;font-family:'Poppins',Arial,sans-serif;border-left:6px solid #ffffff;"><div style="font-size:13px;font-weight:400;letter-spacing:0.08em;opacity:0.9;">CÁPSULA FORMATIVA</div><div style="font-size:${plantilla.ancho < 1200 ? 22 : 26}px;font-weight:700;line-height:1.2;">${escaparHtml(textoBanner)}</div></div>`,
          width: Math.min(620, Math.round(plantilla.ancho * 0.48)),
          height: 110,
        },
        start: inicioContenido + 0.5,
        length: Math.min(6, Math.max(3, durAudio * 0.45)),
        position: 'left',
        offset: { x: 0.02, y: 0 },
        transition: { in: 'slideRight', out: 'slideLeft' },
      }
    : {
        asset: {
          type: 'html',
          html: `<div style="background:linear-gradient(90deg,#00A3E0,#0E7A4B);color:#ffffff;padding:12px 28px;border-radius:10px;font-family:'Poppins',Arial,sans-serif;text-align:center;"><span style="font-size:13px;font-weight:400;display:block;opacity:0.9;">ACADEMIA UNIDROGAS</span><span style="font-size:${plantilla.ancho < 1200 ? 22 : 25}px;font-weight:700;">${escaparHtml(textoBanner)}</span></div>`,
          width: Math.max(520, plantilla.ancho - 240),
          height: 92,
        },
        start: inicioContenido + 0.2,
        length: 2.8,
        position: 'bottom',
        offset: { y: 0.07 },
        transition: { in: 'fade', out: 'fade' },
      };

  // Isotipo puntual en esquina superior derecha (nunca permanente, nunca con cortinilla, aviso o banner)
  const isotipoInicio = inicioContenido + 6.5;
  const isotipoClip = isotipoInicio + 3 < finContenido
    ? [{
        asset: {
          type: 'html',
          html: `<div style="color:#ffffff;background:rgba(0,25,84,0.65);padding:6px 14px;border-radius:8px;font-family:'Poppins',Arial,sans-serif;font-weight:700;font-size:15px;">AU · UNIDROGAS</div>`,
          width: 180,
          height: 44,
        },
        start: isotipoInicio,
        length: Math.min(4, Math.max(2, finContenido - isotipoInicio - 1)),
        position: 'topRight',
        offset: { x: -0.03, y: -0.04 },
        transition: { in: 'fade', out: 'fade' },
      }]
    : [];

  // Escenas base: INTRO -> [AVISO] -> CORTINILLA -> CONTENIDO -> [AVISO] -> OUTRO (transición vertical)
  const escenasTrack = [
    {
      asset: {
        type: 'html',
        html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:linear-gradient(135deg,#001954,#004B8D);color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:64px;box-sizing:border-box;"><div style="font-size:18px;letter-spacing:0.14em;color:#00A3E0;font-weight:700;margin-bottom:14px;">ACADEMIA UNIDROGAS</div><h1 style="margin:0 0 12px;font-size:${plantilla.ancho < 1200 ? 44 : 58}px;line-height:1.15;">${escaparHtml(titulo)}</h1><div style="font-size:20px;opacity:0.88;">${escaparHtml(configMarca.tagline || 'Aprender para crecer')}</div></div>`,
        width: plantilla.ancho,
        height: plantilla.alto,
      },
      start: 0,
      length: introSeg,
      transition: { in: 'fade', out: 'fade' },
    },
  ];

  if (llevaAviso) {
    escenasTrack.push({
      asset: {
        type: 'html',
        html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#001954;color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:80px;box-sizing:border-box;"><div style="font-size:22px;font-weight:700;color:#00A3E0;margin-bottom:14px;">AVISO DE PROPIEDAD INTELECTUAL</div><p style="font-size:20px;max-width:900px;line-height:1.5;margin:0;opacity:0.92;">Material formativo exclusivo de ${escaparHtml(configMarca.propiedadIntelectual || 'UNIDROGAS S.A.S. y Dropopular S.A.S © 2024')}. Prohibida su reproducción o distribución sin autorización.</p></div>`,
        width: plantilla.ancho,
        height: plantilla.alto,
      },
      start: introSeg,
      length: avisoSeg,
    });
  }

  escenasTrack.push({
    asset: {
      type: 'html',
      html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:linear-gradient(120deg,#00A3E0,#0E7A4B);color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;align-items:center;justify-content:center;font-size:${plantilla.ancho < 1200 ? 36 : 48}px;font-weight:700;">CORTINILLA ${escaparHtml(String(acabado.cortinilla || '1'))} · UNIDROGAS</div>`,
      width: plantilla.ancho,
      height: plantilla.alto,
    },
    start: introSeg + avisoSeg,
    length: cortinillaSeg,
    transition: { in: 'wipeRight', out: 'fade' },
  });

  escenasTrack.push({
    asset: {
      type: 'html',
      html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#F3F6FA;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:64px 80px;box-sizing:border-box;"><div style="background:#fff;border:2px solid #CBD5E1;border-left:12px solid #001954;border-radius:18px;padding:42px 48px;"><div style="font-size:16px;font-weight:700;color:#0E7A4B;margin-bottom:10px;">CONTENIDO DE FORMACIÓN</div><h2 style="margin:0 0 16px;font-size:${plantilla.ancho < 1200 ? 32 : 42}px;color:#001954;">${escaparHtml(titulo)}</h2><p style="margin:0;font-size:${plantilla.ancho < 1200 ? 22 : 26}px;color:#334155;line-height:1.45;">Sigue la locución y los subtítulos oficiales de Academia Unidrogas.</p></div></div>`,
      width: plantilla.ancho,
      height: plantilla.alto,
    },
    start: inicioContenido,
    length: durAudio,
  });

  if (llevaAviso) {
    escenasTrack.push({
      asset: {
        type: 'html',
        html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#001954;color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:80px;box-sizing:border-box;"><div style="font-size:20px;font-weight:700;color:#00A3E0;margin-bottom:10px;">PROPIEDAD INTELECTUAL</div><p style="font-size:18px;margin:0;opacity:0.9;">${escaparHtml(configMarca.propiedadIntelectual || 'UNIDROGAS S.A.S. y Dropopular S.A.S © 2024')}</p></div>`,
        width: plantilla.ancho,
        height: plantilla.alto,
      },
      start: finContenido,
      length: otroAvisoFin,
    });
  }

  escenasTrack.push({
    asset: {
      type: 'html',
      html: `<div style="width:${plantilla.ancho}px;height:${plantilla.alto}px;background:#001954;color:#fff;font-family:'Poppins',Arial,sans-serif;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:64px;box-sizing:border-box;"><div style="border:3px solid #ffffff;padding:24px 48px;border-radius:12px;"><div style="font-size:18px;color:#00A3E0;margin-bottom:8px;">${escaparHtml(configMarca.tagline || 'Aprender para crecer')}</div><div style="font-size:36px;font-weight:700;">ACADEMIA UNIDROGAS</div></div></div>`,
      width: plantilla.ancho,
      height: plantilla.alto,
    },
    start: finContenido + otroAvisoFin,
    length: outroSeg,
    transition: { in: 'slideUp', out: 'fade' },
  });

  const payload = {
    timeline: {
      background: configMarca.colores.primario,
      fonts: [
        { src: 'https://fonts.gstatic.com/s/poppins/v21/pxiEyp8kv8JHgFVrJJfecg.woff2' },
      ],
      soundtrack: {
        src: 'https://s3-ap-southeast-2.amazonaws.com/shotstack-assets/music/moment.mp3',
        effect: 'fadeInFadeOut',
        volume: 0.12,
      },
      tracks: [
        ...(subtitulos.length > 0 ? [{ clips: subtitulos }] : []),
        { clips: [bannerClip] },
        ...(isotipoClip.length > 0 ? [{ clips: isotipoClip }] : []),
        {
          clips: [{ asset: { type: 'audio', src: audioUrl, volume: 1 }, start: inicioContenido, length: durAudio }],
        },
        { clips: escenasTrack },
      ],
    },
    output: {
      format: 'mp4',
      resolution: plantilla.resolucion,
      aspectRatio: plantilla.relacionAspecto,
    },
  };

  const baseUrl = `https://api.shotstack.io/edit/${encodeURIComponent(env.shotstackEnv)}`;
  const resRender = await fetchConReintentos(`${baseUrl}/render`, {
    method: 'POST',
    headers: { 'x-api-key': env.shotstackApiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const dataRender = await resRender.json();
  const renderId = dataRender.response?.id;
  if (!renderId) throw new Error('Shotstack no devolvió un ID de render válido.');

  for (let i = 0; i < 45; i++) {
    const stResp = await fetchConReintentos(`${baseUrl}/render/${encodeURIComponent(renderId)}`, {
      headers: { 'x-api-key': env.shotstackApiKey },
    });
    const stData = await stResp.json();
    const estado = stData.response?.status;

    if (estado === 'done' && stData.response?.url) {
      const desc = await fetchConReintentos(stData.response.url);
      const buffer = Buffer.from(await desc.arrayBuffer());
      const nombreArchivo = `final_${renderId}.mp4`;
      const rutaArchivo = path.join(env.outputDir, nombreArchivo);
      await fs.writeFile(rutaArchivo, buffer);
      return { shotstackRenderId: renderId, archivoFinal: nombreArchivo, rutaArchivo };
    }
    if (estado === 'failed') {
      throw new Error(`Render fallido en Shotstack: ${stData.response?.error || 'error desconocido'}`);
    }
    await esperar(3000);
  }
  throw new Error('Tiempo de espera agotado esperando Shotstack.');
}

async function probarConexionShotstack() {
  const env = cargarEntorno();
  if (!env.shotstackApiKey || env.shotstackApiKey.startsWith('pega_aqui')) {
    return { ok: false, mensaje: 'No hay API key de Shotstack configurada en .env.' };
  }
  try {
    const baseIngest = `https://api.shotstack.io/ingest/${encodeURIComponent(env.shotstackEnv)}`;
    const resp = await fetchConReintentos(`${baseIngest}/sources`, {
      headers: { Accept: 'application/json', 'x-api-key': env.shotstackApiKey },
    }, { reintentos: 1, timeoutMs: 8000 });
    await resp.json();
    return {
      ok: true,
      mensaje: `Conectado a Shotstack (${env.shotstackEnv === 'stage' ? 'Sandbox stage' : 'Producción v1'}) · Edit + Ingest activos.`,
    };
  } catch (err) {
    return { ok: false, mensaje: err.message };
  }
}

module.exports = {
  cargarConfigMarca,
  construirTimelineMarca,
  construirClipsSubtitulos,
  subirAudioAShotstack,
  renderizarCapsulaHibrida,
  renderizarYEsperar,
  probarConexionShotstack,
};
