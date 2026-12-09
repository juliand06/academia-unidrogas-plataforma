// ============================================================================
// src/services/llm.service.js
// Capa de redacción RAG multi-proveedor:
//   - Anthropic Claude Sonnet (Messages API /v1/messages)
//   - OpenAI (Chat Completions API /v1/chat/completions)
//   - Fallback automático a síntesis local si no hay API Key o falla la red.
// ============================================================================

const { cargarEntorno } = require('../config/env');
const logger = require('../config/logger');
const { fetchConReintentos } = require('./http.service');

const SYSTEM_PROMPT_UNIDROGAS =
  'Eres redactor instruccional de Academia Unidrogas (farmacias, Colombia). ' +
  'Redacta un guion claro, cercano y profesional para locución en video de entre 675 y 1250 caracteres ' +
  '(45 a 90 segundos) basado EXCLUSIVAMENTE en el contexto institucional proporcionado. ' +
  'Regla crítica de salud: nunca inventes dosis, diagnósticos, contraindicaciones ni datos clínicos ' +
  'que no aparezcan textualmente en el contexto. Devuelve solo el texto listo para locución, sin etiquetas ni markdown.';

async function llamarClaudeSonnet({ tema, contextoTexto, apiKey, model }) {
  const resp = await fetchConReintentos('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 600,
      temperature: 0.2,
      system: SYSTEM_PROMPT_UNIDROGAS,
      messages: [
        {
          role: 'user',
          content: `Tema de la cápsula: ${tema}\n\nContexto institucional oficial:\n${contextoTexto}`,
        },
      ],
    }),
  });

  const data = await resp.json();
  const bloqueTexto = (data.content || []).find((b) => b.type === 'text');
  return {
    guion: bloqueTexto?.text?.trim() || null,
    modeloUsado: data.model || model,
    proveedor: 'anthropic',
  };
}

async function llamarOpenAI({ tema, contextoTexto, apiKey, model }) {
  const resp = await fetchConReintentos('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT_UNIDROGAS },
        { role: 'user', content: `Tema de la cápsula: ${tema}\n\nContexto institucional oficial:\n${contextoTexto}` },
      ],
    }),
  });

  const data = await resp.json();
  return {
    guion: data.choices?.[0]?.message?.content?.trim() || null,
    modeloUsado: data.model || model,
    proveedor: 'openai',
  };
}

// Decide qué proveedor usar según LLM_PROVIDER y las claves disponibles en .env
async function redactarGuionConLLM({ tema, contexto }) {
  const env = cargarEntorno();
  if (env.llmProvider === 'local') return null;

  const tieneAnthropic = Boolean(env.anthropicApiKey && !env.anthropicApiKey.startsWith('pega_aqui'));
  const tieneOpenAI = Boolean(env.openaiApiKey && !env.openaiApiKey.startsWith('pega_aqui'));

  const usarAnthropic =
    env.llmProvider === 'anthropic' || (env.llmProvider === 'auto' && tieneAnthropic);
  const usarOpenAI =
    !usarAnthropic && (env.llmProvider === 'openai' || (env.llmProvider === 'auto' && tieneOpenAI));

  if (!usarAnthropic && !usarOpenAI) return null;

  const contextoTexto = contexto
    .map((c, i) => `[Fuente ${i + 1}: ${c.documentoTitulo} v${c.documentoVersion}]\n${c.contenido}`)
    .join('\n\n');

  try {
    if (usarAnthropic && tieneAnthropic) {
      return await llamarClaudeSonnet({
        tema,
        contextoTexto,
        apiKey: env.anthropicApiKey,
        model: env.anthropicModel,
      });
    }
    if (usarOpenAI && tieneOpenAI) {
      return await llamarOpenAI({
        tema,
        contextoTexto,
        apiKey: env.openaiApiKey,
        model: env.openaiModel,
      });
    }
  } catch (err) {
    logger.error(
      {
        err: err.message,
        proveedor: usarAnthropic ? 'anthropic' : 'openai',
        modelo: usarAnthropic ? env.anthropicModel : env.openaiModel,
      },
      'Fallo al redactar guion con LLM; se aplicará síntesis local'
    );
  }

  return null;
}

module.exports = {
  SYSTEM_PROMPT_UNIDROGAS,
  llamarClaudeSonnet,
  llamarOpenAI,
  redactarGuionConLLM,
};
