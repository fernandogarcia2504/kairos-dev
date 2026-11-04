// Portal de administración (subdominio admin.). Admin y docente comparten modelo y se distinguen por `rol`.
// Las materias de un docente NO se guardan aquí: se consultan (Curso.find({ docente_id })).
const { Schema, model } = require('mongoose');
const { ROLES_PERSONAL } = require('../config/constantes');

const personalSchema = new Schema(
  {
    nombre_completo: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true, select: false },
    debe_cambiar_password: { type: Boolean, default: true },
    telefono: String,
    rol: { type: String, enum: ROLES_PERSONAL, required: true },
    activo: { type: Boolean, default: true },
    ultimo_acceso: Date,
    token_version: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

module.exports = model('Personal', personalSchema, 'personal');
