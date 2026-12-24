// Pagos en línea con Stripe (modo prueba simulado: ninguna llamada sale a internet).
const h = require('./helpers'); // primero: fija el entorno de prueba
const stripe = require('./setup/stripe-falso'); // antes de cargar la app
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const request = require('supertest');
const app = require('../src/app');
const { Cargo, Pago, Bitacora } = require('../src/models');

function webhook(ev) {
  const payload = JSON.stringify(ev);
  return request(app).post('/webhooks/stripe').set('stripe-signature', stripe.firmar(payload)).set('Content-Type', 'application/json').send(payload);
}
const evento = (type, intent) => ({ id: `evt_${crypto.randomBytes(5).toString('hex')}`, type, data: { object: intent } });
const exito = (pago, centavos) => evento('payment_intent.succeeded', { id: pago.pasarela.id_transaccion, amount_received: centavos, status: 'succeeded' });

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

async function estudianteConCargo(monto = 1000) {
  const est = await h.crearEstudiante();
  const cargo = await h.crearCargo(est._id, { monto });
  const { agent } = await h.alumnoConSesion(app, est);
  return { est, cargo, agent };
}

async function checkout(agent, cargo) {
  const r = await agent.post('/alumnos/pagos/checkout').send({ cargo_ids: [String(cargo._id)] });
  return { r, pago: r.body.pago_id ? await Pago.findById(r.body.pago_id) : null };
}

describe('RF18 / RNF4: checkout en línea', () => {
  test('RF18 RNF4: el monto lo calcula el servidor a partir del saldo y no se guardan datos de tarjeta', async () => {
    const { cargo, agent } = await estudianteConCargo(1234.5);
    const r = await agent.post('/alumnos/pagos/checkout').send({ cargo_ids: [String(cargo._id)], monto: 1 });
    assert.equal(r.status, 201);
    assert.equal(r.body.monto, 1234.5);
    const llamada = stripe.estado.llamadas.at(-1);
    assert.equal(llamada.amount, 123450);
    assert.equal(llamada.currency, 'mxn');
    const pago = await Pago.findById(r.body.pago_id).lean();
    assert.equal(pago.estado, 'pendiente');
    assert.doesNotMatch(JSON.stringify(pago), /card|tarjeta|4242/i);
  });

  test('RN10: no se puede pagar un cargo de otro alumno', async () => {
    const { agent } = await estudianteConCargo();
    const otro = await h.crearEstudiante();
    const ajeno = await h.crearCargo(otro._id);
    const r = await agent.post('/alumnos/pagos/checkout').send({ cargo_ids: [String(ajeno._id)] });
    assert.equal(r.status, 400);
  });

  test('RF18: un cargo pagado no se puede volver a cobrar', async () => {
    const { cargo, agent } = await estudianteConCargo();
    await Cargo.updateOne({ _id: cargo._id }, { estado: 'pagado', monto_pagado: 1000 });
    const { r } = await checkout(agent, cargo);
    assert.equal(r.status, 400);
  });

  test('RF18: un segundo checkout del mismo cargo cancela el intento anterior en Stripe (evita cobro doble)', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago: p1 } = await checkout(agent, cargo);
    const { r: r2 } = await checkout(agent, cargo);
    assert.equal(r2.status, 201);
    assert.ok(stripe.estado.canceladas.includes(p1.pasarela.id_transaccion));
    const viejo = await Pago.findById(p1._id);
    assert.equal(viejo.estado, 'rechazado');
    assert.equal(await Pago.countDocuments({ estado: 'pendiente', 'cargos.cargo_id': cargo._id }), 1);
  });

  test('RF18: si Stripe no deja cancelar el intento anterior (en proceso), no se abre otro', async () => {
    const { cargo, agent } = await estudianteConCargo();
    await checkout(agent, cargo);
    stripe.estado.cancelarFalla = true;
    try {
      const { r } = await checkout(agent, cargo);
      assert.equal(r.status, 409);
    } finally {
      stripe.estado.cancelarFalla = false;
    }
  });
});

