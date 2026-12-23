// RF32: tablero de resumen de Control Escolar.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Pago } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

describe('RF32: dashboard de administración', () => {
  test('RF32: responde con la base vacía', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.get('/admin/dashboard');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.ingresos_por_mes.length, 6);
  });

  test('RF32: los ingresos se agrupan por mes (sin depender de una zona horaria configurada)', async () => {
    const est = await h.crearEstudiante();
    const cargo = await h.crearCargo(est._id);
    const hoy = new Date();
    const mesPasado = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 15, 12);
    const base = { alumno_id: est._id, metodo: 'efectivo', estado: 'validado' };
    await Pago.create([
      { ...base, cargos: [{ cargo_id: cargo._id, monto_aplicado: 300 }], monto: 300, fecha_pago: new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12) },
      { ...base, cargos: [{ cargo_id: cargo._id, monto_aplicado: 200 }], monto: 200, fecha_pago: new Date(hoy.getFullYear(), hoy.getMonth(), 2, 12) },
      { ...base, cargos: [{ cargo_id: cargo._id, monto_aplicado: 150 }], monto: 150, fecha_pago: mesPasado },
    ]);
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.get('/admin/dashboard');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const serie = r.body.ingresos_por_mes;
    assert.equal(serie.at(-1).total, 500);
    assert.equal(serie.at(-2).total, 150);
    assert.equal(r.body.kpis.ingresos_mes, 500);
  });
});
