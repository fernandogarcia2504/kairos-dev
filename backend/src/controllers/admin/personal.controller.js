const { Personal } = require('../../models');
const crearCrud = require('../crud.factory');
const AppError = require('../../utils/AppError');
const { passwordTemporal } = require('../../utils/helpers');
const { hashPassword } = require('../../services/auth.service');
const bitacora = require('../../services/bitacora.service');

const crud = crearCrud(Personal, {
  campos: ['nombre_completo', 'email', 'telefono', 'rol'],
  camposActualizar: ['nombre_completo', 'telefono', 'rol', 'activo'],
  filtros: ['rol', 'activo'],
  orden: { nombre_completo: 1 },
  entidad: 'personal',
  antesDeGuardar: async (data, req, doc) => {
    if (doc && doc._id.equals(req.user._id) && (data.activo === false || (data.rol && data.rol !== 'admin'))) {
      throw AppError.badRequest('No puedes desactivarte ni quitarte el rol de admin a ti mismo');
    }
  },
  antesDeEliminar: async (doc, req) => {
    if (doc._id.equals(req.user._id)) throw AppError.badRequest('No puedes eliminar tu propia cuenta');
  },
});

module.exports = {
  ...crud,

  // Alta con contraseña temporal: se devuelve una sola vez para entregarla al docente/admin.
  async crear(req, res) {
    const password = passwordTemporal();
    const doc = await Personal.create({ ...req.body, password_hash: await hashPassword(password), debe_cambiar_password: true });
    await bitacora.registrar({ entidad: 'personal', entidad_id: doc._id, accion: 'personal_creado', descripcion: `${doc.rol} ${doc.email}`, user: req.user });
    const { password_hash, token_version, ...publico } = doc.toObject();
    res.status(201).json({ ...publico, password_temporal: password });
  },

  async restablecerPassword(req, res) {
    const doc = await Personal.findById(req.params.id).select('+token_version');
    if (!doc) throw AppError.notFound();
    const password = passwordTemporal();
    doc.password_hash = await hashPassword(password);
    doc.debe_cambiar_password = true;
    doc.token_version = (doc.token_version ?? 0) + 1;
    await doc.save();
    await bitacora.registrar({ entidad: 'personal', entidad_id: doc._id, accion: 'password_restablecida', user: req.user });
    res.json({ password_temporal: password });
  },
};
