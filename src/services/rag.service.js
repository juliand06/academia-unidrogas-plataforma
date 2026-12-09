// ============================================================================
// src/services/rag.service.js
// Motor RAG mejorado:
//   - Deduplicación por hash SHA-256 + versionado de manuales.
//   - Chunking con encabezados de sección conservados y solapamiento (~50 chars).
//   - Stemming ligero en español + ranking BM25 sobre fragmentos vigentes.
//   - Generación con LLM configurable (OPENAI_MODEL) con registro de errores
//     y fallback local calibrado a 45–90 s (~675–1350 caracteres).
// ============================================================================

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { cargarEntorno } = require('../config/env');
const logger = require('../config/logger');
const ragModel = require('../models/rag.model');
const auditoriaModel = require('../models/auditoria.model');
const llmService = require('./llm.service');

const CARPETA_KB = path.join(__dirname, '..', '..', 'knowledge_base');

const STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al',
  'a', 'en', 'por', 'para', 'con', 'sin', 'sobre', 'entre', 'y', 'o', 'u',
  'que', 'se', 'su', 'sus', 'es', 'son', 'ser', 'como', 'mas', 'pero', 'si',
  'no', 'lo', 'le', 'les', 'esta', 'este', 'estos', 'estas', 'debe', 'deben',
  'todo', 'toda', 'todos', 'todas', 'cada', 'cual', 'cuando', 'donde',
]);

// Stemming ligero en español (plurales y sufijos comunes)
function stemLigeroEs(palabra) {
  if (palabra.length <= 4) return palabra;
  if (palabra.endsWith('ciones')) return palabra.slice(0, -6) + 'cion';
  if (palabra.endsWith('mente') && palabra.length > 7) return palabra.slice(0, -5);
  if (palabra.endsWith('ando') || palabra.endsWith('iendo')) return palabra.slice(0, -4);
  if (palabra.endsWith('ados') || palabra.endsWith('adas')) return palabra.slice(0, -4);
  if (palabra.endsWith('es') && palabra.length > 5) return palabra.slice(0, -2);
  if (palabra.endsWith('s') && palabra.length > 4) return palabra.slice(0, -1);
  return palabra;
}

function tokenizarYFrecuencias(texto) {
  const limpio = String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');

  const tokens = limpio
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t))
    .map(stemLigeroEs);

  const frecuencias = {};
  for (const t of tokens) {
    frecuencias[t] = (frecuencias[t] || 0) + 1;
  }
  return frecuencias;
}

