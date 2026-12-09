# Documento de ensayo técnico de APIs

Pasos ejecutados, código de integración en Node.js, consumo real medido y problemas resueltos con ElevenLabs, Shotstack y HeyGen para Academia Unidrogas.

## 1. Pasos ejecutados durante el ensayo

Las pruebas se realizaron sobre Node.js 22 usando `fetch` nativo, sin SDKs pesados, y guardando las credenciales en variables de entorno (`.env`). Se probó cada proveedor por separado antes de conectarlos al flujo del portal:

1. **Configuración base:** creación del archivo `.env` con las llaves de ElevenLabs, Shotstack (entorno `stage`) y HeyGen, más una capa común de reintentos HTTP (`fetchConReintentos`) para tolerar cortes momentáneos de red.
2. **Ensayo de locución con ElevenLabs:** consulta del catálogo de voces en `GET /v1/voices` y ejecución de cinco pruebas reales en español con el modelo `eleven_multilingual_v2`, variando voz (masculina y femenina), estabilidad, velocidad y calidad MP3.
3. **Ensayo de subida y edición con Shotstack:** envío del archivo MP3 local mediante la **Ingest API** (solicitud de URL firmada, carga por `PUT` y espera hasta estado `ready`) y renderizado de cinco cápsulas en alta definición (formatos 16:9 y 9:16) usando la **Edit API** con placas corporativas, música suave y subtítulos sincronizados.
4. **Ensayo de avatar con HeyGen:** validación de credenciales y migración de rutas antiguas hacia la **API v3** (`/v3/assets`, `/v3/avatars` y `/v3/videos`). Se verificó la subida del audio real y el listado de avatares antes de probar la orden final de render.
5. **Integración en modo híbrido:** conexión del flujo ElevenLabs + Shotstack dentro del portal web (`MODO_HIBRIDO=true`) para generar y reproducir cápsulas reales directamente en el navegador mientras se habilita el saldo de HeyGen.

## 2. Código base utilizado en Node.js

### ElevenLabs: generación de locución en español

```js
const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${outputFormat}`;

const resp = await fetch(url, {
  method: 'POST',
  headers: {
    'xi-api-key': process.env.ELEVENLABS_API_KEY,
    'Content-Type': 'application/json',
    Accept: 'audio/mpeg',
  },
  body: JSON.stringify({
    text: guion,
    model_id: 'eleven_multilingual_v2',
    voice_settings: { stability: 0.65, similarity_boost: 0.75, speed: 1.0 },
  }),
});

const bufferAudio = Buffer.from(await resp.arrayBuffer());
await fs.writeFile('output/locucion.mp3', bufferAudio);
```

### Shotstack Ingest API: subida del audio local sin servidor público

```js
const baseIngest = 'https://api.shotstack.io/ingest/stage';

// 1. Solicitar URL firmada de carga
const initRes = await fetch(`${baseIngest}/upload`, {
  method: 'POST',
  headers: { Accept: 'application/json', 'x-api-key': process.env.SHOTSTACK_API_KEY },
});
const { data } = await initRes.json();
const { id: uploadId, attributes: { url: signedUrl } } = data;

// 2. Subir el binario MP3 directo al almacenamiento temporal (sin x-api-key)
const audioBuffer = await fs.readFile('output/locucion.mp3');
await fetch(signedUrl, { method: 'PUT', body: audioBuffer });

// 3. Consultar hasta que el archivo quede listo y obtener su URL interna
const srcRes = await fetch(`${baseIngest}/sources/${uploadId}`, {
  headers: { Accept: 'application/json', 'x-api-key': process.env.SHOTSTACK_API_KEY },
});
const audioUrlPublica = (await srcRes.json()).data.attributes.source;
```

### Shotstack Edit API: envío del timeline y consulta de estado

```js
const baseEdit = 'https://api.shotstack.io/edit/stage';

const renderRes = await fetch(`${baseEdit}/render`, {
  method: 'POST',
  headers: {
    'x-api-key': process.env.SHOTSTACK_API_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    timeline: {
      background: '#003865',
      tracks: [
        { clips: subtitulosClips },
        { clips: [{ asset: { type: 'audio', src: audioUrlPublica }, start: 2, length: duracion }] },
        { clips: escenasCorporativas },
      ],
    },
    output: { format: 'mp4', resolution: 'hd', aspectRatio: '16:9' },
  }),
});
const renderId = (await renderRes.json()).response.id;

