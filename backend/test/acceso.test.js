// Control de acceso (RF22, RN10): sin sesión no se entra, cada rol solo usa sus rutas y nadie ve datos de otro.
const h = require('./helpers');
// S3 ficticio (las URLs se firman sin red) para probar quién puede leer cada archivo.
Object.assign(process.env, { S3_BUCKET: 'bucket-prueba', S3_ACCESS_KEY_ID: 'AKIAPRUEBA', S3_SECRET_ACCESS_KEY: 'secreto-de-prueba' });
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const { Alumno, Tarea, Entrega, Reinscripcion, Aviso, Inscripcion, Actividad } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());

// ---------- Inventario de rutas ----------
const PUBLICAS = ['POST /auth/login', 'POST /auth/refresh', 'POST /publico/aspirantes'];
const SOLO_SESION = ['POST /auth/logout', 'PUT /auth/password', 'GET /auth/me', 'POST /archivos/subir', 'GET /archivos/url']; // cualquier rol del portal
const VALOR = { tipo: 'acta', corte: 'parcial_1', clave: 'x' };
function rutas(router) {
  return router.stack
    .filter((l) => l.route)
    .flatMap((l) =>
      Object.keys(l.route.methods).map((m) => {
        const metodo = m.toUpperCase();
        const roles = l.route.stack.map((s) => s.handle.roles).find(Boolean);
        const url = l.route.path.replace(/:(\w+)/g, (_, p) => VALOR[p] ?? String(new mongoose.Types.ObjectId()));
        return { id: `${metodo} ${l.route.path}`, metodo, url, roles };
      })
    );
}
const PORTALES = {
  admin: { rutas: rutas(require('../src/routes/admin.routes')), roles: ['admin', 'docente'] },
  alumnos: { rutas: rutas(require('../src/routes/alumnos.routes')), roles: ['aspirante', 'estudiante', 'baja_temporal', 'egresado'] },
};
const pedir = (agent, portal, r) => agent[r.metodo.toLowerCase()](`/${portal}${r.url}`).send({});

describe('RF22: inventario de rutas', () => {
  for (const [portal, { rutas: lista }] of Object.entries(PORTALES)) {
    test(`RF22: toda ruta de ${portal} es pública conocida, de sesión conocida o declara sus roles`, () => {
      const sinRol = lista.filter((r) => !r.roles && !PUBLICAS.includes(r.id) && !SOLO_SESION.includes(r.id)).map((r) => r.id);
      assert.deepEqual(sinRol, [], 'Rutas sin autorizar(...): agrega el rol o justifícalas en la lista');
      assert.ok(lista.length > 20);
    });
  }
});

describe('RF22: sin sesión', () => {
  for (const [portal, { rutas: lista }] of Object.entries(PORTALES)) {
    test(`RF22: todas las rutas privadas de ${portal} responden 401 sin sesión`, async () => {
      const malas = [];
      for (const r of lista.filter((x) => !PUBLICAS.includes(x.id))) {
        const res = await pedir(request(app), portal, r);
        if (res.status !== 401) malas.push(`${r.id} → ${res.status}`);
      }
      assert.deepEqual(malas, []);
    });
  }
});

