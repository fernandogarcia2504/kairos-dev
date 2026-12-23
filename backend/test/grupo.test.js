// Asignar grupo a estudiantes sin grupo (HU32), cambiar de salón (HU33) e ingreso a 1.er semestre (RN11).
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Alumno, Inscripcion, Bitacora } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

async function aspiranteListo() {
  return h.crearAspirante({
    documentos: [
      { tipo: 'acta', url: 'https://ejemplo.test/acta.pdf', estado: 'aceptado' },
      { tipo: 'curp', url: 'https://ejemplo.test/curp.pdf', estado: 'aceptado' },
    ],
    solicitud: { estado: 'lista', nivel_solicitado: 1, condiciones: { version: process.env.CONDICIONES_INSCRIPCION_VERSION, fecha_aceptacion: new Date() } },
  });
}

describe('RN11: todo estudiante nuevo inicia en 1.er semestre', () => {
  test('RN11: no se puede aceptar a un aspirante en un grupo de otro semestre', async () => {
    const a = await aspiranteListo();
    const { grupo } = await h.escenarioEscolar({ nivel: 3 });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/aspirantes/${a._id}/aceptar`).send({ grupo_id: String(grupo._id) });
    assert.equal(r.status, 409);
    assert.match(r.body.message || r.body.error || JSON.stringify(r.body), /RN11/);
  });

  test('RN11: el registro desde la landing siempre solicita 1.er semestre', async () => {
    const r = await request(app).post('/alumnos/publico/aspirantes')
      .send({ nombre_completo: 'Persona Ficticia Dos', telefono: '5512345679', nivel_solicitado: 4, acepto_privacidad: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const al = await Alumno.findOne({ nombre_completo: 'Persona Ficticia Dos' });
    assert.equal(al.solicitud.nivel_solicitado, 1);
  });
});

describe('HU32: asignar grupo a estudiantes sin grupo', () => {
  test('HU32: el filtro sin_grupo lista solo a quien no tiene grupo', async () => {
    const { grupo } = await h.escenarioEscolar();
    const sin = await h.crearEstudiante();
    await h.crearEstudiante({ academico: { grupo_actual_id: grupo._id, nivel_actual: 1 } });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.get('/admin/alumnos?estado=estudiante&sin_grupo=true');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const ids = r.body.datos.map((x) => String(x._id));
    assert.deepEqual(ids, [String(sin._id)]);
  });

  test('HU32 RN11: asigna al grupo de 1.er semestre, lo inscribe en sus cursos y deja bitácora', async () => {
    const { grupo, curso, periodo } = await h.escenarioEscolar();
    const e1 = await h.crearEstudiante();
    const e2 = await h.crearEstudiante();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/grupos/${grupo._id}/alumnos`).send({ alumno_ids: [String(e1._id), String(e2._id)] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.asignados, 2);
    const al = await Alumno.findById(e1._id);
    assert.equal(String(al.academico.grupo_actual_id), String(grupo._id));
    assert.equal(String(al.academico.periodo_ingreso_id), String(periodo._id));
    assert.equal(al.academico.nivel_actual, 1);
    assert.ok(await Inscripcion.exists({ alumno_id: e2._id, curso_id: curso._id, estado: 'cursando' }));
    assert.equal(await Bitacora.countDocuments({ accion: 'grupo_asignado' }), 2);
  });

  test('RN11: un estudiante sin historial no entra a un grupo de 3.er semestre', async () => {
    const { grupo } = await h.escenarioEscolar({ nivel: 3 });
    const e = await h.crearEstudiante();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/grupos/${grupo._id}/alumnos`).send({ alumno_ids: [String(e._id)] });
    assert.equal(r.status, 409);
  });

  test('HU32: quien ya tiene grupo se cambia con "Mover", no aquí', async () => {
    const { grupo } = await h.escenarioEscolar();
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: grupo._id, nivel_actual: 1 } });
    const { grupo: otro } = await h.escenarioEscolar();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/grupos/${otro._id}/alumnos`).send({ alumno_ids: [String(e._id)] });
    assert.equal(r.status, 409);
  });

  test('HU32 RN06: no se asigna a un grupo de periodo cerrado ni por encima del cupo', async () => {
    const { grupo: cerrado } = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const e = await h.crearEstudiante();
    const { agent: admin } = await h.personalConSesion(app);
    let r = await admin.post(`/admin/grupos/${cerrado._id}/alumnos`).send({ alumno_ids: [String(e._id)] });
    assert.equal(r.status, 409);
    const { grupo } = await h.escenarioEscolar();
    grupo.cupo_maximo = 1; await grupo.save();
    const e2 = await h.crearEstudiante();
    r = await admin.post(`/admin/grupos/${grupo._id}/alumnos`).send({ alumno_ids: [String(e._id), String(e2._id)] });
    assert.equal(r.status, 409);
    assert.equal(await Alumno.countDocuments({ 'academico.grupo_actual_id': grupo._id }), 0); // todo o nada
  });

  test('HU32: un maestro no puede asignar grupos', async () => {
    const { grupo } = await h.escenarioEscolar();
    const e = await h.crearEstudiante();
    const { agent } = await h.personalConSesion(app, { rol: 'docente' });
    const r = await agent.post(`/admin/grupos/${grupo._id}/alumnos`).send({ alumno_ids: [String(e._id)] });
    assert.equal(r.status, 403);
  });
});

