// Catálogo del plan de estudios: lo que la materia ES (se define una vez).
const { Schema, model } = require('mongoose');
const { urlSegura } = require('./urlSegura');

const materiaSchema = new Schema(
  {
    clave: { type: String, required: true, unique: true, uppercase: true, trim: true },
    nombre: { type: String, required: true, trim: true },
    nivel: { type: Number, required: true, min: 1, max: 6 },
    descripcion: String,
    imagen_url: { type: String, validate: urlSegura }, // portada de la tarjeta de materia (s3:… o URL)
    activa: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('Materia', materiaSchema, 'materias');