describe('RF22: cada rol solo entra a sus rutas', () => {
  const sesiones = {};
  before(async () => {
    sesiones.admin = (await h.personalConSesion(app)).agent;
    sesiones.docente = (await h.personalConSesion(app, { rol: 'docente' })).agent;
    sesiones.aspirante = (await h.alumnoConSesion(app, await h.crearAspirante())).agent;
    for (const estado of ['estudiante', 'baja_temporal', 'egresado']) sesiones[estado] = (await h.alumnoConSesion(app, await h.crearEstudiante({ estado }))).agent;
  });
  for (const [portal, { rutas: lista, roles }] of Object.entries(PORTALES)) {
    for (const rol of roles) {
      test(`RF22: ${rol} recibe 403 en las rutas de ${portal} que no son suyas`, async () => {
        const prohibidas = lista.filter((r) => r.roles && !r.roles.includes(rol));
        const malas = [];
        for (const r of prohibidas) {
          const res = await pedir(sesiones[rol], portal, r);
          if (res.status !== 403) malas.push(`${r.id} → ${res.status}`);
        }
        assert.deepEqual(malas, []);
        if (rol === 'docente') assert.ok(prohibidas.length > 30, 'el docente no debería poder casi nada de Control Escolar');
      });
    }
  }

  test('RF22: la sesión de un portal no sirve en el otro (aunque se copie la cookie)', async () => {
    const est = await h.crearEstudiante();
    const { login } = await h.alumnoConSesion(app, est);
    const token = login.headers['set-cookie'].find((c) => c.startsWith('alumnos_access_token=')).split(';')[0].split('=')[1];
    let r = await request(app).get('/admin/auth/me').set('Cookie', `admin_access_token=${token}`);
    assert.equal(r.status, 401);
    const { agent: adm } = await h.personalConSesion(app);
    const me = await adm.get('/admin/auth/me');
    assert.equal(me.status, 200);
    const tokAdmin = adm.jar.getCookie('admin_access_token', { path: '/', domain: '127.0.0.1', secure: false, script: false })?.value;
    if (tokAdmin) {
      r = await request(app).get('/alumnos/auth/me').set('Cookie', `alumnos_access_token=${tokAdmin}`);
      assert.equal(r.status, 401);
    }
  });

  test('RF22 RF19: una baja definitiva pierde la sesión que ya tenía abierta', async () => {
    const est = await h.crearEstudiante();
    const { agent } = await h.alumnoConSesion(app, est);
    assert.equal((await agent.get('/alumnos/expediente')).status, 200);
    await Alumno.updateOne({ _id: est._id }, { estado: 'baja' });
    assert.equal((await agent.get('/alumnos/expediente')).status, 401);
  });
});