describe('RN07: el estado del pago solo cambia por el webhook firmado', () => {
  test('RN07: sin firma válida se rechaza y el pago sigue pendiente', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const payload = JSON.stringify(exito(pago, 100000));
    const r = await request(app).post('/webhooks/stripe').set('stripe-signature', 't=1,v1=falsa').set('Content-Type', 'application/json').send(payload);
    assert.equal(r.status, 400);
    assert.equal((await Pago.findById(pago._id)).estado, 'pendiente');
  });

  test('RN07 RF18: payment_intent.succeeded valida el pago, emite folio y salda el cargo', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const r = await webhook(exito(pago, 100000));
    assert.equal(r.status, 200);
    const despues = await Pago.findById(pago._id);
    assert.equal(despues.estado, 'validado');
    assert.match(despues.folio_recibo, /^R-\d{4}-\d{5}$/);
    const c = await Cargo.findById(cargo._id);
    assert.equal(c.estado, 'pagado');
    assert.equal(c.monto_pagado, 1000);
    assert.ok(await Bitacora.exists({ entidad: 'pago', entidad_id: pago._id, accion: 'pago_validado' }));
  });

  test('RN07: si el monto cobrado no coincide, el pago no se valida y queda en bitácora', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const r = await webhook(exito(pago, 100));
    assert.equal(r.status, 200);
    assert.equal((await Pago.findById(pago._id)).estado, 'pendiente');
    assert.equal((await Cargo.findById(cargo._id)).monto_pagado, 0);
    assert.ok(await Bitacora.exists({ entidad: 'pago', entidad_id: pago._id, accion: 'webhook_monto_no_coincide' }));
  });

  test('RN07: payment_intent.payment_failed rechaza el pago y deja el cargo pendiente', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    await webhook(evento('payment_intent.payment_failed', { id: pago.pasarela.id_transaccion, status: 'requires_payment_method', last_payment_error: { message: 'Tarjeta declinada' } }));
    const despues = await Pago.findById(pago._id);
    assert.equal(despues.estado, 'rechazado');
    assert.equal(despues.motivo_rechazo, 'Tarjeta declinada');
    assert.equal((await Cargo.findById(cargo._id)).estado, 'pendiente');
    // Después de un rechazo, el alumno puede intentar de nuevo.
    const { r } = await checkout(agent, cargo);
    assert.equal(r.status, 201);
  });

  test('RN07: un éxito que llega después de un rechazo del mismo PaymentIntent sí se aplica (no se pierde el cobro)', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    await webhook(evento('payment_intent.payment_failed', { id: pago.pasarela.id_transaccion, status: 'requires_payment_method', last_payment_error: { message: 'Fondos insuficientes' } }));
    await webhook(exito(pago, 100000));
    assert.equal((await Pago.findById(pago._id)).estado, 'validado');
    assert.equal((await Cargo.findById(cargo._id)).monto_pagado, 1000);
  });
});

describe('RNF7: webhooks repetidos no duplican efectos', () => {
  test('RNF7: el mismo evento succeeded entregado dos veces aplica el pago una sola vez', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const ev = exito(pago, 100000);
    await webhook(ev);
    const r2 = await webhook(ev);
    assert.equal(r2.status, 200);
    assert.equal((await Cargo.findById(cargo._id)).monto_pagado, 1000);
    assert.equal(await Bitacora.countDocuments({ accion: 'pago_validado' }), 1);
  });

  test('RNF7: el mismo succeeded entregado dos veces al mismo tiempo aplica el pago una sola vez', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const ev = exito(pago, 100000);
    const rs = await Promise.all([webhook(ev), webhook(ev), webhook(ev)]);
    // Si alguno responde error, Stripe lo reintenta y el reintento ya no tiene efecto
    for (const r of rs) assert.ok([200, 409].includes(r.status), `status ${r.status}`);
    await webhook(ev); // reintento
    assert.equal((await Cargo.findById(cargo._id)).monto_pagado, 1000);
    assert.equal((await Pago.findById(pago._id)).estado, 'validado');
    assert.equal(await Bitacora.countDocuments({ accion: 'pago_validado' }), 1);
  });

  test('RNF7: un evento de un PaymentIntent desconocido se ignora sin error', async () => {
    const r = await webhook(evento('payment_intent.succeeded', { id: 'pi_test_desconocido', amount_received: 100, status: 'succeeded' }));
    assert.equal(r.status, 200);
  });
});

