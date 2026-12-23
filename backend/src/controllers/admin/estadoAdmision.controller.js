// Catálogo configurable de estados de admisión (RF07). Lectura: todo el personal admin; escritura: admin.
const estados = require('../../services/estadosAdmision.service');

module.exports = {
  async listar(req, res) {
    res.json(await estados.listar({ incluirInactivos: req.query.todos === 'true' }));
  },
  async asignables(req, res) {
    res.json(await estados.asignablesManualmente());
  },
  async crear(req, res) {
    res.status(201).json(await estados.crear(req.body, req.user));
  },
  async actualizar(req, res) {
    res.json(await estados.actualizar(req.params.clave, req.body, req.user));
  },
  async eliminar(req, res) {
    await estados.eliminar(req.params.clave, req.user);
    res.status(204).end();
  },
};
