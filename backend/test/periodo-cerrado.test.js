// RN06: el cierre de un periodo lo vuelve solo histórico. Nadie modifica cursos, calificaciones,
// asistencias, actividades, material ni grupos de un periodo cerrado; el periodo no se reabre.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Inscripcion, Periodo, Actividad } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

// Periodo activo con un curso, un docente y un alumno inscrito; luego se cierra por la API.
async function escenarioCerrado() {
  const { doc: docente, agent: agDocente } = await h.personalConSesion(app, { rol: 'docente' });
  const { agent: agAdmin } = await h.personalConSesion(app, { rol: 'admin' });
  const esc = await h.escenarioEscolar({ docenteId: docente._id });
  const est = await h.crearEstudiante({ academico: { grupo_actual_id: esc.grupo._id, periodo_actual_id: esc.periodo._id, nivel_actual: 1 } });
  const insc = await Inscripcion.create({ alumno_id: est._id, curso_id: esc.curso._id, periodo_id: esc.periodo._id, calificaciones: [{ corte: 'parcial_1', calificacion: 8, editada_manual: true }] });
  const actividad = await Actividad.create({
    tipo: 'tarea', curso_id: esc.curso._id, titulo: 'Tarea ficticia', corte: 'parcial_1', categoria_ponderacion: 'tareas',
    valor_puntos: 10, fecha_apertura: new Date(Date.now() - 864e5), fecha_limite: new Date(Date.now() + 864e5), estado: 'publicada', creado_por: docente._id,
  });
  const cierre = await agAdmin.post(`/admin/periodos/${esc.periodo._id}/cerrar`);
  assert.equal(cierre.status, 200, JSON.stringify(cierre.body));
  return { ...esc, est, insc, actividad, agDocente, agAdmin };
}