describe('R4 RF18: nunca dos cobros vivos para el mismo cargo ni pagos de más', () => {
  test('RF18: el PaymentIntent se crea con llave de idempotencia', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    assert.equal(stripe.estado.llamadas.at(-1)._opciones.idempotencyKey, `checkout-${pago._id}`);
  });

  test('R4: un intento que falló (aún cobrable en Stripe) se cancela al abrir otro checkout', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    await webhook(evento('payment_intent.payment_failed', { id: pago.pasarela.id_transaccion, status: 'requires_payment_method', last_payment_error: { message: 'Fondos insuficientes' } }));
    assert.equal((await Pago.findById(pago._id)).estado, 'rechazado');
    const { r } = await checkout(agent, cargo);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.ok(stripe.estado.canceladas.includes(pago.pasarela.id_transaccion));
    assert.equal((await Pago.findById(pago._id)).pasarela.estado, 'canceled');
  });

  test('R4: registrar un pago en caja cancela el intento en línea del mismo cargo', async () => {
    const { est, cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post('/admin/pagos').send({ alumno_id: String(est._id), cargos: [{ cargo_id: String(cargo._id), monto_aplicado: 1000 }], metodo: 'efectivo', monto: 1000 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.ok(stripe.estado.canceladas.includes(pago.pasarela.id_transaccion));
    assert.equal((await Pago.findById(pago._id)).estado, 'rechazado');
  });

  test('R4: si el intento en línea ya se está cobrando, no se registra el pago en caja ni se cancela el cargo', async () => {
    const { est, cargo, agent } = await estudianteConCargo();
    await checkout(agent, cargo);
    const { agent: admin } = await h.personalConSesion(app);
    stripe.estado.cancelarFalla = true;
    try {
      const r = await admin.post('/admin/pagos').send({ alumno_id: String(est._id), cargos: [{ cargo_id: String(cargo._id), monto_aplicado: 1000 }], metodo: 'efectivo', monto: 1000 });
      assert.equal(r.status, 409);
      const c = await admin.post(`/admin/cargos/${cargo._id}/cancelar`).send({ motivo: 'Cargo duplicado' });
      assert.equal(c.status, 409);
    } finally {
      stripe.estado.cancelarFalla = false;
    }
    assert.equal((await Cargo.findById(cargo._id)).estado, 'pendiente');
  });

  test('R4: cancelar un cargo cancela su intento en línea', async () => {
    const { cargo, agent } = await estudianteConCargo();
    const { pago } = await checkout(agent, cargo);
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/cargos/${cargo._id}/cancelar`).send({ motivo: 'Cargo duplicado' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(stripe.estado.canceladas.includes(pago.pasarela.id_transaccion));
  });

  test('R4: un cobro que llega cuando el cargo ya estaba pagado o cancelado no lo paga de más y queda como excedente', async () => {
    for (const estadoCargo of ['pagado', 'cancelado']) {
      await h.limpiar();
      const { cargo, agent } = await estudianteConCargo();
      const { pago } = await checkout(agent, cargo);
      await Cargo.updateOne({ _id: cargo._id }, estadoCargo === 'pagado' ? { estado: 'pagado', monto_pagado: 1000 } : { estado: 'cancelado' });
      const r = await webhook(exito(pago, 100000));
      assert.equal(r.status, 200);
      const c = await Cargo.findById(cargo._id);
      assert.equal(c.monto_pagado, estadoCargo === 'pagado' ? 1000 : 0, estadoCargo);
      assert.equal(c.estado, estadoCargo);
      assert.equal(await Bitacora.countDocuments({ accion: 'pago_excedente' }), 1, estadoCargo);
    }
  });
});

describe('RNF4: Stripe solo en modo prueba', () => {
  const { execFileSync } = require('node:child_process');
  const cargarEnv = (extra) =>
    execFileSync(process.execPath, ['-e', "require('./src/config/env'); console.log('ok')"], { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, ...extra }, stdio: 'pipe' }).toString();

  test('RNF4: la app no arranca con una clave live fuera de producción', () => {
    assert.throws(() => cargarEnv({ STRIPE_SECRET_KEY: 'sk_live_ficticia', NODE_ENV: 'development' }), /Clave live de Stripe/);
    assert.throws(() => cargarEnv({ STRIPE_SECRET_KEY: 'rk_live_ficticia', NODE_ENV: 'production' }), /Clave live de Stripe/);
  });

  test('RNF4: con claves de prueba arranca normal', () => {
    assert.match(cargarEnv({ STRIPE_SECRET_KEY: 'sk_test_ficticia' }), /ok/);
  });
});
