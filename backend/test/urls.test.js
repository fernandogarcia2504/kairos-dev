// R6 / R16: lo que sube un usuario solo puede ser un archivo de la plataforma (s3:) y ningún enlace guardado
// puede llevar `javascript:` u otros esquemas que el navegador ejecutaría.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { Inscripcion, Tarea, Alumno } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

const MALAS = ['javascript:alert(1)', 'JAVASCRIPT:fetch(1)', 'data:text/html;base64,PHNjcmlwdD4=', 'vbscript:x', '//atacante.example/x'];

describe('R6: archivos que suben los usuarios', () => {
  test('R6: un aspirante no puede guardar una URL externa como documento', async () => {
    const a = await h.crearAspirante({ documentos: [{ tipo: 'acta', estado: 'pendiente' }], solicitud: { estado: 'registrada', nivel_solicitado: 1 } });
    const { agent } = await h.alumnoConSesion(app, a);
    const r = await agent.put('/alumnos/solicitud/documentos/acta').send({ url: 'https://atacante.example/login' });
    assert.equal(r.status, 400);
    assert.equal((await Alumno.findById(a._id)).documentos[0].url, undefined);
  });

  test('R6: un estudiante no puede entregar una tarea con URL externa', async () => {
    const { curso, periodo } = await h.escenarioEscolar();
    const e = await h.crearEstudiante();
    await Inscripcion.create({ alumno_id: e._id, curso_id: curso._id, periodo_id: periodo._id });
    const hoy = Date.now();
    const t = await Tarea.create({ curso_id: curso._id, titulo: 'T', corte: 'parcial_1', categoria_ponderacion: 'tareas', valor_puntos: 10, fecha_apertura: new Date(hoy - 864e5), fecha_limite: new Date(hoy + 864e5), estado: 'publicada' });
    const { agent } = await h.alumnoConSesion(app, e);
    const r = await agent.post(`/alumnos/actividades/${t._id}/entregas`).send({ archivos: [{ nombre: 'tarea.pdf', url: 'https://atacante.example/login' }] });
    assert.equal(r.status, 400);
  });

  test('R6: un pago en caja no acepta un comprobante con URL externa', async () => {
    const e = await h.crearEstudiante();
    const cargo = await h.crearCargo(e._id);
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post('/admin/pagos').send({ alumno_id: String(e._id), cargos: [{ cargo_id: String(cargo._id), monto_aplicado: 1000 }], metodo: 'transferencia', monto: 1000, comprobante_url: 'https://atacante.example/c.pdf' });
    assert.equal(r.status, 400);
  });
});

describe('R16: enlaces guardados por el personal', () => {
  test('R16: material de apoyo de una actividad no acepta esquemas peligrosos', async () => {
    const { doc: docente, agent } = await h.personalConSesion(app, { rol: 'docente' });
    const { curso } = await h.escenarioEscolar({ docenteId: docente._id });
    const base = { tipo: 'tarea', curso_id: String(curso._id), titulo: 'T', corte: 'parcial_1', categoria_ponderacion: 'tareas', valor_puntos: 10, fecha_apertura: new Date().toISOString(), fecha_limite: new Date(Date.now() + 864e5).toISOString() };
    for (const url of MALAS) {
      const r = await agent.post('/admin/actividades').send({ ...base, material_apoyo: [{ nombre: 'Guía', url }] });
      assert.equal(r.status, 400, `${url} → ${r.status}`);
    }
    const ok = await agent.post('/admin/actividades').send({ ...base, material_apoyo: [{ nombre: 'Guía', url: 'https://ejemplo.test/guia' }] });
    assert.ok([200, 201].includes(ok.status), JSON.stringify(ok.body));
  });

  test('R16: avisos (adjuntos e imagen), material del curso y aula virtual no aceptan esquemas peligrosos', async () => {
    const { doc: docente, agent: agDoc } = await h.personalConSesion(app, { rol: 'docente' });
    const { agent: admin } = await h.personalConSesion(app);
    const { curso } = await h.escenarioEscolar({ docenteId: docente._id });
    for (const url of MALAS) {
      const pruebas = [
        admin.post('/admin/avisos').send({ titulo: 'A', mensaje: 'x', destinatarios: { alcance: 'comunidad' }, imagen_url: url }),
        admin.post('/admin/avisos').send({ titulo: 'A', mensaje: 'x', destinatarios: { alcance: 'comunidad' }, adjuntos: [{ nombre: 'a', url }] }),
        agDoc.post(`/admin/cursos/${curso._id}/material`).send({ tipo: 'enlace', titulo: 'x', url }),
        admin.put(`/admin/cursos/${curso._id}`).send({ aula_virtual_url: url }),
      ];
      for (const r of await Promise.all(pruebas)) assert.equal(r.status, 400, `${url} → ${r.status} ${r.req.method} ${r.req.path}`);
    }
  });
});
