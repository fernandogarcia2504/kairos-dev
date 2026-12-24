// Generación automática de cargos (se corre desde src/jobs/cargos.job.js con cron).
const AppError = require('../utils/AppError');
const { Alumno, ConceptoPago, Cargo } = require('../models');
const bitacora = require('./bitacora.service');

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Crea la colegiatura del mes para cada estudiante activo. Es idempotente (índice único con clave_mes).
async function generarColegiaturas(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = fecha.getMonth();
  const clave_mes = `${anio}-${String(mes + 1).padStart(2, '0')}`;
  const conceptos = await ConceptoPago.find({ tipo: 'colegiatura', recurrente: true, activo: true });
  const estudiantes = await Alumno.find({ estado: 'estudiante' }).select('_id academico.periodo_actual_id');

  let creados = 0;
  for (const concepto of conceptos) {
    const vence = new Date(anio, mes, concepto.dia_vencimiento || 10, 23, 59);
    const docs = estudiantes.map((e) => ({
      alumno_id: e._id, concepto_id: concepto._id, clave_mes, origen: 'sistema',
      descripcion: `${concepto.nombre} ${MESES[mes]} ${anio}`,
      periodo_id: e.academico?.periodo_actual_id, monto: concepto.monto, fecha_vencimiento: vence,
    }));
    try {
      const r = await Cargo.insertMany(docs, { ordered: false });
      creados += r.length;
    } catch (e) {
      if (e.code !== 11000 && !e.writeErrors) throw e; // duplicados = ya existía ese mes
      creados += e.insertedDocs?.length ?? e.result?.insertedCount ?? 0;
    }
  }
  return { clave_mes, creados };
}

async function marcarVencidos() {
  const r = await Cargo.updateMany({ estado: 'pendiente', fecha_vencimiento: { $lt: new Date() } }, { $set: { estado: 'vencido' } });
  return { vencidos: r.modifiedCount };
}

async function cancelar(cargoId, motivo, user) {
  const cargo = await Cargo.findById(cargoId);
  if (!cargo) throw AppError.notFound('Cargo no encontrado');
  if (cargo.monto_pagado > 0) throw AppError.conflict('El cargo ya tiene pagos aplicados');
  // Un pago en línea a medias de este cargo se cancela en Stripe; si ya se está cobrando, no se cancela el cargo (R4)
  await require('./pago.service').cancelarIntentosVivos([cargo._id], 'El cargo fue cancelado');
  cargo.estado = 'cancelado';
  await cargo.save();
  await bitacora.registrar({ entidad: 'cargo', entidad_id: cargo._id, alumno_id: cargo.alumno_id, accion: 'cargo_cancelado', user, motivo });
  return cargo;
}

module.exports = { generarColegiaturas, marcarVencidos, cancelar };
