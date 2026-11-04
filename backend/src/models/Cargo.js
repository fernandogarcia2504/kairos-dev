// Lo que el alumno DEBE. Lo crea el sistema (inscripción, colegiaturas) o el admin (cobros extra).
const { Schema, model, Types } = require('mongoose');
const { ESTADOS_CARGO } = require('../config/constantes');

const cargoSchema = new Schema(
  {
    alumno_id: { type: Types.ObjectId, ref: 'Alumno', required: true, index: true },
    concepto_id: { type: Types.ObjectId, ref: 'ConceptoPago', required: true },
    descripcion: { type: String, required: true }, // Ej. Colegiatura noviembre · mensualidad 3 de 10
    periodo_id: { type: Types.ObjectId, ref: 'Periodo' },
    clave_mes: String, // "2026-11" para colegiaturas: evita generar dos veces el mismo mes
    monto: { type: Number, required: true, min: 0 }, // copiado del concepto al crear
    descuento: { type: Number, default: 0, min: 0 },
    monto_pagado: { type: Number, default: 0, min: 0 }, // suma de pagos VALIDADOS
    fecha_vencimiento: { type: Date, required: true },
    estado: { type: String, enum: ESTADOS_CARGO, default: 'pendiente', index: true },
    origen: { type: String, enum: ['sistema', 'admin'], required: true },
    creado_por: { type: Types.ObjectId, ref: 'Personal' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

cargoSchema.virtual('saldo').get(function () {
  return Math.max(0, this.monto - (this.descuento || 0) - (this.monto_pagado || 0));
});

cargoSchema.index(
  { alumno_id: 1, concepto_id: 1, clave_mes: 1 },
  { unique: true, partialFilterExpression: { clave_mes: { $type: 'string' } } }
);

module.exports = model('Cargo', cargoSchema, 'cargos');
