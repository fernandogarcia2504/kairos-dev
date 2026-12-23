// Solicitud de reinscripción de un estudiante al siguiente periodo (RF10, RN04, HU11, HU20).
// Flujo: solicitada (estudiante) → aprobada / rechazada (Control Escolar) → registrada (se asigna grupo e inscribe).
const { Schema, model, Types } = require('mongoose');
const { ESTADOS_REINSCRIPCION } = require('../config/constantes');

const reinscripcionSchema = new Schema(
  {
    alumno_id: { type: Types.ObjectId, ref: 'Alumno', required: true, index: true },
    periodo_origen_id: { type: Types.ObjectId, ref: 'Periodo' },
    periodo_destino_id: { type: Types.ObjectId, ref: 'Periodo', required: true },
    nivel_origen: Number,
    nivel_destino: Number,
    estado: { type: String, enum: ESTADOS_REINSCRIPCION, default: 'solicitada', index: true },
    // Resultado de las condiciones de RN04 al momento de solicitar / revisar / registrar
    verificacion: {
      cumple: Boolean,
      adeudos_vencidos: Number,
      monto_adeudo_vencido: Number,
      materias_cursando: Number,
      materias_reprobadas: Number,
      max_reprobadas: Number,
      motivos: [String],
      fecha: Date,
    },
    comentario_alumno: { type: String, maxlength: 500 },
    motivo_rechazo: String,
    revisado_por: { type: Types.ObjectId, ref: 'Personal' },
    fecha_revision: Date,
    grupo_id: { type: Types.ObjectId, ref: 'Grupo' },
    registrado_por: { type: Types.ObjectId, ref: 'Personal' },
    fecha_registro: Date,
  },
  { timestamps: true }
);

// Una sola reinscripción viva por alumno y periodo destino.
reinscripcionSchema.index(
  { alumno_id: 1, periodo_destino_id: 1 },
  { unique: true, partialFilterExpression: { estado: { $in: ['solicitada', 'aprobada', 'registrada'] } } }
);

module.exports = model('Reinscripcion', reinscripcionSchema, 'reinscripciones');
