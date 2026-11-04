// Lo que hace un alumno en una actividad: archivos (tarea) o respuestas (examen).
const { Schema, model, Types } = require('mongoose');
const { ESTADOS_ENTREGA } = require('../config/constantes');

const entregaSchema = new Schema(
  {
    actividad_id: { type: Types.ObjectId, ref: 'Actividad', required: true },
    alumno_id: { type: Types.ObjectId, ref: 'Alumno', required: true, index: true },
    curso_id: { type: Types.ObjectId, ref: 'Curso', required: true, index: true },
    intento: { type: Number, default: 1 },
    fecha_inicio: Date, // solo exámenes
    archivos: [{ _id: false, nombre: String, url: String, tamano: Number }],
    respuestas: [
      {
        _id: false,
        pregunta_id: { type: Types.ObjectId, required: true },
        respuesta: String,
        puntos_obtenidos: { type: Number, default: null },
        calificada_auto: { type: Boolean, default: false },
      },
    ],
    fecha_entrega: Date,
    a_tiempo: Boolean,
    puntos: { type: Number, default: null },
    rubrica: [{ _id: false, criterio: String, puntos: Number, maximo: Number }],
    comentarios: String,
    archivo_corregido_url: String,
    estado: { type: String, enum: ESTADOS_ENTREGA, default: 'entregada' },
    calificado_por: { type: Types.ObjectId, ref: 'Personal' },
    fecha_calificacion: Date,
  },
  { timestamps: true }
);

entregaSchema.index({ actividad_id: 1, alumno_id: 1, intento: 1 }, { unique: true });

module.exports = model('Entrega', entregaSchema, 'entregas');
