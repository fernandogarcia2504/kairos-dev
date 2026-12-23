// Portal de alumnos (subdominio alumnos.). Aspirante y estudiante son el MISMO documento:
// al aceptar solo cambia `estado`, se asigna `matricula`, se actualiza `acceso` y se llena `academico`.
const { Schema, model, Types } = require('mongoose');
const C = require('../config/constantes');
const { calcularEdad } = require('../utils/helpers');

const documentoSchema = new Schema(
  {
    tipo: { type: String, enum: C.TIPOS_DOCUMENTO, required: true },
    url: String,
    estado: { type: String, enum: C.ESTADOS_DOCUMENTO, default: 'pendiente' },
    motivo_rechazo: String,
    mensaje_para_aspirante: String,
    fecha_limite_correccion: Date,
    revisado_por: { type: Types.ObjectId, ref: 'Personal' },
    fecha_revision: Date,
    fecha_subida: Date,
  },
  { _id: false }
);

const alumnoSchema = new Schema(
  {
    estado: { type: String, enum: C.ESTADOS_ALUMNO, default: 'aspirante', index: true },
    folio: { type: String, required: true, unique: true },
    matricula: { type: String, unique: true, sparse: true }, // se asigna al aceptar; nunca se cambia (lo controla el servicio)

    nombre_completo: { type: String, required: true, trim: true },
    edad: Number, // se recalcula al guardar a partir de expediente.fecha_nacimiento

    expediente: {
      fecha_nacimiento: Date,
      sexo: { type: String, enum: ['hombre', 'mujer'] },
      lugar_nacimiento: String,
      domicilio: {
        codigo_postal: String,
        ciudad: String,
        municipio: String,
        colonia: String,
        calle: String,
        numero_exterior: String,
        numero_interior: String,
      },
    },
    medios_contacto: {
      telefono: String,
      email: { type: String, lowercase: true, trim: true },
    },
    contacto_emergencia: {
      nombre_completo: String,
      parentesco: String,
      celular: String,
    },

    documentos: [documentoSchema],

    // Aviso de privacidad aceptado al registrarse desde la landing (RNF2, LFPDPPP).
    privacidad: {
      version: String,
      fecha_aceptacion: Date,
      ip: String,
    },

    solicitud: {
      nivel_solicitado: Number,
      // Clave de un estado de admisión: los del sistema (constantes) o uno configurable (colección estados_admision).
      // Se valida en services/estadosAdmision.service.js, no con enum, porque el catálogo es configurable (RF07).
      estado: { type: String, default: 'registrada', trim: true },
      fecha_envio: Date,
      aceptado_por: { type: Types.ObjectId, ref: 'Personal' },
      fecha_aceptacion: Date,
      motivo_rechazo: String,
      fecha_rechazo: Date,
      // Motivo del último cambio manual de estado (en espera o estado configurable)
      motivo_estado: String,
      // Condiciones de inscripción aceptadas por el aspirante (HU05)
      condiciones: {
        version: String,
        fecha_aceptacion: Date,
        ip: String,
      },
    },

    academico: {
      nivel_actual: Number,
      grupo_actual_id: { type: Types.ObjectId, ref: 'Grupo', index: true },
      periodo_actual_id: { type: Types.ObjectId, ref: 'Periodo' },
      periodo_ingreso_id: { type: Types.ObjectId, ref: 'Periodo' }, // para el segmento "nuevo ingreso" (RF16)
      fecha_ingreso: Date,
      nivel_ingreso: Number,
    },

    // Bajas, reingresos, reincorporaciones y egreso (RF19, HU23). No se borran: forman parte del expediente (RF11).
    movimientos: [
      {
        _id: false,
        tipo: { type: String, enum: C.TIPOS_MOVIMIENTO, required: true },
        estado_anterior: String,
        estado_nuevo: String,
        motivo: String,
        fecha: { type: Date, default: Date.now },
        grupo_id: { type: Types.ObjectId, ref: 'Grupo' },
        registrado_por: { type: Types.ObjectId, ref: 'Personal' },
      },
    ],

    egreso: {
      fecha: Date,
      registrado_por: { type: Types.ObjectId, ref: 'Personal' },
      observaciones: String,
    },

    acceso: {
      username: { type: String, trim: true },
      password_hash: { type: String, select: false },
      debe_cambiar_password: { type: Boolean, default: true },
      activo: { type: Boolean, default: false },
      clave_expira_en: Date, // solo aspirantes
      ultimo_acceso: Date,
      token_version: { type: Number, default: 0, select: false }, // al incrementarse invalida todas las sesiones
    },
  },
  { timestamps: true }
);

alumnoSchema.index({ 'acceso.username': 1 }, { unique: true, sparse: true });
alumnoSchema.index({ nombre_completo: 'text', matricula: 'text', folio: 'text' });

alumnoSchema.pre('save', function () {
  if (this.isModified('expediente.fecha_nacimiento')) {
    this.edad = calcularEdad(this.expediente?.fecha_nacimiento);
  }
});

module.exports = model('Alumno', alumnoSchema, 'alumnos');
