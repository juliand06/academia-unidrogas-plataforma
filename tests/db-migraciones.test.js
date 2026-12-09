// tests/db-migraciones.test.js
// Verifica que ejecutarMigraciones migre una base heredada v2.0 sin perder registros.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { ejecutarMigraciones } = require('../src/config/migrator');

describe('Migraciones versionadas de SQLite', () => {
  it('Migra una base heredada con renders separados por coma hacia video_renders sin pérdida', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        correo TEXT NOT NULL UNIQUE,
        rol TEXT NOT NULL DEFAULT 'Productor',
        area TEXT NOT NULL DEFAULT 'Academia',
        activo INTEGER NOT NULL DEFAULT 1,
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE documentos_rag (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        categoria TEXT NOT NULL,
        contenido TEXT NOT NULL,
        creado_por INTEGER,
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE fragmentos_rag (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        documento_id INTEGER NOT NULL,
        indice_fragmento INTEGER NOT NULL,
        contenido TEXT NOT NULL,
        terminos_json TEXT NOT NULL
      );
      CREATE TABLE videos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL UNIQUE,
        titulo TEXT NOT NULL,
        guion TEXT NOT NULL,
        usado_rag INTEGER NOT NULL DEFAULT 0,
        fuentes_rag_json TEXT NOT NULL DEFAULT '[]',
        orientacion TEXT NOT NULL DEFAULT 'ambas',
        voz_id TEXT NOT NULL,
        avatar_id TEXT NOT NULL,
        estabilidad REAL NOT NULL DEFAULT 0.6,
        velocidad REAL NOT NULL DEFAULT 1.0,
        archivo_audio TEXT,
        archivo_video_heygen TEXT,
        archivo_video_final TEXT,
        caracteres_elevenlabs INTEGER NOT NULL DEFAULT 0,
        creditos_heygen INTEGER NOT NULL DEFAULT 0,
        renders_shotstack INTEGER NOT NULL DEFAULT 0,
        duracion_estimada_seg REAL NOT NULL DEFAULT 0,
        modo TEXT NOT NULL DEFAULT 'simulacion',
        estado TEXT NOT NULL DEFAULT 'completado',
        creado_por INTEGER NOT NULL,
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE auditoria_acciones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id INTEGER,
        accion TEXT NOT NULL,
        entidad TEXT NOT NULL,
        entidad_id TEXT,
        detalle_json TEXT NOT NULL DEFAULT '{}',
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO usuarios (nombre, correo) VALUES ('Usuario Legado', 'legado@test.local');
      INSERT INTO documentos_rag (titulo, categoria, contenido, creado_por)
        VALUES ('Manual Legado', 'General', 'Contenido de prueba para migración de hash.', 1);
      INSERT INTO videos (job_id, titulo, guion, orientacion, voz_id, avatar_id, archivo_video_heygen, archivo_video_final, estado, creado_por)
        VALUES ('VID-LEG-1', 'Video Legado', 'Guion de prueba legado', 'ambas', 'v1', 'a1', 'hg_h.mp4, hg_v.mp4', 'fin_h.mp4, fin_v.mp4', 'completado', 1);
    `);

    const aplicadas = ejecutarMigraciones(db);
    assert.ok(aplicadas.length >= 2);

    const video = db.prepare('SELECT * FROM videos WHERE job_id = ?').get('VID-LEG-1');
    assert.equal(video.estado, 'en_revision');

    const renders = db.prepare('SELECT * FROM video_renders WHERE video_id = ? ORDER BY orientacion').all(video.id);
    assert.equal(renders.length, 2);
    assert.equal(renders[0].archivo_final, 'fin_h.mp4');
    assert.equal(renders[1].archivo_final, 'fin_v.mp4');

    const doc = db.prepare('SELECT hash_contenido, version FROM documentos_rag WHERE id = 1').get();
    assert.ok(doc.hash_contenido && doc.hash_contenido.length === 64);
    assert.equal(doc.version, 1);

    db.close();
  });
});
