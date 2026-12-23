// HU31: recuperación de contraseña del estudiante por Control Escolar. RF22: solo admin puede hacerlo.
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Bitacora } = require('../src/models');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

describe('HU31: Control Escolar restablece la contraseña de un estudiante', () => {
  test('HU31: genera una temporal que sirve para entrar, obliga a cambiarla y la anterior deja de servir', async () => {
    const est = await h.crearEstudiante();
    const { agent: sesionVieja } = await h.alumnoConSesion(app, est);
    const { agent: admin } = await h.personalConSesion(app);

    const r = await admin.post(`/admin/alumnos/${est._id}/restablecer-password`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.username);
    assert.ok(r.body.password_temporal.length >= 10);

    const vieja = await request(app).post('/alumnos/auth/login').send({ usuario: r.body.username, password: h.PASSWORD });
    assert.equal(vieja.status, 401);

    const nueva = await request(app).post('/alumnos/auth/login').send({ usuario: r.body.username, password: r.body.password_temporal });
    assert.equal(nueva.status, 200, JSON.stringify(nueva.body));
    assert.equal(nueva.body.debe_cambiar_password, true);
  });

  test('HU31: cierra las sesiones abiertas del estudiante', async () => {
    const est = await h.crearEstudiante();
    const { agent: sesion } = await h.alumnoConSesion(app, est);
    assert.equal((await sesion.get('/alumnos/auth/me')).status, 200);
    const { agent: admin } = await h.personalConSesion(app);
    await admin.post(`/admin/alumnos/${est._id}/restablecer-password`).expect(200);
    assert.equal((await sesion.get('/alumnos/auth/me')).status, 401);
  });

  test('HU31: la contraseña temporal no queda en la bitácora', async () => {
    const est = await h.crearEstudiante();
    const { agent: admin } = await h.personalConSesion(app);
    const r = await admin.post(`/admin/alumnos/${est._id}/restablecer-password`).expect(200);
    const eventos = await Bitacora.find({ alumno_id: est._id, accion: 'password_restablecida' }).lean();
    assert.equal(eventos.length, 1);
    assert.ok(!JSON.stringify(eventos).includes(r.body.password_temporal));
  });

  test('HU31: no aplica a baja definitiva ni a aspirantes', async () => {
    const baja = await h.crearEstudiante({ estado: 'baja' });
    const asp = await h.crearAspirante();
    const { agent: admin } = await h.personalConSesion(app);
    assert.equal((await admin.post(`/admin/alumnos/${baja._id}/restablecer-password`)).status, 409);
    assert.equal((await admin.post(`/admin/alumnos/${asp._id}/restablecer-password`)).status, 404);
  });

  test('RF22: un docente no puede restablecer contraseñas de estudiantes', async () => {
    const est = await h.crearEstudiante();
    const { agent: docente } = await h.personalConSesion(app, { rol: 'docente' });
    assert.equal((await docente.post(`/admin/alumnos/${est._id}/restablecer-password`)).status, 403);
  });
});