describe('RN10: un estudiante no ve ni toca datos de otro', () => {
  let a, b, cursoB, tareaB, entregaB, reinsB, cargoB, avisoB;
  before(async () => {
    const escA = await h.escenarioEscolar();
    const escB = await h.escenarioEscolar();
    const ea = await h.crearEstudiante({ academico: { grupo_actual_id: escA.grupo._id, nivel_actual: 1 } });
    const eb = await h.crearEstudiante({ academico: { grupo_actual_id: escB.grupo._id, nivel_actual: 1 } });
    await Inscripcion.create({ alumno_id: ea._id, curso_id: escA.curso._id, periodo_id: escA.periodo._id });
    await Inscripcion.create({ alumno_id: eb._id, curso_id: escB.curso._id, periodo_id: escB.periodo._id });
    cursoB = escB.curso;
    const hoy = Date.now();
    tareaB = await Tarea.create({ curso_id: cursoB._id, titulo: 'Tarea B', corte: 'parcial_1', categoria_ponderacion: 'tareas', valor_puntos: 10, fecha_apertura: new Date(hoy - 864e5), fecha_limite: new Date(hoy + 864e5), estado: 'publicada' });
    entregaB = await Entrega.create({ actividad_id: tareaB._id, alumno_id: eb._id, curso_id: cursoB._id, intento: 1, estado: 'entregada' });
    reinsB = await Reinscripcion.create({ alumno_id: eb._id, periodo_destino_id: escB.periodo._id, estado: 'solicitada' });
    cargoB = await h.crearCargo(eb._id);
    const { doc: autor } = await h.personalConSesion(app);
    avisoB = await Aviso.create({ titulo: 'Solo para el grupo B', mensaje: 'x', destinatarios: { alcance: 'grupo', ids: [escB.grupo._id] }, estado: 'publicado', autor_id: autor._id, autor_rol: 'admin' });
    a = { doc: ea, agent: (await h.alumnoConSesion(app, ea)).agent };
    b = { doc: eb };
  });

  test('RN10: no ve un curso en el que no está inscrito ni sus entregas', async () => {
    assert.equal((await a.agent.get(`/alumnos/cursos/${cursoB._id}`)).status, 403);
    assert.equal((await a.agent.get(`/alumnos/cursos/${cursoB._id}/entregas`)).status, 403);
    const lista = await a.agent.get('/alumnos/actividades');
    assert.ok(!JSON.stringify(lista.body).includes(String(tareaB._id)));
  });

  test('RN10: no entrega en actividades de otro curso ni ve resultados ajenos', async () => {
    const r = await a.agent.post(`/alumnos/actividades/${tareaB._id}/entregas`).send({ archivos: [{ url: `s3:entregas/${cursoB._id}/${tareaB._id}/${a.doc._id}/x.pdf`, nombre: 'x.pdf' }] });
    assert.equal(r.status, 403);
    assert.equal(await Entrega.countDocuments({ alumno_id: a.doc._id }), 0);
    assert.equal((await a.agent.get(`/alumnos/entregas/${entregaB._id}/resultado`)).status, 404);
    assert.equal((await a.agent.post(`/alumnos/entregas/${entregaB._id}/enviar`).send({ respuestas: [] })).status, 404);
  });

  test('RN10: no cancela la reinscripción de otro ni paga sus cargos', async () => {
    assert.equal((await a.agent.post(`/alumnos/reinscripcion/${reinsB._id}/cancelar`)).status, 404);
    assert.equal((await Reinscripcion.findById(reinsB._id)).estado, 'solicitada');
    const r = await a.agent.post('/alumnos/pagos/checkout').send({ cargo_ids: [String(cargoB._id)] });
    assert.ok(r.status >= 400 && r.status < 500, `status ${r.status}`);
    const cargos = await a.agent.get('/alumnos/cargos');
    assert.ok(!JSON.stringify(cargos.body).includes(String(cargoB._id)));
  });

  test('RN10: no ve ni marca avisos dirigidos a otro grupo', async () => {
    const lista = await a.agent.get('/alumnos/avisos');
    assert.ok(!JSON.stringify(lista.body).includes(String(avisoB._id)));
    assert.equal((await a.agent.put(`/alumnos/avisos/${avisoB._id}/enterado`)).status, 404);
  });

  test('RN10: no obtiene la URL de archivos de otro alumno o de un curso ajeno', async () => {
    const ajenos = [
      `s3:aspirantes/${b.doc._id}/acta/doc.pdf`,
      `s3:comprobantes/${b.doc._id}/c.pdf`,
      `s3:entregas/${cursoB._id}/${tareaB._id}/${b.doc._id}/t.pdf`,
      `s3:cursos/${cursoB._id}/material/m.pdf`,
      `s3:aspirantes/${a.doc._id}/../${b.doc._id}/acta/doc.pdf`,
    ];
    for (const ref of ajenos) {
      const r = await a.agent.get('/alumnos/archivos/url').query({ ref });
      assert.equal(r.status, 403, `${ref} → ${r.status}`);
    }
    const propio = await a.agent.get('/alumnos/archivos/url').query({ ref: `s3:comprobantes/${a.doc._id}/c.pdf` });
    assert.equal(propio.status, 200, JSON.stringify(propio.body));
  });
});