describe('RN06: un periodo cerrado es solo histórico', () => {
  test('RN06: al cerrar, el curso queda cerrado y la inscripción con calificación final', async () => {
    const { curso, insc } = await escenarioCerrado();
    const i = await Inscripcion.findById(insc._id);
    assert.ok(['aprobada', 'reprobada'].includes(i.estado));
    const { Curso } = require('../src/models');
    assert.equal((await Curso.findById(curso._id)).estado, 'cerrado');
  });

  test('RN06: ni el docente ni el admin pueden cambiar calificaciones de un periodo cerrado', async () => {
    const { insc, agDocente, agAdmin } = await escenarioCerrado();
    for (const ag of [agDocente, agAdmin]) {
      const r = await ag.put(`/admin/inscripciones/${insc._id}/calificaciones/parcial_1`).send({ calificacion: 10 });
      assert.equal(r.status, 409);
    }
    assert.equal((await Inscripcion.findById(insc._id)).calificaciones[0].calificacion, 8);
  });

  test('RN06: no se puede pasar lista, publicar, recalcular ni editar observaciones', async () => {
    const { curso, est, insc, agDocente } = await escenarioCerrado();
    const intentos = [
      agDocente.post(`/admin/cursos/${curso._id}/asistencias`).send({ fecha: new Date().toISOString(), registros: [{ alumno_id: String(est._id), estado: 'presente' }] }),
      agDocente.post(`/admin/cursos/${curso._id}/calificaciones/parcial_1/publicar`),
      agDocente.post(`/admin/cursos/${curso._id}/recalcular`),
      agDocente.put(`/admin/inscripciones/${insc._id}/observaciones`).send({ observaciones: 'x' }),
      agDocente.put(`/admin/cursos/${curso._id}/unidades`).send({ unidades: [{ titulo: 'U1' }] }),
    ];
    for (const r of await Promise.all(intentos)) assert.equal(r.status, 409, r.req.path);
  });

  test('RN06: no se pueden crear, editar ni borrar actividades ni material', async () => {
    const { curso, actividad, agDocente } = await escenarioCerrado();
    const nueva = await agDocente.post('/admin/actividades').send({ tipo: 'tarea', curso_id: String(curso._id), titulo: 'Nueva', corte: 'parcial_1', categoria_ponderacion: 'tareas', valor_puntos: 10, fecha_apertura: new Date(), fecha_limite: new Date() });
    assert.equal(nueva.status, 409);
    assert.equal((await agDocente.put(`/admin/actividades/${actividad._id}`).send({ titulo: 'Cambio' })).status, 409);
    assert.equal((await agDocente.delete(`/admin/actividades/${actividad._id}`)).status, 409);
    const mat = await agDocente.post(`/admin/cursos/${curso._id}/material`).send({ tipo: 'enlace', titulo: 'Video', url: 'https://ejemplo.test/v' });
    assert.equal(mat.status, 409);
  });

  test('RN06: el admin no puede editar el curso, inscribir alumnos, quitar alumnos ni cambiar docente', async () => {
    const { curso, est, agAdmin } = await escenarioCerrado();
    const otro = await h.crearEstudiante();
    const intentos = [
      agAdmin.put(`/admin/cursos/${curso._id}`).send({ aula_virtual_url: 'https://ejemplo.test/aula' }),
      agAdmin.post(`/admin/cursos/${curso._id}/inscripciones`).send({ alumno_ids: [String(otro._id)] }),
      agAdmin.post(`/admin/cursos/${curso._id}/quitar`).send({ alumno_ids: [String(est._id)] }),
      agAdmin.put(`/admin/cursos/${curso._id}/docente`).send({ docente_id: String(curso.docente_id) }),
      agAdmin.delete(`/admin/cursos/${curso._id}`),
    ];
    for (const r of await Promise.all(intentos)) assert.equal(r.status, 409, `${r.req.method} ${r.req.path}`);
  });

  test('RN06: el periodo cerrado no se puede editar, reabrir ni borrar; sus grupos tampoco', async () => {
    const { periodo, grupo, agAdmin } = await escenarioCerrado();
    assert.equal((await agAdmin.put(`/admin/periodos/${periodo._id}`).send({ estado: 'activo' })).status, 409);
    assert.equal((await agAdmin.put(`/admin/periodos/${periodo._id}`).send({ nombre: 'Otro nombre' })).status, 409);
    assert.equal((await agAdmin.delete(`/admin/periodos/${periodo._id}`)).status, 409);
    assert.equal((await Periodo.findById(periodo._id)).estado, 'cerrado');
    assert.equal((await agAdmin.put(`/admin/grupos/${grupo._id}`).send({ cupo_maximo: 50 })).status, 409);
    const g = await agAdmin.post('/admin/grupos').send({ nombre: 'NUEVO', nivel: 1, periodo_id: String(periodo._id), cupo_maximo: 10 });
    assert.equal(g.status, 409);
  });

  test('RN06: un periodo solo se cierra con la acción de cierre, no editando su estado', async () => {
    const { periodo } = await h.escenarioEscolar();
    const { agent: agAdmin } = await h.personalConSesion(app);
    assert.equal((await agAdmin.put(`/admin/periodos/${periodo._id}`).send({ estado: 'cerrado' })).status, 400);
  });

  test('RN06: el estudiante no puede entregar tareas ni registrar avance en un curso cerrado', async () => {
    const { curso, actividad, est } = await escenarioCerrado();
    const { agent } = await h.alumnoConSesion(app, est);
    const t = await agent.post(`/alumnos/actividades/${actividad._id}/entregas`).send({ archivos: [{ nombre: 'tarea.pdf', url: `s3:entregas/${curso._id}/${actividad._id}/${est._id}/t.pdf` }] });
    assert.equal(t.status, 409);
    const fake = '64b000000000000000000001';
    const m = await agent.post(`/alumnos/cursos/${curso._id}/material/${fake}/visto`).send({ porcentaje_visto: 50 });
    assert.equal(m.status, 409);
  });

  test('RN06: el histórico se sigue pudiendo consultar', async () => {
    const { curso, est, agDocente } = await escenarioCerrado();
    assert.equal((await agDocente.get(`/admin/cursos/${curso._id}/libreta`)).status, 200);
    const { agent } = await h.alumnoConSesion(app, est);
    const cal = await agent.get('/alumnos/calificaciones');
    assert.equal(cal.status, 200);
    assert.equal(cal.body.length, 1);
  });

  test('RN06: en un periodo abierto sí se puede modificar (control)', async () => {
    const { doc: docente, agent } = await h.personalConSesion(app, { rol: 'docente' });
    const { curso, periodo } = await h.escenarioEscolar({ docenteId: docente._id });
    const est = await h.crearEstudiante();
    const insc = await Inscripcion.create({ alumno_id: est._id, curso_id: curso._id, periodo_id: periodo._id });
    const r = await agent.put(`/admin/inscripciones/${insc._id}/calificaciones/parcial_1`).send({ calificacion: 9 });
    assert.equal(r.status, 200);
  });
});
