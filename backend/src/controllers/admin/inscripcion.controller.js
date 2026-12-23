const { Inscripcion } = require('../../models');
const AppError = require('../../utils/AppError');
const { asegurarDocenteDelCurso } = require('../../services/permisos');
const calificacion = require('../../services/calificacion.service');

module.exports = {
  async obtener(req, res) {
    const insc = await Inscripcion.findById(req.params.id).populate('alumno_id', 'nombre_completo matricula');
    if (!insc) throw AppError.notFound();
    await asegurarDocenteDelCurso(req.user, insc.curso_id);
    res.json(insc);
  },

  // Ajuste en la libreta. Docente: solo en borrador. Admin: también publicadas (queda en bitácora).
  async ajustarCalificacion(req, res) {
    const insc = await Inscripcion.findById(req.params.id);
    if (!insc) throw AppError.notFound();
    await asegurarDocenteDelCurso(req.user, insc.curso_id, { editar: true });
    res.json(await calificacion.ajustarCalificacion(req.params.id, req.params.corte, req.body.calificacion, req.user));
  },

  async observaciones(req, res) {
    const insc = await Inscripcion.findById(req.params.id);
    if (!insc) throw AppError.notFound();
    await asegurarDocenteDelCurso(req.user, insc.curso_id, { editar: true });
    insc.observaciones = String(req.body.observaciones ?? '').slice(0, 2000);
    await insc.save();
    res.json(insc);
  },
};
