// ============================================================================
// frontend/build.mjs
// Compila React 18 (.jsx), CSS y fuentes locales (.woff2) hacia ../public/assets
// usando esbuild-wasm (cero binarios nativos y cero dependencias de CDN).
// ============================================================================

import fs from 'node:fs/promises';
import path from 'node:path';
import * as esbuild from 'esbuild-wasm';

const OUT_DIR = path.resolve('../public');
const esWatch = process.argv.includes('--watch');

const opciones = {
  entryPoints: ['src/main.jsx'],
  bundle: true,
  minify: !esWatch,
  sourcemap: esWatch,
  jsx: 'automatic',
  outfile: path.join(OUT_DIR, 'assets', 'app.js'),
  publicPath: '/assets',
  loader: {
    '.js': 'jsx',
    '.jsx': 'jsx',
    '.css': 'css',
    '.woff': 'file',
    '.woff2': 'file',
  },
  define: { 'process.env.NODE_ENV': esWatch ? '"development"' : '"production"' },
};

async function copiarHtml() {
  await fs.mkdir(path.join(OUT_DIR, 'assets'), { recursive: true });
  await fs.copyFile('index.html', path.join(OUT_DIR, 'index.html'));
}

await copiarHtml();

if (esWatch) {
  const ctx = await esbuild.context(opciones);
  await ctx.watch();
  console.log('Modo observación React activo...');
} else {
  const res = await esbuild.build(opciones);
  const stat = await fs.stat(path.join(OUT_DIR, 'assets', 'app.js'));
  console.log(`Frontend React compilado en ../public/ (app.js: ${(stat.size / 1024).toFixed(1)} KB)`);
  void res;
}
