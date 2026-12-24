// Esquemas zod para los endpoints con reglas de negocio.
// Los CRUD simples se validan con el esquema de Mongoose + lista blanca de campos (crud.factory).
const { z } = require('zod');
const mongoose = require('mongoose');
const C = require('../config/constantes');

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'id inválido');
const fecha = z.coerce.date();
const idParam = z.object({ id: objectId });
// Archivo: referencia de S3 ("s3:clave") o URL externa (enlaces, YouTube, datos de prueba)
const refArchivo = z
  .string()
  .max(1024)
  .refine((v) => /^s3:[\w\-./]+$/.test(v) || /^https?:\/\/\S+$/.test(v), 'Debe ser un archivo subido (s3:…) o una URL');

// Archivo que sube un usuario (documentos, entregas, comprobantes, correcciones): solo S3, nunca una URL externa (R6)
const refS3 = z
  .string()
  .max(1024)
  .refine((v) => /^s3:[\w\-./]+$/.test(v), 'Debe ser un archivo subido a la plataforma');

const auth = {
  login: z.object({ usuario: z.string().trim().min(1).max(120), password: z.string().min(1).max(200) }),
  cambiarPassword: z.object({
    actual: z.string().min(1),
    nueva: z
      .string()
      .min(10, 'Mínimo 10 caracteres')
      .max(200)
      .regex(/[A-Za-z]/, 'Debe incluir letras')
      .regex(/\d/, 'Debe incluir números'),
  }),
};

const domicilio = z.object({
  codigo_postal: z.string().regex(/^\d{5}$/, 'Código postal de 5 dígitos').optional(),
  ciudad: z.string().max(100).optional(),
  municipio: z.string().max(100).optional(),
  colonia: z.string().max(100).optional(),
  calle: z.string().max(150).optional(),
  numero_exterior: z.string().max(20).optional(),
  numero_interior: z.string().max(20).optional(),
});

const aspirante = {
  landing: z.object({
    nombre_completo: z.string().trim().min(3).max(150),
    telefono: z.string().trim().regex(/^\+?\d[\d\s-]{8,15}$/, 'Teléfono inválido'),
    email: z.string().email().optional(),
    nivel_solicitado: z.coerce.number().int().min(1).max(6).optional(), // RN11: el servidor siempre usa 1
    // RNF2: aviso de privacidad aceptado al registrarse
    acepto_privacidad: z.literal(true, { errorMap: () => ({ message: 'Debes aceptar el aviso de privacidad' }) }),
  }),
  enviar: z.object({ acepto_condiciones: z.boolean().optional() }),
  // RF07: clave de un estado asignable a mano, o "automatico" para volver al estado que dictan los documentos
  cambiarEstado: z.object({ estado: z.string().trim().min(1).max(40), motivo: z.string().trim().min(3).max(300) }),
  datos: z.object({
    nombre_completo: z.string().trim().min(3).max(150).optional(),
    expediente: z
      .object({
        fecha_nacimiento: fecha.optional(),
        sexo: z.enum(['hombre', 'mujer']).optional(),
        lugar_nacimiento: z.string().max(100).optional(),
        domicilio: domicilio.optional(),
      })
      .optional(),
    medios_contacto: z.object({ telefono: z.string().max(20).optional(), email: z.string().email().optional() }).optional(),
    contacto_emergencia: z
      .object({ nombre_completo: z.string().max(150).optional(), parentesco: z.string().max(50).optional(), celular: z.string().max(20).optional() })
      .optional(),
  }),
  documentoParams: z.object({ tipo: z.enum(C.TIPOS_DOCUMENTO) }),
  adminDocumentoParams: z.object({ id: objectId, tipo: z.enum(C.TIPOS_DOCUMENTO) }),
  subirDocumento: z.object({ url: refS3 }),
  revisarDocumento: z
    .object({
      estado: z.enum(['aceptado', 'rechazado']),
      motivo_rechazo: z.string().trim().max(200).optional(), // RN05: solo espacios = sin motivo
      mensaje_para_aspirante: z.string().max(500).optional(),
      dias_correccion: z.coerce.number().int().min(0).max(30).optional(), // 0 = no se permite volver a subirlo
    })
    .refine((d) => d.estado === 'aceptado' || d.motivo_rechazo, { message: 'Indica el motivo del rechazo', path: ['motivo_rechazo'] }),
  aceptar: z.object({ grupo_id: objectId, fecha_inicio: fecha.optional(), fecha_vencimiento_inscripcion: fecha.optional() }),
  rechazar: z.object({ motivo: z.string().trim().min(3).max(300) }),
};

const colorEstado = z.enum(['neutro', 'info', 'advertencia', 'exito', 'peligro']);
const estadoAdmision = {
  claveParam: z.object({ clave: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/, 'clave inválida') }),
  crear: z.object({
    clave: z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9_]{1,39}$/, 'Solo minúsculas, números y guion bajo'),
    nombre: z.string().trim().min(2).max(60),
    descripcion: z.string().trim().max(300).optional(),
    mensaje_aspirante: z.string().trim().max(500).optional(),
    color: colorEstado.optional(),
    orden: z.coerce.number().int().min(0).max(1000).optional(),
  }),
  actualizar: z.object({
    nombre: z.string().trim().min(2).max(60).optional(),
    descripcion: z.string().trim().max(300).optional(),
    mensaje_aspirante: z.string().trim().max(500).optional(),
    color: colorEstado.optional(),
    orden: z.coerce.number().int().min(0).max(1000).optional(),
    activo: z.boolean().optional(),
  }),
};

