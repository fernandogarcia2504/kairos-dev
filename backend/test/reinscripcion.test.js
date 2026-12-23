// RF10 / HU11 / HU20: solicitar, revisar, aprobar y registrar reinscripciones.
// RN04: la reinscripción respeta condiciones académicas y administrativas.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Inscripcion, Cargo, Alumno, Reinscripcion, Periodo } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

// Estudiante de 1.er semestre cuyo periodo ya cerró (con N materias reprobadas) + un periodo siguiente planeado.
async function escenario({ reprobadas = 0, cursando = false } = {}) {
  const actual = await h.escenarioEscolar({ estadoPeriodo: 'cerrado', nivel: 1, fechaInicio: new Date(2026, 0, 10) });
  const siguiente = await h.escenarioEscolar({ estadoPeriodo: 'planeado', nivel: 2, fechaInicio: new Date(2026, 7, 10) });
  const est = await h.crearEstudiante({ academico: { nivel_actual: 1, grupo_actual_id: actual.grupo._id, periodo_actual_id: actual.periodo._id, periodo_ingreso_id: actual.periodo._id } });
  const { Materia, Curso } = require('../src/models');
  for (let i = 0; i < 3; i += 1) {
    const m = await Materia.create({ clave: `R${i}-${est._id}`.slice(0, 20), nombre: `Materia ${i}`, nivel: 1 });
    const c = await Curso.create({ materia_id: m._id, grupo_id: actual.grupo._id, periodo_id: actual.periodo._id, estado: 'cerrado' });
    await Inscripcion.create({ alumno_id: est._id, curso_id: c._id, periodo_id: actual.periodo._id, estado: i < reprobadas ? 'reprobada' : cursando ? 'cursando' : 'aprobada' });
  }
  const { agent } = await h.alumnoConSesion(app, est);
  const { agent: admin } = await h.personalConSesion(app);
  return { actual, siguiente, est, agent, admin };
}

describe('HU11 / RF10: el estudiante solicita su reinscripción', () => {
  test('HU11 RN04: si cumple, ve el periodo disponible y puede solicitar', async () => {
    const { siguiente, agent } = await escenario();
    const g = await agent.get('/alumnos/reinscripcion');
    assert.equal(g.status, 200);
    assert.equal(g.body.verificacion.cumple, true);
    assert.deepEqual(g.body.periodos_disponibles.map((p) => p._id), [String(siguiente.periodo._id)]);
    const r = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.estado, 'solicitada');
    assert.equal(r.body.nivel_destino, 2);
  });

  test('RN04: con pagos vencidos no se puede solicitar', async () => {
    const { siguiente, agent, est } = await escenario();
    await h.crearCargo(est._id, { fecha_vencimiento: new Date(Date.now() - 864e5) });
    const r = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal(r.status, 409);
    assert.match(r.body.detalles.join(' '), /vencido/);
  });

  test('RN04: con materias en curso (periodo sin cerrar) no se puede solicitar', async () => {
    const { siguiente, agent } = await escenario({ cursando: true });
    const r = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal(r.status, 409);
    assert.match(r.body.detalles.join(' '), /en curso/);
  });

  test('RN04: con más reprobadas que el máximo configurado no se puede solicitar; con el máximo sí', async () => {
    const max = Number(process.env.REINSCRIPCION_MAX_REPROBADAS);
    const a = await escenario({ reprobadas: max + 1 });
    const r = await a.agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(a.siguiente.periodo._id) });
    assert.equal(r.status, 409);
    assert.match(r.body.detalles.join(' '), /Reprobaste/);
    await h.limpiar();
    const b = await escenario({ reprobadas: max });
    const ok = await b.agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(b.siguiente.periodo._id) });
    assert.equal(ok.status, 201);
  });

  test('RF10: no se puede pedir dos veces el mismo periodo ni un periodo cerrado o anterior', async () => {
    const { siguiente, actual, agent } = await escenario();
    await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal((await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) })).status, 409);
    assert.equal((await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(actual.periodo._id) })).status, 400);
  });

  test('HU11: el estudiante puede cancelar una solicitud no revisada', async () => {
    const { siguiente, agent } = await escenario();
    const { body } = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    const c = await agent.post(`/alumnos/reinscripcion/${body._id}/cancelar`);
    assert.equal(c.status, 200);
    assert.equal(c.body.estado, 'cancelada');
  });

  test('RN10: un estudiante no puede cancelar la solicitud de otro', async () => {
    const a = await escenario();
    const { body } = await a.agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(a.siguiente.periodo._id) });
    const otro = await h.crearEstudiante();
    const { agent } = await h.alumnoConSesion(app, otro);
    assert.equal((await agent.post(`/alumnos/reinscripcion/${body._id}/cancelar`)).status, 404);
  });
});