describe('RF22: un maestro solo toca sus cursos', () => {
  let otro, curso, tarea, entrega, insc, agent;
  before(async () => {
    const { doc: dueno } = await h.personalConSesion(app, { rol: 'docente' });
    const ses = await h.personalConSesion(app, { rol: 'docente' });
    otro = ses.doc;
    agent = ses.agent;
    const esc = await h.escenarioEscolar({ docenteId: dueno._id });
    curso = esc.curso;
    const est = await h.crearEstudiante();
    insc = await Inscripcion.create({ alumno_id: est._id, curso_id: curso._id, periodo_id: esc.periodo._id });
    const hoy = Date.now();
    tarea = await Tarea.create({ curso_id: curso._id, titulo: 'Tarea', corte: 'parcial_1', categoria_ponderacion: 'tareas', valor_puntos: 10, fecha_apertura: new Date(hoy - 864e5), fecha_limite: new Date(hoy + 864e5), estado: 'publicada' });
    entrega = await Entrega.create({ actividad_id: tarea._id, alumno_id: est._id, curso_id: curso._id, intento: 1, estado: 'entregada' });
  });

  test('RF22: recibe 403/404 en todas las rutas de un curso ajeno', async () => {
    const c = curso._id;
    const pruebas = [
      ['get', `/admin/cursos/${c}`],
      ['get', `/admin/cursos/${c}/estudiantes`],
      ['post', `/admin/cursos/${c}/asistencias`, { fecha: '2026-09-01', registros: [{ alumno_id: String(insc.alumno_id), estado: 'presente' }] }],
      ['get', `/admin/cursos/${c}/libreta`],
      ['post', `/admin/cursos/${c}/recalcular`],
      ['post', `/admin/cursos/${c}/calificaciones/parcial_1/publicar`],
      ['post', `/admin/cursos/${c}/material`, { titulo: 'x', tipo: 'enlace', url: 'https://ejemplo.test' }],
      ['get', `/admin/cursos/${c}/material`],
      ['put', `/admin/cursos/${c}/unidades`, { unidades: [] }],
      ['get', `/admin/cursos/${c}/actividades`],
      ['get', `/admin/cursos/${c}/alumnos/${insc.alumno_id}`],
      ['get', `/admin/actividades/${tarea._id}`],
      ['put', `/admin/actividades/${tarea._id}`, { titulo: 'Cambiada' }],
      ['delete', `/admin/actividades/${tarea._id}`],
      ['get', `/admin/entregas/${entrega._id}`],
      ['patch', `/admin/entregas/${entrega._id}/calificar`, { calificacion: 10 }],
      ['get', `/admin/inscripciones/${insc._id}`],
      ['put', `/admin/inscripciones/${insc._id}/calificaciones/parcial_1`, { calificacion: 10, motivo: 'Ajuste de prueba' }],
      ['put', `/admin/inscripciones/${insc._id}/observaciones`, { observaciones: 'x' }],
    ];
    const malas = [];
    for (const [m, url, body] of pruebas) {
      const r = await agent[m](url).send(body ?? {});
      if (![403, 404].includes(r.status)) malas.push(`${m.toUpperCase()} ${url} → ${r.status}`);
    }
    assert.deepEqual(malas, []);
    assert.equal((await Actividad.findById(tarea._id)).titulo, 'Tarea');
  });

  test('RF22: en los listados no aparecen cursos ni entregas ajenas', async () => {
    const t = await agent.get('/admin/cursos/tablero');
    assert.ok(!JSON.stringify(t.body).includes(String(curso._id)));
    const e = await agent.get('/admin/entregas');
    assert.ok(!JSON.stringify(e.body).includes(String(entrega._id)));
    const l = await agent.get('/admin/actividades');
    assert.ok(!JSON.stringify(l.body).includes(String(tarea._id)));
  });

  test('RF22: no obtiene URLs de archivos de cursos ajenos ni de expedientes', async () => {
    for (const ref of [`s3:cursos/${curso._id}/material/m.pdf`, `s3:entregas/${curso._id}/${tarea._id}/${insc.alumno_id}/t.pdf`, `s3:aspirantes/${insc.alumno_id}/acta/a.pdf`, `s3:comprobantes/${insc.alumno_id}/c.pdf`]) {
      const r = await agent.get('/admin/archivos/url').query({ ref });
      assert.equal(r.status, 403, `${ref} → ${r.status}`);
    }
    assert.ok(otro);
  });
});
