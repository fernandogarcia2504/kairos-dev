// Catálogo configurable de estados del proceso de admisión (RF07).
// - Los estados del SISTEMA (registrada, en_revision, con_observaciones, lista, en_espera, aceptada, rechazada)
//   siempre existen; aquí solo se guardan sus textos personalizados (nombre, mensaje, color, orden).
//   No se pueden borrar ni desactivar porque el flujo depende de ellos.
// - Los estados PERSONALIZADOS (sistema=false) los crea Control Escolar (p. ej. "Entrevista pendiente")
//   y se asignan a mano a un aspirante, igual que "en espera".
const { Schema, model } = require('mongoose');

const estadoAdmisionSchema = new Schema(
  {
    clave: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z][a-z0-9_]{1,39}$/ },
    nombre: { type: String, required: true, trim: true, maxlength: 60 },
    descripcion: { type: String, trim: true, maxlength: 300 }, // para el personal
    mensaje_aspirante: { type: String, trim: true, maxlength: 500 }, // lo que ve el aspirante
    color: { type: String, enum: ['neutro', 'info', 'advertencia', 'exito', 'peligro'], default: 'neutro' },
    orden: { type: Number, default: 100 },
    sistema: { type: Boolean, default: false },
    activo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('EstadoAdmision', estadoAdmisionSchema, 'estados_admision');
