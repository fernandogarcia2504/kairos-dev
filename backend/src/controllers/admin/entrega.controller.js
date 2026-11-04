const { Entrega } = require('../../models');
const AppError = require('../../utils/AppError');
const { paginacion } = require('../../utils/helpers');
const { asegurarDocenteDelCurso, filtroCursosVisibles } = require('../../services/permisos');
const entregaService = require('../../services/entrega.service');

module.exports = {
  // ?actividad_id=…&estado=entregada  (pantalla "Calificar entrega")
  async listar(req, res) {
    const { page, limit, skip } = paginacion(req.query);
    const delUsuario = {};
    for (const k of ['actividad_id', 'curso_id', 'alumno_id', 'estado']) if (typeof req.query[k] === 'string') delUsuario[k] = req.query[k];
    // $and: el filtro del usuario nunca puede reemplazar el alcance del docente
    const filtro = { $and: [await filtroCursosVisibles(req.user), delUsuario] };
    const [datos, total] = await Promise.all([
      Entrega.find(filtro).sort({ fecha_entrega: -1 }).skip(skip).limit(limit).populate('alumno_id', 'nombre_completo matricula'),
      Entrega.countDocuments(filtro),
    ]);
    res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
  },

  async obtener(req, res) {
    const e = await Entrega.findById(req.params.id).populate('alumno_id', 'nombre_completo matricula').populate('actividad_id');
    if (!e) throw AppError.notFound();
    await asegurarDocenteDelCurso(req.user, e.curso_id);
    res.json(e);
  },

  async calificar(req, res) {
    res.json(await entregaService.calificar(req.params.id, req.body, req.user));
  },
};
