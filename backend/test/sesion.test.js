// RF22: sesiones por portal. Un mismo navegador puede tener sesión en el portal de alumnos y en el de
// administración a la vez (en desarrollo ambos viven en localhost y las cookies no distinguen puerto).
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Alumno, Personal } = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

describe('RF22: sesiones de los dos portales en el mismo navegador', () => {
  test('RF22: entrar al portal de alumnos no cierra la sesión del de administración (ni al revés)', async () => {
    await Personal.create({ nombre_completo: 'Admin', email: 'admin@prueba.test', rol: 'admin', password_hash: await hashPassword(h.PASSWORD), debe_cambiar_password: false });
    const est = await h.crearEstudiante();
    await Alumno.updateOne({ _id: est._id }, { $set: { 'acceso.username': 'est-1', 'acceso.password_hash': await hashPassword(h.PASSWORD), 'acceso.activo': true, 'acceso.debe_cambiar_password': false } });

    const navegador = request.agent(app); // un solo cookie jar
    await navegador.post('/admin/auth/login').send({ usuario: 'admin@prueba.test', password: h.PASSWORD }).expect(200);
    await navegador.post('/alumnos/auth/login').send({ usuario: 'est-1', password: h.PASSWORD }).expect(200);

    assert.equal((await navegador.get('/admin/auth/me')).status, 200);
    assert.equal((await navegador.get('/alumnos/auth/me')).status, 200);
    assert.equal((await navegador.post('/admin/auth/refresh')).status, 200);
    assert.equal((await navegador.post('/alumnos/auth/refresh')).status, 200);
  });

  test('RF22: las cookies llevan el nombre de su portal', async () => {
    await Personal.create({ nombre_completo: 'Admin', email: 'admin2@prueba.test', rol: 'admin', password_hash: await hashPassword(h.PASSWORD), debe_cambiar_password: false });
    const r = await request(app).post('/admin/auth/login').send({ usuario: 'admin2@prueba.test', password: h.PASSWORD }).expect(200);
    const nombres = r.headers['set-cookie'].map((c) => c.split('=')[0]);
    assert.deepEqual(nombres.sort(), ['admin_access_token', 'admin_refresh_token']);
  });
});
