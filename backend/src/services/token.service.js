// Tokens por portal: cada portal firma con su propio secreto y audiencia,
// así un token de alumnos. no sirve en admin. (ni al revés).
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const PORTALES = {
  alumnos: {
    access: env.JWT_ALUMNOS_ACCESS_SECRET,
    refresh: env.JWT_ALUMNOS_REFRESH_SECRET,
  },
  admin: {
    access: env.JWT_ADMIN_ACCESS_SECRET,
    refresh: env.JWT_ADMIN_REFRESH_SECRET,
  },
};

// Un nombre de cookie por portal. Las cookies no distinguen puerto: en desarrollo los dos portales
// viven en localhost (5173 y 5174) y, con el mismo nombre, entrar en uno pisaba la sesión del otro.
const COOKIE_ACCESS = (portal) => `${portal}_access_token`;
const COOKIE_REFRESH = (portal) => `${portal}_refresh_token`;

function firmarAccess(portal, { id, ver }) {
  return jwt.sign({ sub: String(id), ver }, PORTALES[portal].access, {
    audience: portal,
    expiresIn: env.JWT_ACCESS_EXPIRA,
  });
}

function firmarRefresh(portal, { id, ver }) {
  return jwt.sign({ sub: String(id), ver }, PORTALES[portal].refresh, {
    audience: portal,
    expiresIn: env.JWT_REFRESH_EXPIRA,
  });
}

const verificarAccess = (portal, token) => jwt.verify(token, PORTALES[portal].access, { audience: portal });
const verificarRefresh = (portal, token) => jwt.verify(token, PORTALES[portal].refresh, { audience: portal });

// Sin atributo `domain`: la cookie queda limitada al subdominio que la emitió (alumnos. o admin.).
const opcionesCookie = (maxAgeMs) => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'strict',
  path: '/',
  maxAge: maxAgeMs,
});

function emitirSesion(res, portal, { id, ver }) {
  res.cookie(COOKIE_ACCESS(portal), firmarAccess(portal, { id, ver }), opcionesCookie(1000 * 60 * 60 * 24));
  res.cookie(COOKIE_REFRESH(portal), firmarRefresh(portal, { id, ver }), opcionesCookie(1000 * 60 * 60 * 24 * 30));
}

function limpiarSesion(res, portal) {
  res.clearCookie(COOKIE_ACCESS(portal), { path: '/' });
  res.clearCookie(COOKIE_REFRESH(portal), { path: '/' });
  // Nombres anteriores (sin portal): se borran para no dejar sesiones viejas en el navegador.
  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/' });
}

module.exports = {
  COOKIE_ACCESS,
  COOKIE_REFRESH,
  verificarAccess,
  verificarRefresh,
  emitirSesion,
  limpiarSesion,
};
