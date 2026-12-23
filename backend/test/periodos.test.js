// RF24: periodos por semestre (generar, activar, pasar al siguiente). RN06: cerrar es irreversible.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Periodo, Curso } = require('../src/models');
const { semestresDelCiclo, anioDelCiclo } = require('../src/services/periodo.service');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

describe('RF24: semestres del ciclo escolar', () => {
  test('RF24: el ciclo empieza en agosto; antes de agosto se usa el ciclo que inició el año anterior', () => {
    assert.equal(anioDelCiclo(new Date(2026, 11, 22)), 2026);
    assert.equal(anioDelCiclo(new Date(2027, 2, 10)), 2026);
    assert.equal(anioDelCiclo(new Date(2027, 7, 1)), 2027);
  });

  test('RF24: un ciclo son dos semestres que cubren el año sin huecos (Ago–Ene y Feb–Jul)', () => {
    const [a, b] = semestresDelCiclo(2026);
    assert.equal(a.ciclo, '2026–2027');
    assert.deepEqual([a.fecha_inicio.getMonth(), a.fecha_fin.getMonth(), a.fecha_fin.getFullYear()], [7, 0, 2027]);
    assert.deepEqual([b.fecha_inicio.getMonth(), b.fecha_fin.getMonth()], [1, 6]);
    assert.ok(b.fecha_inicio > a.fecha_fin);
    assert.ok(b.fecha_inicio - a.fecha_fin < 864e5, 'sin días entre semestres');
  });

  test('RF24: generar crea los dos semestres una sola vez (idempotente)', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    const r1 = await admin.post('/admin/periodos/generar').send({ anio: 2030 });
    assert.equal(r1.status, 201, JSON.stringify(r1.body));
    assert.equal(r1.body.creados.length, 2);
    const r2 = await admin.post('/admin/periodos/generar').send({ anio: 2030 });
    assert.equal(r2.body.creados.length, 0);
    assert.equal(await Periodo.countDocuments({ ciclo: '2030–2031' }), 2);
  });

  test('RF24: el semestre en curso queda activo si no había otro activo', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post('/admin/periodos/generar').send({});
    assert.equal(r.status, 201);
    const activos = await Periodo.find({ estado: 'activo' });
    assert.equal(activos.length, 1);
    assert.ok(new Date() >= activos[0].fecha_inicio && new Date() <= activos[0].fecha_fin);
  });

  test('RF24: solo puede haber un periodo activo (ni por activar ni por PUT)', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    await admin.post('/admin/periodos/generar').send({ anio: 2030 });
    const [p1, p2] = await Periodo.find({ ciclo: '2030–2031' }).sort({ fecha_inicio: 1 });
    assert.equal((await admin.post(`/admin/periodos/${p1._id}/activar`)).status, 200);
    assert.equal((await admin.post(`/admin/periodos/${p2._id}/activar`)).status, 409);
    assert.equal((await admin.put(`/admin/periodos/${p2._id}`).send({ estado: 'activo' })).status, 409);
  });

  test('RF24 RN06: pasar al siguiente cierra el activo (con sus cursos) y activa el siguiente, generándolo si falta', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    await admin.post('/admin/periodos/generar').send({ anio: 2030 });
    const [p1, p2] = await Periodo.find({ ciclo: '2030–2031' }).sort({ fecha_inicio: 1 });
    await admin.post(`/admin/periodos/${p1._id}/activar`).expect(200);
    const esc = await h.escenarioEscolar();
    await Curso.updateOne({ _id: esc.curso._id }, { periodo_id: p1._id });

    const r = await admin.post('/admin/periodos/siguiente');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await Periodo.findById(p1._id)).estado, 'cerrado');
    assert.equal((await Periodo.findById(p2._id)).estado, 'activo');
    assert.equal((await Curso.findById(esc.curso._id)).estado, 'cerrado');

    // Del Feb–Jul se pasa al Ago–Ene del ciclo siguiente, que se genera solo
    const r2 = await admin.post('/admin/periodos/siguiente');
    assert.equal(r2.status, 200, JSON.stringify(r2.body));
    assert.equal(r2.body.activo.ciclo, '2031–2032');
    assert.equal((await admin.put(`/admin/periodos/${p1._id}`).send({ nombre: 'otro' })).status, 409, 'RN06: el cerrado no se edita');
  });

  test('RF22: un docente no puede generar ni cambiar periodos', async () => {
    const { agent: docente } = await h.personalConSesion(app, { rol: 'docente' });
    assert.equal((await docente.post('/admin/periodos/generar').send({})).status, 403);
    assert.equal((await docente.post('/admin/periodos/siguiente')).status, 403);
  });
});

describe('Mis cursos / Cursos: el "ciclo actual" nunca es un periodo cerrado', () => {
  test('RF25: sin periodo activo ni planeado, el tablero no muestra cursos de periodos cerrados', async () => {
    const { curso } = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.get('/admin/cursos/tablero');
    assert.equal(r.status, 200);
    assert.equal(r.body.periodo, null);
    assert.equal(r.body.cursos.length, 0, `no debe incluir ${curso._id}`);
  });

  test('RF25: con un periodo activo, el tablero muestra solo los cursos de ese periodo', async () => {
    await h.escenarioEscolar({ estadoPeriodo: 'cerrado', fechaInicio: new Date(2026, 0, 1) });
    const activo = await h.escenarioEscolar({ fechaInicio: new Date(2026, 7, 1) });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.get('/admin/cursos/tablero');
    assert.equal(String(r.body.periodo._id), String(activo.periodo._id));
    assert.deepEqual(r.body.cursos.map((c) => String(c._id)), [String(activo.curso._id)]);
  });
});
