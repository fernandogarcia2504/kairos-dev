// El alumno dentro de un curso: calificación por corte, asistencia y avance.
// El kárdex = inscripciones de periodos cerrados.
const { Schema, model, Types } = require('mongoose');
const C = require('../config/constantes');

const inscripcionSchema = new Schema(
  {
    alumno_id: { type: Types.ObjectId, ref: 'Alumno', required: true },
    curso_id: { type: Types.ObjectId, ref: 'Curso', required: true, index: true },
    periodo_id: { type: Types.ObjectId, ref: 'Periodo', required: true },
    estado: { type: String, enum: C.ESTADOS_INSCRIPCION, default: 'cursando' },

    calificaciones: [
      {
        _id: false,
        corte: { type: String, enum: C.CORTES, required: true },
        calificacion: { type: Number, default: null },
        editada_manual: { type: Boolean, default: false },
        estado: { type: String, enum: ['borrador', 'publicada'], default: 'borrador' },
        publicada_por: { type: Types.ObjectId, ref: 'Personal' },
        fecha_publicacion: Date,
      },
    ],
    calificacion_final: { type: Number, default: null },
    extraordinario: { calificacion: Number, fecha: Date },

    asistencias: [{ _id: false, fecha: Date, estado: { type: String, enum: C.ESTADOS_ASISTENCIA } }],
    avance_material: [{ _id: false, material_id: Types.ObjectId, fecha: Date, porcentaje_visto: Number }],

    // Valores precalculados para tablas y alertas (los mantiene calificacion.service)
    resumen: {
      promedio_actual: { type: Number, default: null },
      porcentaje_asistencia: { type: Number, default: null },
      entregas_hechas: { type: Number, default: 0 },
      entregas_total: { type: Number, default: 0 },
      riesgo: { type: String, enum: ['regular', 'en_riesgo'], default: 'regular' },
    },
    observaciones: String,
  },
  { timestamps: true }
);

inscripcionSchema.index({ alumno_id: 1, curso_id: 1 }, { unique: true });

module.exports = model('Inscripcion', inscripcionSchema, 'inscripciones');