describe('HU20 / RF10: Control Escolar revisa, aprueba y registra', () => {
  test('HU20 RF10: aprobar y registrar asigna el grupo, inscribe en sus cursos y genera el cargo de reinscripción', async () => {
    const { siguiente, agent, admin, est } = await escenario();
    await h.crearConcepto({ tipo: 'reinscripcion', nombre: 'Reinscripción', monto: 1200 });
    const { body: sol } = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });

    const lista = await admin.get('/admin/reinscripciones?estado=solicitada');
    assert.equal(lista.body.total, 1);
    const ap = await admin.patch(`/admin/reinscripciones/${sol._id}/revisar`).send({ decision: 'aprobar' });
    assert.equal(ap.status, 200);
    assert.equal(ap.body.estado, 'aprobada');

    const reg = await admin.post(`/admin/reinscripciones/${sol._id}/registrar`).send({ grupo_id: String(siguiente.grupo._id) });
    assert.equal(reg.status, 200, JSON.stringify(reg.body));
    assert.equal(reg.body.cursos_inscritos, 1);
    assert.equal(reg.body.cargo_creado, true);
    const a = await Alumno.findById(est._id);
    assert.equal(String(a.academico.periodo_actual_id), String(siguiente.periodo._id));
    assert.equal(a.academico.nivel_actual, 2);
    assert.ok(await Inscripcion.exists({ alumno_id: est._id, curso_id: siguiente.curso._id, estado: 'cursando' }));
    assert.ok(await Cargo.exists({ alumno_id: est._id, descripcion: 'Reinscripción', monto: 1200 }));
    assert.equal((await Reinscripcion.findById(sol._id)).estado, 'registrada');
  });

  test('RF10: rechazar exige motivo y el estudiante lo ve', async () => {
    const { siguiente, agent, admin } = await escenario();
    const { body: sol } = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal((await admin.patch(`/admin/reinscripciones/${sol._id}/revisar`).send({ decision: 'rechazar' })).status, 400);
    await admin.patch(`/admin/reinscripciones/${sol._id}/revisar`).send({ decision: 'rechazar', motivo: 'Documentos pendientes' });
    const g = await agent.get('/alumnos/reinscripcion');
    assert.equal(g.body.solicitudes[0].estado, 'rechazada');
    assert.equal(g.body.solicitudes[0].motivo_rechazo, 'Documentos pendientes');
  });

  test('RN04: si después de solicitar deja de cumplir (adeudo vencido), no se aprueba ni se registra', async () => {
    const { siguiente, agent, admin, est } = await escenario();
    const { body: sol } = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    const cargo = await h.crearCargo(est._id, { fecha_vencimiento: new Date(Date.now() - 864e5) });
    assert.equal((await admin.patch(`/admin/reinscripciones/${sol._id}/revisar`).send({ decision: 'aprobar' })).status, 409);

    await Cargo.deleteOne({ _id: cargo._id });
    await admin.patch(`/admin/reinscripciones/${sol._id}/revisar`).send({ decision: 'aprobar' });
    await h.crearCargo(est._id, { fecha_vencimiento: new Date(Date.now() - 864e5) });
    const reg = await admin.post(`/admin/reinscripciones/${sol._id}/registrar`).send({ grupo_id: String(siguiente.grupo._id) });
    assert.equal(reg.status, 409);
    assert.equal((await Reinscripcion.findById(sol._id)).estado, 'aprobada');
  });

  test('RF10: solo se registra con un grupo del periodo destino y nunca sin aprobar', async () => {
    const { siguiente, actual, agent, admin } = await escenario();
    const { body: sol } = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal((await admin.post(`/admin/reinscripciones/${sol._id}/registrar`).send({ grupo_id: String(siguiente.grupo._id) })).status, 409);
    await admin.patch(`/admin/reinscripciones/${sol._id}/revisar`).send({ decision: 'aprobar' });
    assert.equal((await admin.post(`/admin/reinscripciones/${sol._id}/registrar`).send({ grupo_id: String(actual.grupo._id) })).status, 400);
  });

  test('RF10: un periodo que ya inició pero sigue activo también acepta reinscripción', async () => {
    const { siguiente, agent } = await escenario();
    await Periodo.updateOne({ _id: siguiente.periodo._id }, { estado: 'activo' });
    const r = await agent.post('/alumnos/reinscripcion').send({ periodo_destino_id: String(siguiente.periodo._id) });
    assert.equal(r.status, 201);
  });
});
