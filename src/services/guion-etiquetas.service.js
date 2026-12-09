// ============================================================================
// src/services/guion-etiquetas.service.js
// Parser oficial de guion con etiquetas para Estudio de Video Academia Unidrogas:
//   [CORTINILLA_ENTRADA]
//   [AVATAR] texto...
//   [APOYO: archivo.mp4] texto...
//   [BANNER: "texto"]
//   [TEXTO: "texto"]
//   [CORTINILLA_SALIDA]
// ============================================================================

function limpiarComillas(s) {
  return String(s || '').trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
}

function parsearGuionEtiquetado(guionCrudo) {
  const texto = String(guionCrudo || '').replace(/\r\n/g, '\n').trim();
  const lineas = texto.split('\n');

  const escenas = [];
  let bloqueActual = null;
  let tieneCortinillaEntrada = false;
  let tieneCortinillaSalida = false;

  const cerrarBloque = () => {
    if (bloqueActual && bloqueActual.texto.trim()) {
      escenas.push({
        ...bloqueActual,
        texto: bloqueActual.texto.replace(/\s+/g, ' ').trim(),
      });
    }
    bloqueActual = null;
  };

  for (const lineaRaw of lineas) {
    const linea = lineaRaw.trim();
    if (!linea) continue;

    if (/^\[CORTINILLA_ENTRADA\]$/i.test(linea)) {
      cerrarBloque();
      tieneCortinillaEntrada = true;
      escenas.push({ tipo: 'cortinilla_entrada' });
      continue;
    }

    if (/^\[CORTINILLA_SALIDA\]$/i.test(linea)) {
      cerrarBloque();
      tieneCortinillaSalida = true;
      escenas.push({ tipo: 'cortinilla_salida' });
      continue;
    }

    const matchBanner = linea.match(/^\[BANNER:\s*(.+?)\]$/i);
    if (matchBanner) {
      cerrarBloque();
      escenas.push({ tipo: 'banner', texto: limpiarComillas(matchBanner[1]) });
      continue;
    }

    const matchTexto = linea.match(/^\[TEXTO:\s*(.+?)\]$/i);
    if (matchTexto) {
      cerrarBloque();
      escenas.push({ tipo: 'texto', texto: limpiarComillas(matchTexto[1]) });
      continue;
    }

    const matchCredito = linea.match(/^\[CREDITO:\s*(.+?)\]$/i);
    if (matchCredito) {
      cerrarBloque();
      const partes = limpiarComillas(matchCredito[1]).split('|').map((s) => s.trim());
      escenas.push({
        tipo: 'credito',
        nombre: partes[0] || 'Presentador Academia',
        cargo: partes[1] || 'Aprendizaje y Desarrollo',
      });
      continue;
    }

    const matchAvatar = linea.match(/^\[AVATAR\]\s*(.*)$/i);
    if (matchAvatar) {
      cerrarBloque();
      bloqueActual = { tipo: 'avatar', texto: matchAvatar[1] || '' };
      continue;
    }

    const matchApoyo = linea.match(/^\[APOYO:\s*([^\]]+)\]\s*(.*)$/i);
    if (matchApoyo) {
      cerrarBloque();
      bloqueActual = {
        tipo: 'apoyo',
        archivo: matchApoyo[1].trim(),
        texto: matchApoyo[2] || '',
      };
      continue;
    }

    // Continuación de línea hablada o guion libre sin etiquetas
    if (bloqueActual) {
      bloqueActual.texto = `${bloqueActual.texto} ${linea}`.trim();
    } else {
      bloqueActual = { tipo: 'avatar', texto: linea };
    }
  }
  cerrarBloque();

  const bloquesHablados = escenas.filter((e) => e.tipo === 'avatar' || e.tipo === 'apoyo');
  const textoHabladoLimpio = bloquesHablados.map((b) => b.texto).join(' ').replace(/\s+/g, ' ').trim();

  const caracteresAvatar = bloquesHablados
    .filter((b) => b.tipo === 'avatar')
    .reduce((acc, b) => acc + b.texto.length, 0);
  const caracteresApoyo = bloquesHablados
    .filter((b) => b.tipo === 'apoyo')
    .reduce((acc, b) => acc + b.texto.length, 0);

  const segundosAvatarEstimados = Number((caracteresAvatar / 15).toFixed(1));
  const segundosApoyoEstimados = Number((caracteresApoyo / 15).toFixed(1));
  const banners = escenas.filter((e) => e.tipo === 'banner').map((e) => e.texto);
  const textosPantalla = escenas.filter((e) => e.tipo === 'texto').map((e) => e.texto);
  const archivosApoyo = [...new Set(bloquesHablados.filter((b) => b.tipo === 'apoyo').map((b) => b.archivo))];

  const creditos = escenas.filter((e) => e.tipo === 'credito');

  return {
    escenas,
    bloquesHablados,
    textoHabladoLimpio: textoHabladoLimpio || texto,
    tieneEtiquetas: /\[(CORTINILLA_ENTRADA|CORTINILLA_SALIDA|AVATAR|APOYO:|BANNER:|TEXTO:|CREDITO:)/i.test(texto),
    tieneCortinillaEntrada,
    tieneCortinillaSalida,
    banners,
    textosPantalla,
    creditos,
    archivosApoyo,
    caracteresAvatar,
    caracteresApoyo,
    segundosAvatarEstimados,
    segundosApoyoEstimados,
  };
}

