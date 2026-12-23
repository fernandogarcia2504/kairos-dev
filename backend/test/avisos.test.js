// RF16: comunicados segmentados por todos, periodo, semestre, situación escolar, nuevo ingreso y egresados
// (además de los segmentos que ya existían: comunidad, aspirantes, grupo y curso).
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Aviso, Inscripcion, Alumno } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

let admin;
async function publicar(destinatarios, titulo) {
  const r = await admin.post('/admin/avisos').send({ titulo, mensaje: 'Mensaje ficticio', destinatarios, estado: 'publicado' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
async function titulosDe(alumno) {
  const { agent } = await h.alumnoConSesion(app, alumno);
  const r = await agent.get('/alumnos/avisos');
  assert.equal(r.status, 200);
  return r.body.map((a) => a.titulo).sort();
}

describe('RF16: segmentos de comunicados', () => {
  test('RF16: cada alumno ve solo los avisos de los segmentos a los que pertenece', async () => {
    ({ agent: admin } = await h.personalConSesion(app));
    const p1 = await h.escenarioEscolar({ nivel: 1 });
    const p3 = await h.escenarioEscolar({ nivel: 3 });

    // Nuevo ingreso: su periodo de ingreso es el actual
    const nuevo = await h.crearEstudiante({ academico: { nivel_actual: 1, grupo_actual_id: p1.grupo._id, periodo_actual_id: p1.periodo._id, periodo_ingreso_id: p1.periodo._id } });
    await Inscripcion.create({ alumno_id: nuevo._id, curso_id: p1.curso._id, periodo_id: p1.periodo._id });
    // Estudiante de tercer semestre (ingresó en otro periodo)
    const tercero = await h.crearEstudiante({ academico: { nivel_actual: 3, grupo_actual_id: p3.grupo._id, periodo_actual_id: p3.periodo._id, periodo_ingreso_id: p1.periodo._id } });
    const egresado = await h.crearEstudiante({ estado: 'egresado' });
    const enBaja = await h.crearEstudiante({ estado: 'baja_temporal' });
    const aspirante = await h.crearAspirante();

    await publicar({ alcance: 'comunidad' }, 'A-comunidad');
    await publicar({ alcance: 'alumnos' }, 'B-alumnos');
    await publicar({ alcance: 'periodo', ids: [String(p3.periodo._id)] }, 'C-periodo3');
    await publicar({ alcance: 'semestre', niveles: [1] }, 'D-semestre1');
    await publicar({ alcance: 'situacion', situaciones: ['baja_temporal'] }, 'E-baja-temporal');
    await publicar({ alcance: 'nuevo_ingreso' }, 'F-nuevo-ingreso');
    await publicar({ alcance: 'egresados' }, 'G-egresados');
    await publicar({ alcance: 'aspirantes' }, 'H-aspirantes');

    assert.deepEqual(await titulosDe(nuevo), ['A-comunidad', 'B-alumnos', 'D-semestre1', 'F-nuevo-ingreso']);
    assert.deepEqual(await titulosDe(tercero), ['A-comunidad', 'B-alumnos', 'C-periodo3']);
    assert.deepEqual(await titulosDe(egresado), ['A-comunidad', 'G-egresados']);
    assert.deepEqual(await titulosDe(enBaja), ['A-comunidad', 'E-baja-temporal']);
    assert.deepEqual(await titulosDe(aspirante), ['A-comunidad', 'H-aspirantes']);
  });

  test('RF16: "situación escolar" puede incluir varias situaciones', async () => {
    ({ agent: admin } = await h.personalConSesion(app));
    const est = await h.crearEstudiante();
    const egr = await h.crearEstudiante({ estado: 'egresado' });
    await publicar({ alcance: 'situacion', situaciones: ['estudiante', 'egresado'] }, 'Ambos');
    assert.deepEqual(await titulosDe(est), ['Ambos']);
    assert.deepEqual(await titulosDe(egr), ['Ambos']);
  });

  test('RF16: cada segmento exige sus datos (periodo, semestre o situación)', async () => {
    ({ agent: admin } = await h.personalConSesion(app));
    for (const d of [{ alcance: 'periodo' }, { alcance: 'semestre' }, { alcance: 'situacion' }, { alcance: 'semestre', niveles: [9] }]) {
      const r = await admin.post('/admin/avisos').send({ titulo: 'x', mensaje: 'y', destinatarios: d, estado: 'publicado' });
      assert.equal(r.status, 400, JSON.stringify(d));
    }
    assert.equal(await Aviso.countDocuments(), 0);
  });

  test('RF16: un docente sigue pudiendo enviar solo a sus cursos', async () => {
    const { agent: docente } = await h.personalConSesion(app, { rol: 'docente' });
    const r = await docente.post('/admin/avisos').send({ titulo: 'x', mensaje: 'y', destinatarios: { alcance: 'semestre', niveles: [1] }, estado: 'publicado' });
    assert.equal(r.status, 403);
  });

  test('RF16: alumnos aceptados antes de guardar el periodo de ingreso cuentan como nuevo ingreso si solo tienen un periodo', async () => {
    ({ agent: admin } = await h.personalConSesion(app));
    const p = await h.escenarioEscolar();
    const viejo = await h.crearEstudiante({ academico: { nivel_actual: 1, periodo_actual_id: p.periodo._id } });
    await Alumno.updateOne({ _id: viejo._id }, { $unset: { 'academico.periodo_ingreso_id': 1 } });
    await Inscripcion.create({ alumno_id: viejo._id, curso_id: p.curso._id, periodo_id: p.periodo._id });
    await publicar({ alcance: 'nuevo_ingreso' }, 'Bienvenida');
    assert.ok((await titulosDe(viejo)).includes('Bienvenida'));
  });
});