// Chunking que conserva el encabezado de sección, no descarta bloques cortos útiles y solapa ~50 chars
function fragmentarTexto(contenido, maxCaracteres = 450, solapamiento = 50) {
  const lineas = String(contenido || '').split(/\r?\n/);
  let encabezadoActual = '';
  const secciones = [];
  let parrafoActual = [];

  const cerrarParrafo = () => {
    const texto = parrafoActual.join(' ').trim();
    if (texto.length >= 5) {
      secciones.push({ encabezado: encabezadoActual, texto });
    }
    parrafoActual = [];
  };

  for (const lineaRaw of lineas) {
    const linea = lineaRaw.trim();
    if (!linea) {
      cerrarParrafo();
      continue;
    }
    if (/^#{1,4}\s+/.test(linea)) {
      cerrarParrafo();
      encabezadoActual = linea.replace(/^#+\s*/, '').trim();
      continue;
    }
    parrafoActual.push(linea);
  }
  cerrarParrafo();

  const fragmentos = [];
  let buffer = '';
  let encBuffer = '';

  for (const sec of secciones) {
    const prefijo = sec.encabezado ? `[${sec.encabezado}] ` : '';
    const piezaCompleta = `${prefijo}${sec.texto}`.trim();

    // Si un solo párrafo excede maxCaracteres, dividirlo con ventana deslizante y solapamiento
    const subPiezas = [];
    if (piezaCompleta.length > maxCaracteres) {
      const paso = Math.max(50, maxCaracteres - solapamiento);
      for (let i = 0; i < piezaCompleta.length; i += paso) {
        const trozo = piezaCompleta.slice(i, i + maxCaracteres).trim();
        if (trozo.length >= 5) subPiezas.push(trozo);
        if (i + maxCaracteres >= piezaCompleta.length) break;
      }
    } else {
      subPiezas.push(piezaCompleta);
    }

    for (const pieza of subPiezas) {
      if ((buffer + ' ' + pieza).trim().length <= maxCaracteres) {
        buffer = buffer ? `${buffer}\n${pieza}` : pieza;
        if (!encBuffer) encBuffer = sec.encabezado;
      } else {
        if (buffer) {
          fragmentos.push({
            encabezado: encBuffer,
            contenido: buffer,
            terminos: tokenizarYFrecuencias(buffer),
          });
          const cola = buffer.slice(-solapamiento).trim();
          buffer = cola && (cola.length + pieza.length + 1 <= maxCaracteres) ? `${cola} ${pieza}` : pieza;
        } else {
          buffer = pieza;
        }
        encBuffer = sec.encabezado;
      }
    }
  }

  if (buffer) {
    fragmentos.push({
      encabezado: encBuffer,
      contenido: buffer,
      terminos: tokenizarYFrecuencias(buffer),
    });
  }

  return fragmentos;
}

function ingestarDocumento({ titulo, categoria = 'General', contenido, creadoPor = null }) {
  const contenidoLimpio = contenido.trim();
  const hashContenido = crypto.createHash('sha256').update(contenidoLimpio).digest('hex');

  const duplicado = ragModel.buscarVigentePorHash(hashContenido);
  if (duplicado) {
    const err = new Error(`Ya existe un documento vigente idéntico ("${duplicado.titulo}").`);
    err.status = 409;
    throw err;
  }

  const fragmentos = fragmentarTexto(contenidoLimpio);
  return ragModel.guardarDocumentoConFragmentos({
    titulo: titulo.trim(),
    categoria: categoria.trim(),
    contenido: contenidoLimpio,
    hashContenido,
    creadoPor,
    fragmentos,
  });
}

async function indexarBaseConocimientoInicial() {
  try {
    const archivos = await fs.readdir(CARPETA_KB);
    for (const archivo of archivos) {
      if (!archivo.endsWith('.md') && !archivo.endsWith('.txt')) continue;
      const contenido = await fs.readFile(path.join(CARPETA_KB, archivo), 'utf-8');
      const primeraLinea = contenido.split('\n')[0].replace(/^#+\s*/, '').trim();
      const titulo = primeraLinea || archivo;
      const hash = crypto.createHash('sha256').update(contenido.trim()).digest('hex');

      if (!ragModel.buscarVigentePorHash(hash)) {
        const categoria = archivo.includes('marca')
          ? 'Marca'
          : archivo.includes('dispensacion')
            ? 'Protocolos Clínicos'
            : 'Servicio al Cliente';

        ingestarDocumento({ titulo, categoria, contenido, creadoPor: null });
      }
    }
  } catch (error) {
    logger.warn({ err: error.message }, 'No se pudo leer knowledge_base inicial');
  }
}

// Ranking BM25 (k1=1.5, b=0.75) sobre todos los fragmentos vigentes
function buscarContexto(consulta, topK = 3) {
  const todos = ragModel.obtenerFragmentosVigentes();
  if (todos.length === 0) return [];

  const terminosConsulta = Object.keys(tokenizarYFrecuencias(consulta));
  if (terminosConsulta.length === 0) return [];

  const N = todos.length;
  const df = {};
  let sumaLongitudes = 0;

  const parseados = todos.map((f) => {
    const tfMap = JSON.parse(f.terminos_json);
    const longitud = Object.values(tfMap).reduce((a, b) => a + b, 0) || 1;
    sumaLongitudes += longitud;
    for (const term of Object.keys(tfMap)) {
      df[term] = (df[term] || 0) + 1;
    }
    return { ...f, tfMap, longitud };
  });

  const avgdl = sumaLongitudes / N;
  const k1 = 1.5;
  const b = 0.75;

  const puntuados = parseados
    .map((frag) => {
      let score = 0;
      for (const term of terminosConsulta) {
        const tf = frag.tfMap[term] || 0;
        if (tf === 0) continue;
        const nq = df[term] || 0;
        const idf = Math.log(((N - nq + 0.5) / (nq + 0.5)) + 1);
        score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (frag.longitud / avgdl))));
      }
      // Normalizar suavemente a rango 0..1 para la UI y umbral RAG_MIN_SCORE
      const relevancia = score > 0 ? Number((1 - Math.exp(-score / 2.5)).toFixed(4)) : 0;
      return {
        fragmentoId: frag.id,
        documentoId: frag.documento_id,
        documentoVersion: frag.documento_version,
        documentoTitulo: frag.documento_titulo,
        categoria: frag.documento_categoria,
        encabezado: frag.encabezado,
        contenido: frag.contenido,
        relevancia,
      };
    })
    .filter((item) => item.relevancia > 0)
    .sort((a, b2) => b2.relevancia - a.relevancia)
    .slice(0, topK);

  return puntuados;
}

