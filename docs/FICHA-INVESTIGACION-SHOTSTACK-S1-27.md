# Informe Ejecutivo — Plataforma de Edición Automatizada: Shotstack
**Proyecto:** Automatización de videos — Academia Unidrogas  
**Actividad del cronograma:** `S1-27` (Jueves 03/12/2026) — *Buscar modelos / plataformas de edición: investigar Shotstack*  
**Responsable:** Andrey Ricaurte  
**Sitio oficial:** https://shotstack.io · Documentación: https://shotstack.io/docs/api/

---

## 1. ¿Qué es Shotstack y qué APIs ofrece?
**Shotstack** es una plataforma en la nube (*API-first*) que edita y renderiza videos automáticamente a partir de un archivo **JSON** enviado desde nuestro backend en **Node.js**. Ofrece **4 APIs principales** (nosotros usamos las 2 primeras):

1. **Edit API (`/edit/{env}/render`):** motor principal de edición; recibe las capas del video (cortinillas, avatar, audio, logo, banners HTML/CSS y transiciones) y genera el archivo `.mp4` final.
2. **Ingest API (`/ingest/{env}/upload`):** permite subir directamente archivos locales (como el `.mp3` generado por ElevenLabs) a la nube de Shotstack mediante URL firmada S3, sin servidores intermedios.
3. **Serve API:** aloja y entrega los videos terminados a través de CDN / URL pública.
4. **Create API (opcional):** permite generar voces o imágenes con IA dentro del mismo Shotstack (nosotros no la necesitamos porque conectamos directamente ElevenLabs y HeyGen).

---

## 2. Motor técnico y modelos que utiliza
- **Motor de edición propio en la nube:** combina líneas de tiempo en **JSON**, renderizado **HTML5/CSS** (para banners, títulos y tarjetas con tipografía y colores exactos) y procesamiento paralelo tipo **FFmpeg** (lo que permite renderizar una cápsula HD de 38 s en apenas **10.1 segundos**).
- **Integraciones de IA opcionales (Create API):** internamente soporta proveedores como AWS Polly, ElevenLabs, HeyGen y Stability AI. Para Academia Unidrogas es más rentable y controlable conectar **ElevenLabs y HeyGen directamente** y usar Shotstack únicamente como motor de edición y marca.

---

## 3. Modelo de pago (¿minutos, mensualidad o créditos?)
Shotstack cobra de forma lineal **por minuto de video renderizado** (facturado al segundo exacto), sin penalizar si se exporta en HD o Full HD 1080p:

| Plan | Costo USD | Minutos incluidos | Costo por minuto | Condiciones clave |
| --- | :---: | :---: | :---: | --- |
| **Sandbox (`stage`)** | **\$0** | Ilimitado para pruebas | \$0 | Incluye marca de agua de prueba. |
| **Pay-As-You-Go** | **\$10** (pago único) | 50 min | \$0.20 / min | Vigencia de 12 meses. Ideal para piloto sin mensualidad. |
| **Starter** | **\$39 / mes** | 250 min / mes | \$0.156 / min | Acumula minutos no usados hasta 3 meses. |
| **Pro** | **\$99 / mes** | 750 min / mes | \$0.132 / min | Mayor concurrencia de renders simultáneos. |
| **Scale** | **\$199 / mes** | 2.000 min / mes | \$0.10 / min | Producción a gran escala. |
| **Volume** | **\$499 / mes** | 10.000 min / mes | \$0.05 / min | Tarifa corporativa de alto volumen. |

- **¿Cuándo cobra créditos?** Únicamente si se activan sus herramientas internas de IA (*Create API*). En edición de video normal **solo descuenta minutos**.
- **Proyección para Academia Unidrogas (cápsulas de 1 minuto):**
  - 1 cápsula en 1 formato (`16:9`): **\$0.16 USD** (Starter) / **\$0.20 USD** (Pay-As-You-Go).
  - 1 cápsula en ambos formatos (`16:9` + `9:16`): **\$0.31 USD** (Starter).
  - 50 cápsulas/mes en ambos formatos (`100 min`): caben de sobra en **Starter (\$39/mes)** y sobran 150 minutos acumulables.

