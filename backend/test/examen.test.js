// R17: el tiempo límite del examen se aplica en el servidor (duración + gracia y fecha límite).
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Inscripcion, Examen, Entrega, Bitacora } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

async function escenario({ fechaLimite } = {}) {
  const { doc: docente, agent: agDocente } = await h.personalConSesion(app, { rol: 'docente' });
  const { curso, periodo } = await h.escenarioEscolar({ docenteId: docente._id });
  const est = await h.crearEstudiante();
  await Inscripcion.create({ alumno_id: est._id, curso_id: curso._id, periodo_id: periodo._id });
  const ahora = Date.now();
  const examen = await Examen.create({
    curso_id: curso._id, titulo: 'Examen parcial', corte: 'parcial_1', categoria_ponderacion: 'examenes', valor_puntos: 10,
    fecha_apertura: new Date(ahora - 864e5), fecha_limite: fechaLimite ?? new Date(ahora + 864e5), estado: 'publicada',
    config_examen: { duracion_min: 10, intentos: 1 },
    preguntas: [{ tipo: 'opcion_multiple', enunciado: '¿2 + 2?', opciones: ['3', '4'], respuesta_correcta: '4', puntos: 10 }],
  });
  const { agent } = await h.alumnoConSesion(app, est);
  const ini = await agent.post(`/alumnos/actividades/${examen._id}/intentos`);
  assert.equal(ini.status, 201, JSON.stringify(ini.body));
  return { agent, agDocente, est, examen, entregaId: ini.body.entrega_id, preguntaId: ini.body.preguntas[0]._id };
}
const enviar = (agent, entregaId, preguntaId) => agent.post(`/alumnos/entregas/${entregaId}/enviar`).send({ respuestas: [{ pregunta_id: preguntaId, respuesta: '4' }] });

describe('R17: tiempo límite del examen', () => {
  test('R17: dentro del tiempo se califica normal', async () => {
    const { agent, entregaId, preguntaId } = await escenario();
    const r = await enviar(agent, entregaId, preguntaId);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.a_tiempo, true);
    assert.equal((await Entrega.findById(entregaId)).puntos, 10);
  });

  test('R17: dentro de la gracia todavía cuenta', async () => {
    const { agent, entregaId, preguntaId } = await escenario();
    await Entrega.updateOne({ _id: entregaId }, { fecha_inicio: new Date(Date.now() - 11 * 60000) }); // 10 min + 2 de gracia
    const r = await enviar(agent, entregaId, preguntaId);
    assert.equal(r.body.a_tiempo, true);
    assert.equal((await Entrega.findById(entregaId)).puntos, 10);
  });

  test('R17: pasado el tiempo + gracia se califica con 0, se guardan las respuestas y queda en bitácora', async () => {
    const { agent, entregaId, preguntaId } = await escenario();
    await Entrega.updateOne({ _id: entregaId }, { fecha_inicio: new Date(Date.now() - 3 * 3600000) }); // tres horas después
    const r = await enviar(agent, entregaId, preguntaId);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.a_tiempo, false);
    const e = await Entrega.findById(entregaId);
    assert.equal(e.puntos, 0);
    assert.equal(e.estado, 'calificada');
    assert.equal(e.respuestas[0].respuesta, '4');
    assert.equal(await Bitacora.countDocuments({ accion: 'examen_fuera_de_tiempo' }), 1);
  });

  test('R17: también cuenta la fecha límite del examen (no solo la duración)', async () => {
    const { agent, entregaId, preguntaId, examen } = await escenario();
    await Examen.updateOne({ _id: examen._id }, { fecha_limite: new Date(Date.now() - 10 * 60000) });
    const r = await enviar(agent, entregaId, preguntaId);
    assert.equal(r.body.a_tiempo, false);
    assert.equal((await Entrega.findById(entregaId)).puntos, 0);
  });

  test('R17: el docente puede recalificar un examen fuera de tiempo si lo justifica', async () => {
    const { agent, agDocente, entregaId, preguntaId } = await escenario();
    await Entrega.updateOne({ _id: entregaId }, { fecha_inicio: new Date(Date.now() - 3 * 3600000) });
    await enviar(agent, entregaId, preguntaId);
    const r = await agDocente.patch(`/admin/entregas/${entregaId}/calificar`).send({ respuestas: [{ pregunta_id: preguntaId, puntos_obtenidos: 10 }] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await Entrega.findById(entregaId)).puntos, 10);
  });
});
