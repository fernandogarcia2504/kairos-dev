// Controles de seguridad de la auditoría (docs/SEGURIDAD.md): R2 (nada sensible en logs) y R19 (cookies seguras en producción).
const h = require('./helpers');
const { describe, test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const app = require('../src/app');

before(() => h.conectar());
after(() => h.desconectar());
beforeEach(() => h.limpiar());

// Captura todo lo que la app escribe en consola mientras corre `fn`.
async function capturarConsola(fn) {
  const lineas = [];
  const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(orig)) console[k] = (...a) => lineas.push(a.map(String).join(' '));
  try {
    await fn();
  } finally {
    Object.assign(console, orig);
  }
  return lineas.join('\n');
}

describe('R2: contraseñas temporales y datos personales fuera de los logs', () => {
  test('R2: generar credenciales de aspirante no imprime la contraseña ni el teléfono completo', async () => {
    const a = await h.crearAspirante({ medios_contacto: { telefono: '5512349876' } });
    const { agent: admin } = await h.personalConSesion(app);
    let r;
    const log = await capturarConsola(async () => {
      r = await admin.post(`/admin/aspirantes/${a._id}/credenciales`);
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.password, 'el personal sí recibe la contraseña en la respuesta');
    assert.ok(!log.includes(r.body.password), 'la contraseña no debe aparecer en la consola');
    assert.ok(!log.includes('5512349876'), 'el teléfono completo no debe aparecer en la consola');
    assert.match(log, /\*\*\*9876/);
  });

  test('R2: aceptar a un aspirante no imprime la contraseña temporal', async () => {
    const { grupo } = await h.escenarioEscolar();
    await h.crearConcepto();
    const a = await h.crearAspirante({
      medios_contacto: { email: 'aspirante.ficticio@prueba.test' },
      documentos: [{ tipo: 'acta', url: 'https://ejemplo.test/a.pdf', estado: 'aceptado' }],
      solicitud: { estado: 'lista', nivel_solicitado: 1, condiciones: { version: process.env.CONDICIONES_INSCRIPCION_VERSION, fecha_aceptacion: new Date() } },
    });
    const { agent: admin } = await h.personalConSesion(app);
    let r;
    const log = await capturarConsola(async () => {
      r = await admin.post(`/admin/aspirantes/${a._id}/aceptar`).send({ grupo_id: String(grupo._id) });
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(!log.includes(r.body.password_temporal));
    assert.ok(!log.includes('aspirante.ficticio@prueba.test'));
  });
});

describe('R19: cookies seguras en producción', () => {
  const cargarEnv = (extra) =>
    execFileSync(process.execPath, ['-e', "require('./src/config/env'); console.log('ok')"], { cwd: path.join(__dirname, '..'), env: { ...process.env, ...extra }, stdio: 'pipe' }).toString();

  test('R19: en producción la app no arranca sin COOKIE_SECURE=true', () => {
    assert.throws(() => cargarEnv({ NODE_ENV: 'production', COOKIE_SECURE: 'false' }), /COOKIE_SECURE/);
    assert.match(cargarEnv({ NODE_ENV: 'production', COOKIE_SECURE: 'true' }), /ok/);
  });
});