const stRes = await fetch(`${baseEdit}/render/${renderId}`, {
  headers: { 'x-api-key': process.env.SHOTSTACK_API_KEY },
});
const { status, url: mp4Url } = (await stRes.json()).response;
```

### HeyGen API v3: catálogo de avatares y solicitud de video

```js
const avRes = await fetch('https://api.heygen.com/v3/avatars?limit=30', {
  headers: { 'x-api-key': process.env.HEYGEN_API_KEY, Accept: 'application/json' },
});

const genRes = await fetch('https://api.heygen.com/v3/videos', {
  method: 'POST',
  headers: {
    'x-api-key': process.env.HEYGEN_API_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    type: 'avatar',
    avatar_id: avatarId,
    aspect_ratio: '16:9',
    audio_url: audioUrlPublica,
  }),
});
```

## 3. Consumo real medido y proyección

### ElevenLabs (5 ensayos reales)

Cada carácter enviado al modelo `eleven_multilingual_v2` equivale a 1 crédito. En las cinco pruebas la respuesta tardó entre 1,0 y 1,3 segundos y el consumo real se ubicó entre **816 y 990 caracteres por minuto**.

| Prueba | Voz | Estab. / Vel. | Formato | Caracteres | Duración | Peso | Créd. / min |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Roger (masc.) | 0.60 / 1.00 | mp3_44100_128 | 226 | 14,8 s | 236 KB | 916 |
| 2 | Sarah (fem.) | 0.65 / 1.00 | mp3_44100_128 | 496 | 35,7 s | 570,7 KB | 834 |
| 3 | Roger (masc.) | 0.35 / 1.00 | mp3_44100_128 | 132 | 8,8 s | 137,6 KB | 900 |
| 4 | Roger (masc.) | 0.75 / 0.90 | mp3_44100_128 | 132 | 9,7 s | 151,9 KB | 816 |
| 5 | Roger (masc.) | 0.60 / 1.10 | mp3_22050_32 | 132 | 8,0 s | 31,3 KB | 990 |

Consumo total acumulado en el ensayo: **1.118 caracteres** (~77 segundos de audio). Con este promedio (~900 créditos/min), una cápsula de 5 minutos consume cerca de 4.500 caracteres y una de 15 minutos cerca de 13.500.

### Shotstack y HeyGen

| Servicio | Pruebas ejecutadas | Consumo real en ensayo | Tiempos / estado observado |
| --- | --- | --- | --- |
| Shotstack Sandbox (`stage`) | 5 videos HD (4 en 16:9 y 1 en 9:16) + 2 subidas Ingest | 0 créditos de producción (sandbox gratuito con marca de agua) | Renders entre 10 y 20,1 segundos; descarga MP4 completa |
| HeyGen API v3 | Autenticación, subida de audio en `/v3/assets`, listado `/v3/avatars` y prueba en `/v3/videos` | 0 minutos renderizados (plan gratuito sin cuota de render por API) | Subida y listado OK; el render devuelve `HTTP 402 insufficient_credit` |

## 4. Problemas encontrados y solución aplicada

- **Rutas antiguas retiradas en HeyGen (`HTTP 410`):** los endpoints `/v1/asset`, `/v2/avatars` y `/v2/video/generate` fueron retirados. Se migró el cliente completo a la API v3 (`/v3/assets`, `/v3/avatars` y `/v3/videos`).
- **Bloqueo de render en cuenta gratuita de HeyGen (`HTTP 402`):** la generación de video requiere saldo pago. Se implementó `MODO_HIBRIDO=true` para producir cápsulas reales con ElevenLabs + Shotstack mientras se aprueba presupuesto.
- **Acceso al audio local desde Shotstack:** al correr en `localhost`, Shotstack no podía descargar el MP3 del computador. Se resolvió integrando la **Ingest API** (URL firmada + `PUT` binario).
- **Microcorte de red en un render vertical:** una petición de Shotstack falló con `fetch failed` en 9:16. Al centralizar las llamadas en `fetchConReintentos`, el reintento completó en 20,1 segundos.
- **Restricciones del entorno local en Windows:** la política de seguridad (WDAC) bloqueó binarios nativos `.node` al compilar el frontend, y el SQLite integrado de Node 22 no trae `fts5`. Se resolvieron usando `esbuild-wasm` y búsqueda BM25 en JavaScript puro.

## Conclusión

La cadena de voz (ElevenLabs) y postproducción (Shotstack) ya funciona de punta a punta en español con tiempos rápidos y calidad lista para capacitación. El único paso pendiente para activar el presentador virtual es cargar créditos en HeyGen, cuya integración en API v3 ya quedó conectada y verificada hasta el punto de cobro.
