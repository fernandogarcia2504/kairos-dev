// Catálogo de lo que se cobra y su precio base.
const { Schema, model } = require('mongoose');

const conceptoPagoSchema = new Schema(
  {
    nombre: { type: String, required: true, trim: true },
    tipo: { type: String, enum: ['inscripcion', 'colegiatura', 'otro'], required: true },
    monto: { type: Number, required: true, min: 0 },
    recurrente: { type: Boolean, default: false },
    num_mensualidades: Number,
    dia_vencimiento: { type: Number, min: 1, max: 28 },
    activo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('ConceptoPago', conceptoPagoSchema, 'conceptos_pago');