---

## 4. ¿Cómo se configura? (en 3 pasos simples)
1. **Credencial:** se crea la cuenta en `dashboard.shotstack.io` y se pega la `SHOTSTACK_API_KEY` (`stage` para pruebas o `v1` para producción) en el archivo `.env` del servidor.
2. **Plantilla de marca:** se definen una sola vez en `assets/marca.config.json` los colores corporativos (`#004B8D` / `#0E7A4B`), logo, cortinillas y proporciones (`16:9` y `9:16`).
3. **Automatización:** cuando el productor genera una cápsula en la plataforma, Node.js sube el audio con *Ingest API*, envía el JSON a *Edit API*, recibe el estado `done` en ~10–20 segundos y descarga el `.mp4` final para revisión clínica.

---

## 5. Evaluación en los 5 criterios del cronograma

| Criterio | Puntaje (1–5) | Resumen |
| --- | :---: | --- |
| **Respeta assets de marca** | **4.5 / 5** | Logos, fuentes, cortinillas y banners HTML/CSS exactos. |
| **Plantillas H (16:9) y V (9:16)** | **5 / 5** | Un solo parámetro en JSON; ambos formatos ya probados en vivo. |
| **API y facilidad con Node.js** | **5 / 5** | REST nativa con `fetch`, Ingest API y Webhooks. |
| **Precio y predictibilidad** | **5 / 5** | Por minuto exacto sin recargo por 1080p + rollover de 3 meses. |
| **Licencia** | **4.5 / 5** | SaaS comercial estándar, sin infraestructura AWS que mantener. |

---

## 6. Evidencias reales ejecutadas (Sandbox)

| # | Prueba ejecutada | Formato | Tiempo real | Peso | Enlace MP4 en la nube |
| --- | --- | :---: | :---: | :---: | --- |
| 1 | Prueba de marca Unidrogas | `16:9` | **16.2 s** | `2.1 MB` | https://shotstack-api-stage-output.s3-ap-southeast-2.amazonaws.com/esyrq1je0m/eb00ab57-c0c2-467a-958d-fa0e382d7e3f.mp4 |
| 2 | Prueba de marca Unidrogas | `9:16` | **20.1 s** | `1.6 MB` | https://shotstack-api-stage-output.s3-ap-southeast-2.amazonaws.com/esyrq1je0m/4b7bcdde-38fd-4300-8f0f-2366510cb513.mp4 |
| 3 | Cápsula educativa 5 escenas | `16:9` | **15.5 s** | `2.0 MB` | https://shotstack-api-stage-output.s3-ap-southeast-2.amazonaws.com/esyrq1je0m/778f57d8-92b7-4cda-8209-665a1430264d.mp4 |
| 4 | Cápsula educativa + voz femenina (ElevenLabs Sarah) | `16:9` | **10.1 s** | `3.0 MB` | https://shotstack-api-stage-output.s3-ap-southeast-2.amazonaws.com/esyrq1je0m/84f77ff1-3205-48ed-9c64-7a5ca4acaeb8.mp4 |
| 5 | Presentación + voz masculina (ElevenLabs Roger) | `16:9` | **14.2 s** | `3.2 MB` | https://shotstack-api-stage-output.s3-ap-southeast-2.amazonaws.com/esyrq1je0m/5533fd2f-5cc3-4e46-8c06-c697879e5bc1.mp4 |

---

## 7. Recomendación final
**Recomendado para Academia Unidrogas.** Permite iniciar el piloto comercial con una única inversión de **\$10 USD (50 minutos sin marca de agua)** y escalar al plan **Starter (\$39/mes)** al entrar en producción continua, ya integrado y probado en nuestro backend de Node.js.
