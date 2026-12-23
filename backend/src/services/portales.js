// Cómo se conecta "usuario" con "rol" en cada portal.
// - alumnos.: modelo Alumno; el rol sale de `estado` (aspirante | estudiante | baja_temporal | egresado).
//   baja_temporal y egresado entran solo a consulta (expediente, calificaciones, pagos, avisos).
// - admin.:   modelo Personal; el rol sale de `rol` (admin | docente).
const { Alumno, Personal } = require('../models');
const { ESTADOS_CON_ACCESO } = require('../config/constantes');

const PORTALES = {
  alumnos: {
    Model: Alumno,
    tipo: 'alumno',
    camposSecretos: '+acceso.password_hash +acceso.token_version',
    buscarPorUsuario: (username) => Alumno.findOne({ 'acceso.username': String(username).trim() }),
    passwordHash: (d) => d.acceso?.password_hash,
    tokenVersion: (d) => d.acceso?.token_version ?? 0,
    rol: (d) => d.estado,
    debeCambiar: (d) => Boolean(d.acceso?.debe_cambiar_password),
    puedeEntrar: (d) =>
      Boolean(d.acceso?.activo) &&
      ESTADOS_CON_ACCESO.includes(d.estado) &&
      !(d.estado === 'aspirante' && d.acceso?.clave_expira_en && d.acceso.clave_expira_en < new Date()),
    setPassword: (d, hash) => {
      d.acceso.password_hash = hash;
      d.acceso.debe_cambiar_password = false;
    },
    incrementarVersion: (d) => {
      d.acceso.token_version = (d.acceso.token_version ?? 0) + 1;
    },
    marcarAcceso: (d) => {
      d.acceso.ultimo_acceso = new Date();
    },
  },
  admin: {
    Model: Personal,
    tipo: 'personal',
    camposSecretos: '+password_hash +token_version',
    buscarPorUsuario: (email) => Personal.findOne({ email: String(email).trim().toLowerCase() }),
    passwordHash: (d) => d.password_hash,
    tokenVersion: (d) => d.token_version ?? 0,
    rol: (d) => d.rol,
    debeCambiar: (d) => Boolean(d.debe_cambiar_password),
    puedeEntrar: (d) => Boolean(d.activo),
    setPassword: (d, hash) => {
      d.password_hash = hash;
      d.debe_cambiar_password = false;
    },
    incrementarVersion: (d) => {
      d.token_version = (d.token_version ?? 0) + 1;
    },
    marcarAcceso: (d) => {
      d.ultimo_acceso = new Date();
    },
  },
};

module.exports = PORTALES;
