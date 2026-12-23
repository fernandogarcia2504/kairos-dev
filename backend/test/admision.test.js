// Admisión: registro desde la landing, estados de la solicitud, condiciones, rechazo y aceptación.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Alumno, Bitacora, Inscripcion, Cargo } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

const landing = (extra = {}) =>
  request(app).post('/alumnos/publico/aspirantes').send({ nombre_completo: 'Persona Ficticia Uno', telefono: '5512345678', nivel_solicitado: 1, ...extra });

// Aspirante con todos sus documentos subidos y aceptados.
async function aspiranteListo({ condiciones = true } = {}) {
  const a = await h.crearAspirante({
    documentos: [
      { tipo: 'acta', url: 'https://ejemplo.test/acta.pdf', estado: 'aceptado' },
      { tipo: 'curp', url: 'https://ejemplo.test/curp.pdf', estado: 'aceptado' },
    ],
    solicitud: {
      estado: 'lista',
      nivel_solicitado: 1,
      ...(condiciones && { condiciones: { version: process.env.CONDICIONES_INSCRIPCION_VERSION, fecha_aceptacion: new Date() } }),
    },
  });
  return a;
}

describe('HU01 / RNF2: registro desde la landing', () => {
  test('RNF2: sin aceptar el aviso de privacidad no se registra', async () => {
    const r = await landing();
    assert.equal(r.status, 400);
    assert.equal(await Alumno.countDocuments(), 0);
  });

  test('HU01 RNF2: con el aviso aceptado se crea el expediente con folio y se guarda versión y fecha de aceptación', async () => {
    const r = await landing({ acepto_privacidad: true });
    assert.equal(r.status, 201);
    assert.match(r.body.folio, /^TST-\d{4}-\d{4}$/);
    const a = await Alumno.findOne({ folio: r.body.folio });
    assert.equal(a.estado, 'aspirante');
    assert.equal(a.solicitud.estado, 'registrada');
    assert.equal(a.privacidad.version, process.env.AVISO_PRIVACIDAD_VERSION);
    assert.ok(a.privacidad.fecha_aceptacion instanceof Date);
    // HU01: el aspirante aún no tiene acceso; Control Escolar genera sus claves
    assert.equal(a.acceso?.activo, false);
  });

  test('HU01: Control Escolar genera las claves y el aspirante puede entrar y cambiar su contraseña temporal', async () => {
    const { body } = await landing({ acepto_privacidad: true });
    const a = await Alumno.findOne({ folio: body.folio });
    const { agent: admin } = await h.personalConSesion(app);
    const cred = await admin.post(`/admin/aspirantes/${a._id}/credenciales`);
    assert.equal(cred.status, 200);
    const agent = request.agent(app);
    const login = await agent.post('/alumnos/auth/login').send({ usuario: cred.body.username, password: cred.body.password });
    assert.equal(login.status, 200);
    assert.equal(login.body.debe_cambiar_password, true);
    assert.equal((await agent.get('/alumnos/solicitud')).status, 428);
  });
});

