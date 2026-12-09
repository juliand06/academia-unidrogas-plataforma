require('dotenv').config();

// ============================================================================
// scripts/generar-video-unidomi-gratis.js
// Video 100% GRATIS de "Facturando con UNIDOMI" sin APIs externas:
//   1. Voz en español local (Windows TTS / Microsoft Helena) -> output/*.wav
//   2. Video 1080p local con Remotion (fondos, cortinillas, logos, música de assets/edicion-base/)
//   3. Output: output/facturando_con_unidomi_gratis.mp4
// ============================================================================

const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);
const OUT_DIR = path.join(__dirname, '..', 'output');
const REMOTION_DIR = path.join(__dirname, '..', 'remotion-studio');

const GUION_HABLADO = `
Hola, te doy la bienvenida a esta nueva formación sobre el Popup de Sucursales Asociadas y cómo se integra con UNIDOMI. Soy Camila Santos, gestora de aprendizaje E-Learning del área de aprendizaje y desarrollo, y voy a acompañarte en este recorrido.

Esta funcionalidad permitirá optimizar la gestión de productos entre puntos de venta, facilitar las entregas realizadas por domicilios y garantizar una correcta trazabilidad de las operaciones.

Los tres procesos fundamentales para la gestión operativa de nuestras sucursales son: primero, la facturación con solicitud de transferencia; segundo, el registro de consignaciones de efectivo; y tercero, las transferencias entre sucursales sin factura de domicilio asociada.

Veamos el primer proceso: la facturación con solicitud de transferencia. Se utiliza cuando el punto de venta no cuenta con disponibilidad inmediata del producto y requiere solicitarlo a otra sucursal para completar la venta.

Para iniciar, ingresa a la ruta Ventas, opción Factura uno. Registra la información de la venta y selecciona los productos requeridos por el cliente. Cuando el sistema identifique que el producto debe ser solicitado a otra sucursal, se habilitará el Popup de Sucursales Asociadas para gestionar la transferencia. Selecciona la sucursal correspondiente y genera la solicitud. De esta manera, la transferencia quedará vinculada a la factura y podrá ser visualizada posteriormente en UNIDOMI para su seguimiento.

Recuerda que la solicitud únicamente estará disponible para asignación al domiciliario una vez la sucursal receptora acepte la transferencia. Es importante verificar que la transferencia haya sido aceptada antes de coordinar la entrega al cliente.

Pasemos al segundo proceso: el registro de consignaciones de efectivo. Ingresa a la ruta Caja, opción Consignaciones treinta y uno. Selecciona Entrega de valor a consignar y registra la información correspondiente al efectivo recaudado. Recuerda que, para que la consignación quede correctamente asignada al domiciliario, este deberá registrar su cédula y su huella como confirmación de la entrega. Una vez validada la información, guarda el registro para completar la consignación.

Ahora el tercer proceso: las transferencias entre sucursales sin factura de domicilio asociada. Cuando la sucursal no cuente con stock del producto solicitado, desde la ruta Ventas, dirígete a la opción Facturar uno, sin anexar documento, vendedor ni domiciliario. Por su parte, la sucursal que sí cuenta con el stock disponible debe generar la transferencia desde la ruta Otros, opción Transferencia por productos cuarenta y siete.

Una vez generada, esta transferencia quedará disponible en UNIDOMI para su gestión y posterior asignación al domiciliario encargado de realizar el traslado entre sucursales.

Antes de ejecutar cualquiera de estos procesos, verifica siempre la información registrada en el sistema y sigue los pasos establecidos para asegurar la trazabilidad de cada operación.

Gracias por acompañarme. Espero sigas fortaleciendo tus conocimientos en Academia Unidrogas. ¡Nos vemos en una próxima formación!
`.trim();

function generarAudioLocalEspanol(texto, rutaWav) {
  const textoSeguro = texto.replace(/'/g, "''").replace(/\r?\n/g, ' ');
  const psScript = `
Add-Type -AssemblyName System.Speech;
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;
$helena = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'es*' } | Select-Object -First 1;
if ($helena) { $s.SelectVoice($helena.VoiceInfo.Name) } else { Write-Output 'Voz es-* no encontrada, usando voz predeterminada' }
$s.Rate = 0;
$s.SetOutputToWaveFile('${rutaWav.replace(/'/g, "''")}');
$s.Speak('${textoSeguro}');
$s.Dispose();
Write-Output 'Audio generado correctamente';
`;
  return execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript]);
}

