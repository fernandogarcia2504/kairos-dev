// Pagos: en línea (pasarela + webhook), transferencia (admin registra y valida) y efectivo (admin registra validado).
const mongoose = require('mongoose');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { Cargo, Pago, siguiente } = require('../models');
const bitacora = require('./bitacora.service');
const { asegurarRefEnPrefijo } = require('./archivo.service');

let stripe = null;
if (env.STRIPE_SECRET_KEY) stripe = require('stripe')(env.STRIPE_SECRET_KEY);

const saldo = (c) => Math.max(0, c.monto - (c.descuento || 0) - (c.monto_pagado || 0));
const redondear2 = (n) => Math.round(n * 100) / 100;

// Estado del cargo según lo pagado y la fecha. `hayPorValidar`: si existe un pago en revisión.
function estadoCargo(cargo, hayPorValidar = false) {
  if (cargo.estado === 'cancelado') return 'cancelado';
  if (saldo(cargo) <= 0) return 'pagado';
  if (hayPorValidar) return 'por_validar';
  return cargo.fecha_vencimiento < new Date() ? 'vencido' : 'pendiente';
}

// Revisa que los cargos sean del alumno, estén abiertos y que los montos cuadren.
async function validarCargos(alumnoId, aplicaciones, monto, session) {
  if (!aplicaciones?.length) throw AppError.badRequest('Indica qué cargos se están pagando');
  const ids = aplicaciones.map((a) => a.cargo_id);
  const cargos = await Cargo.find({ _id: { $in: ids }, alumno_id: alumnoId }).session(session);
  if (cargos.length !== new Set(ids.map(String)).size) throw AppError.badRequest('Algún cargo no existe o no es de este alumno');

  const porId = new Map(cargos.map((c) => [String(c._id), c]));
  let total = 0;
  for (const a of aplicaciones) {
    const c = porId.get(String(a.cargo_id));
    if (['pagado', 'cancelado'].includes(c.estado)) throw AppError.conflict(`El cargo "${c.descripcion}" ya está ${c.estado}`);
    if (a.monto_aplicado > saldo(c) + 0.001) throw AppError.badRequest(`El monto para "${c.descripcion}" excede su saldo (${saldo(c)})`);
    total += a.monto_aplicado;
  }
  if (Math.abs(redondear2(total) - redondear2(monto)) > 0.001) {
    throw AppError.badRequest(`La suma aplicada (${redondear2(total)}) no coincide con el monto del pago (${monto})`);
  }
  return cargos;
}

// Aplica un pago VALIDADO a sus cargos. Nunca deja un cargo pagado de más ni aplica a uno cancelado:
// lo que sobre (p. ej. un cobro en línea que llegó después de un pago manual) queda en bitácora
// como `pago_excedente` para reembolsarlo o aplicarlo a mano (R4).
async function aplicarPago(pago, session) {
  for (const a of pago.cargos) {
    const cargo = await Cargo.findById(a.cargo_id).session(session);
    const aplicable = cargo.estado === 'cancelado' ? 0 : Math.min(a.monto_aplicado, saldo(cargo));
    const excedente = redondear2(a.monto_aplicado - aplicable);
    if (excedente > 0.001) {
      await bitacora.registrar(
        {
          entidad: 'pago', entidad_id: pago._id, alumno_id: pago.alumno_id, accion: 'pago_excedente', user: null,
          descripcion: `$${excedente} de más en "${cargo.descripcion}"${cargo.estado === 'cancelado' ? ' (cargo cancelado)' : ''}: reembolsar o aplicar a otro cargo`,
        },
        session
      );
      console.error(`[pagos] excedente de $${excedente} en el pago ${pago._id}`);
    }
    if (cargo.estado === 'cancelado') continue;
    cargo.monto_pagado = redondear2((cargo.monto_pagado || 0) + aplicable);
    const otrosPorValidar = await Pago.exists({ _id: { $ne: pago._id }, estado: 'por_validar', 'cargos.cargo_id': cargo._id }).session(session);
    cargo.estado = estadoCargo(cargo, Boolean(otrosPorValidar));
    await cargo.save({ session });
  }
}

// Regresa los cargos a su estado normal (al rechazar o fallar un pago).
async function liberarCargos(pago, session) {
  for (const a of pago.cargos) {
    const cargo = await Cargo.findById(a.cargo_id).session(session);
    const otrosPorValidar = await Pago.exists({ _id: { $ne: pago._id }, estado: 'por_validar', 'cargos.cargo_id': cargo._id }).session(session);
    cargo.estado = estadoCargo(cargo, Boolean(otrosPorValidar));
    await cargo.save({ session });
  }
}

