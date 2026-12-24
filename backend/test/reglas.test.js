// Reglas de negocio pendientes de prueba: RN03 (inscripción ligada a su periodo) y RN05 (motivo de rechazo).
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Inscripcion, Curso, Alumno, Bitacora } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

describe('RN03: toda inscripción está asociada a un periodo', () => {
  test('RN03: la base de datos no acepta una inscripción sin periodo', async () => {
    const { curso } = await h.escenarioEscolar();
    const e = await h.crearEstudiante();
    await assert.rejects(Inscripcion.create({ alumno_id: e._id, curso_id: curso._id }), /periodo_id/);
  });

  test('RN03: inscribir desde el curso usa el periodo del curso', async () => {
    const { curso, periodo } = await h.escenarioEscolar();
    const e = await h.crearEstudiante();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/cursos/${curso._id}/inscripciones`).send({ alumno_ids: [String(e._id)] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(String((await Inscripcion.findOne({ alumno_id: e._id })).periodo_id), String(periodo._id));
  });

  test('RN03: al aceptar a un aspirante sus inscripciones quedan en el periodo del grupo', async () => {
    const { grupo, periodo } = await h.escenarioEscolar();
    await h.crearConcepto();
    const a = await h.crearAspirante({
      documentos: [{ tipo: 'acta', url: 'https://ejemplo.test/a.pdf', estado: 'aceptado' }],
      solicitud: { estado: 'lista', nivel_solicitado: 1, condiciones: { version: process.env.CONDICIONES_INSCRIPCION_VERSION, fecha_aceptacion: new Date() } },
    });
    const { agent: admin } = await h.personalConSesion(app);
    assert.equal((await admin.post(`/admin/aspirantes/${a._id}/aceptar`).send({ grupo_id: String(grupo._id) })).status, 200);
    const inscs = await Inscripcion.find({ alumno_id: a._id });
    assert.ok(inscs.length > 0);
    assert.ok(inscs.every((i) => String(i.periodo_id) === String(periodo._id)));
  });

  test('RN03: mover a un curso de otro periodo deja la inscripción en el periodo del curso destino', async () => {
    const origen = await h.escenarioEscolar();
    const destino = await h.escenarioEscolar({ estadoPeriodo: 'planeado', fechaInicio: new Date(2027, 1, 1) });
    // Misma materia en los dos periodos
    await Curso.updateOne({ _id: destino.curso._id }, { materia_id: origen.materia._id });
    const e = await h.crearEstudiante();
    await Inscripcion.create({ alumno_id: e._id, curso_id: origen.curso._id, periodo_id: origen.periodo._id });
    const { agent: admin } = await h.personalConSesion(app);
    for (const conservar of [true, false]) {
      await Inscripcion.deleteMany({});
      await Inscripcion.create({ alumno_id: e._id, curso_id: origen.curso._id, periodo_id: origen.periodo._id });
      const r = await admin.post('/admin/alumnos/mover').send({
        alumno_ids: [String(e._id)], alcance: 'curso', curso_origen_id: String(origen.curso._id), destino_id: String(destino.curso._id),
        conservar_calificaciones: conservar, motivo: 'Cambio de prueba',
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const activa = await Inscripcion.findOne({ alumno_id: e._id, curso_id: destino.curso._id });
      assert.equal(String(activa.periodo_id), String(destino.periodo._id), `conservar_calificaciones=${conservar}`);
    }
  });
});

describe('RN05: un documento rechazado conserva el motivo', () => {
  async function aspiranteConActa() {
    return h.crearAspirante({ documentos: [{ tipo: 'acta', url: 's3:aspirantes/x/acta/a.pdf', estado: 'pendiente' }], solicitud: { estado: 'en_revision', nivel_solicitado: 1 } });
  }

  test('RN05: no se puede rechazar sin motivo (vacío o solo espacios)', async () => {
    const a = await aspiranteConActa();
    const { agent: admin } = await h.personalConSesion(app);
    for (const body of [{ estado: 'rechazado' }, { estado: 'rechazado', motivo_rechazo: '' }, { estado: 'rechazado', motivo_rechazo: '   ' }]) {
      const r = await admin.patch(`/admin/aspirantes/${a._id}/documentos/acta`).send(body);
      assert.equal(r.status, 400, `${JSON.stringify(body)} → ${r.status}`);
    }
    assert.equal((await Alumno.findById(a._id)).documentos[0].estado, 'pendiente');
  });

  test('RN05: el motivo queda en el documento, lo ve el aspirante y queda en la bitácora', async () => {
    const a = await aspiranteConActa();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.patch(`/admin/aspirantes/${a._id}/documentos/acta`).send({ estado: 'rechazado', motivo_rechazo: 'Ilegible' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await Alumno.findById(a._id)).documentos[0].motivo_rechazo, 'Ilegible');
    const { agent } = await h.alumnoConSesion(app, a);
    const s = await agent.get('/alumnos/solicitud');
    assert.match(JSON.stringify(s.body), /Ilegible/);
    const b = await Bitacora.findOne({ accion: 'documento_rechazado' });
    assert.equal(b.motivo, 'Ilegible');
  });

  test('RN05: al volver a subirlo, el motivo anterior se conserva en el historial', async () => {
    const a = await aspiranteConActa();
    const { agent: admin } = await h.personalConSesion(app);
    await admin.patch(`/admin/aspirantes/${a._id}/documentos/acta`).send({ estado: 'rechazado', motivo_rechazo: 'Ilegible' });
    const { agent } = await h.alumnoConSesion(app, a);
    const r = await agent.put('/alumnos/solicitud/documentos/acta').send({ url: `s3:aspirantes/${a._id}/acta/nuevo.pdf` });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const hist = await admin.get(`/admin/alumnos/${a._id}/historial`);
    assert.match(JSON.stringify(hist.body), /Ilegible/);
    assert.equal(await Bitacora.countDocuments({ alumno_id: a._id, accion: 'documento_rechazado', motivo: 'Ilegible' }), 1);
  });
});
