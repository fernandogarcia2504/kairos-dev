// Tareas y exámenes en una sola colección (discriminator `tipo`).
// Que sea parcial o final lo marca `corte`, no `tipo`.
const { Schema, model, Types } = require('mongoose');
const { urlSegura } = require('./urlSegura');
const C = require('../config/constantes');

const actividadSchema = new Schema(
  {
    curso_id: { type: Types.ObjectId, ref: 'Curso', required: true, index: true },
    titulo: { type: String, required: true, trim: true },
    instrucciones: String,
    material_apoyo: [{ _id: false, nombre: String, url: { type: String, validate: urlSegura } }],
    unidad: Number,
    corte: { type: String, enum: C.CORTES, required: true },
    categoria_ponderacion: { type: String, enum: C.CATEGORIAS_PONDERACION, required: true },
    valor_puntos: { type: Number, required: true, min: 0 },
    fecha_apertura: { type: Date, required: true },
    fecha_limite: { type: Date, required: true },
    estado: { type: String, enum: ['borrador', 'publicada'], default: 'borrador' },
    creado_por: { type: Types.ObjectId, ref: 'Personal' },
  },
  {
    discriminatorKey: 'tipo',
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Estado calculado por fechas: borrador · programada · abierta · cerrada
actividadSchema.virtual('estado_actual').get(function () {
  if (this.estado === 'borrador') return 'borrador';
  const ahora = new Date();
  if (ahora < this.fecha_apertura) return 'programada';
  if (ahora <= this.fecha_limite) return 'abierta';
  return 'cerrada';
});

actividadSchema.pre('validate', function () {
  if (this.fecha_apertura && this.fecha_limite && this.fecha_limite <= this.fecha_apertura) {
    this.invalidate('fecha_limite', 'La fecha límite debe ser posterior a la apertura');
  }
});

const Actividad = model('Actividad', actividadSchema, 'actividades');

const Tarea = Actividad.discriminator(
  'tarea',
  new Schema({
    formatos_permitidos: { type: [String], default: ['cualquiera'] },
    aceptar_tardias: { type: Boolean, default: false },
  })
);

const preguntaSchema = new Schema({
  tipo: { type: String, enum: C.TIPOS_PREGUNTA, required: true },
  enunciado: { type: String, required: true },
  imagen_url: { type: String, validate: urlSegura }, // imagen opcional de la pregunta (s3:cursos/<id>/apoyo/… o URL)
  opciones: [String],
  // Nunca se manda al alumno. Para opción múltiple: el texto exacto de la opción correcta.
  respuesta_correcta: { type: String, select: false },
  puntos: { type: Number, required: true, min: 0 },
});

const Examen = Actividad.discriminator(
  'examen',
  new Schema({
    config_examen: {
      duracion_min: { type: Number, required: true, min: 1 },
      intentos: { type: Number, default: 1, min: 1 },
      mezclar_preguntas: { type: Boolean, default: false },
      mostrar_resultados_al_cerrar: { type: Boolean, default: true },
      permitir_regresar: { type: Boolean, default: true },
    },
    preguntas: [preguntaSchema],
  })
);

module.exports = { Actividad, Tarea, Examen };
