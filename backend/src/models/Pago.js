// El dinero que ENTRA. Un pago puede cubrir varios cargos.
const { Schema, model, Types } = require('mongoose');
const { METODOS_PAGO, ESTADOS_PAGO } = require('../config/constantes');

const pagoSchema = new Schema(
  {
    alumno_id: { type: Types.ObjectId, ref: 'Alumno', required: true, index: true },
    cargos: [
      {
        _id: false,
        cargo_id: { type: Types.ObjectId, ref: 'Cargo', required: true },
        monto_aplicado: { type: Number, required: true, min: 0.01 },
      },
    ],
    metodo: { type: String, enum: METODOS_PAGO, required: true },
    monto: { type: Number, required: true, min: 0.01 },
    fecha_pago: { type: Date, default: Date.now },
    referencia: String,
    comprobante_url: String,
    pasarela: {
      proveedor: String,
      id_transaccion: { type: String, index: true, sparse: true },
      estado: String,
    },
    estado: { type: String, enum: ESTADOS_PAGO, default: 'pendiente', index: true },
    registrado_por: {
      tipo: { type: String, enum: ['alumno', 'personal', 'sistema'] },
      id: Types.ObjectId,
    },
    validado_por: { type: Types.ObjectId, ref: 'Personal' }, // null + estado validado en línea = sistema
    fecha_validacion: Date,
    motivo_rechazo: String,
    folio_recibo: String,
  },
  { timestamps: true }
);

module.exports = model('Pago', pagoSchema, 'pagos');