describe('HU04: el aspirante consulta el estado de su admisión', () => {
  test('HU04: un aspirante rechazado puede entrar y ver el estado y el motivo', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'en_revision' } });
    const { agent } = await h.alumnoConSesion(app, a);
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/aspirantes/${a._id}/rechazar`).send({ motivo: 'Documentación incompleta' });
    assert.equal(r.status, 200);

    // Nueva sesión después del rechazo
    const agent2 = request.agent(app);
    const login = await agent2.post('/alumnos/auth/login').send({ usuario: `u-${a._id}`, password: h.PASSWORD });
    assert.equal(login.status, 200, 'el rechazado debe poder iniciar sesión para ver el resultado');
    const s = await agent2.get('/alumnos/solicitud');
    assert.equal(s.status, 200);
    assert.equal(s.body.solicitud.estado, 'rechazada');
    assert.equal(s.body.solicitud.motivo_rechazo, 'Documentación incompleta');
    assert.equal(s.body.estado_info.nombre, 'Rechazada');
    // La sesión previa también sigue funcionando
    assert.equal((await agent.get('/alumnos/solicitud')).status, 200);
  });

  test('HU04: el aspirante rechazado ya no puede modificar su solicitud', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'rechazada', motivo_rechazo: 'x' } });
    const { agent } = await h.alumnoConSesion(app, a);
    const r = await agent.put('/alumnos/solicitud').send({ nombre_completo: 'Otro Nombre Ficticio' });
    assert.equal(r.status, 409);
    const e = await agent.post('/alumnos/solicitud/enviar').send({});
    assert.equal(e.status, 409);
  });

  test('HU04: la solicitud informa el nombre y el mensaje del estado actual', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'en_revision' } });
    const { agent } = await h.alumnoConSesion(app, a);
    const s = await agent.get('/alumnos/solicitud');
    assert.equal(s.body.estado_info.clave, 'en_revision');
    assert.equal(s.body.estado_info.nombre, 'En revisión');
    assert.ok(s.body.estado_info.mensaje);
  });
});

describe('RF07: estados configurables del proceso de admisión', () => {
  test('RF07: Control Escolar puede poner una solicitud "en espera" con motivo y queda en bitácora', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'en_revision' } });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.patch(`/admin/aspirantes/${a._id}/estado`).send({ estado: 'en_espera', motivo: 'Sin cupo en el grupo' });
    assert.equal(r.status, 200);
    assert.equal(r.body.estado, 'en_espera');
    const b = await Bitacora.findOne({ alumno_id: a._id, accion: 'solicitud_estado_cambiado' });
    assert.deepEqual(b.cambios.antes, { estado: 'en_revision' });
    assert.deepEqual(b.cambios.despues, { estado: 'en_espera' });
  });

  test('RF07: se puede crear un estado personalizado y asignarlo; el aspirante ve su nombre y mensaje', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'en_revision' } });
    const { agent: admin } = await h.personalConSesion(app);
    const c = await admin.post('/admin/estados-admision').send({ clave: 'entrevista', nombre: 'Entrevista pendiente', mensaje_aspirante: 'Te llamaremos para una entrevista.' });
    assert.equal(c.status, 201);
    const lista = await admin.get('/admin/estados-admision');
    assert.ok(lista.body.some((e) => e.clave === 'entrevista' && !e.sistema));
    assert.ok(lista.body.some((e) => e.clave === 'en_espera' && e.sistema));

    assert.equal((await admin.patch(`/admin/aspirantes/${a._id}/estado`).send({ estado: 'entrevista', motivo: 'Perfil a confirmar' })).status, 200);
    const { agent } = await h.alumnoConSesion(app, a);
    const s = await agent.get('/alumnos/solicitud');
    assert.equal(s.body.estado_info.nombre, 'Entrevista pendiente');
    assert.equal(s.body.estado_info.mensaje, 'Te llamaremos para una entrevista.');
  });

  test('RF07: se pueden personalizar los textos de un estado del sistema, pero no borrarlo', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.put('/admin/estados-admision/en_espera').send({ nombre: 'Lista de espera' });
    assert.equal(r.status, 200);
    assert.equal(r.body.nombre, 'Lista de espera');
    assert.equal((await admin.delete('/admin/estados-admision/en_espera')).status, 409);
  });

  test('RF07: no se pueden asignar a mano estados automáticos ni finales', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'en_revision' } });
    const { agent: admin } = await h.personalConSesion(app);
    for (const estado of ['lista', 'aceptada', 'rechazada', 'inexistente']) {
      const r = await admin.patch(`/admin/aspirantes/${a._id}/estado`).send({ estado, motivo: 'prueba' });
      assert.equal(r.status, 400, estado);
    }
  });

  test('RF07: un estado manual se respeta al revisar documentos y "automatico" lo regresa al que dictan los documentos', async () => {
    const a = await h.crearAspirante({
      documentos: [
        { tipo: 'acta', url: 'https://ejemplo.test/a.pdf', estado: 'pendiente' },
        { tipo: 'curp', url: 'https://ejemplo.test/c.pdf', estado: 'aceptado' },
      ],
      solicitud: { estado: 'en_espera' },
    });
    const { agent: admin } = await h.personalConSesion(app);
    await admin.patch(`/admin/aspirantes/${a._id}/documentos/acta`).send({ estado: 'aceptado' });
    assert.equal((await Alumno.findById(a._id)).solicitud.estado, 'en_espera');
    const r = await admin.patch(`/admin/aspirantes/${a._id}/estado`).send({ estado: 'automatico', motivo: 'Ya hay cupo' });
    assert.equal(r.body.estado, 'lista');
  });

  test('RF07: un estado personalizado en uso no se puede borrar', async () => {
    const { agent: admin } = await h.personalConSesion(app);
    await admin.post('/admin/estados-admision').send({ clave: 'beca', nombre: 'Revisión de beca' });
    await h.crearAspirante({ solicitud: { estado: 'beca' } });
    assert.equal((await admin.delete('/admin/estados-admision/beca')).status, 409);
  });
});

describe('HU05: condiciones de inscripción', () => {
  test('HU05: el aspirante acepta las condiciones al enviar su solicitud', async () => {
    const a = await h.crearAspirante({ documentos: [{ tipo: 'acta', url: 'https://ejemplo.test/a.pdf' }, { tipo: 'curp', url: 'https://ejemplo.test/c.pdf' }] });
    const { agent } = await h.alumnoConSesion(app, a);
    const r = await agent.post('/alumnos/solicitud/enviar').send({ acepto_condiciones: true });
    assert.equal(r.status, 200);
    const s = await agent.get('/alumnos/solicitud');
    assert.equal(s.body.condiciones.aceptadas, true);
    assert.equal((await Alumno.findById(a._id)).solicitud.condiciones.version, process.env.CONDICIONES_INSCRIPCION_VERSION);
  });

  test('HU05: también puede aceptarlas después con su propio endpoint', async () => {
    const a = await h.crearAspirante({ solicitud: { estado: 'lista' } });
    const { agent } = await h.alumnoConSesion(app, a);
    assert.equal((await agent.get('/alumnos/solicitud')).body.condiciones.aceptadas, false);
    assert.equal((await agent.post('/alumnos/solicitud/condiciones')).status, 200);
    assert.equal((await agent.get('/alumnos/solicitud')).body.condiciones.aceptadas, true);
    assert.ok(await Bitacora.exists({ alumno_id: a._id, accion: 'condiciones_aceptadas' }));
  });

  test('HU05: Control Escolar no puede aceptar a quien no ha aceptado las condiciones vigentes', async () => {
    const a = await aspiranteListo({ condiciones: false });
    const { grupo } = await h.escenarioEscolar();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/aspirantes/${a._id}/aceptar`).send({ grupo_id: String(grupo._id) });
    assert.equal(r.status, 409);
    assert.match(r.body.error, /condiciones/);
  });
});

