// 1) autenticar(portal): ¿quién eres?  2) autorizar(...roles): ¿qué puedes hacer?
// 3) exigirPasswordActualizada: bloquea todo (salvo /auth) mientras la contraseña sea temporal.
// La propiedad del dato (¿es TU curso / TU entrega?) se valida en los servicios: ver services/permisos.js
const AppError = require('../utils/AppError');
const PORTALES = require('../services/portales');
const tokens = require('../services/token.service');

const autenticar = (portal) => async (req, res, next) => {
  const token = req.cookies?.[tokens.COOKIE_ACCESS(portal)];
  if (!token) throw AppError.unauthorized();

  let payload;
  try {
    payload = tokens.verificarAccess(portal, token);
  } catch {
    throw AppError.unauthorized('Sesión inválida o expirada');
  }

  const cfg = PORTALES[portal];
  const doc = await cfg.Model.findById(payload.sub).select(cfg.camposSecretos);
  // Se relee de la BD en cada request: una baja, un cambio de rol o un logout aplican de inmediato.
  if (!doc || !cfg.puedeEntrar(doc) || cfg.tokenVersion(doc) !== payload.ver) {
    throw AppError.unauthorized('Sesión revocada');
  }

  req.user = {
    id: doc.id,
    _id: doc._id,
    tipo: cfg.tipo, // 'alumno' | 'personal'
    rol: cfg.rol(doc), // aspirante | estudiante | admin | docente
    debe_cambiar_password: cfg.debeCambiar(doc),
  };
  next();
};

// `roles` queda en la función para que test/acceso.test.js revise todas las rutas (RF22).
const autorizar = (...roles) =>
  Object.assign(
    (req, res, next) => {
      if (!req.user) throw AppError.unauthorized();
      if (!roles.includes(req.user.rol)) throw AppError.forbidden();
      next();
    },
    { roles }
  );

const exigirPasswordActualizada = (req, res, next) => {
  if (req.user?.debe_cambiar_password) {
    throw new AppError(428, 'Debes cambiar tu contraseña temporal antes de continuar');
  }
  next();
};

module.exports = { autenticar, autorizar, exigirPasswordActualizada };