// RF19 / HU23
const movimiento = {
  crear: z
    .object({
      tipo: z.enum(['baja_temporal', 'baja_definitiva', 'reingreso', 'reincorporacion']),
      motivo: z.string().trim().min(3).max(300),
      grupo_id: objectId.optional(), // reingreso / reincorporación: grupo al que regresa
    }),
  cambiarGrupo: z.object({ grupo_id: objectId, motivo: z.string().trim().min(3, 'Escribe el motivo').max(300), conservar_calificaciones: z.boolean().optional() }),
  asignarGrupo: z.object({ alumno_ids: z.array(objectId).min(1, 'Elige al menos un estudiante').max(100) }),
  egreso: z.object({ observaciones: z.string().trim().max(500).optional(), fecha: fecha.optional() }),
};

// RF10 / RN04
const reinscripcion = {
  solicitar: z.object({ periodo_destino_id: objectId, comentario: z.string().trim().max(500).optional() }),
  revisar: z
    .object({ decision: z.enum(['aprobar', 'rechazar']), motivo: z.string().trim().max(300).optional() })
    .refine((d) => d.decision === 'aprobar' || (d.motivo && d.motivo.length >= 3), { message: 'Indica el motivo del rechazo', path: ['motivo'] }),
  registrar: z.object({ grupo_id: objectId }),
};

const personal = {
  crear: z.object({
    nombre_completo: z.string().trim().min(3).max(150),
    email: z.string().email(),
    rol: z.enum(C.ROLES_PERSONAL),
    telefono: z.string().max(20).optional(),
  }),
};

const montoPositivo = z.coerce.number().positive();
const pago = {
  manual: z.object({
    alumno_id: objectId,
    cargos: z.array(z.object({ cargo_id: objectId, monto_aplicado: montoPositivo })).min(1),
    metodo: z.enum(['transferencia', 'efectivo']),
    monto: montoPositivo,
    referencia: z.string().max(100).optional(),
    comprobante_url: refS3.optional(),
    fecha_pago: fecha.optional(),
  }),
  rechazar: z.object({ motivo: z.string().trim().min(3).max(300) }),
  checkout: z.object({ cargo_ids: z.array(objectId).min(1).max(20) }),
  cancelarCargo: z.object({ motivo: z.string().trim().min(3).max(300) }),
};

const entrega = {
  tarea: z.object({
    archivos: z.array(z.object({ nombre: z.string().max(200), url: refS3, tamano: z.number().optional() })).min(1).max(10),
  }),
  examen: z.object({
    respuestas: z.array(z.object({ pregunta_id: objectId, respuesta: z.string().max(10000).nullable() })).max(200),
  }),
  calificar: z.object({
    puntos: z.coerce.number().min(0).optional(),
    respuestas: z.array(z.object({ pregunta_id: objectId, puntos_obtenidos: z.coerce.number().min(0) })).optional(),
    rubrica: z.array(z.object({ criterio: z.string(), puntos: z.number().min(0), maximo: z.number().min(0) })).optional(),
    comentarios: z.string().max(2000).optional(),
    archivo_corregido_url: refS3.optional(),
  }),
};

const escolar = {
  corteParams: z.object({ id: objectId, corte: z.enum(C.CORTES) }),
  ajustarCalificacion: z.object({ calificacion: z.coerce.number().min(0).max(10) }),
  pasarLista: z.object({
    fecha: fecha,
    registros: z.array(z.object({ alumno_id: objectId, estado: z.enum(C.ESTADOS_ASISTENCIA) })).min(1),
  }),
  inscribir: z.object({ alumno_ids: z.array(objectId).min(1).max(200) }),
  mover: z
    .object({
      alumno_ids: z.array(objectId).min(1),
      alcance: z.enum(['curso', 'grupo']),
      curso_origen_id: objectId.optional(),
      destino_id: objectId,
      conservar_calificaciones: z.boolean().default(true),
      motivo: z.string().trim().min(3).max(300),
    })
    .refine((d) => d.alcance === 'grupo' || d.curso_origen_id, { message: 'curso_origen_id es obligatorio', path: ['curso_origen_id'] }),
  material: z.object({
    unidad: z.coerce.number().int().optional(),
    tipo: z.enum(['video', 'documento', 'presentacion', 'enlace']),
    titulo: z.string().min(1).max(200),
    descripcion: z.string().max(1000).optional(),
    url: refArchivo,
    duracion: z.string().optional(),
    tamano: z.string().optional(),
    permitir_descarga: z.boolean().optional(),
    cuenta_para_avance: z.boolean().optional(),
    estado: z.enum(['borrador', 'programado', 'publicado']).optional(),
    fecha_publicacion: fecha.optional(),
  }),
  materialParams: z.object({ id: objectId, materialId: objectId }),
  alumnoCursoParams: z.object({ id: objectId, alumnoId: objectId }),
  materialVisto: z.object({ porcentaje_visto: z.coerce.number().min(0).max(100) }),
  cursoParams: z.object({ cursoId: objectId }),
  materialVistoParams: z.object({ cursoId: objectId, materialId: objectId }),
};

const archivo = {
  subir: z.object({
    proposito: z.enum(['documento', 'comprobante', 'entrega', 'corregido', 'apoyo', 'material', 'aviso', 'portada']),
    ref: z.string().max(60).optional().default(''),
    nombre: z.string().min(1).max(200),
    tamano: z.coerce.number().int().positive(),
  }),
  url: z.object({ ref: refArchivo, descargar: z.enum(['true', 'false']).optional(), nombre: z.string().max(200).optional() }),
};

module.exports = { objectId, idParam, refArchivo, refS3, archivo, auth, aspirante, estadoAdmision, movimiento, reinscripcion, personal, pago, entrega, escolar };
