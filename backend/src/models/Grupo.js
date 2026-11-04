// Alumnos que llevan las mismas materias en un periodo (1A, 3B…).
// Los lugares ocupados se cuentan (Alumno con academico.grupo_actual_id), no se guardan.
const { Schema, model, Types } = require('mongoose');

const grupoSchema = new Schema(
  {
    nombre: { type: String, required: true, trim: true, uppercase: true },
    nivel: { type: Number, required: true, min: 1, max: 6 },
    periodo_id: { type: Types.ObjectId, ref: 'Periodo', required: true },
    cupo_maximo: { type: Number, required: true, min: 1 },
    docente_titular_id: { type: Types.ObjectId, ref: 'Personal' },
  },
  { timestamps: true }
);

grupoSchema.index({ periodo_id: 1, nombre: 1 }, { unique: true });

module.exports = model('Grupo', grupoSchema, 'grupos');
