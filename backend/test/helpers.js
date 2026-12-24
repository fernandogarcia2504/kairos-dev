// Utilidades compartidas por las pruebas. Todos los datos son ficticios.
// IMPORTANTE: este archivo debe ser el primer require de cada prueba (antes de src/app),
// porque fija las variables de entorno de prueba antes de que src/config/env.js lea backend/.env.
require('./setup/env');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replSet = null;

// MongoDB en memoria como replica set de un nodo (las transacciones lo requieren). Uno por archivo de prueba.
async function conectar(nombre = 'kairos_test') {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replSet.getUri(nombre));
  // Índices únicos listos antes de probar duplicados (matrícula, clave_mes, etc.).
  const models = require('../src/models');
  await Promise.all(Object.values(models).filter((m) => m?.init).map((m) => m.init()));
}

// URI de la BD en memoria (para correr jobs como proceso aparte, igual que cron).
const uri = (nombre = 'kairos_test') => replSet.getUri(nombre);

async function desconectar() {
  await mongoose.disconnect();
  await replSet?.stop();
}

async function limpiar() {
  const cols = await mongoose.connection.db.collections();
  await Promise.all(cols.map((c) => c.deleteMany({})));
}

const PASSWORD = 'Prueba12345';

// Personal (admin o docente) con sesión iniciada. Devuelve { doc, agent }.
async function personalConSesion(app, { rol = 'admin', email } = {}) {
  const { Personal } = require('../src/models');
  const { hashPassword } = require('../src/services/auth.service');
  const doc = await Personal.create({
    nombre_completo: `Usuario ${rol} de prueba`,
    email: email || `${rol}-${new mongoose.Types.ObjectId()}@prueba.test`,
    rol,
    password_hash: await hashPassword(PASSWORD),
    debe_cambiar_password: false,
  });
  const agent = request.agent(app);
  const r = await agent.post('/admin/auth/login').send({ usuario: doc.email, password: PASSWORD });
  if (r.status !== 200) throw new Error(`login admin falló: ${r.status} ${JSON.stringify(r.body)}`);
  return { doc, agent };
}

// Alumno (aspirante o estudiante) con sesión iniciada en el portal de alumnos.
async function alumnoConSesion(app, alumno) {
  const { Alumno } = require('../src/models');
  const { hashPassword } = require('../src/services/auth.service');
  const username = alumno.acceso?.username || `u-${alumno._id}`;
  await Alumno.updateOne(
    { _id: alumno._id },
    { $set: { 'acceso.username': username, 'acceso.password_hash': await hashPassword(PASSWORD), 'acceso.activo': true, 'acceso.debe_cambiar_password': false } }
  );
  const agent = request.agent(app);
  const r = await agent.post('/alumnos/auth/login').send({ usuario: username, password: PASSWORD });
  return { agent, login: r };
}

let contador = 0;
const sig = () => String(++contador).padStart(4, '0');

// Periodo + grupo + materia + curso. Opciones para cerrar el periodo o fijar el nivel.
async function escenarioEscolar({ estadoPeriodo = 'activo', nivel = 1, docenteId, fechaInicio } = {}) {
  const { Periodo, Grupo, Materia, Curso } = require('../src/models');
  const inicio = fechaInicio || new Date(2026, 7, 1);
  const periodo = await Periodo.create({
    nombre: `Periodo ${sig()}`,
    ciclo: '2026-2027',
    fecha_inicio: inicio,
    fecha_fin: new Date(inicio.getTime() + 120 * 864e5),
    estado: estadoPeriodo,
  });
  const grupo = await Grupo.create({ nombre: `G${sig()}`, nivel, periodo_id: periodo._id, cupo_maximo: 30 });
  const materia = await Materia.create({ clave: `MAT${sig()}`, nombre: `Materia ${sig()}`, nivel });
  const curso = await Curso.create({
    materia_id: materia._id,
    grupo_id: grupo._id,
    periodo_id: periodo._id,
    docente_id: docenteId,
    estado: estadoPeriodo === 'cerrado' ? 'cerrado' : 'activo',
  });
  return { periodo, grupo, materia, curso };
}

async function crearEstudiante(datos = {}) {
  const { Alumno } = require('../src/models');
  const n = sig();
  return Alumno.create({
    estado: 'estudiante',
    folio: `TST-2026-${n}`,
    matricula: `A9${n.slice(1)}`,
    nombre_completo: `Estudiante Ficticio ${n}`,
    medios_contacto: { telefono: '5500000000', email: `est${n}@prueba.test` },
    ...datos,
  });
}

async function crearAspirante(datos = {}) {
  const { Alumno } = require('../src/models');
  const n = sig();
  return Alumno.create({
    estado: 'aspirante',
    folio: `TST-2026-A${n}`,
    nombre_completo: `Aspirante Ficticio ${n}`,
    medios_contacto: { telefono: '5511111111' },
    solicitud: { estado: 'registrada', nivel_solicitado: 1 },
    documentos: [{ tipo: 'acta' }, { tipo: 'curp' }],
    ...datos,
  });
}

async function crearConcepto(datos = {}) {
  const { ConceptoPago } = require('../src/models');
  return ConceptoPago.create({ nombre: 'Inscripción', tipo: 'inscripcion', monto: 1500, ...datos });
}

async function crearCargo(alumnoId, datos = {}) {
  const { Cargo } = require('../src/models');
  const concepto = datos.concepto_id ? null : await crearConcepto({ tipo: 'otro', nombre: 'Cargo de prueba' });
  return Cargo.create({
    alumno_id: alumnoId,
    concepto_id: datos.concepto_id || concepto._id,
    descripcion: 'Cargo de prueba',
    monto: 1000,
    fecha_vencimiento: new Date(Date.now() + 10 * 864e5),
    origen: 'admin',
    ...datos,
  });
}

module.exports = {
  uri,
  conectar,
  desconectar,
  limpiar,
  PASSWORD,
  personalConSesion,
  alumnoConSesion,
  escenarioEscolar,
  crearEstudiante,
  crearAspirante,
  crearConcepto,
  crearCargo,
};
