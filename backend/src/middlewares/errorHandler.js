const mongoose = require('mongoose');
const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const env = require('../config/env');

const noEncontrado = (req, res) => res.status(404).json({ error: 'Ruta no encontrada' });

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, ...(err.detalles && { detalles: err.detalles }) });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Datos inválidos',
      detalles: err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    });
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      error: 'Datos inválidos',
      detalles: Object.values(err.errors).map((e) => ({ campo: e.path, mensaje: e.message })),
    });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `Valor inválido para ${err.path}` });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'Registro duplicado', detalles: Object.keys(err.keyValue || {}) });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON mal formado' });
  }

  console.error(err);
  return res.status(500).json({ error: 'Error interno', ...(!env.esProduccion && { detalle: err.message }) });
}

module.exports = { errorHandler, noEncontrado };
