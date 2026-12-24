const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const env = require('../config/env');

const mensaje = (texto) => ({ error: texto });

// Login: pocos intentos por IP + usuario. Solo cuentan los fallidos.
const limiteLogin = rateLimit({
  windowMs: env.LOGIN_VENTANA_MIN * 60 * 1000,
  limit: env.LOGIN_MAX_INTENTOS,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}:${String(req.body?.usuario || '').toLowerCase()}`,
  message: mensaje(`Demasiados intentos. Intenta de nuevo en ${env.LOGIN_VENTANA_MIN} minutos.`),
});

// Formularios públicos (registro desde la landing).
const limitePublico = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: mensaje('Demasiadas solicitudes desde esta red. Intenta más tarde.'),
});

// General para toda la API.
const limiteGeneral = rateLimit({
  windowMs: 60 * 1000,
  limit: env.LIMITE_GENERAL_POR_MIN,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

module.exports = { limiteLogin, limitePublico, limiteGeneral };
