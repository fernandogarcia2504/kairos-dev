// Solo lectura. La bitácora no tiene rutas para editar ni borrar.
const { Bitacora } = require('../../models');
const { paginacion } = require('../../utils/helpers');

module.exports = {
  async listar(req, res) {
    const { page, limit, skip } = paginacion(req.query);
    const filtro = {};
    for (const k of ['entidad', 'entidad_id', 'alumno_id', 'accion']) if (typeof req.query[k] === 'string') filtro[k] = req.query[k];
    if (typeof req.query.actor_id === 'string') filtro['actor.id'] = req.query.actor_id;
    const [datos, total] = await Promise.all([
      Bitacora.find(filtro).sort({ fecha: -1 }).skip(skip).limit(limit),
      Bitacora.countDocuments(filtro),
    ]);
    res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
  },
};
