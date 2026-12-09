// ============================================================================
// src/middlewares/validar.middleware.js
// Validación centralizada de body y query con Zod.
// Errores de validación -> HTTP 400 con { ok: false, error, detalles }.
// ============================================================================

const { z } = require('zod');

const loginSchema = z.object({
  correo: z.string().trim().email('Correo electrónico inválido').transform((v) => v.toLowerCase()),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
});

const crearUsuarioSchema = z.object({
  nombre: z.string().trim().min(2, 'Nombre muy corto').max(120, 'Nombre demasiado largo'),
  correo: z.string().trim().email('Correo electrónico inválido').transform((v) => v.toLowerCase()),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(100),
  rol: z.string().trim().min(2).max(100).default('Productor de Contenidos'),
  rol_sistema: z.enum(['admin', 'productor', 'revisor']).default('productor'),
  area: z.string().trim().min(2).max(100).default('Academia Unidrogas'),
});

const cargarDocumentoSchema = z.object({
  titulo: z.string().trim().min(3, 'Título mínimo 3 caracteres').max(180),
  categoria: z.string().trim().min(2).max(80).default('General'),
  contenido: z.string().trim().min(25, 'El contenido debe tener al menos 25 caracteres').max(50000),
});

const consultarRagSchema = z.object({
  tema: z.string().trim().min(3, 'El tema debe tener al menos 3 caracteres').max(300),
  topK: z.coerce.number().int().min(1).max(10).default(3),
});

const fuenteVideoSchema = z.object({
  documentoId: z.coerce.number().int().positive(),
  fragmentoId: z.coerce.number().int().positive(),
  relevancia: z.coerce.number().min(0).max(1).default(0.5),
});

const acabadoSchema = z.object({
  filtroColor: z.enum(['calido', 'neutro', 'alto_contraste', 'ninguno']).default('calido'),
  posicionBanner: z.enum(['arriba', 'centro', 'abajo']).default('abajo'),
  subtitulos: z.boolean().default(true),
  textoBanner: z.string().trim().max(160).optional(),
  retrasoBannerSeg: z.coerce.number().min(0).max(30).default(2.5),
  formatoEntrega: z.enum(['capsula', 'microcurso', 'curso', 'sesion_vivo', 'guia']).default('capsula'),
  estiloNarrativo: z.enum(['presentador_caso', 'storytelling', 'motion_graphics', 'dramatizacion', 'documental']).default('presentador_caso'),
  posicionLeccion: z.enum(['primera', 'intermedia', 'ultima']).default('intermedia'),
  tipoBanner: z.enum(['v1', 'v2']).default('v1'),
  cortinilla: z.enum(['1', '2', '3']).default('1'),
  usarAvatarReal: z.boolean().default(false),
}).default({});

const crearVideoSchema = z.object({
  titulo: z.string().trim().min(3, 'Título mínimo 3 caracteres').max(150, 'Título máximo 150 caracteres'),
  curso: z.string().trim().max(120).default('Atención al cliente'),
  plantillaMarca: z.string().trim().max(120).default('Academia · Institucional'),
  indicaciones: z.string().trim().max(800).default(''),
  guardarBorrador: z.boolean().default(false),
  acabado: acabadoSchema,
  guion: z.string().trim().min(20, 'El guion debe tener entre 20 y 5000 caracteres').max(5000).optional(),
  usarRag: z.boolean().default(false),
  temaRag: z.string().trim().max(300).optional(),
  guionOrigen: z.enum(['rag', 'manual', 'rag_editado']).default('manual'),
  fuentes: z.array(fuenteVideoSchema).max(20).default([]),
  orientacion: z.enum(['horizontal', 'vertical', 'ambas']).default('horizontal'),
  voiceId: z.string().trim().min(3).max(80).optional(),
  avatarId: z.string().trim().min(3).max(100).optional(),
  estabilidad: z.coerce.number().min(0, 'Estabilidad entre 0 y 1').max(1, 'Estabilidad entre 0 y 1').default(0.6),
  velocidad: z.coerce.number().min(0.7, 'Velocidad entre 0.7 y 1.2').max(1.2, 'Velocidad entre 0.7 y 1.2').default(1.0),
});

const reRenderSchema = z.object({
  ajusteTexto: z.string().trim().max(500).default(''),
  acabado: z.object({
    filtroColor: z.enum(['calido', 'neutro', 'alto_contraste', 'ninguno']).optional(),
    posicionBanner: z.enum(['arriba', 'centro', 'abajo']).optional(),
    subtitulos: z.boolean().optional(),
    textoBanner: z.string().trim().max(160).optional(),
    retrasoBannerSeg: z.coerce.number().min(0).max(30).optional(),
    tipoBanner: z.enum(['v1', 'v2']).optional(),
    posicionLeccion: z.enum(['primera', 'intermedia', 'ultima']).optional(),
    cortinilla: z.enum(['1', '2', '3']).optional(),
  }).default({}),
});

const revisionVideoSchema = z.object({
  decision: z.enum(['aprobado', 'rechazado']),
  comentario: z.string().trim().max(500).default(''),
});

const paginacionQuerySchema = z.object({
  pagina: z.coerce.number().int().min(1).max(10000).default(1),
  limite: z.coerce.number().int().min(1, 'El límite debe ser entre 1 y 200').max(200, 'El límite debe ser entre 1 y 200').default(25),
  usuarioId: z.coerce.number().int().positive().optional(),
  estado: z.string().trim().max(40).optional(),
  busqueda: z.string().trim().max(120).optional(),
});

function validar(schema, fuente = 'body') {
  return (req, res, next) => {
    const resultado = schema.safeParse(req[fuente]);
    if (!resultado.success) {
      const detalles = resultado.error.issues.map((i) => ({
        campo: i.path.join('.') || fuente,
        mensaje: i.message,
      }));
      return res.status(400).json({
        ok: false,
        error: 'Datos de entrada inválidos.',
        detalles,
      });
    }
    req[fuente] = resultado.data;
    return next();
  };
}

module.exports = {
  validar,
  loginSchema,
  crearUsuarioSchema,
  cargarDocumentoSchema,
  consultarRagSchema,
  crearVideoSchema,
  reRenderSchema,
  revisionVideoSchema,
  paginacionQuerySchema,
};
