// Rastro de cambios. Solo se escribe desde el backend; nunca se edita ni se borra (no hay rutas para eso).
const { Schema, model, Types } = require('mongoose');

const bitacoraSchema = new Schema(
  {
    entidad: { type: String, required: true }, // alumno, documento, pago, inscripcion, curso…
    entidad_id: { type: Types.ObjectId, required: true },
    alumno_id: { type: Types.ObjectId, ref: 'Alumno', index: true },
    accion: { type: String, required: true }, // documento_rechazado, aspirante_aceptado, pago_validado…
    descripcion: String,
    actor: {
      tipo: { type: String, enum: ['alumno', 'personal', 'sistema'], required: true },
      id: Types.ObjectId,
      rol: String,
    },
    cambios: { antes: Schema.Types.Mixed, despues: Schema.Types.Mixed },
    motivo: String,
    fecha: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

bitacoraSchema.index({ entidad: 1, entidad_id: 1, fecha: -1 });

module.exports = model('Bitacora', bitacoraSchema, 'bitacora');
