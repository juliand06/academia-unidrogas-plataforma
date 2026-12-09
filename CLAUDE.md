# CLAUDE.md — Academia Unidrogas (Plataforma de Producción Audiovisual v2.1)

## Idioma y forma de trabajo
- Responde siempre en **español**.
- Antes de hacer cambios grandes o destructivos, explica brevemente el plan.
- Al terminar cambios de código, ejecuta `npm test` para verificar que todas las suites pasen.
- Nunca expongas, registres ni sobrescribas secretos del archivo `.env`.

---

## Qué es este proyecto
Plataforma interna de **automatización de producción audiovisual** para **Academia Unidrogas**, construida con:
- **Backend:** Node.js `>= 22` (CommonJS), Express 4, SQLite nativo (`node:sqlite`), Helmet, JWT en cookies `httpOnly`, `express-rate-limit`, `zod` y `pino`.
- **Base de conocimiento / RAG:** indexación de documentos en `knowledge_base/` y redacción de guiones asistida por LLM (`src/services/llm.service.js`, `src/services/rag.service.js`).
- **Pipeline audiovisual asíncrono con compensación y revisión clínica obligatoria:**
  - Voz: **ElevenLabs** (`src/services/elevenlabs.service.js`)
  - Avatar: **HeyGen** (`src/services/heygen.service.js`)
  - Edición / Render: **Shotstack** (`src/services/edicion.service.js`) y **Remotion 4** (`src/services/remotion.service.js` + `remotion-studio/`).
  - Etiquetas de guion: `src/services/guion-etiquetas.service.js`.
- **Frontend:** React 18 en `frontend/` compilado hacia `public/` mediante `frontend/build.mjs`.
- **Estudio de video local:** `remotion-studio/` (`CapsulaUnidrogas.tsx`, assets oficiales de marca en `assets/edicion-base/` y `remotion-studio/public/`).

---

## Estructura principal
- `src/server.js` — Punto de entrada Express (Helmet CSP, rate limiting, auth en `/api/*`, `/media/:token` temporal, reanudación de jobs).
- `src/config/` — `env.js`, `db.js`, `migrator.js`, `logger.js`.
- `src/routes/` — `auth.routes.js`, `usuario.routes.js`, `rag.routes.js`, `produccion.routes.js`, `estudio.routes.js`.
- `src/controllers/` — `auth.controller.js`, `usuario.controller.js`, `rag.controller.js`, `produccion.controller.js`.
- `src/models/` — `usuario.model.js`, `video.model.js`, `rag.model.js`, `auditoria.model.js`.
- `src/middlewares/` — `auth.middleware.js`, `validar.middleware.js`, `logger.middleware.js`, `error.middleware.js`.
- `src/services/` — `pipeline.service.js`, `rag.service.js`, `llm.service.js`, `elevenlabs.service.js`, `heygen.service.js`, `edicion.service.js`, `remotion.service.js`, `guion-etiquetas.service.js`, `media-token.service.js`, `http.service.js`.
- `database/migrations/` — Migraciones SQLite versionadas (`001` a `003`). **No edites migraciones ya aplicadas**; agrega una nueva (`004_...sql`) si cambias el esquema.
- `frontend/src/` — Código fuente React 18 (`App.jsx`, `components/`, `services/`, `styles/`, `utils/`). Tras editarlo, ejecuta `npm run build:frontend` para actualizar `public/`.
- `remotion-studio/` — Proyecto Remotion 4 + TypeScript para renderizar cápsulas oficiales 1080p (`CapsulaUnidrogas`).
- `assets/edicion-base/` y `assets/marca.config.json` — Logos, cortinillas, fondos, música, tipografías Poppins y configuración de marca.
- `knowledge_base/` — Guías y protocolos farmacéuticos usados por el RAG.
- `docs/` — Documentación técnica (`docs/API.md`, `docs/ARQUITECTURA-Y-MODELADO.md`, informes de Shotstack y Creatomate).
- `tests/` — 6 suites con `node:test` (`auth-usuarios`, `db-migraciones`, `estudio-etiquetas`, `rag`, `validacion`, `video-pipeline`).

---

## Comandos clave (Windows PowerShell)
```powershell
npm start                 # Inicia el servidor Express (puerto por defecto 3001)
npm run dev               # Inicia el servidor con --watch
npm run build:frontend    # Compila frontend/ hacia public/
npm run dev:frontend      # Watch del frontend React
npm test                  # Ejecuta las pruebas en BD temporal aislada
npm run seed              # Crea usuarios demo (admin / revisor / productor)
npm run backup            # Respaldo consistente de SQLite en database/backups/
```

### Remotion Studio (dentro de `remotion-studio/`)
```powershell
npm --prefix remotion-studio run studio   # Abre vista previa interactiva
npm --prefix remotion-studio run render   # Renderiza CapsulaUnidrogas en 1080p
```

---

## Modos de ejecución (`.env`)
- `MODO_SIMULACION=true`: prueba todo el flujo sin gastar créditos en APIs externas.
- `MODO_HIBRIDO=true`: ejecuta ElevenLabs + Shotstack reales omitiendo HeyGen.
- `MODO_SIMULACION=false`: producción real con las claves configuradas en `.env` (ver `.env.example` para referencia de variables).

---

## Reglas importantes al modificar el proyecto
1. **Seguridad:** Mantén intactos Helmet/CSP, `requerirAuth`, validación con `zod`, cookies `httpOnly` y el flujo obligatorio de revisión clínica.
2. **Base de datos:** Usa siempre `src/config/db.js` y migraciones nuevas en `database/migrations/`.
3. **Frontend:** Si cambias algo en `frontend/src/`, corre `npm run build:frontend` y verifica que `public/assets/app.js` y `app.css` se generen sin errores.
4. **Tests:** Ejecuta `npm test` antes de dar una tarea por terminada.
5. **Documentación de referencia:** Consulta `docs/API.md` y `docs/ARQUITECTURA-Y-MODELADO.md` antes de alterar contratos de API o tablas.