async function folioRecibo(session) {
  return `R-${new Date().getFullYear()}-${String(await siguiente(`recibo-${new Date().getFullYear()}`, session)).padStart(5, '0')}`;
}

// Admin registra una transferencia (queda por validar) o un pago en efectivo (queda validado).
async function registrarManual(datos, user) {
  if (datos.comprobante_url) asegurarRefEnPrefijo(datos.comprobante_url, `comprobantes/${datos.alumno_id}/`);
  // Un pago en línea a medias de los mismos cargos se cancela antes: si no, se cobraría dos veces (R4)
  await cancelarIntentosVivos(datos.cargos.map((c) => c.cargo_id), 'Reemplazado por un pago registrado en caja');
  let pago;
  await mongoose.connection.transaction(async (session) => {
    await validarCargos(datos.alumno_id, datos.cargos, datos.monto, session);
    const esEfectivo = datos.metodo === 'efectivo';
    [pago] = await Pago.create(
      [{
        ...datos,
        estado: esEfectivo ? 'validado' : 'por_validar',
        registrado_por: { tipo: 'personal', id: user._id },
        ...(esEfectivo && { validado_por: user._id, fecha_validacion: new Date(), folio_recibo: await folioRecibo(session) }),
      }],
      { session }
    );
    if (esEfectivo) await aplicarPago(pago, session);
    else await Cargo.updateMany({ _id: { $in: datos.cargos.map((c) => c.cargo_id) } }, { $set: { estado: 'por_validar' } }, { session });

    await bitacora.registrar(
      { entidad: 'pago', entidad_id: pago._id, alumno_id: pago.alumno_id, accion: esEfectivo ? 'pago_efectivo' : 'pago_registrado', descripcion: `${datos.metodo} · $${datos.monto}`, user },
      session
    );
  });
  return pago;
}

async function validar(pagoId, user) {
  let pago;
  await mongoose.connection.transaction(async (session) => {
    pago = await Pago.findById(pagoId).session(session);
    if (!pago) throw AppError.notFound('Pago no encontrado');
    if (pago.estado !== 'por_validar') throw AppError.conflict(`El pago está ${pago.estado}`);
    pago.estado = 'validado';
    pago.validado_por = user?._id;
    pago.fecha_validacion = new Date();
    pago.folio_recibo = await folioRecibo(session);
    await pago.save({ session });
    await aplicarPago(pago, session);
    await bitacora.registrar({ entidad: 'pago', entidad_id: pago._id, alumno_id: pago.alumno_id, accion: 'pago_validado', descripcion: `$${pago.monto}`, user }, session);
  });
  return pago;
}

async function rechazar(pagoId, motivo, user) {
  let pago;
  await mongoose.connection.transaction(async (session) => {
    pago = await Pago.findById(pagoId).session(session);
    if (!pago) throw AppError.notFound('Pago no encontrado');
    if (!['por_validar', 'pendiente'].includes(pago.estado)) throw AppError.conflict(`El pago está ${pago.estado}`);
    pago.estado = 'rechazado';
    pago.motivo_rechazo = motivo;
    await pago.save({ session });
    await liberarCargos(pago, session);
    await bitacora.registrar({ entidad: 'pago', entidad_id: pago._id, alumno_id: pago.alumno_id, accion: 'pago_rechazado', user, motivo }, session);
  });
  return pago;
}

// ---------- EN LÍNEA ----------
// El alumno elige cargos; el monto lo calcula el SERVIDOR (nunca se confía en el monto que mande el front).
// Antes de abrir un checkout, registrar un pago manual o cancelar un cargo, se cancelan en Stripe los
// intentos que aún se pueden cobrar para esos cargos: los pendientes (doble clic, otra pestaña, modal cerrado)
// y también los que fallaron, porque un PaymentIntent rechazado por el banco se puede volver a cobrar (R4).
// Si Stripe no deja cancelarlo (ya se está procesando o se cobró), la operación no sigue.
const ESTADOS_FINALES_STRIPE = ['canceled', 'succeeded'];
async function cancelarIntentosVivos(cargoIds, motivo = 'Reemplazado por un nuevo intento de pago') {
  const vivos = await Pago.find({
    metodo: 'en_linea',
    estado: { $in: ['pendiente', 'rechazado'] },
    'pasarela.estado': { $nin: ESTADOS_FINALES_STRIPE },
    'cargos.cargo_id': { $in: cargoIds },
  });
  for (const p of vivos) {
    if (p.pasarela?.id_transaccion) {
      if (!stripe) throw new AppError(503, 'Hay un pago en línea abierto y Stripe no está configurado para cancelarlo');
      try {
        await stripe.paymentIntents.cancel(p.pasarela.id_transaccion);
      } catch (err) {
        if (err?.code !== 'payment_intent_unexpected_state' || !/canceled/.test(err?.message || '')) {
          throw AppError.conflict('Ya hay un pago en línea en proceso para este concepto. Espera unos minutos y revisa el estado de cuenta.');
        }
      }
    }
    if (p.estado === 'pendiente') {
      p.estado = 'rechazado';
      p.motivo_rechazo = motivo;
    }
    p.pasarela.estado = 'canceled';
    await p.save();
  }
}