describe('HU18 / RN01 / RN02: aceptar aspirante', () => {
  test('HU18 HU19 RN01: al aceptar se asigna matrícula, se inscribe en los cursos del grupo y se guarda el periodo de ingreso', async () => {
    const a = await aspiranteListo();
    const { grupo, curso, periodo } = await h.escenarioEscolar();
    await h.crearConcepto();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/aspirantes/${a._id}/aceptar`).send({ grupo_id: String(grupo._id) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.match(r.body.matricula, /^A\d{4}$/);
    const al = await Alumno.findById(a._id);
    assert.equal(al.estado, 'estudiante');
    assert.equal(String(al.academico.periodo_ingreso_id), String(periodo._id));
    assert.ok(await Inscripcion.exists({ alumno_id: a._id, curso_id: curso._id }));
    assert.ok(await Cargo.exists({ alumno_id: a._id }));
  });

  test('RN02: la base de datos impide dos estudiantes con la misma matrícula', async () => {
    await h.crearEstudiante({ matricula: 'A1234' });
    await assert.rejects(h.crearEstudiante({ matricula: 'A1234' }), (e) => e.code === 11000);
  });

  test('RN06: no se puede aceptar a un aspirante en un grupo de un periodo cerrado', async () => {
    const a = await aspiranteListo();
    const { grupo } = await h.escenarioEscolar({ estadoPeriodo: 'cerrado' });
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/aspirantes/${a._id}/aceptar`).send({ grupo_id: String(grupo._id) });
    assert.equal(r.status, 409);
  });
});
