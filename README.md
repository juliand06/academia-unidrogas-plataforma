# Academia Unidrogas — Plataforma de Producción Audiovisual (v2.1)

Plataforma interna en **Node.js 22 + Express 4 + SQLite (`node:sqlite`) + RAG + React 18** con autenticación por roles, migraciones versionadas, pipeline asíncrono con compensación y flujo obligatorio de revisión clínica.

## Requisitos
- **Node.js >= 22**

## Instalación y puesta en marcha

### Windows (PowerShell)
```powershell
npm install
npm --prefix frontend install
npm run build:frontend
Copy-Item .env.example .env
npm run seed          # Crea cuentas demo: admin@academia.local / revisor@academia.local / productor@academia.local
npm start
```

### Linux / macOS
```bash
npm install
npm --prefix frontend install
npm run build:frontend
cp .env.example .env
npm run seed
npm start
```

## Comandos operativos
- `npm test` — Ejecuta las 5 suites de pruebas en un directorio temporal aislado.
- `npm run crear-admin -- "Nombre" "correo@unidrogas.com" "ClaveSegura123!"` — Crea o actualiza un administrador.
- `npm run backup` — Crea respaldo consistente en `database/backups/` mediante `VACUUM INTO` con rotación.
- `npm run dev:frontend` — Compila React automáticamente al guardar cambios.

## Documentación técnica
- [docs/API.md](docs/API.md) — Contrato completo de endpoints REST.
- [docs/ARQUITECTURA-Y-MODELADO.md](docs/ARQUITECTURA-Y-MODELADO.md) — Modelo ER, migraciones y flujo RAG.