async function crearCheckout(alumnoId, cargoIds) {
  if (!stripe) throw new AppError(503, 'Pagos en línea no configurados');
  const cargos = await Cargo.find({ _id: { $in: cargoIds }, alumno_id: alumnoId, estado: { $in: ['pendiente', 'vencido'] } });
  if (!cargos.length || cargos.length !== new Set(cargoIds.map(String)).size) throw AppError.badRequest('Cargos inválidos o ya pagados');
  await cancelarIntentosVivos(cargos.map((c) => c._id));

  const aplicaciones = cargos.map((c) => ({ cargo_id: c._id, monto_aplicado: saldo(c) }));
  const monto = redondear2(aplicaciones.reduce((s, a) => s + a.monto_aplicado, 0));
  const pago = await Pago.create({
    alumno_id: alumnoId, cargos: aplicaciones, metodo: 'en_linea', monto, estado: 'pendiente',
    registrado_por: { tipo: 'alumno', id: alumnoId }, pasarela: { proveedor: 'stripe' },
  });
  let intent;
  try {
    intent = await stripe.paymentIntents.create(
      { amount: Math.round(monto * 100), currency: 'mxn', metadata: { pago_id: String(pago._id), alumno_id: String(alumnoId) } },
      { idempotencyKey: `checkout-${pago._id}` } // un reintento de red no crea un segundo PaymentIntent
    );
  } catch (err) {
    await pago.deleteOne(); // sin PaymentIntent no hay nada que cobrar: no dejar un pago huérfano
    throw err;
  }
  pago.pasarela.id_transaccion = intent.id;
  pago.pasarela.estado = intent.status;
  await pago.save();
  return { pago_id: pago._id, monto, client_secret: intent.client_secret };
}

// Lo llama Stripe. La firma se verifica con el body crudo; solo así se confía en el evento.
async function procesarWebhook(rawBody, firma) {
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) throw new AppError(503, 'Webhook no configurado');
  let evento;
  try {
    evento = stripe.webhooks.constructEvent(rawBody, firma, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw AppError.badRequest('Firma de webhook inválida');
  }
  const intent = evento.data.object;
  const pago = await Pago.findOne({ 'pasarela.id_transaccion': intent.id });
  if (!pago) return; // no es nuestro

  if (evento.type === 'payment_intent.succeeded') {
    // Un intento rechazado por el banco puede cobrarse después en el mismo PaymentIntent:
    // ese dinero sí entró, así que se aplica. Validado = ya procesado (Stripe reintenta eventos).
    const recuperado = pago.estado === 'rechazado';
    if (!['pendiente', 'rechazado'].includes(pago.estado)) return;
    if (Math.round(pago.monto * 100) !== intent.amount_received) {
      console.error(`[webhook] monto no coincide en pago ${pago._id}`);
      await bitacora.registrar({
        entidad: 'pago', entidad_id: pago._id, alumno_id: pago.alumno_id, accion: 'webhook_monto_no_coincide', user: null,
        descripcion: `Esperado ${Math.round(pago.monto * 100)} centavos, cobrado ${intent.amount_received}`,
      });
      return;
    }
    pago.estado = 'por_validar'; // paso intermedio para reutilizar `validar`
    pago.motivo_rechazo = undefined;
    pago.pasarela.estado = intent.status;
    await pago.save();
    await validar(pago._id, null); // validado_por = null → lo validó el sistema
    if (recuperado) {
      await bitacora.registrar({ entidad: 'pago', entidad_id: pago._id, alumno_id: pago.alumno_id, accion: 'pago_recuperado', user: null, descripcion: 'Cobro exitoso después de un rechazo' });
    }
  } else if (evento.type === 'payment_intent.payment_failed') {
    if (pago.estado !== 'pendiente') return;
    await rechazar(pago._id, intent.last_payment_error?.message || 'Pago rechazado por el banco', null);
  }
}

module.exports = { saldo, estadoCargo, registrarManual, validar, rechazar, crearCheckout, procesarWebhook, cancelarIntentosVivos };
