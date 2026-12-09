# Arquitectura y Modelado Completo — Plataforma Academia Unidrogas

Este documento describe la modelación completa del sistema organizado dentro de `academia-unidrogas-plataforma/`: arquitectura por capas, base de datos relacional (SQLite), flujo RAG y pipeline audiovisual.

---

## 1. Arquitectura por capas (Clean / MVC Modular)

```text
academia-unidrogas-plataforma/
├── database/           # Esquema SQL (schema.sql) y archivo SQLite (academia.db)
├── knowledge_base/     # Manuales y protocolos iniciales para el motor RAG
├── assets/             # Configuración corporativa de marca y plantillas H/V
├── public/             # Portal web corporativo (HTML/CSS/JS limpio)
├── src/
│   ├── config/         # Conexión a SQLite y carga inicial del equipo (db.js)
│   ├── models/         # Consultas SQL parametrizadas (usuarios, RAG, videos, auditoría)
│   ├── services/       # Lógica de negocio (RAG TF-IDF, ElevenLabs, HeyGen, Shotstack)
│   ├── controllers/    # Orquestación HTTP y validaciones de entrada
│   ├── routes/         # Definición de endpoints REST
│   ├── middlewares/    # Logs de peticiones y manejo centralizado de errores
│   └── server.js       # Punto de entrada Express
└── tests/              # Pruebas automatizadas end-to-end (node --test)
```

---

## 2. Modelo Entidad–Relación de la Base de Datos (SQLite)

```mermaid
erDiagram
    USUARIOS ||--o{ VIDEOS : "crea"
    USUARIOS ||--o{ DOCUMENTOS_RAG : "carga"
    USUARIOS ||--o{ AUDITORIA_ACCIONES : "ejecuta"
    DOCUMENTOS_RAG ||--|{ FRAGMENTOS_RAG : "se divide en"

    USUARIOS {
        int id PK
        string nombre
        string correo UK
        string rol
        string area
        int activo
        string creado_en
    }

    DOCUMENTOS_RAG {
        int id PK
        string titulo
        string categoria
        text contenido
        int creado_por FK
        string creado_en
    }

    FRAGMENTOS_RAG {
        int id PK
        int documento_id FK
        int indice_fragmento
        text contenido
        text terminos_json
    }

    VIDEOS {
        int id PK
        string job_id UK
        string titulo
        text guion
        int usado_rag
        text fuentes_rag_json
        string orientacion
        string voz_id
        string avatar_id
        int caracteres_elevenlabs
        int creditos_heygen
        int renders_shotstack
        string estado
        int creado_por FK
        string creado_en
    }

    AUDITORIA_ACCIONES {
        int id PK
        int usuario_id FK
        string accion
        string entidad
        string entidad_id
        text detalle_json
        string creado_en
    }
```

### Qué preguntas de negocio responde esta base de datos
- **¿Quién creó cada video y con qué guion?** Relación `videos.creado_por → usuarios.id`.
- **¿Qué tanto hizo cada persona del equipo?** Subconsultas agregadas en `usuario.model.js` (`total_videos`, `total_documentos_rag`, `total_caracteres`, `total_creditos_heygen`, `total_renders`, `total_acciones`).
- **¿Qué fuentes oficiales respaldan cada guion?** Columnas `usado_rag` y `fuentes_rag_json` en `videos`.
- **¿Qué acciones se ejecutaron y cuándo?** Tabla `auditoria_acciones` (registra altas de usuarios, cargas de documentos RAG, consultas RAG y creación de videos).

---

## 3. Flujo del Método RAG + Producción Audiovisual

```mermaid
flowchart LR
    A["Documentos Oficiales (knowledge_base / Portal)"] --> B["Chunking + Tokenización TF-IDF"]
    B --> C[("SQLite: documentos_rag + fragmentos_rag")]
    D["Consulta / Tema del Colaborador"] --> E["Similitud Coseno (Top-K fragmentos)"]
    C --> E
    E --> F["Guion Fundamentado + Citas de Fuentes"]
    F --> G["Etapa 1: ElevenLabs (MP3)"]
    G --> H["Etapa 2: HeyGen (Avatar H/V)"]
    H --> I["Etapa 3: Shotstack (Marca Unidrogas)"]
    I --> J[("SQLite: videos + auditoria_acciones")]
```
