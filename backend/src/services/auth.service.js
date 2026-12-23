const bcrypt = require('bcryptjs');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const PORTALES = require('./portales');
const tokens = require('./token.service');

// Hash fijo para comparar cuando el usuario no existe: así la respuesta tarda lo mismo
// y no se puede adivinar qué usuarios existen midiendo tiempos.
const HASH_DUMMY = bcrypt.hashSync('usuario-inexistente', 10);

const hashPassword = (plano) => bcrypt.hash(plano, env.BCRYPT_ROUNDS);

function perfilPublico(portal, doc) {
  const cfg = PORTALES[portal];
  const base = { id: doc.id, tipo: cfg.tipo, rol: cfg.rol(doc), debe_cambiar_password: cfg.debeCambiar(doc) };
  if (portal === 'alumnos') {
    return { ...base, nombre_completo: doc.nombre_completo, matricula: doc.matricula, folio: doc.folio };
  }
  return { ...base, nombre_completo: doc.nombre_completo, email: doc.email };
}

async function login(portal, usuario, password, res) {
  const cfg = PORTALES[portal];
  const doc = await cfg.buscarPorUsuario(usuario).select(cfg.camposSecretos);

  const ok = await bcrypt.compare(password, doc ? cfg.passwordHash(doc) || HASH_DUMMY : HASH_DUMMY);
  if (!doc || !ok || !cfg.puedeEntrar(doc)) throw AppError.unauthorized('Usuario o contraseña incorrectos');

  cfg.marcarAcceso(doc);
  await doc.save();
  tokens.emitirSesion(res, portal, { id: doc.id, ver: cfg.tokenVersion(doc) });
  return perfilPublico(portal, doc);
}

async function refrescar(portal, refreshToken, res) {
  if (!refreshToken) throw AppError.unauthorized();
  let payload;
  try {
    payload = tokens.verificarRefresh(portal, refreshToken);
  } catch {
    throw AppError.unauthorized('Sesión expirada');
  }
  const cfg = PORTALES[portal];
  const doc = await cfg.Model.findById(payload.sub).select(cfg.camposSecretos);
  if (!doc || !cfg.puedeEntrar(doc) || cfg.tokenVersion(doc) !== payload.ver) {
    throw AppError.unauthorized('Sesión revocada');
  }
  tokens.emitirSesion(res, portal, { id: doc.id, ver: cfg.tokenVersion(doc) });
  return perfilPublico(portal, doc);
}

// Cierra TODAS las sesiones del usuario (incrementa la versión del token).
async function logout(portal, id, res) {
  const cfg = PORTALES[portal];
  const doc = await cfg.Model.findById(id).select(cfg.camposSecretos);
  if (doc) {
    cfg.incrementarVersion(doc);
    await doc.save();
  }
  tokens.limpiarSesion(res, portal);
}

async function cambiarPassword(portal, id, actual, nueva, res) {
  const cfg = PORTALES[portal];
  const doc = await cfg.Model.findById(id).select(cfg.camposSecretos);
  if (!doc || !(await bcrypt.compare(actual, cfg.passwordHash(doc) || HASH_DUMMY))) {
    throw AppError.badRequest('La contraseña actual no es correcta');
  }
  if (actual === nueva) throw AppError.badRequest('La nueva contraseña debe ser distinta');

  cfg.setPassword(doc, await hashPassword(nueva));
  cfg.incrementarVersion(doc); // cierra las demás sesiones
  await doc.save();
  tokens.emitirSesion(res, portal, { id: doc.id, ver: cfg.tokenVersion(doc) });
  return perfilPublico(portal, doc);
}

async function perfil(portal, id) {
  const doc = await PORTALES[portal].Model.findById(id);
  if (!doc) throw AppError.notFound();
  return perfilPublico(portal, doc);
}

module.exports = { hashPassword, login, refrescar, logout, cambiarPassword, perfil };
