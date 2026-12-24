// Job de cargos (RF30): colegiaturas del mes y cargos vencidos. RNF7: reintentos sin duplicar y registro de fallas.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { Cargo, ConceptoPago } = require('../src/models');
const cargos = require('../src/services/cargo.service');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

const DIC = new Date(2026, 11, 5, 12);
const colegiatura = (datos = {}) => h.crearConcepto({ nombre: 'Colegiatura', tipo: 'colegiatura', recurrente: true, monto: 1800, dia_vencimiento: 10, ...datos });

// Corre `node src/jobs/cargos.job.js` como lo haría cron, con la BD de prueba.
function correrJob(env = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, [path.join(__dirname, '../src/jobs/cargos.job.js')], { env: { ...process.env, MONGODB_URI: h.uri(), ...env }, timeout: 30000 }, (err, stdout, stderr) =>
      resolve({ code: err ? (err.code ?? 1) : 0, stdout, stderr })
    );
  });
}

describe('RF30: generación de colegiaturas', () => {
  test('RF30: crea una colegiatura por estudiante activo con su vencimiento del mes', async () => {
    await colegiatura();
    const e1 = await h.crearEstudiante();
    await h.crearEstudiante();
    await h.crearEstudiante({ estado: 'baja_temporal' });
    await h.crearAspirante();
    const r = await cargos.generarColegiaturas(DIC);
    assert.deepEqual(r, { clave_mes: '2026-12', creados: 2 });
    const c = await Cargo.findOne({ alumno_id: e1._id });
    assert.equal(c.monto, 1800);
    assert.equal(c.descripcion, 'Colegiatura diciembre 2026');
    assert.equal(c.fecha_vencimiento.getDate(), 10);
    assert.equal(c.origen, 'sistema');
  });

  test('RF30: ignora conceptos inactivos o no recurrentes', async () => {
    await colegiatura({ activo: false });
    await colegiatura({ nombre: 'Colegiatura única', recurrente: false });
    await h.crearEstudiante();
    assert.equal((await cargos.generarColegiaturas(DIC)).creados, 0);
  });
});

describe('RNF7: reintentos sin duplicar', () => {
  test('RNF7: correrlo dos veces en el mes no duplica y la segunda reporta 0 creados', async () => {
    await colegiatura();
    await h.crearEstudiante();
    await h.crearEstudiante();
    assert.equal((await cargos.generarColegiaturas(DIC)).creados, 2);
    assert.equal((await cargos.generarColegiaturas(new Date(2026, 11, 28))).creados, 0);
    assert.equal(await Cargo.countDocuments(), 2);
  });

  test('RNF7: dos ejecuciones simultáneas no duplican', async () => {
    await colegiatura();
    for (let i = 0; i < 20; i++) await h.crearEstudiante();
    const [a, b] = await Promise.all([cargos.generarColegiaturas(DIC), cargos.generarColegiaturas(DIC)]);
    assert.equal(await Cargo.countDocuments(), 20);
    assert.equal(a.creados + b.creados, 20);
  });

  test('RNF7: si falló a la mitad, al reintentar completa solo lo que faltaba', async () => {
    const c = await colegiatura();
    const ests = [];
    for (let i = 0; i < 5; i++) ests.push(await h.crearEstudiante());
    // Simula una corrida que alcanzó a crear 2 de 5 antes de caerse
    for (const e of ests.slice(0, 2)) {
      await Cargo.create({ alumno_id: e._id, concepto_id: c._id, clave_mes: '2026-12', descripcion: 'x', monto: 1800, fecha_vencimiento: DIC, origen: 'sistema' });
    }
    const r = await cargos.generarColegiaturas(DIC);
    assert.equal(r.creados, 3);
    assert.equal(await Cargo.countDocuments(), 5);
  });

  test('RNF7: un mes nuevo sí genera su colegiatura', async () => {
    await colegiatura();
    await h.crearEstudiante();
    await cargos.generarColegiaturas(DIC);
    assert.equal((await cargos.generarColegiaturas(new Date(2027, 0, 3))).clave_mes, '2027-01');
    assert.equal(await Cargo.countDocuments(), 2);
  });
});

describe('RF30: cargos vencidos', () => {
  test('RF30: marca como vencidos solo los pendientes con fecha pasada', async () => {
    const e = await h.crearEstudiante();
    const ayer = new Date(Date.now() - 864e5);
    const pasado = await h.crearCargo(e._id, { fecha_vencimiento: ayer });
    const futuro = await h.crearCargo(e._id);
    const pagado = await h.crearCargo(e._id, { fecha_vencimiento: ayer, estado: 'pagado' });
    const cancelado = await h.crearCargo(e._id, { fecha_vencimiento: ayer, estado: 'cancelado' });
    const enValidacion = await h.crearCargo(e._id, { fecha_vencimiento: ayer, estado: 'por_validar' });
    assert.deepEqual(await cargos.marcarVencidos(), { vencidos: 1 });
    const estado = async (c) => (await Cargo.findById(c._id)).estado;
    assert.equal(await estado(pasado), 'vencido');
    assert.equal(await estado(futuro), 'pendiente');
    assert.equal(await estado(pagado), 'pagado');
    assert.equal(await estado(cancelado), 'cancelado');
    assert.equal(await estado(enValidacion), 'por_validar');
    assert.deepEqual(await cargos.marcarVencidos(), { vencidos: 0 }); // reintento sin efecto
  });
});

describe('RF30 RNF7: el job como proceso (como lo corre cron)', () => {
  test('RF30 RNF7: termina con código 0, imprime el resumen y no duplica al repetirlo', async () => {
    await colegiatura();
    await h.crearEstudiante();
    const r1 = await correrJob();
    assert.equal(r1.code, 0, r1.stderr);
    assert.match(r1.stdout, /\[job:cargos\]/);
    const r2 = await correrJob();
    assert.equal(r2.code, 0, r2.stderr);
    assert.match(r2.stdout, /creados: 0/);
    assert.equal(await Cargo.countDocuments(), 1);
  });

  test('RNF7: con la base de datos caída termina con código distinto de 0 y registra el error', async () => {
    const r = await correrJob({ MONGODB_URI: 'mongodb://127.0.0.1:1/kairos?serverSelectionTimeoutMS=1500' });
    assert.notEqual(r.code, 0);
    assert.match(r.stderr, /\[job:cargos\] error/);
  });
});
