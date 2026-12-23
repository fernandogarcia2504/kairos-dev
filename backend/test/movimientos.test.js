// RF19: bajas, reingreso y reincorporación. HU23: egreso.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Alumno, Inscripcion, Bitacora, Cargo } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

async function estudianteInscrito() {
  const esc = await h.escenarioEscolar();
  const est = await h.crearEstudiante({ academico: { grupo_actual_id: esc.grupo._id, periodo_actual_id: esc.periodo._id, nivel_actual: 1 } });
  await Inscripcion.create({ alumno_id: est._id, curso_id: esc.curso._id, periodo_id: esc.periodo._id });
  const { agent: admin } = await h.personalConSesion(app);
  return { ...esc, est, admin };
}

const loginAlumno = (est) => request.agent(app).post('/alumnos/auth/login').send({ usuario: `u-${est._id}`, password: h.PASSWORD });

describe('RF19: movimientos escolares', () => {
  test('RF19: baja temporal da de baja las materias en curso y deja acceso solo de consulta', async () => {
    const { est, admin } = await estudianteInscrito();
    const { agent } = await h.alumnoConSesion(app, est);
    const r = await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'baja_temporal', motivo: 'Motivos laborales' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.estado, 'baja_temporal');
    assert.equal(await Inscripcion.countDocuments({ alumno_id: est._id, estado: 'cursando' }), 0);
    assert.equal((await agent.get('/alumnos/expediente')).status, 200);
    assert.equal((await agent.get('/alumnos/cursos')).status, 403);
    const a = await Alumno.findById(est._id);
    assert.equal(a.movimientos.at(-1).tipo, 'baja_temporal');
    assert.ok(await Bitacora.exists({ alumno_id: est._id, accion: 'movimiento_baja_temporal' }));
  });

  test('RF19: reingreso desde baja temporal regresa a estudiante y, con grupo, lo inscribe en sus cursos', async () => {
    const { est, admin, grupo, curso } = await estudianteInscrito();
    await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'baja_temporal', motivo: 'Salud' });
    const r = await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'reingreso', motivo: 'Se recuperó', grupo_id: String(grupo._id) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.estado, 'estudiante');
    assert.equal((await Inscripcion.findOne({ alumno_id: est._id, curso_id: curso._id })).estado, 'cursando');
  });

  test('RF19: baja definitiva corta el acceso y cierra la sesión activa', async () => {
    const { est, admin } = await estudianteInscrito();
    const { agent } = await h.alumnoConSesion(app, est);
    const r = await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'baja_definitiva', motivo: 'Cambio de escuela' });
    assert.equal(r.body.estado, 'baja');
    assert.equal((await agent.get('/alumnos/expediente')).status, 401);
    assert.equal((await loginAlumno(est)).status, 401);
  });

  test('RF19: reincorporación desde baja definitiva exige grupo y restaura el acceso', async () => {
    const { est, admin, grupo } = await estudianteInscrito();
    await h.alumnoConSesion(app, est); // le asigna contraseña de prueba
    await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'baja_definitiva', motivo: 'Cambio de escuela' });
    assert.equal((await loginAlumno(est)).status, 401);
    const sinGrupo = await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'reincorporacion', motivo: 'Regresa' });
    assert.equal(sinGrupo.status, 400);
    const r = await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'reincorporacion', motivo: 'Regresa', grupo_id: String(grupo._id) });
    assert.equal(r.status, 200);
    assert.equal((await loginAlumno(est)).status, 200);
  });

  test('RF19: no se aplican movimientos que no corresponden al estado actual', async () => {
    const { est, admin } = await estudianteInscrito();
    assert.equal((await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'reingreso', motivo: 'x x x' })).status, 409);
    assert.equal((await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'reincorporacion', motivo: 'x x x', grupo_id: '64b000000000000000000001' })).status, 409);
  });

  test('RF19 RN06: no se reingresa a un grupo de un periodo cerrado', async () => {
    const { est, admin } = await estudianteInscrito();
    await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'baja_temporal', motivo: 'Salud' });
    const { grupo: cerrado } = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const r = await admin.post(`/admin/alumnos/${est._id}/movimientos`).send({ tipo: 'reingreso', motivo: 'Regresa', grupo_id: String(cerrado._id) });
    assert.equal(r.status, 409);
    assert.equal((await Alumno.findById(est._id)).estado, 'baja_temporal', 'la transacción no debe dejar cambios a medias');
  });
});

describe('HU23: egreso', () => {
  test('HU23: no egresa con materias en curso o con adeudos, y se explica por qué', async () => {
    const { est, admin } = await estudianteInscrito();
    await h.crearCargo(est._id);
    const v = await admin.get(`/admin/alumnos/${est._id}/egreso`);
    assert.equal(v.body.puede_egresar, false);
    assert.equal(v.body.motivos.length, 2);
    const r = await admin.post(`/admin/alumnos/${est._id}/egreso`).send({});
    assert.equal(r.status, 409);
    assert.equal(r.body.detalles.length, 2);
  });

  test('HU23: sin materias en curso ni adeudos egresa, queda en su expediente y conserva acceso de consulta', async () => {
    const { est, admin } = await estudianteInscrito();
    await Inscripcion.updateMany({ alumno_id: est._id }, { estado: 'aprobada' });
    const c = await h.crearCargo(est._id);
    await Cargo.updateOne({ _id: c._id }, { estado: 'pagado', monto_pagado: c.monto });
    const r = await admin.post(`/admin/alumnos/${est._id}/egreso`).send({ observaciones: 'Concluyó el plan' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const a = await Alumno.findById(est._id);
    assert.equal(a.estado, 'egresado');
    assert.ok(a.egreso.fecha);
    assert.equal(a.movimientos.at(-1).tipo, 'egreso');
    const { agent } = await h.alumnoConSesion(app, a);
    assert.equal((await agent.get('/alumnos/expediente')).status, 200);
    assert.equal((await agent.get('/alumnos/calificaciones')).status, 200);
    assert.equal((await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: '64b000000000000000000001' })).status, 403);
  });
});