async function renderizarConRemotion(rutaAudioWav, rutaMp4Salida) {
  const propsPath = path.join(REMOTION_DIR, 'public', '_renders', `props_unidomi_gratis_${Date.now()}.json`);

  const durSeg = Math.max(60, Math.round(GUION_HABLADO.length / 14));

  const props = {
    titulo: 'Facturando con UNIDOMI',
    curso: 'Academia Unidrogas · Formación en Salud',
    tagline: 'Aprender para crecer',
    creditoNombre: 'Camila Santos',
    creditoCargo: 'Gestora de aprendizaje E-Learning',
    textoPaso: 'Tres procesos clave: facturación con transferencia, consignaciones de efectivo y transferencias entre sucursales',
    avatarVideo: '',
    audioSolo: `_renders/${path.basename(rutaAudioWav)}`,
    duracionAvatarSeg: durSeg,
    incluirAviso: true,
    cortinilla: 'cortinilla-2.mp4',
    tipoBanner: 'v1',
    retrasoBannerSeg: 0.3,
    filtroColor: 'ninguno',
    mostrarSubtitulos: true,
    subtitulos: [
      { inicio: 0, fin: 6, texto: 'Popup de Sucursales Asociadas y UNIDOMI' },
      { inicio: 6, fin: 13, texto: 'Gestión de productos, domicilios y trazabilidad' },
      { inicio: 13, fin: 20, texto: 'Tres procesos clave de operación' },
      { inicio: 20, fin: 28, texto: 'Facturación con solicitud de transferencia' },
      { inicio: 28, fin: 36, texto: 'Ruta Ventas, opción Factura 1' },
      { inicio: 36, fin: 44, texto: 'Transferencia vinculada a la factura en UNIDOMI' },
      { inicio: 44, fin: 52, texto: 'Consignaciones de efectivo con cédula y huella' },
      { inicio: 52, fin: 60, texto: 'Transferencias entre sucursales sin factura de domicilio' },
      { inicio: 60, fin: durSeg, texto: 'Academia Unidrogas · Verifica siempre la información' },
    ],
  };

  await fs.mkdir(path.dirname(propsPath), { recursive: true });
  await fs.writeFile(propsPath, JSON.stringify(props, null, 2), 'utf-8');

  // Copiar el audio WAV a la carpeta pública de Remotion para que staticFile() lo encuentre
  const nombreAudio = path.basename(rutaAudioWav);
  const destinoAudio = path.join(REMOTION_DIR, 'public', '_renders', nombreAudio);
  await fs.copyFile(rutaAudioWav, destinoAudio);

  const fps = 30;
  const durAvatar = Math.max(4, durSeg);
  const avisoIni = 3.0;
  const avisoFin = 2.5;
  const totalSeg = 2.8 + avisoIni + 2.2 + durAvatar + avisoFin + 2.8;
  const durationInFrames = Math.ceil(totalSeg * fps);

  const nombreSalida = path.basename(rutaMp4Salida);

  console.log(`Renderizando con Remotion: ${durSeg}s de voz, ${durationInFrames} frames a 30fps...`);

  // Ejecutar remotion render con props
  const args = [
    'render',
    'src/index.ts',
    'CapsulaUnidrogas',
    rutaMp4Salida,
    `--props=${propsPath}`,
    `--duration-in-frames=${durationInFrames}`,
    '--fps=30',
    '--width=1920',
    '--height=1080',
  ];

  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd.exe' : 'npx';
  const finalArgs = isWin ? ['/c', 'npx', 'remotion', ...args] : args;

  const proc = require('child_process').spawn(cmd, finalArgs, {
    cwd: REMOTION_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    const txt = chunk.toString();
    stderr += txt;
    if (stderr.length > 6000) stderr = stderr.slice(-6000);
    // Mostrar progreso de Remotion en consola
    const lineas = txt.split('\n').filter(Boolean);
    for (const l of lineas) {
      if (l.includes('Frame') || l.includes('frame') || l.includes('%') || l.includes('Error') || l.includes('error')) {
        process.stdout.write(`[remotion] ${l.trim()}\n`);
      }
    }
  });

  await new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) return resolve();
      return reject(new Error(`Remotion finalizó con código ${code}: ${stderr.slice(-800)}`));
    });
  });

  // Limpiar temporales
  await fs.unlink(propsPath).catch(() => {});
  await fs.unlink(destinoAudio).catch(() => {});

  if (!(await fs.stat(rutaMp4Salida).then(() => true).catch(() => false))) {
    throw new Error('Remotion no generó el archivo MP4 final.');
  }

  const stat = await fs.stat(rutaMp4Salida);
  console.log(`MP4 generado: ${rutaMp4Salida} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const timestamp = Date.now();
  const rutaWav = path.join(OUT_DIR, `voz_unidomi_gratis_${timestamp}.wav`);
  const rutaMp4 = path.join(OUT_DIR, 'facturando_con_unidomi_gratis.mp4');

  console.log('=== VIDEO 100% GRATIS - FACTURANDO CON UNIDOMI ===');
  console.log('Sin ElevenLabs, sin HeyGen, sin Shotstack. $0 en créditos.');
  console.log('');

  // Paso 1: Voz local
  console.log('1) Generando voz en español con Windows TTS (Microsoft Helena)...');
  await generarAudioLocalEspanol(GUION_HABLADO, rutaWav);
  const statWav = await fs.stat(rutaWav);
  console.log(`   WAV generado: ${rutaWav} (${(statWav.size / 1024).toFixed(1)} KB, ${Math.round(GUION_HABLADO.length / 14)}s estimado)`);

  // Paso 2: Video 1080p con Remotion
  console.log('2) Renderizando video 1080p con Remotion (assets locales de EDICIÓN BASE)...');
  await renderizarConRemotion(rutaWav, rutaMp4);

  // Limpiar WAV intermedio
  await fs.unlink(rutaWav).catch(() => {});

  console.log('');
  console.log('=== VIDEO COMPLETADO ===');
  console.log(`Archivo final: ${rutaMp4}`);
  console.log(`Ruta absoluta: ${path.resolve(rutaMp4)}`);
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
