# Documentación de la API REST — Academia Unidrogas (v2.1)

Todas las rutas `/api/*` requieren sesión autenticada mediante cookie `httpOnly` (`academia_token`) o cabecera `Authorization: Bearer <token>`, **excepto** `/api/estado`, `/api/salud`, `/api/auth/login` y `/api/auth/logout`.

## Errores estándar
- **400 Validación:** `{ "ok": false, "error": "Datos de entrada inválidos.", "detalles": [{ "campo": "...", "mensaje": "..." }] }`
- **401 Sin sesión / inactivo:** `{ "ok": false, "error": "Autenticación requerida..." }`
- **403 Sin permisos:** `{ "ok": false, "error": "Permiso denegado..." }`
- **409 Conflicto (duplicado):** `{ "ok": false, "error": "Ya existe un registro..." }`
- **500 Interno:** `{ "ok": false, "error": "Error interno del servidor.", "correlationId": "uuid" }`

---

## Salud y Autenticación
| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/estado` | Público | Modo activo (`simulacion`/`real`) |
| `GET` | `/api/salud` | Público | Verificación de SQLite y espacio en disco |
| `POST` | `/api/auth/login` | Público | `{ correo, password }` → establece cookie `httpOnly` |
| `POST` | `/api/auth/logout` | Público | Limpia la cookie de sesión |
| `GET` | `/api/auth/me` | Autenticado | Devuelve el usuario autenticado |

## Usuarios y Auditoría
| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/usuarios` | Todos | Lista colaboradores activos con métricas |
| `POST` | `/api/usuarios` | `admin` | Crea colaborador (`nombre, correo, password, rol, rol_sistema, area`) |
| `PATCH` | `/api/usuarios/:id/desactivar` | `admin` | Desactiva lógicamente una cuenta |
| `GET` | `/api/usuarios/auditoria` | Todos | Bitácora paginada (`?pagina=1&limite=25&usuarioId=`) |

## Biblioteca de Manuales (RAG)
| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/rag/documentos` | Todos | Lista manuales vigentes (`?busqueda=&pagina=1&limite=10`) |
| `POST` | `/api/rag/documentos` | Todos | Crea/versiona manual (rechaza duplicado exacto SHA-256 con 409) |
| `DELETE` | `/api/rag/documentos/:id` | `admin`, `revisor` | Archiva lógicamente (`vigente=0`) |
| `POST` | `/api/rag/consultar` | Todos | `{ tema, topK }` → guion sugerido + fuentes verificadas |

## Producción Audiovisual y Revisión Clínica
| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/produccion/catalogos` | Todos | Voces, presentadores y configuración de marca |
| `GET` | `/api/produccion/estadisticas` | Todos | Resumen global, videos por semana y por integrante |
| `GET` | `/api/produccion/videos` | Todos | Listado paginado (`?estado=&busqueda=&pagina=1&limite=10`) |
| `GET` | `/api/produccion/videos/:id` | Todos | Detalle del video, `renders` y `fuentes` RAG |
| `POST` | `/api/produccion/videos` | Todos | Encola producción asíncrona (**202 Accepted**). Autor sale de la sesión |
| `POST` | `/api/produccion/videos/:id/reintentar` | Todos | Reintenta un video en `error` reutilizando artefactos ya generados |
| `PATCH` | `/api/produccion/videos/:id/revision` | `admin`, `revisor` | `{ decision: "aprobado"|"rechazado", comentario }` |
| `GET` | `/api/produccion/videos/:id/archivo` | Todos | Descarga/streaming con soporte `Range` (`?tipo=audio|video&orientacion=`) |
| `GET` | `/media/:token` | Token temporal | Enlace firmado con expiración para que HeyGen/Shotstack descarguen artefactos |