// Validador de lectura de máquina según Bitácora IA (Sección 6):
// detecta porcentajes, siglas, horas y cifras numéricas que conviene revisar antes de gastar créditos.
function analizarLecturaMaquina(guionCrudo) {
  const { textoHabladoLimpio } = parsearGuionEtiquetado(guionCrudo);
  const hallazgos = [];

  const porcentajes = textoHabladoLimpio.match(/\b\d+(?:[.,]\d+)?\s*%/g) || [];
  if (porcentajes.length > 0) {
    hallazgos.push({
      tipo: 'porcentaje',
      ejemplos: [...new Set(porcentajes)].slice(0, 4),
      sugerencia: 'Escribe los porcentajes en palabras (ej. "15%" → "quince por ciento") para evitar pausas raras.',
    });
  }

  const horas = textoHabladoLimpio.match(/\b\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)?/gi) || [];
  if (horas.length > 0) {
    hallazgos.push({
      tipo: 'hora',
      ejemplos: [...new Set(horas)].slice(0, 4),
      sugerencia: 'Escribe las horas como se pronuncian (ej. "2:30 p.m." → "dos y treinta de la tarde").',
    });
  }

  const siglas = textoHabladoLimpio.match(/\b[A-ZÁÉÍÓÚÑ]{2,6}\b/g) || [];
  const siglasFiltradas = [...new Set(siglas)].filter((s) => !['LA', 'EL', 'EN', 'DE', 'UN', 'NO', 'SI', 'ES', 'AL'].includes(s));
  if (siglasFiltradas.length > 0) {
    hallazgos.push({
      tipo: 'sigla',
      ejemplos: siglasFiltradas.slice(0, 5),
      sugerencia: 'Verifica si las siglas (ej. BPM, INVIMA, S.A.S.) se deben leer letra por letra o en palabras completas.',
    });
  }

  const cifras = textoHabladoLimpio.match(/\b\d+(?:[.,]\d+)*\b/g) || [];
  if (cifras.length > 0) {
    hallazgos.push({
      tipo: 'cifra',
      ejemplos: [...new Set(cifras)].slice(0, 5),
      sugerencia: 'Revisa números largos, dosis (°C, mg, ml) o fechas para confirmar que ElevenLabs los lea en español.',
    });
  }

  const palabras = textoHabladoLimpio.split(/\s+/).filter(Boolean).length;
  const duracionEstimadaSeg = Math.round(textoHabladoLimpio.length / 15);

  return {
    caracteresHablados: textoHabladoLimpio.length,
    palabras,
    duracionEstimadaSeg,
    hallazgos,
    aptoParaGenerar: hallazgos.length === 0,
  };
}

module.exports = { parsearGuionEtiquetado, analizarLecturaMaquina };