// Síntesis local con frases completas calibrada al rango de marca (45–90 s ≈ 675–1350 chars)
function sintetizarGuionLocal(tema, contexto) {
  const apertura = `Bienvenidos a Academia Unidrogas. En esta cápsula formativa sobre ${tema}, revisaremos los lineamientos oficiales vigentes para aplicar en el punto de venta. `;
  const cierre = ' Recuerda aplicar estos protocolos en cada turno para garantizar una atención segura, clara y confiable a nuestros clientes.';

  const oraciones = [];
  for (const c of contexto) {
    const textoLimpio = c.contenido.replace(/\[[^\]]+\]\s*/g, '').replace(/\s+/g, ' ').trim();
    const frases = textoLimpio.split(/(?<=[.!?])\s+/).filter((f) => f.length > 15);
    oraciones.push(...frases);
  }

  let cuerpo = '';
  for (const frase of oraciones) {
    if ((apertura.length + cuerpo.length + frase.length + cierre.length) <= 1250) {
      cuerpo = cuerpo ? `${cuerpo} ${frase}` : frase;
    }
  }

  return `${apertura}${cuerpo}${cierre}`.replace(/\s+/g, ' ').trim();
}

async function generarGuionConRag({ tema, usuarioId = null, topK = 3 }) {
  const env = cargarEntorno();
  const contexto = buscarContexto(tema, topK);

  if (contexto.length === 0) {
    return {
      encontroContexto: false,
      respaldoSuficiente: false,
      advertencia: 'No se encontró respaldo documental suficiente en la biblioteca para este tema.',
      guion: '',
      fuentes: [],
    };
  }

  const mejorRelevancia = contexto[0].relevancia;
  const respaldoSuficiente = mejorRelevancia >= env.ragMinScore;
  let guionGenerado = null;
  let modeloRedaccion = 'sintesis-local';

  const resLlm = await llmService.redactarGuionConLLM({ tema, contexto });
  if (resLlm?.guion) {
    guionGenerado = resLlm.guion;
    modeloRedaccion = `${resLlm.proveedor}:${resLlm.modeloUsado}`;
  }

  if (!guionGenerado) {
    guionGenerado = sintetizarGuionLocal(tema, contexto);
  }

  if (usuarioId) {
    auditoriaModel.registrar({
      usuarioId,
      accion: 'CONSULTAR_RAG',
      entidad: 'rag',
      detalle: { tema, totalFuentes: contexto.length, respaldoSuficiente, modeloRedaccion },
    });
  }

  return {
    encontroContexto: true,
    respaldoSuficiente,
    modeloRedaccion,
    advertencia: respaldoSuficiente
      ? null
      : 'La relevancia encontrada es baja; revisa cuidadosamente el guion contra los manuales oficiales.',
    guion: guionGenerado,
    fuentes: contexto.map((c) => ({
      fragmentoId: c.fragmentoId,
      documentoId: c.documentoId,
      documentoVersion: c.documentoVersion,
      titulo: c.documentoTitulo,
      categoria: c.categoria,
      encabezado: c.encabezado,
      relevancia: c.relevancia,
    })),
  };
}

module.exports = {
  stemLigeroEs,
  tokenizarYFrecuencias,
  fragmentarTexto,
  indexarBaseConocimientoInicial,
  ingestarDocumento,
  buscarContexto,
  generarGuionConRag,
};
