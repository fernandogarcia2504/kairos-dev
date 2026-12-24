const { Schema, model, Types } = require('mongoose');
const { ALCANCES_AVISO, SITUACIONES_AVISO } = require('../config/constantes');
const { urlSegura } = require('./urlSegura');

const avisoSchema = new Schema(
  {
    titulo: { type: String, required: true, trim: true },
    mensaje: { type: String, required: true },
    adjuntos: [{ _id: false, nombre: String, url: { type: String, validate: urlSegura } }],
    imagen_url: { type: String, validate: urlSegura }, // imagen grande del aviso (s3:avisos/… o URL)
    destinatarios: {
      alcance: { type: String, enum: ALCANCES_AVISO, required: true },
      ids: [Types.ObjectId], // periodos, grupos o cursos; vacío si el alcance es general
      niveles: [{ type: Number, min: 1, max: 6 }], // alcance "semestre"
      situaciones: [{ type: String, enum: SITUACIONES_AVISO }], // alcance "situacion"
    },
    prioridad: { type: String, enum: ['alta', 'media', 'informativo'], default: 'informativo' },
    estado: { type: String, enum: ['borrador', 'programado', 'publicado', 'vencido'], default: 'borrador' },
    fecha_publicacion: Date,
    fecha_limite: Date,
    autor_id: { type: Types.ObjectId, ref: 'Personal', required: true },
    autor_rol: { type: String, enum: ['admin', 'docente'], required: true },
    // Reacción "Enterado" de los alumnos. La lista no se manda nunca; solo el total y si YO ya reaccioné.
    enterados: { type: [{ type: Types.ObjectId, ref: 'Alumno' }], select: false, default: [] },
    total_enterados: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

avisoSchema.index({ estado: 1, fecha_publicacion: -1 });

module.exports = model('Aviso', avisoSchema, 'avisos');