describe('HU32 RN06: estudiante que quedó en un grupo de un periodo cerrado', () => {
  test('HU32 RN06: cuenta como sin grupo y se le puede asignar uno abierto; su historial no cambia', async () => {
    const viejo = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: viejo.grupo._id, periodo_actual_id: viejo.periodo._id, nivel_actual: 1 } });
    await Inscripcion.create({ alumno_id: e._id, curso_id: viejo.curso._id, periodo_id: viejo.periodo._id, estado: 'reprobada' });
    const nuevo = await h.escenarioEscolar();
    const { agent: admin } = await h.personalConSesion(app);
    const lista = await admin.get('/admin/alumnos?sin_grupo=true');
    assert.deepEqual(lista.body.datos.map((x) => String(x._id)), [String(e._id)]);
    const r = await admin.post(`/admin/grupos/${nuevo.grupo._id}/alumnos`).send({ alumno_ids: [String(e._id)] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(String((await Alumno.findById(e._id)).academico.grupo_actual_id), String(nuevo.grupo._id));
    assert.equal((await Inscripcion.findOne({ curso_id: viejo.curso._id })).estado, 'reprobada');
  });
});

describe('HU33: cambiar de salón', () => {
  const MOTIVO = 'Cambio de horario laboral';

  test('HU33: mismo periodo: sus materias pasan al curso equivalente conservando calificaciones', async () => {
    const { Curso } = require('../src/models');
    const a = await h.escenarioEscolar();
    const { Grupo } = require('../src/models');
    const g2 = await Grupo.create({ nombre: 'B', nivel: 1, periodo_id: a.periodo._id, cupo_maximo: 30 });
    const c2 = await Curso.create({ materia_id: a.materia._id, grupo_id: g2._id, periodo_id: a.periodo._id, estado: 'activo' });
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: a.grupo._id, periodo_actual_id: a.periodo._id, nivel_actual: 1 } });
    await Inscripcion.create({ alumno_id: e._id, curso_id: a.curso._id, periodo_id: a.periodo._id, calificaciones: [{ corte: 'parcial_1', calificacion: 9 }] });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/alumnos/${e._id}/grupo`).send({ grupo_id: String(g2._id), motivo: MOTIVO });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.materias_movidas, 1);
    const insc = await Inscripcion.findOne({ alumno_id: e._id, curso_id: c2._id });
    assert.equal(insc.calificaciones[0].calificacion, 9);
    assert.equal(await Inscripcion.countDocuments({ alumno_id: e._id }), 1);
    assert.equal(String((await Alumno.findById(e._id)).academico.grupo_actual_id), String(g2._id));
    const b = await Bitacora.findOne({ accion: 'grupo_cambiado' });
    assert.equal(b.motivo, MOTIVO);
  });

  test('HU33 RN06: desde un grupo histórico lo coloca en el nuevo sin tocar el historial', async () => {
    const viejo = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: viejo.grupo._id, periodo_actual_id: viejo.periodo._id, nivel_actual: 1 } });
    await Inscripcion.create({ alumno_id: e._id, curso_id: viejo.curso._id, periodo_id: viejo.periodo._id, estado: 'aprobada' });
    const nuevo = await h.escenarioEscolar();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/alumnos/${e._id}/grupo`).send({ grupo_id: String(nuevo.grupo._id), motivo: MOTIVO });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await Inscripcion.findOne({ curso_id: viejo.curso._id })).estado, 'aprobada');
    assert.ok(await Inscripcion.exists({ alumno_id: e._id, curso_id: nuevo.curso._id, estado: 'cursando' }));
  });

  test('HU33 RN06: no se cambia a un grupo de un periodo cerrado', async () => {
    const a = await h.escenarioEscolar();
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: a.grupo._id, nivel_actual: 1 } });
    const cerrado = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/alumnos/${e._id}/grupo`).send({ grupo_id: String(cerrado.grupo._id), motivo: MOTIVO });
    assert.equal(r.status, 409);
  });

  test('HU33 RN04: no cambia de semestre (eso es reinscripción) y exige motivo', async () => {
    const a = await h.escenarioEscolar();
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: a.grupo._id, nivel_actual: 1 } });
    const otro = await h.escenarioEscolar({ nivel: 2 });
    const { agent: admin } = await h.personalConSesion(app);
    let r = await admin.post(`/admin/alumnos/${e._id}/grupo`).send({ grupo_id: String(otro.grupo._id), motivo: MOTIVO });
    assert.equal(r.status, 409);
    r = await admin.post(`/admin/alumnos/${e._id}/grupo`).send({ grupo_id: String(otro.grupo._id) });
    assert.equal(r.status, 400);
  });

  test('HU33: un maestro no puede cambiar de salón', async () => {
    const a = await h.escenarioEscolar();
    const e = await h.crearEstudiante({ academico: { grupo_actual_id: a.grupo._id, nivel_actual: 1 } });
    const { agent } = await h.personalConSesion(app, { rol: 'docente' });
    const r = await agent.post(`/admin/alumnos/${e._id}/grupo`).send({ grupo_id: String(a.grupo._id), motivo: MOTIVO });
    assert.equal(r.status, 403);
  });
});
