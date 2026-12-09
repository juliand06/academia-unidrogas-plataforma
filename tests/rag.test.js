// tests/rag.test.js
// Pruebas unitarias del motor RAG (stemming, chunking con encabezado/solapamiento, BM25)
// y pruebas de API (versionado, rechazo de duplicados SHA-256, archivado lógico).

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarServidorPrueba } = require('./helpers/setup');
const ragService = require('../src/services/rag.service');
const llmService = require('../src/services/llm.service');

let ctx;
let adminCookie;

before(async () => {
  ctx = await iniciarServidorPrueba();
  const login = await ctx.loginComo('admin@test.local', 'Admin1234!');
  adminCookie = login.cookie;
});

after(async () => {
  await ctx.cerrar();
});

describe('Motor RAG (unitarias + versionado API)', () => {
  it('tokenizarYFrecuencias normaliza tildes y aplica stemming ligero en español', () => {
    const freq = ragService.tokenizarYFrecuencias('Medicamentos refrigerados y dispensación segura');
    assert.ok(freq.medicamento >= 1);
    assert.ok(freq.dispensacion >= 1);
  });

  it('fragmentarTexto conserva encabezados y aplica solapamiento en textos largos', () => {
    const texto = `# Protocolo\n## Cadena de frío\n${'Mantener temperatura entre dos y ocho grados centígrados. '.repeat(12)}`;
    const frags = ragService.fragmentarTexto(texto, 250, 40);
    assert.ok(frags.length >= 2);
    assert.equal(frags[0].encabezado, 'Cadena de frío');
  });

  it('Rechaza duplicado exacto por SHA-256 (409), versiona cambios y permite archivar', async () => {
    const contenidoV1 = 'Las devoluciones requieren factura original y verificación de lote vigente por el regente.';
    const r1 = await fetch(`${ctx.baseUrl}/api/rag/documentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ titulo: 'Política Devoluciones', categoria: 'Operaciones', contenido: contenidoV1 }),
    });
    assert.equal(r1.status, 201);
    const d1 = await r1.json();
    assert.equal(d1.documento.version, 1);

    // Duplicado exacto -> 409
    const rDup = await fetch(`${ctx.baseUrl}/api/rag/documentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ titulo: 'Política Devoluciones', categoria: 'Operaciones', contenido: contenidoV1 }),
    });
    assert.equal(rDup.status, 409);

    // Nueva versión del mismo título -> version 2
    const r2 = await fetch(`${ctx.baseUrl}/api/rag/documentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        titulo: 'Política Devoluciones',
        categoria: 'Operaciones',
        contenido: `${contenidoV1} Además debe registrarse en el sistema de inventario el mismo día.`,
      }),
    });
    assert.equal(r2.status, 201);
    const d2 = await r2.json();
    assert.equal(d2.documento.version, 2);

    // Archivado lógico
    const rDel = await fetch(`${ctx.baseUrl}/api/rag/documentos/${d2.documento.id}`, {
      method: 'DELETE',
      headers: { Cookie: adminCookie },
    });
    assert.equal(rDel.status, 200);
  });

  it('llmService.llamarClaudeSonnet envía cabeceras y payload válidos a Anthropic Messages API', async () => {
    const fetchOriginal = global.fetch;
    let captura = null;
    global.fetch = async (url, opts) => {
      captura = { url, headers: opts.headers, body: JSON.parse(opts.body) };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: 'claude-sonnet-4-6',
          content: [{ type: 'text', text: 'Guion redactado por Claude Sonnet para Academia Unidrogas.' }],
        }),
      };
    };

    try {
      const res = await llmService.llamarClaudeSonnet({
        tema: 'Cadena de frío',
        contextoTexto: '[Fuente 1] Mantener entre 2 y 8 grados.',
        apiKey: 'sk-ant-test',
        model: 'claude-sonnet-4-6',
      });
      assert.equal(captura.url, 'https://api.anthropic.com/v1/messages');
      assert.equal(captura.headers['x-api-key'], 'sk-ant-test');
      assert.equal(captura.headers['anthropic-version'], '2023-06-01');
      assert.equal(captura.body.model, 'claude-sonnet-4-6');
      assert.equal(res.proveedor, 'anthropic');
      assert.ok(res.guion.includes('Claude Sonnet'));
    } finally {
      global.fetch = fetchOriginal;
    }
  });
});
