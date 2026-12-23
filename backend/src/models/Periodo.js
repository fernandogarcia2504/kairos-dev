const { Schema, model } = require('mongoose');

const periodoSchema = new Schema(
  {
    nombre: { type: String, required: true, trim: true }, // Ej. 1.er semestre · Ago 2026–Ene 2027
    ciclo: { type: String, required: true }, // Ej. 2026–2027
    fecha_inicio: { type: Date, required: true },
    fecha_fin: { type: Date, required: true },
    estado: { type: String, enum: ['planeado', 'activo', 'cerrado'], default: 'planeado' },
  },
  { timestamps: true }
);

module.exports = model('Periodo', periodoSchema, 'periodos');
