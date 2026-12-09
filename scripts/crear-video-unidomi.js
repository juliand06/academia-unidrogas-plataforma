require('dotenv').config();

// ============================================================================
// Script: crear-video-unidomi.js
// Crea un video de prueba usando el guion de "Facturando con UNIDOMI" y ejecuta
// todo el pipeline: ElevenLabs (audio) -> HeyGen (avatar) -> Remotion (edicion 1080p).
//
// Uso: node scripts/crear-video-unidomi.js
//
// IMPORTANTE: MODO_SIMULACION=false -> llamadas REALES a APIs externas.
// Consumira creditos de ElevenLabs, HeyGen y Shotstack/Remotion.
// ============================================================================

const { cargarEntorno } = require('../src/config/env');
const videoModel = require('../src/models/video.model');
const pipelineService = require('../src/services/pipeline.service');

const env = cargarEntorno();
console.log('Modo simulacion:', env.modoSimulacion);
console.log('Motor render:', env.motorRender);
console.log('Output dir:', env.outputDir);

// Guion de UNIDOMI con etiquetas del parser oficial (guion-etiquetas.service.js)
const guion = `
[CORTINILLA_ENTRADA]

[BANNER: "Facturando con UNIDOMI - Academia Unidrogas"]

[CREDITO: Camila Santos|Gestora de aprendizaje E-Learning]

[AVATAR] Hola, te doy la bienvenida a esta formacion sobre el nuevo Popup de Sucursales Asociadas y como se integra con UNIDOMI. Soy Camila Santos, gestora de aprendizaje E-Learning del area de aprendizaje y desarrollo.

[TEXTO: "Tres procesos clave: facturacion con transferencia, consignaciones de efectivo y transferencias entre sucursales"]

[AVATAR] Esta funcionalidad permitira optimizar la gestion de productos entre puntos de venta, facilitar las entregas realizadas por domicilios y garantizar una correcta trazabilidad de las operaciones.

[AVATAR] El primer proceso es la facturacion con solicitud de transferencia. Se utiliza cuando el punto de venta no cuenta con disponibilidad inmediata del producto y requiere solicitarlo a otra sucursal para completar la venta.

[TEXTO: "Ruta: Ventas > Factura (1)"]

[AVATAR] Ingresa a la ruta Ventas, opcion Factura. Registra la informacion de la venta y selecciona los productos requeridos por el cliente. Cuando el sistema identifique que el producto debe ser solicitado a otra sucursal, se habilitara el Popup de Sucursales Asociadas. Selecciona la sucursal correspondiente y genera la solicitud.

[AVATAR] La transferencia queda vinculada a la factura y puede ser visualizada posteriormente en UNIDOMI para su seguimiento. La solicitud estara disponible para asignacion al domiciliario una vez la sucursal receptora acepte la transferencia.

[AVATAR] El segundo proceso es el registro de consignaciones de efectivo. Ingresa a la ruta Caja, opcion Consignaciones (31). Selecciona Entrega de valor a consignar y registra la informacion del efectivo recaudado. El domiciliario debe registrar su cedula y su huella como confirmacion de la entrega.

[TEXTO: "Confirmacion: cedula y huella del domiciliario"]

[AVATAR] Una vez validada la informacion, guarda el registro para completar la consignacion. Esto garantiza la trazabilidad del efectivo entregado y evita inconsistencias en el proceso.

[AVATAR] El tercer proceso son las transferencias entre sucursales sin factura de domicilio asociada. Cuando la sucursal no cuente con stock del producto, genera la solicitud desde la ruta Ventas, opcion Facturar (1), sin anexar documento, vendedor ni domiciliario.

[TEXTO: "Ruta: Otros > Transferencia por productos (47)"]

[AVATAR] La sucursal que cuenta con el stock disponible debe generar la transferencia desde la ruta Otros, opcion Transferencia por productos (47). Una vez generada, esta transferencia estara disponible en UNIDOMI para su gestion y posterior asignacion al domiciliario.

[AVATAR] Antes de ejecutar cualquiera de estos procesos, verifica siempre la informacion registrada en el sistema y sigue los pasos establecidos para asegurar la trazabilidad de cada operacion.

[CORTINILLA_SALIDA]
`.trim();

(async () => {
  try {
    const video = videoModel.crearEnCola({
      titulo: 'Facturando con UNIDOMI - Prueba de Automatizacion',
      curso: 'Academia Unidrogas',
      plantillaMarca: 'Academia · Institucional',
      indicaciones: 'Video de prueba generado desde guion de Facturando con UNIDOMI para validar el pipeline ElevenLabs -> HeyGen -> Remotion.',
      acabado: {
        filtroColor: 'calido',
        posicionBanner: 'abajo',
        subtitulos: true,
        textoBanner: 'Facturando con UNIDOMI',
        retrasoBannerSeg: 2.5,
        formatoEntrega: 'capsula',
        estiloNarrativo: 'presentador_caso',
        posicionLeccion: 'primera',
        tipoBanner: 'v1',
        cortinilla: '2',
        usarAvatarReal: true,
      },
      segundosAvatar: 0,
      estadoInicial: 'en_cola',
      guion,
      guionOrigen: 'manual',
      fuentesValidadas: [],
      orientacion: 'horizontal',
      vozId: env.elevenlabsVoiceId,
      avatarId: 'Kristin_public_2_20240108',
      estabilidad: 0.6,
      velocidad: 1.0,
      modo: env.modoSimulacion ? 'simulacion' : 'real',
      creadoPor: 9, // Productor de Contenidos
    });

    console.log('\nVideo creado:');
    console.log('  ID:', video.id);
    console.log('  Job ID:', video.job_id);
    console.log('  Estado:', video.estado);
    console.log('  Titulo:', video.titulo);
    console.log('  Orientacion:', video.orientacion);
    console.log('  Voz:', video.voz_id);
    console.log('  Avatar:', video.avatar_id);
    console.log('  Modo:', video.modo);

    if (!env.modoSimulacion) {
      console.log('\nEncolando video para ejecucion del pipeline...');
      pipelineService.encolarVideo(video.id);

      // Esperar hasta 10 minutos a que el video termine
      console.log('Esperando a que el pipeline termine (timeout 10 min)...');
      const resultado = await pipelineService.esperarVideo(video.id, 600000);

      console.log('\nResultado final:');
      console.log('  Estado:', resultado.estado);
      console.log('  Archivo audio:', resultado.archivo_audio);
      console.log('  Archivo video final:', resultado.archivo_video_final);
      console.log('  Duracion estimada:', resultado.duracion_estimada_seg, 'seg');
      if (resultado.error_mensaje) {
        console.log('  Error:', resultado.error_mensaje);
      }
    }

    console.log('\nListo. Puedes consultar el estado en: GET /api/videos/' + video.id);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
})();
