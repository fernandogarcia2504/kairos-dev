// Reinscripciones (HU20, RF10, RN04) · Control Escolar (rol admin).
const { Reinscripcion } = require('../../models');
const AppError = require('../../utils/AppError');
const { paginacion } = require('../../utils/helpers');
const reinscripciones = require('../../services/reinscripcion.service');

module.exports = {
  // ?estado=solicitada&periodo_destino_id=…
  async listar(req, res) {
    const { page, limit, skip } = paginacion(req.query);
    const filtro = {};
    for (const k of ['estado', 'periodo_destino_id', 'alumno_id']) if (typeof req.query[k] === 'string' && req.query[k]) filtro[k] = req.query[k];
    const [datos, total] = await Promise.all([
      Reinscripcion.find(filtro)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('alumno_id', 'nombre_completo matricula academico.nivel_actual')
        .populate('periodo_destino_id', 'nombre ciclo fecha_inicio')
        .populate('grupo_id', 'nombre nivel'),
      Reinscripcion.countDocuments(filtro),
    ]);
    res.json({ datos, total, page, paginas: Math.ceil(total / limit) });
  },
  async obtener(req, res) {
    const r = await Reinscripcion.findById(req.params.id)
      .populate('alumno_id', 'nombre_completo matricula academico')
      .populate('periodo_destino_id', 'nombre ciclo fecha_inicio fecha_fin')
      .populate('periodo_origen_id', 'nombre ciclo')
      .populate('grupo_id', 'nombre nivel');
    if (!r) throw AppError.notFound('Reinscripción no encontrada');
    // Condiciones de hoy (pueden haber cambiado desde que se solicitó)
    const { verificacion } = await reinscripciones.verificar(r.alumno_id._id);
    res.json({ ...r.toObject(), verificacion_actual: verificacion });
  },
  async revisar(req, res) {
    res.json(await reinscripciones.revisar(req.params.id, req.body, req.user));
  },
  async registrar(req, res) {
    res.json(await reinscripciones.registrar(req.params.id, req.body, req.user));
  },
};
