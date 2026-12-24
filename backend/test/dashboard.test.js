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

describe('RF32: tablero de cursos (resumen por curso)', () => {
  test('RF32: cuenta inscritos sin bajas, promedia, cuenta en riesgo, entregas por calificar y alumnos únicos', async () => {
    const { Inscripcion, Entrega, Tarea } = require('../src/models');
    const { curso, periodo } = await h.escenarioEscolar();
    const ests = [];
    for (let i = 0; i < 4; i++) ests.push(await h.crearEstudiante());
    const res = [
      { promedio_actual: 9, porcentaje_asistencia: 100, riesgo: 'regular' },
      { promedio_actual: 5, porcentaje_asistencia: 60, riesgo: 'en_riesgo' },
      { promedio_actual: 7, porcentaje_asistencia: 80, riesgo: 'regular' },
    ];
    for (let i = 0; i < 3; i++) await Inscripcion.create({ alumno_id: ests[i]._id, curso_id: curso._id, periodo_id: periodo._id, resumen: res[i] });
    await Inscripcion.create({ alumno_id: ests[3]._id, curso_id: curso._id, periodo_id: periodo._id, estado: 'baja', resumen: { promedio_actual: 0, riesgo: 'en_riesgo' } });
    const hoy = Date.now();
    const t = await Tarea.create({ curso_id: curso._id, titulo: 'T', corte: 'parcial_1', categoria_ponderacion: 'tareas', valor_puntos: 10, fecha_apertura: new Date(hoy - 864e5), fecha_limite: new Date(hoy + 864e5), estado: 'publicada' });
    await Entrega.create({ actividad_id: t._id, alumno_id: ests[0]._id, curso_id: curso._id, intento: 1, estado: 'entregada' });
    await Entrega.create({ actividad_id: t._id, alumno_id: ests[1]._id, curso_id: curso._id, intento: 1, estado: 'calificada' });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.get('/admin/cursos/tablero');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.alumnos_inscritos, 3);
    const c = r.body.cursos[0];
    assert.equal(c.inscritos, 3);
    assert.equal(c.promedio, 7);
    assert.equal(c.asistencia, 80);
    assert.equal(c.en_riesgo, 1);
    assert.equal(c.por_calificar, 1);
  });
});
